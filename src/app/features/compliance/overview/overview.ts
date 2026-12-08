import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuditService, IdentityService } from '../../../core/services/audit-notification-identity.service';
import { AuthService } from '../../../core/services/auth.service';
import { ComplianceService } from '../../../core/services/compliance.service';
import { OperationsService } from '../../../core/services/operations.service';
import { NX_UI, Tone } from '../../../shared/ui';
import { dueLabel, daysUntil, VALIDATION_TYPE_META } from '../shared/compliance-helpers';
import { ComplianceInsights, RiskCell } from '../shared/compliance-insights.service';
import { CategoryCompliance } from './category-compliance';
import { RiskHeatmap } from './risk-heatmap';

interface Deadline { id: string; label: string; kind: string; icon: string; expiresAt: string; link: string }

@Component({
  selector: 'cp-overview',
  imports: [...NX_UI, RouterLink, DatePipe, RiskHeatmap, CategoryCompliance],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header eyebrow="Nexus Compliance" title="Conformité & contrôle interne" subtitle="Pilotez les risques, les validations, les échéances réglementaires et la traçabilité des actions de votre entreprise.">
        <a class="btn btn-secondary" routerLink="validations"><nx-icon name="check-check" [size]="16" />Validations</a>
        @if (auth.can('audit:read')) { <a class="btn btn-primary" routerLink="audit"><nx-icon name="history" [size]="16" />Journal d’audit</a> }
      </nx-page-header>

      @if (core.loading()) {
        <nx-skeleton variant="cards" [count]="6" />
        <div class="mt-4 grid gap-4 lg:grid-cols-2"><nx-skeleton variant="block" [height]="320" /><nx-skeleton variant="block" [height]="320" /></div>
      } @else {
        <section class="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6" aria-label="Indicateurs clés">
          @for (k of kpiCards(); track k.label) {
            <a [routerLink]="k.link" class="block rounded-2xl outline-offset-2 transition hover:-translate-y-0.5">
              <nx-stat [label]="k.label" [value]="k.value" [icon]="k.icon" [tone]="k.tone" [hint]="k.hint" />
            </a>
          }
        </section>

        <div class="mt-5 grid gap-5 xl:grid-cols-5">
          <section class="card card-pad xl:col-span-2">
            <header class="mb-4 flex items-start justify-between gap-3">
              <div><h2 class="card-title">Cartographie des risques</h2><p class="card-sub">Fréquence × impact — {{ insights.activeRiskCount() }} éléments actifs (incidents et non-conformités)</p></div>
            </header>
            <cp-risk-heatmap [cells]="insights.heatmap()" (select)="openCell($event)" />
          </section>

          <section class="card xl:col-span-3">
            <header class="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
              <div><h2 class="card-title">Validations à traiter</h2><p class="card-sub">{{ toTreat().length }} demande(s) @if (core.myPendingValidations().length) { dont {{ core.myPendingValidations().length }} pour vous }</p></div>
              <a class="btn btn-ghost btn-sm" routerLink="validations">Tout voir<nx-icon name="arrow-right" [size]="14" /></a>
            </header>
            @if (!toTreat().length) { <nx-empty icon="check-check" title="Aucune validation en attente" text="Toutes les demandes ont été traitées." /> }
            <ul class="divide-y divide-line">
              @for (v of toTreat(); track v.id) {
                <li class="flex items-center gap-3 px-5 py-3">
                  <nx-tone-icon [icon]="typeMeta[v.type].icon" [size]="36" [tone]="core.canAct(v) ? 'warning' : 'neutral'" />
                  <div class="min-w-0 flex-1">
                    <p class="truncate text-[13px] font-semibold text-ink">{{ v.title }}</p>
                    <p class="truncate text-xs text-muted">Niveau {{ v.currentLevel }}/{{ v.levels.length }} · {{ v.levels[v.currentLevel - 1].label }} · {{ v.requestedAt | ago }}</p>
                  </div>
                  @if (v.amountXof) { <span class="mono hidden text-[13px] font-semibold text-ink sm:inline">{{ v.amountXof | xof: 'compact' }}</span> }
                  <a class="btn btn-sm" [class]="core.canAct(v) ? 'btn-primary' : 'btn-secondary'" routerLink="validations" [queryParams]="{ focus: v.id }">{{ core.canAct(v) ? 'Traiter' : 'Consulter' }}</a>
                </li>
              }
            </ul>
          </section>
        </div>

        <div class="mt-5 grid gap-5 xl:grid-cols-5">
          <section class="card xl:col-span-3">
            <header class="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
              <div><h2 class="card-title">Actions récentes</h2><p class="card-sub">{{ auth.can('audit:read') ? 'Dernières décisions et opérations de conformité' : 'Plans d’action correctifs à suivre' }}</p></div>
              @if (auth.can('audit:read')) { <a class="btn btn-ghost btn-sm" routerLink="audit">Journal complet<nx-icon name="arrow-right" [size]="14" /></a> }
            </header>
            @if (auth.can('audit:read')) {
              @if (!recent().length) { <nx-empty icon="history" title="Aucune action enregistrée" /> }
              <ul class="max-h-[420px] divide-y divide-line overflow-y-auto">
                @for (e of recent(); track e.id) {
                  <li class="flex items-start gap-3 px-5 py-3">
                    <i class="mt-1.5 size-2 shrink-0 rounded-full" [class]="e.result === 'success' ? 'bg-success' : e.result === 'denied' ? 'bg-warning' : 'bg-danger'"></i>
                    <div class="min-w-0 flex-1">
                      <p class="truncate text-[13px] text-ink"><b class="font-semibold">{{ e.action }}</b> — {{ e.resourceLabel }}</p>
                      <p class="truncate text-xs text-muted">{{ e.userName }} · {{ e.context || e.roleLabel }}</p>
                    </div>
                    <span class="shrink-0 text-xs text-faint">{{ e.at | ago }}</span>
                  </li>
                }
              </ul>
            } @else {
              @if (!recentActions().length) { <nx-empty icon="target" title="Aucune action corrective" /> }
              <ul class="divide-y divide-line">
                @for (a of recentActions(); track a.id) {
                  <li class="flex items-center gap-3 px-5 py-3">
                    <div class="min-w-0 flex-1"><p class="truncate text-[13px] font-semibold text-ink">{{ a.title }}</p><p class="text-xs text-muted">Échéance {{ a.dueAt | date: 'dd MMM y' }}</p></div>
                    <div class="w-24"><nx-progress [value]="a.progress" /></div>
                    <nx-status kind="action" [value]="a.status" />
                  </li>
                }
              </ul>
            }
          </section>

          <section class="card card-pad xl:col-span-2">
            <header class="mb-4 flex items-start justify-between gap-3">
              <div><h2 class="card-title">Conformité par catégorie</h2><p class="card-sub">Points de contrôle conformes vs écarts</p></div>
              <nx-badge [tone]="insights.globalScore() >= 85 ? 'success' : insights.globalScore() >= 70 ? 'warning' : 'danger'">{{ insights.globalScore() }}% global</nx-badge>
            </header>
            <cp-category-compliance [categories]="insights.categories()" />
          </section>
        </div>

        <section class="card mt-5">
          <header class="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div><h2 class="card-title">Échéances à surveiller</h2><p class="card-sub">Documents et habilitations à renouveler dans les 60 prochains jours</p></div>
          </header>
          @if (!deadlines().length) { <nx-empty icon="calendar-clock" title="Aucune échéance proche" text="Tous les documents et habilitations sont valides au-delà de 60 jours." /> }
          <ul class="grid divide-y divide-line sm:grid-cols-2 sm:divide-y-0">
            @for (d of deadlines(); track d.id) {
              <li class="border-line sm:border-b sm:odd:border-r">
                <a class="flex items-center gap-3 px-5 py-3 hover:bg-surface-2" [routerLink]="d.link">
                  <nx-tone-icon [icon]="d.icon" [size]="34" [tone]="due(d.expiresAt).tone" />
                  <div class="min-w-0 flex-1"><p class="truncate text-[13px] font-semibold text-ink">{{ d.label }}</p><p class="text-xs text-muted">{{ d.kind }} · {{ d.expiresAt | date: 'dd MMM y' }}</p></div>
                  <nx-badge [tone]="due(d.expiresAt).tone">{{ due(d.expiresAt).text }}</nx-badge>
                </a>
              </li>
            }
          </ul>
        </section>
      }
    </div>

    <nx-modal [(open)]="cellOpen" [title]="cellTitle()" subtitle="Éléments actifs classés dans cette zone de la matrice" [width]="560">
      @if (cell(); as c) {
        @if (!c.items.length) { <nx-empty icon="shield-check" title="Aucun élément" text="Aucun incident ni non-conformité actif dans cette zone." /> }
        <ul class="divide-y divide-line">
          @for (i of c.items; track i.id) {
            <li class="flex items-center gap-3 py-3">
              <nx-tone-icon [icon]="i.kind === 'incident' ? 'siren' : 'file-warning'" [size]="34" tone="danger" />
              <div class="min-w-0 flex-1"><p class="truncate text-[13px] font-semibold text-ink">{{ i.title }}</p><p class="text-xs text-muted">{{ i.reference }} · thème « {{ i.theme }} »</p></div>
              <nx-status kind="severity" [value]="i.severity" />
              <a class="btn btn-ghost btn-sm" [routerLink]="i.route.replace('/app/compliance/', '')" (click)="cellOpen.set(false)">Ouvrir</a>
            </li>
          }
        </ul>
      }
      <div footer><button type="button" class="btn btn-secondary" (click)="cellOpen.set(false)">Fermer</button></div>
    </nx-modal>
  `,
})
export class ComplianceOverview {
  protected readonly core = inject(ComplianceService);
  protected readonly insights = inject(ComplianceInsights);
  protected readonly auth = inject(AuthService);
  private readonly ops = inject(OperationsService);
  private readonly audit = inject(AuditService);
  private readonly identity = inject(IdentityService);

  protected readonly typeMeta = VALIDATION_TYPE_META as Record<string, { label: string; icon: string }>;
  protected readonly cell = signal<RiskCell | null>(null);
  protected readonly cellOpen = signal(false);
  protected readonly cellTitle = computed(() => {
    const c = this.cell();
    return c ? `Risque ${({ low: 'faible', medium: 'modéré', high: 'élevé', critical: 'critique' })[c.level]} — score ${c.score}` : 'Détail';
  });

  protected readonly kpiCards = computed<{ label: string; value: number; icon: string; tone: Tone; hint: string; link: string }[]>(() => {
    const k = this.core.kpis();
    return [
      { label: 'Procédures actives', value: k.activeProcedures, icon: 'clipboard-list', tone: 'info', hint: `${this.core.procedures().length} au registre`, link: 'procedures' },
      { label: 'Documents expirants', value: k.expiringDocuments, icon: 'folder-open', tone: k.expiringDocuments ? 'warning' : 'success', hint: 'Sous 60 jours', link: 'documents' },
      { label: 'Validations en attente', value: k.pendingValidations, icon: 'check-check', tone: k.pendingValidations ? 'warning' : 'success', hint: `${this.core.myPendingValidations().length} pour vous`, link: 'validations' },
      { label: 'Incidents ouverts', value: k.openIncidents, icon: 'siren', tone: k.openIncidents ? 'danger' : 'success', hint: 'Ouverts ou en analyse', link: 'incidents' },
      { label: 'Non-conformités', value: k.nonConformities, icon: 'file-warning', tone: k.nonConformities ? 'danger' : 'success', hint: 'Non clôturées', link: 'non-conformities' },
      { label: 'Actions correctives', value: k.correctiveActions, icon: 'target', tone: 'cyan', hint: `${this.core.actionPlans().filter((a) => a.status === 'late').length} en retard`, link: 'actions' },
    ];
  });

  protected readonly toTreat = computed(() => {
    const mine = this.core.myPendingValidations();
    const others = this.core.pendingValidations().filter((v) => !mine.includes(v));
    return [...mine, ...others].slice(0, 5);
  });

  protected readonly recent = computed(() => this.audit.events().slice(0, 8));
  protected readonly recentActions = computed(() => [...this.core.actionPlans()].sort((a, b) => a.dueAt.localeCompare(b.dueAt)).slice(0, 6));

  protected readonly deadlines = computed<Deadline[]>(() => {
    const docs = this.ops.documents().filter((d) => d.expiresAt && daysUntil(d.expiresAt) <= 60)
      .map((d): Deadline => ({ id: d.id, label: d.name, kind: 'Document', icon: 'file-text', expiresAt: d.expiresAt!, link: 'documents' }));
    const habs = this.core.habilitations().filter((h) => daysUntil(h.expiresAt) <= 60)
      .map((h): Deadline => ({ id: h.id, label: `${h.label} — ${this.identity.fullName(h.userId)}`, kind: 'Habilitation', icon: 'key', expiresAt: h.expiresAt, link: 'habilitations' }));
    return [...docs, ...habs].sort((a, b) => a.expiresAt.localeCompare(b.expiresAt)).slice(0, 8);
  });

  protected due(iso: string) { return dueLabel(iso); }

  protected openCell(c: RiskCell): void {
    this.cell.set(c);
    this.cellOpen.set(true);
  }
}
