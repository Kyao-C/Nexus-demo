import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { ConfirmService, ToastService } from '../../../core/services/ui.service';
import { NX_UI } from '../../../shared/ui';
import { INSIGHT_TYPE_META, Insight, InsightsService } from './insights.service';

const SEVERITY_LABEL = { low: 'Faible', medium: 'Moyenne', high: 'Élevée', critical: 'Critique' } as const;
const SEVERITY_TONE = { low: 'neutral', medium: 'warning', high: 'danger', critical: 'danger' } as const;

/** Carte d'un insight : sévérité, explication, recommandation et actions (ouvrir, créer un incident, marquer traité). */
@Component({
  selector: 'nx-insight-card',
  imports: [...NX_UI, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let i = insight();
    <article class="card flex gap-3.5 p-4 transition-opacity" [class.opacity-60]="handled()">
      <nx-tone-icon [icon]="meta().icon" [tone]="meta().tone" [size]="40" />
      <div class="min-w-0 flex-1">
        <div class="flex flex-wrap items-center gap-2">
          <nx-badge [tone]="severityTone()">{{ severityLabel() }}</nx-badge>
          <span class="text-[11.5px] font-medium text-faint">{{ meta().label }}</span>
          @if (handled()) { <nx-badge tone="success">Traité</nx-badge> }
          @if (i.metric) { <span class="mono ml-auto text-[12.5px] font-bold text-ink">{{ i.metric }}</span> }
        </div>
        <h3 class="mt-1.5 text-[14px] font-semibold leading-snug text-ink">{{ i.title }}</h3>
        <p class="mt-0.5 text-[12.5px] leading-relaxed text-muted">{{ i.detail }}</p>
        <p class="mt-2 flex items-start gap-1.5 rounded-lg bg-surface-2 px-2.5 py-1.5 text-[12.5px] text-ink"><nx-icon name="sparkles" [size]="13" class="mt-0.5 shrink-0 text-brand" /><span><span class="font-semibold">Recommandation :</span> {{ i.recommendation }}</span></p>
        <div class="mt-3 flex flex-wrap gap-2">
          @if (i.link) { <a [routerLink]="i.link" class="btn btn-secondary btn-sm"><nx-icon name="arrow-up-right" [size]="14" />{{ i.shipmentId ? 'Ouvrir le dossier' : 'Consulter' }}</a> }
          @if (!handled() && canCreateIncident()) { <button type="button" class="btn btn-secondary btn-sm" (click)="createIncident()"><nx-icon name="triangle-alert" [size]="14" />Créer un incident</button> }
          <button type="button" class="btn btn-sm" [class]="handled() ? 'btn-ghost' : 'btn-soft'" (click)="toggleHandled()"><nx-icon [name]="handled() ? 'rotate-ccw' : 'check'" [size]="14" />{{ handled() ? 'Rouvrir' : 'Marquer traité' }}</button>
        </div>
      </div>
    </article>
  `,
})
export class InsightCard {
  private readonly svc = inject(InsightsService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);

  readonly insight = input.required<Insight>();
  protected readonly meta = computed(() => INSIGHT_TYPE_META[this.insight().type]);
  protected readonly severityLabel = computed(() => SEVERITY_LABEL[this.insight().severity]);
  protected readonly severityTone = computed(() => SEVERITY_TONE[this.insight().severity]);
  protected readonly handled = computed(() => this.svc.handled().has(this.insight().id));
  protected readonly canCreateIncident = computed(() => this.auth.can('operations:write'));

  protected toggleHandled(): void {
    const next = !this.handled();
    this.svc.markHandled(this.insight(), next);
    this.toast.success(next ? 'Insight marqué comme traité' : 'Insight rouvert');
  }

  protected async createIncident(): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Créer un incident ?', message: `Un incident « ${this.insight().title} » sera ouvert dans Nexus Operations et l’insight sera marqué comme traité.`, confirmLabel: 'Créer l’incident', tone: 'primary',
    });
    if (ok) this.svc.createIncident(this.insight());
  }
}
