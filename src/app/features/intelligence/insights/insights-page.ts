import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { InsightType } from '../../../core/models/ai.model';
import { Severity } from '../../../core/models/operations.model';
import { OperationsService } from '../../../core/services/operations.service';
import { NX_UI, toneColor } from '../../../shared/ui';
import { InsightCard } from './insight-card';
import { INSIGHT_TYPE_META, InsightsService, SEVERITY_RANK } from './insights.service';

const PAGE_SIZE = 8;
const TYPES = Object.keys(INSIGHT_TYPE_META) as InsightType[];

/** Écran « AI Insights » : score de santé, filtres par type/sévérité, liste d'insights actionnables et dossiers les plus exposés. */
@Component({
  selector: 'nx-insights-page',
  imports: [...NX_UI, RouterLink, InsightCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (ops.loading()) {
      <nx-skeleton variant="cards" [count]="3" />
    } @else {
      <section class="card card-pad mb-5 grid items-center gap-6 lg:grid-cols-[auto_minmax(0,1fr)]">
        <div class="flex items-center gap-5">
          <nx-donut [slices]="slices()" [size]="132" [thickness]="14" [centerValue]="health().score" centerLabel="/ 100" />
          <div>
            <p class="eyebrow">Santé de l’activité</p>
            <p class="mt-1 text-[20px] font-bold leading-tight" [class]="healthText()">{{ health().label }}</p>
            <p class="mt-1 max-w-[230px] text-[12.5px] text-muted">{{ summary() }}</p>
          </div>
        </div>
        <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-5">
          @for (t of types; track t) {
            <button type="button" class="rounded-xl border px-3 py-2.5 text-left transition-colors" [class]="type() === t ? 'border-brand/40 bg-brand-soft' : 'border-line hover:bg-surface-2'" (click)="toggleType(t)" [attr.aria-pressed]="type() === t">
              <span class="flex items-center gap-2"><nx-tone-icon [icon]="meta[t].icon" [tone]="meta[t].tone" [size]="28" /><span class="mono text-[20px] font-bold text-ink">{{ counts().byType[t] }}</span></span>
              <span class="mt-1.5 block truncate text-[11.5px] font-medium text-muted">{{ meta[t].label }}</span>
            </button>
          }
        </div>
      </section>

      <div class="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div class="min-w-0 space-y-3.5">
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" class="chip" [class.active]="type() === 'all'" (click)="type.set('all')">Tous · {{ counts().total }}</button>
            @for (t of types; track t) { <button type="button" class="chip" [class.active]="type() === t" (click)="toggleType(t)"><nx-icon [name]="meta[t].icon" [size]="13" />{{ meta[t].label }}</button> }
            <span class="ml-auto flex items-center gap-2">
              <select class="select select-sm w-36" aria-label="Filtrer par sévérité" [value]="severity()" (change)="severity.set($any($event.target).value)">
                <option value="all">Toutes sévérités</option><option value="critical">Critique</option><option value="high">Élevée</option><option value="medium">Moyenne</option><option value="low">Faible</option>
              </select>
              <label class="flex cursor-pointer items-center gap-1.5 text-[12.5px] text-muted"><input type="checkbox" class="size-4 accent-[var(--brand)]" [checked]="showHandled()" (change)="showHandled.set($any($event.target).checked)" />Afficher les traités ({{ counts().handled }})</label>
            </span>
          </div>

          @for (i of visible(); track i.id) { <nx-insight-card [insight]="i" /> }
          @empty {
            <div class="card"><nx-empty icon="circle-check" title="Aucun insight à afficher" [text]="filtered().length === 0 && counts().total === 0 ? 'Aucun point d’attention : l’activité est saine.' : 'Aucun insight ne correspond aux filtres sélectionnés.'">
              @if (type() !== 'all' || severity() !== 'all') { <button type="button" class="btn btn-secondary btn-sm" (click)="resetFilters()">Réinitialiser les filtres</button> }
            </nx-empty></div>
          }
          @if (filtered().length > limit()) {
            <div class="flex justify-center pt-1"><button type="button" class="btn btn-secondary" (click)="limit.set(limit() + pageSize)"><nx-icon name="chevron-down" [size]="15" />Afficher plus ({{ filtered().length - limit() }})</button></div>
          }
        </div>

        <aside class="card card-pad xl:sticky xl:top-4">
          <h2 class="card-title">Dossiers les plus exposés</h2>
          <p class="card-sub mb-3">Score de risque : retard, documents, incidents, validations</p>
          @if (topRisks().length) {
            <ul class="space-y-3">
              @for (r of topRisks(); track r.shipment.id) {
                <li>
                  <a [routerLink]="['/app/operations/shipments', r.shipment.id]" class="block rounded-lg p-1.5 -mx-1.5 transition-colors hover:bg-surface-2">
                    <span class="flex items-center justify-between gap-2"><span class="mono text-[13px] font-bold text-ink">{{ r.shipment.reference }}</span><nx-status kind="severity" [value]="r.level" /></span>
                    <span class="block truncate text-[12.5px] text-muted">{{ ops.clientName(r.shipment.clientId) }}</span>
                    <nx-progress class="mt-1.5 block" [value]="r.score * 10" [color]="riskColor(r.level)" />
                    <span class="mt-1 block truncate text-[11.5px] text-faint">{{ r.reasons[0] }}</span>
                  </a>
                </li>
              }
            </ul>
          } @else { <p class="rounded-lg bg-surface-2 px-3 py-3 text-[12.5px] text-muted">Aucun dossier ne présente de risque significatif.</p> }
        </aside>
      </div>
    }
  `,
})
export class InsightsPage {
  protected readonly svc = inject(InsightsService);
  protected readonly ops = inject(OperationsService);

  protected readonly types = TYPES;
  protected readonly meta = INSIGHT_TYPE_META;
  protected readonly pageSize = PAGE_SIZE;
  protected readonly type = signal<InsightType | 'all'>('all');
  protected readonly severity = signal<Severity | 'all'>('all');
  protected readonly showHandled = signal(false);
  protected readonly limit = signal(PAGE_SIZE);

  protected readonly counts = this.svc.counts;
  protected readonly health = this.svc.health;
  protected readonly healthText = computed(() => ({ success: 'text-success', warning: 'text-warning', danger: 'text-danger' })[this.health().tone]);
  protected readonly topRisks = computed(() => this.svc.risks().slice(0, 5));

  protected readonly filtered = computed(() => {
    const type = this.type();
    const sev = this.severity();
    const handled = this.svc.handled();
    return this.svc.insights().filter((i) => (this.showHandled() || !handled.has(i.id)) && (type === 'all' || i.type === type) && (sev === 'all' || i.severity === sev))
      .sort((a, b) => Number(handled.has(a.id)) - Number(handled.has(b.id)) || SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]);
  });
  protected readonly visible = computed(() => this.filtered().slice(0, this.limit()));

  protected readonly slices = computed(() => {
    const h = this.health();
    return [{ label: 'Santé', value: h.score, color: toneColor(h.tone) }, { label: 'Marge de progrès', value: 100 - h.score, color: 'var(--line)' }];
  });
  protected readonly summary = computed(() => {
    const c = this.counts();
    if (!c.total) return 'Aucun point d’attention ouvert.';
    const urgent = c.bySeverity.critical + c.bySeverity.high;
    return `${c.total} insight${c.total > 1 ? 's' : ''} ouvert${c.total > 1 ? 's' : ''}${urgent ? `, dont ${urgent} prioritaire${urgent > 1 ? 's' : ''}` : ''}.`;
  });

  protected toggleType(t: InsightType): void {
    this.type.update((cur) => (cur === t ? 'all' : t));
    this.limit.set(PAGE_SIZE);
  }

  protected resetFilters(): void {
    this.type.set('all');
    this.severity.set('all');
    this.limit.set(PAGE_SIZE);
  }

  protected riskColor(level: Severity): string { return level === 'low' ? 'var(--muted)' : level === 'medium' ? 'var(--warning)' : 'var(--danger)'; }
}
