import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { NX_UI, Tone } from '../../shared/ui';
import { ToastService } from '../../core/services/ui.service';
import { AuditService } from '../../core/services/audit-notification-identity.service';
import { DashboardService } from './dashboard.service';
import { IntegrationState, IntegrationStatus, STATUS_LABEL_INTEGRATION } from './dashboard-integrations';

const STATUS_TONE: Record<IntegrationStatus, Tone> = { operational: 'success', degraded: 'warning', down: 'danger' };
const RESOURCE_ICON: Record<string, string> = {
  dossier: 'package', shipment: 'package', facture: 'receipt', devis: 'quote', client: 'users', document: 'file-text', validation: 'shield-check',
  expense: 'coins', dépense: 'coins', incident: 'triangle-alert', réclamation: 'message-square', partenaire: 'handshake', rapport: 'file-spreadsheet',
};

/** Dernières actions du journal d'audit du tenant. */
@Component({
  selector: 'nx-dash-activity',
  imports: [...NX_UI, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card card-pad flex h-full flex-col">
      <header class="mb-2 flex items-center justify-between gap-2">
        <div class="flex items-center gap-2"><nx-icon name="clock" [size]="18" class="text-brand" /><h2 class="card-title">Recent Activities</h2></div>
        <a routerLink="/app/compliance/audit" class="btn btn-ghost btn-sm">Journal d’audit<nx-icon name="arrow-right" [size]="14" /></a>
      </header>
      @if (audit.loading()) {
        <nx-skeleton [count]="5" />
      } @else if (svc.activities().length === 0) {
        <nx-empty icon="history" title="Aucune activité" text="Les actions réalisées dans l’application s’afficheront ici." />
      } @else {
        <ul class="divide-y divide-line">
          @for (e of svc.activities(); track e.id) {
            <li class="flex items-center gap-3 py-2.5">
              <nx-tone-icon [icon]="icon(e.resourceType)" [tone]="e.result === 'success' ? 'info' : 'danger'" [size]="32" />
              <div class="min-w-0 flex-1">
                <p class="truncate text-[13px] text-ink"><span class="font-medium">{{ e.action }}</span> <span class="text-muted">· {{ e.resourceLabel }}</span></p>
                <p class="truncate text-xs text-muted">{{ e.userName }}</p>
              </div>
              <i class="size-2 shrink-0 rounded-full" [style.background]="e.result === 'success' ? 'var(--success)' : 'var(--danger)'" [title]="e.result === 'success' ? 'Réussi' : 'Refusé / échec'"></i>
              <span class="w-20 shrink-0 text-right text-xs text-faint">{{ e.at | ago }}</span>
            </li>
          }
        </ul>
      }
    </section>
  `,
})
export class DashActivity {
  protected readonly svc = inject(DashboardService);
  protected readonly audit = inject(AuditService);
  protected icon(type: string): string { return RESOURCE_ICON[type.toLowerCase()] ?? 'activity'; }
}

/** Connecteurs externes (simulés) : tuiles cliquables ouvrant le détail et un test de connexion. */
@Component({
  selector: 'nx-dash-integrations',
  imports: [...NX_UI, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card card-pad h-full">
      <header class="mb-3 flex items-center justify-between gap-2">
        <div class="flex items-center gap-2"><nx-icon name="share2" [size]="18" class="text-brand" /><h2 class="card-title">Integrations</h2></div>
        <nx-badge tone="neutral" [plain]="true">simulé</nx-badge>
      </header>
      @if (svc.integrations().length === 0) {
        <nx-empty icon="plug" title="Aucune intégration" text="Aucun connecteur n’est disponible avec les modules et droits actuels." />
      } @else {
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          @for (i of svc.integrations(); track i.key) {
            <button type="button" class="group flex flex-col items-center gap-2 rounded-xl border border-line bg-surface-2 px-2 py-3.5 text-center transition hover:border-brand hover:bg-surface" (click)="selectedKey.set(i.key)">
              <nx-icon [name]="i.icon" [size]="26" class="text-brand" />
              <span class="line-clamp-2 min-h-8 text-xs font-medium leading-4 text-ink">{{ i.name }}</span>
              <nx-icon [name]="i.status === 'operational' ? 'circle-check' : 'triangle-alert'" [size]="16" [class]="i.status === 'operational' ? 'text-success' : 'text-warning'" />
            </button>
          }
        </div>
      }
    </section>

    <nx-modal [open]="!!selected()" (openChange)="$event || selectedKey.set(null)" [title]="selected()?.name ?? ''" subtitle="Connecteur simulé — aucun échange réel avec un système externe" [width]="480">
      @if (selected(); as s) {
        <p class="text-[13.5px] text-muted">{{ s.description }}</p>
        <dl class="mt-4 grid grid-cols-2 gap-3 text-[13px]">
          <div class="rounded-lg bg-surface-2 p-3"><dt class="text-xs text-muted">Statut</dt><dd class="mt-1"><nx-badge [tone]="tone(s)">{{ label[s.status] }}</nx-badge></dd></div>
          <div class="rounded-lg bg-surface-2 p-3"><dt class="text-xs text-muted">Latence</dt><dd class="mono mt-1 font-semibold text-ink">{{ s.latencyMs }} ms</dd></div>
          <div class="rounded-lg bg-surface-2 p-3"><dt class="text-xs text-muted">Disponibilité (30 j)</dt><dd class="mono mt-1 font-semibold text-ink">{{ s.availability }} %</dd></div>
          <div class="rounded-lg bg-surface-2 p-3"><dt class="text-xs text-muted">Dernière synchronisation</dt><dd class="mt-1 font-semibold text-ink">{{ s.lastSyncAt | date: 'dd MMM, HH:mm' }}</dd></div>
        </dl>
      }
      <div footer>
        <button type="button" class="btn btn-secondary" (click)="selectedKey.set(null)">Fermer</button>
        @if (canTest()) { <button type="button" class="btn btn-primary" (click)="test()"><nx-icon name="refresh-cw" [size]="16" />Tester la connexion</button> }
      </div>
    </nx-modal>
  `,
})
export class DashIntegrations {
  protected readonly svc = inject(DashboardService);
  private readonly toast = inject(ToastService);
  private readonly audit = inject(AuditService);
  protected readonly label = STATUS_LABEL_INTEGRATION;
  protected readonly selectedKey = signal<string | null>(null);
  protected readonly selected = computed(() => this.svc.integrations().find((i) => i.key === this.selectedKey()) ?? null);
  protected readonly canTest = computed(() => this.svc.canOps());
  protected tone(i: IntegrationState): Tone { return STATUS_TONE[i.status]; }

  protected test(): void {
    const s = this.selected();
    if (!s) return;
    this.svc.testIntegration(s.key);
    this.audit.log({ action: 'Test de connexion (simulé)', resourceType: 'intégration', resourceId: s.key, resourceLabel: s.name, context: 'Aucun appel réseau — simulation' });
    this.toast.success('Connexion vérifiée', `${s.name} : test simulé réussi.`);
  }
}

/** Santé des connecteurs : disponibilité, latence et dernier échange. */
@Component({
  selector: 'nx-dash-health',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card card-pad h-full">
      <header class="mb-3 flex items-center justify-between gap-2">
        <div class="flex items-center gap-2"><nx-icon name="heart-pulse" [size]="18" class="text-brand" /><h2 class="card-title">Integration Health</h2><nx-badge tone="neutral" [plain]="true">simulé</nx-badge></div>
        @if (svc.canOps() && svc.integrations().length) { <button type="button" class="btn btn-ghost btn-sm" (click)="testAll()"><nx-icon name="refresh-cw" [size]="14" />Tout tester</button> }
      </header>
      @if (svc.integrations().length === 0) {
        <nx-empty icon="heart-pulse" title="Aucun connecteur à surveiller" />
      } @else {
        <ul class="space-y-3">
          @for (i of svc.integrations(); track i.key) {
            <li>
              <div class="mb-1 flex items-center justify-between gap-2 text-[12.5px]">
                <span class="inline-flex min-w-0 items-center gap-1.5 font-medium text-ink"><nx-icon [name]="i.status === 'operational' ? 'circle-check' : 'triangle-alert'" [size]="14" [class]="i.status === 'operational' ? 'text-success' : 'text-warning'" /><span class="truncate">{{ i.name }}</span></span>
                <span class="mono shrink-0 text-xs text-muted">{{ i.latencyMs }} ms · {{ i.availability }} %</span>
              </div>
              <nx-progress [value]="i.availability" [color]="i.status === 'operational' ? 'var(--success)' : 'var(--warning)'" />
            </li>
          }
        </ul>
      }
    </section>
  `,
})
export class DashHealth {
  protected readonly svc = inject(DashboardService);
  private readonly toast = inject(ToastService);
  private readonly audit = inject(AuditService);

  protected testAll(): void {
    const list = this.svc.integrations();
    list.forEach((i) => this.svc.testIntegration(i.key));
    this.audit.log({ action: 'Test global des intégrations (simulé)', resourceType: 'intégration', resourceId: 'all', resourceLabel: `${list.length} connecteurs`, context: 'Aucun appel réseau — simulation' });
    this.toast.success('Intégrations vérifiées', `${list.length} connecteurs testés (simulation).`);
  }
}
