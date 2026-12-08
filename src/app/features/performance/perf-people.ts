import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { NX_UI, formatXof } from '../../shared/ui';
import { IdentityService } from '../../core/services/audit-notification-identity.service';
import { ROLE_BY_KEY } from '../../core/data/seed-catalog';
import { PerformanceAnalyticsService } from './performance-analytics.service';
import { formatDays, formatPct } from './perf-format';

/** Classement de la productivité des agents. */
@Component({
  selector: 'nx-perf-agents',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card overflow-hidden">
      <header class="border-b border-line px-5 py-3.5">
        <h2 class="card-title">Productivité des agents</h2>
        <p class="card-sub">Classement par nombre de dossiers traités sur {{ r().periodLabel }}</p>
      </header>
      @if (svc.loading()) {
        <nx-skeleton [count]="5" />
      } @else if (rows().length === 0) {
        <nx-empty icon="users" title="Aucune activité" text="Aucun dossier n’a été ouvert sur cette période avec ces filtres." />
      } @else {
        <div class="overflow-x-auto">
          <table class="table-x">
            <thead><tr><th class="w-10">#</th><th>Agent</th><th class="min-w-36">Dossiers traités</th><th class="text-right">Aboutis</th><th class="text-right">En cours</th><th class="text-right">En retard</th><th class="text-right">Délai moyen</th><th class="text-right">À l’heure</th><th class="text-right">CA associé</th></tr></thead>
            <tbody>
              @for (a of rows(); track a.userId; let i = $index) {
                <tr>
                  <td class="mono text-muted">{{ i + 1 }}</td>
                  <td>
                    <div class="flex items-center gap-2.5">
                      <nx-avatar [text]="identity.initials(a.userId)" [color]="colorOf(a.userId)" [size]="30" />
                      <div class="min-w-0"><p class="truncate font-medium text-ink">{{ identity.fullName(a.userId) }}</p><p class="truncate text-xs text-muted">{{ roleOf(a.userId) }}</p></div>
                    </div>
                  </td>
                  <td><div class="flex items-center gap-2"><span class="mono w-6 text-right font-semibold">{{ a.handled }}</span><div class="flex-1"><nx-progress [value]="(a.handled / max()) * 100" /></div></div></td>
                  <td class="mono text-right">{{ a.closed }}</td>
                  <td class="mono text-right">{{ a.active }}</td>
                  <td class="mono text-right" [class.text-danger]="a.late > 0" [class.font-semibold]="a.late > 0">{{ a.late }}</td>
                  <td class="mono text-right">{{ days(a.avgLeadDays) }}</td>
                  <td class="mono text-right">{{ pct(a.onTimeRate) }}</td>
                  <td class="mono text-right">{{ xof(a.revenue) }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </section>
  `,
})
export class PerfAgents {
  protected readonly svc = inject(PerformanceAnalyticsService);
  protected readonly identity = inject(IdentityService);
  protected readonly r = this.svc.report;
  protected readonly xof = (v: number): string => formatXof(v, 'compact');
  protected readonly pct = formatPct;
  protected readonly days = formatDays;
  protected readonly rows = computed(() => this.r().agents.slice(0, 8));
  protected readonly max = computed(() => Math.max(1, ...this.rows().map((a) => a.handled)));

  protected roleOf(userId: string): string {
    const u = this.identity.byId(userId);
    return u ? (u.jobTitle || ROLE_BY_KEY[u.roleKey].label) : '—';
  }
  protected colorOf(userId: string): string { return this.identity.byId(userId)?.avatarColor ?? '#2563EB'; }
}

/** Principaux clients : chiffre d'affaires et créances. */
@Component({
  selector: 'nx-perf-clients',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card overflow-hidden">
      <header class="border-b border-line px-5 py-3.5">
        <h2 class="card-title">Top clients et créances</h2>
        <p class="card-sub">Chiffre d’affaires facturé sur la période, créances à la date du jour</p>
      </header>
      @if (svc.loading()) {
        <nx-skeleton [count]="5" />
      } @else if (rows().length === 0) {
        <nx-empty icon="wallet" title="Aucun client facturé" text="Aucune facture émise ou créance en cours avec ces filtres." />
      } @else {
        <div class="overflow-x-auto">
          <table class="table-x">
            <thead><tr><th>Client</th><th class="text-right">CA</th><th class="min-w-32">Part</th><th class="text-right">Dossiers</th><th class="text-right">Créances</th><th class="text-right">En retard</th></tr></thead>
            <tbody>
              @for (c of rows(); track c.clientId) {
                <tr>
                  <td class="font-medium text-ink">{{ c.name }}</td>
                  <td class="mono text-right font-semibold">{{ xof(c.revenue) }}</td>
                  <td><nx-progress [value]="(c.revenue / total()) * 100" color="var(--cyan)" /></td>
                  <td class="mono text-right">{{ c.shipments }}</td>
                  <td class="mono text-right">{{ xof(c.due) }}</td>
                  <td class="mono text-right" [class.text-danger]="c.overdue > 0" [class.font-semibold]="c.overdue > 0">{{ c.overdue > 0 ? xof(c.overdue) : '—' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </section>
  `,
})
export class PerfClients {
  protected readonly svc = inject(PerformanceAnalyticsService);
  protected readonly r = this.svc.report;
  protected readonly xof = (v: number): string => formatXof(v, 'compact');
  protected readonly rows = computed(() => this.r().clients);
  protected readonly total = computed(() => Math.max(1, this.r().cur.revenue));
}
