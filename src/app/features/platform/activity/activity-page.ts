import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { PlatformActivity } from '../../../core/models/tenant.model';
import { PlatformService } from '../../../core/services/platform.service';
import { ToastService } from '../../../core/services/ui.service';
import { NX_UI } from '../../../shared/ui';
import { NxActivityFeed } from '../shared/activity-feed';
import { downloadFile, toCsv } from '../shared/file-download';

type Level = 'all' | PlatformActivity['level'];
const LEVEL_LABEL: Record<PlatformActivity['level'], string> = { info: 'Information', success: 'Succès', warning: 'Avertissement', danger: 'Critique' };
const PAGE = 25;

/** Historique des activités de la plateforme : filtres, recherche et export CSV réel. */
@Component({
  selector: 'nx-activity-page',
  imports: [DatePipe, ...NX_UI, NxActivityFeed],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page space-y-5">
      <nx-page-header eyebrow="Platform Administration" title="Historique des activités" subtitle="Journal des actions d’administration réalisées sur la plateforme.">
        <button type="button" class="btn btn-secondary" (click)="exportCsv()" [disabled]="filtered().length === 0"><nx-icon name="download" [size]="16" />Exporter en CSV</button>
      </nx-page-header>

      <div class="card card-pad flex flex-wrap items-center gap-3">
        <label class="relative min-w-52 flex-1 sm:max-w-xs">
          <nx-icon name="search" [size]="16" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-faint" />
          <input class="input input-sm !pl-9" type="search" placeholder="Acteur, action, entreprise…" [value]="query()" (input)="setQuery($any($event.target).value)" aria-label="Rechercher dans l’historique" />
        </label>
        <div class="flex flex-wrap gap-1.5" role="group" aria-label="Filtrer par niveau">
          @for (c of levelChips(); track c.key) {
            <button type="button" class="chip" [class.active]="level() === c.key" (click)="setLevel(c.key)">{{ c.label }} <span class="mono opacity-70">{{ c.count }}</span></button>
          }
        </div>
        <select class="select select-sm !w-auto" [value]="tenantId()" (change)="setTenant($any($event.target).value)" aria-label="Filtrer par entreprise">
          <option value="all">Toutes les entreprises</option>
          <option value="platform">Plateforme (sans entreprise)</option>
          @for (t of platform.tenants(); track t.id) { <option [value]="t.id">{{ t.name }}</option> }
        </select>
        @if (hasFilters()) { <button type="button" class="btn btn-ghost btn-sm" (click)="clear()"><nx-icon name="x" [size]="14" />Effacer</button> }
      </div>

      <section class="card card-pad">
        @if (filtered().length === 0) {
          <nx-empty icon="history" title="Aucune activité" text="Aucune action ne correspond à ces critères.">
            @if (hasFilters()) { <button type="button" class="btn btn-secondary btn-sm" (click)="clear()">Réinitialiser les filtres</button> }
          </nx-empty>
        } @else {
          <p class="mb-2 text-xs text-muted">{{ filtered().length }} événement(s) · dernier : {{ filtered()[0].at | date:'dd MMM y, HH:mm' }}</p>
          <nx-activity-feed [items]="filtered()" [limit]="shown()" />
          @if (filtered().length > shown()) {
            <div class="mt-3 text-center"><button type="button" class="btn btn-secondary btn-sm" (click)="shown.set(shown() + pageSize)">Afficher plus ({{ filtered().length - shown() }})</button></div>
          }
        }
      </section>
    </div>
  `,
})
export class ActivityPage {
  protected readonly platform = inject(PlatformService);
  private readonly toast = inject(ToastService);

  protected readonly pageSize = PAGE;
  protected readonly query = signal('');
  protected readonly level = signal<Level>('all');
  protected readonly tenantId = signal('all');
  protected readonly shown = signal(PAGE);

  protected readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    const tid = this.tenantId();
    return this.platform.activity()
      .filter((a) => (this.level() === 'all' || a.level === this.level())
        && (tid === 'all' || (tid === 'platform' ? !a.tenantId : a.tenantId === tid))
        && (!q || `${a.actor} ${a.action} ${a.tenantName ?? ''}`.toLowerCase().includes(q)))
      .sort((a, b) => b.at.localeCompare(a.at));
  });

  protected readonly levelChips = computed(() => {
    const list = this.platform.activity();
    const chips = (['info', 'success', 'warning', 'danger'] as const).map((k) => ({ key: k as Level, label: LEVEL_LABEL[k], count: list.filter((a) => a.level === k).length }));
    return [{ key: 'all' as Level, label: 'Tout', count: list.length }, ...chips];
  });
  protected readonly hasFilters = computed(() => !!this.query() || this.level() !== 'all' || this.tenantId() !== 'all');

  protected setQuery(v: string): void { this.query.set(v); this.shown.set(PAGE); }
  protected setLevel(v: Level): void { this.level.set(v); this.shown.set(PAGE); }
  protected setTenant(v: string): void { this.tenantId.set(v); this.shown.set(PAGE); }
  protected clear(): void { this.query.set(''); this.level.set('all'); this.tenantId.set('all'); this.shown.set(PAGE); }

  protected exportCsv(): void {
    const rows = this.filtered().map((a) => [a.at, a.actor, a.action, a.tenantName ?? 'Plateforme', LEVEL_LABEL[a.level]]);
    downloadFile(`kyao-nexus-activite-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(['Date', 'Acteur', 'Action', 'Entreprise', 'Niveau'], rows), 'text/csv');
    this.platform.logPlatformAction(`a exporté l’historique d’activité (${rows.length} lignes)`);
    this.toast.success('Export CSV généré', `${rows.length} événement(s) exporté(s).`);
  }
}
