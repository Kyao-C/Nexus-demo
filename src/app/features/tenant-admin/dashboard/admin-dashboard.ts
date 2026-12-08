import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MODULE_LABEL, PLAN_BY_KEY } from '../../../core/data/seed-catalog';
import { AuditService, IdentityService } from '../../../core/services/audit-notification-identity.service';
import { ComplianceService } from '../../../core/services/compliance.service';
import { OperationsService } from '../../../core/services/operations.service';
import { TenantContextService } from '../../../core/services/tenant-context.service';
import { NX_UI } from '../../../shared/ui';
import { LicenseService } from '../shared/license.service';
import { ALL_MODULES, MODULE_INFO } from '../shared/module-info';

interface Shortcut { label: string; hint: string; icon: string; link: string }

/** Tableau de bord d'administration de l'entreprise (tenant actif). */
@Component({
  selector: 'nx-admin-dashboard',
  imports: [...NX_UI, RouterLink, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      @if (tenant(); as t) {
        <nx-page-header [title]="t.name" subtitle="Administration de l’entreprise : licences, agences, modules et activité récente." eyebrow="Administration">
          <a routerLink="/app/admin/company" class="btn btn-secondary"><nx-icon name="palette" [size]="16" />Marque & identité</a>
          <a routerLink="/app/admin/users" class="btn btn-primary"><nx-icon name="user-plus" [size]="16" />Gérer les utilisateurs</a>
        </nx-page-header>

        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <nx-stat label="Utilisateurs actifs" [value]="license.used()" [unit]="'/ ' + license.limit()" icon="users" tone="info" [hint]="'Plan ' + license.planName()" />
          <nx-stat label="Agences & sites" [value]="t.agencies.length" icon="warehouse" tone="cyan" hint="Siège, agences, ports, entrepôts" />
          <nx-stat label="Modules activés" [value]="t.modules.length" unit="/ 6" icon="layers" tone="violet" [hint]="'Plan ' + license.planName()" />
          <nx-stat label="Actions (7 derniers jours)" [value]="weekEvents()" icon="history" tone="success" hint="Journal d’audit de l’entreprise" />
        </div>

        <div class="mt-5 grid gap-5 xl:grid-cols-3">
          <section class="card card-pad">
            <div class="flex items-center justify-between"><h2 class="card-title">Licences utilisateurs</h2><nx-badge [tone]="license.reached() ? 'danger' : license.percent() >= 85 ? 'warning' : 'success'">{{ license.percent() }} %</nx-badge></div>
            <p class="card-sub">{{ license.used() }} comptes utilisés sur {{ license.limit() }} inclus dans le plan {{ license.planName() }}.</p>
            <nx-progress class="mt-4 block" [value]="license.percent()" [color]="license.reached() ? 'var(--danger)' : 'var(--brand)'" />
            <p class="mt-3 text-[13px]" [class]="license.reached() ? 'text-danger' : 'text-muted'">
              @if (license.reached()) { Limite atteinte : suspendez un compte ou demandez un changement de plan pour inviter de nouveaux collaborateurs. }
              @else { {{ license.remaining() }} licence(s) disponible(s) pour de nouveaux collaborateurs. }
            </p>
            <div class="divider my-4"></div>
            <ul class="space-y-2 text-[13px]">
              @for (s of userStatus(); track s.label) { <li class="flex items-center justify-between"><span class="text-muted">{{ s.label }}</span><span class="mono font-semibold text-ink">{{ s.count }}</span></li> }
            </ul>
          </section>

          <section class="card card-pad">
            <h2 class="card-title">Santé de l’entreprise</h2>
            <p class="card-sub">Points d’attention transverses.</p>
            <ul class="mt-4 space-y-3">
              @for (h of health(); track h.label) {
                <li>
                  <a [routerLink]="h.link" class="flex items-center gap-3 rounded-xl border border-line p-3 transition-colors hover:bg-surface-2">
                    <nx-tone-icon [icon]="h.icon" [tone]="h.count ? h.tone : 'success'" [size]="36" />
                    <span class="min-w-0 flex-1"><span class="block text-[13px] font-semibold text-ink">{{ h.label }}</span><span class="block truncate text-xs text-muted">{{ h.hint }}</span></span>
                    <span class="mono text-lg font-bold" [class]="h.count ? 'text-ink' : 'text-success'">{{ h.count }}</span>
                  </a>
                </li>
              }
            </ul>
          </section>

          <section class="card card-pad">
            <h2 class="card-title">Raccourcis</h2>
            <p class="card-sub">Actions d’administration fréquentes.</p>
            <div class="mt-4 grid gap-2">
              @for (s of shortcuts; track s.link) {
                <a [routerLink]="s.link" class="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5 transition-colors hover:border-brand/40 hover:bg-brand-soft">
                  <span class="grid size-9 place-items-center rounded-lg bg-surface-2 text-brand"><nx-icon [name]="s.icon" [size]="18" /></span>
                  <span class="min-w-0 flex-1"><span class="block text-[13px] font-semibold text-ink">{{ s.label }}</span><span class="block truncate text-xs text-muted">{{ s.hint }}</span></span>
                  <nx-icon name="chevron-right" [size]="16" class="text-faint" />
                </a>
              }
            </div>
          </section>
        </div>

        <div class="mt-5 grid gap-5 xl:grid-cols-3">
          <section class="card card-pad xl:col-span-2">
            <div class="flex items-center justify-between"><div><h2 class="card-title">Activité récente</h2><p class="card-sub">Dernières actions tracées dans le journal d’audit.</p></div><a routerLink="/app/admin/activity" class="btn btn-ghost btn-sm">Tout voir</a></div>
            @if (audit.loading()) { <nx-skeleton [count]="5" /> }
            @else if (recent().length === 0) { <nx-empty icon="history" title="Aucune activité" text="Les actions d’administration apparaîtront ici." /> }
            @else {
              <ul class="mt-3 divide-y divide-line">
                @for (e of recent(); track e.id) {
                  <li class="flex items-center gap-3 py-2.5">
                    <nx-avatar [text]="initials(e.userName)" [size]="30" color="#122B45" />
                    <span class="min-w-0 flex-1"><span class="block truncate text-[13px] text-ink"><b class="font-semibold">{{ e.userName }}</b> — {{ e.action }}</span><span class="block truncate text-xs text-muted">{{ e.resourceLabel }} · {{ e.at | ago }}</span></span>
                    <nx-badge [tone]="e.result === 'success' ? 'success' : e.result === 'denied' ? 'warning' : 'danger'">{{ e.result === 'success' ? 'Succès' : e.result === 'denied' ? 'Refusé' : 'Échec' }}</nx-badge>
                  </li>
                }
              </ul>
            }
          </section>

          <section class="card card-pad">
            <div class="flex items-center justify-between"><h2 class="card-title">Modules</h2><a routerLink="/app/admin/modules" class="btn btn-ghost btn-sm">Gérer</a></div>
            <ul class="mt-3 space-y-1.5">
              @for (m of modules(); track m.key) {
                <li class="flex items-center gap-3 rounded-lg px-1 py-1.5">
                  <nx-icon [name]="m.icon" [size]="17" [class]="m.enabled ? 'text-brand' : 'text-faint'" />
                  <span class="flex-1 text-[13px]" [class]="m.enabled ? 'font-medium text-ink' : 'text-muted'">{{ m.label }}</span>
                  <nx-badge [tone]="m.enabled ? 'success' : m.inPlan ? 'warning' : 'neutral'">{{ m.enabled ? 'Actif' : m.inPlan ? 'Disponible' : 'Hors plan' }}</nx-badge>
                </li>
              }
            </ul>
            <p class="mt-4 text-xs text-muted">Client Kyao Nexus depuis le {{ t.createdAt | date: 'dd MMM y' }}.</p>
          </section>
        </div>
      }
    </div>
  `,
})
export class AdminDashboardPage {
  protected readonly license = inject(LicenseService);
  protected readonly audit = inject(AuditService);
  private readonly identity = inject(IdentityService);
  private readonly ops = inject(OperationsService);
  private readonly compliance = inject(ComplianceService);
  protected readonly tenant = inject(TenantContextService).tenant;

  protected readonly shortcuts: Shortcut[] = [
    { label: 'Inviter un collaborateur', hint: 'Créer un compte et attribuer un rôle', icon: 'user-plus', link: '/app/admin/users' },
    { label: 'Matrice des permissions', hint: 'Consulter les droits par rôle (simulés)', icon: 'lock', link: '/app/admin/roles' },
    { label: 'Agences & sites', hint: 'Ajouter ou modifier une implantation', icon: 'warehouse', link: '/app/admin/agencies' },
    { label: 'Notifications', hint: 'Alertes e-mail, digest, portail client', icon: 'bell', link: '/app/admin/notifications' },
  ];

  protected readonly recent = computed(() => this.audit.events().slice(0, 7));
  protected readonly weekEvents = computed(() => {
    const since = Date.now() - 7 * 86_400_000;
    return this.audit.events().filter((e) => Date.parse(e.at) >= since).length;
  });

  protected readonly userStatus = computed(() => {
    const staff = this.identity.staff();
    return [
      { label: 'Comptes actifs', count: staff.filter((u) => u.status === 'active').length },
      { label: 'Invitations en attente', count: staff.filter((u) => u.status === 'invited').length },
      { label: 'Comptes suspendus', count: staff.filter((u) => u.status === 'suspended').length },
    ];
  });

  protected readonly health = computed(() => {
    const docs = this.ops.documents().filter((d) => d.status === 'expired' || d.status === 'missing' || d.status === 'rejected').length;
    const k = this.compliance.kpis();
    return [
      { label: 'Documents à régulariser', hint: 'Manquants, expirés ou rejetés', count: docs, icon: 'file-warning', tone: 'warning' as const, link: '/app/operations/documents' },
      { label: 'Validations en attente', hint: 'Workflows multi-niveaux', count: k.pendingValidations, icon: 'clipboard-check', tone: 'info' as const, link: '/app/compliance/validations' },
      { label: 'Incidents ouverts', hint: 'À traiter ou en analyse', count: k.openIncidents, icon: 'triangle-alert', tone: 'danger' as const, link: '/app/operations/incidents' },
    ];
  });

  protected readonly modules = computed(() => {
    const t = this.tenant();
    if (!t) return [];
    return ALL_MODULES.map((key) => ({ key, label: MODULE_LABEL[key], icon: MODULE_INFO[key].icon, enabled: t.modules.includes(key), inPlan: PLAN_BY_KEY[t.plan].modules.includes(key) }));
  });

  protected initials(name: string): string {
    return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  }
}
