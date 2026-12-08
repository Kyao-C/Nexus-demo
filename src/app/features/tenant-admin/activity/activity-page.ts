import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { AuditEvent } from '../../../core/models/compliance.model';
import { AuditService } from '../../../core/services/audit-notification-identity.service';
import { ToastService } from '../../../core/services/ui.service';
import { Column, NX_UI } from '../../../shared/ui';

const RESULT_LABEL: Record<AuditEvent['result'], string> = { success: 'Succès', denied: 'Refusé', failure: 'Échec' };

/** Historique des actions du tenant (journal d'audit), filtrable. */
@Component({
  selector: 'nx-activity-page',
  imports: [...NX_UI, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header title="Historique des actions" subtitle="Journal d’audit de l’entreprise, alimenté par les actions réalisées dans l’application." eyebrow="Administration">
        <button type="button" class="btn btn-secondary" (click)="exportLog()"><nx-icon name="download" [size]="16" />Exporter (simulation)</button>
      </nx-page-header>

      <nx-table [columns]="columns" [rows]="filtered()" [loading]="audit.loading()" [clickable]="true" [searchText]="searchText" searchPlaceholder="Rechercher une action, un utilisateur, une ressource…"
        emptyIcon="history" emptyTitle="Aucun événement" emptyText="Aucune action ne correspond à vos filtres." (rowClick)="selected.set($event); drawer.set(true)">
        <div toolbar class="flex flex-wrap items-center gap-2">
          <select class="select select-sm !w-auto" aria-label="Filtrer par résultat" [value]="result()" (change)="result.set($any($event.target).value)">
            <option value="">Tous les résultats</option><option value="success">Succès</option><option value="denied">Refusés</option><option value="failure">Échecs</option>
          </select>
          <select class="select select-sm !w-auto" aria-label="Filtrer par ressource" [value]="resource()" (change)="resource.set($any($event.target).value)">
            <option value="">Toutes les ressources</option>
            @for (r of resources(); track r) { <option [value]="r">{{ r }}</option> }
          </select>
          <select class="select select-sm !w-auto" aria-label="Filtrer par utilisateur" [value]="user()" (change)="user.set($any($event.target).value)">
            <option value="">Tous les utilisateurs</option>
            @for (u of users(); track u) { <option [value]="u">{{ u }}</option> }
          </select>
          <select class="select select-sm !w-auto" aria-label="Filtrer par période" [value]="period()" (change)="period.set($any($event.target).value)">
            <option value="0">Toute la période</option><option value="1">Dernières 24 h</option><option value="7">7 derniers jours</option><option value="30">30 derniers jours</option>
          </select>
          @if (hasFilters()) { <button type="button" class="btn btn-ghost btn-sm" (click)="clear()"><nx-icon name="x" [size]="14" />Réinitialiser</button> }
        </div>
        <ng-template nxCell="at" let-e><span class="whitespace-nowrap text-[13px] text-ink">{{ e.at | date: 'dd MMM y, HH:mm' }}</span></ng-template>
        <ng-template nxCell="user" let-e><p class="text-[13px] font-medium text-ink">{{ e.userName }}</p><p class="text-xs text-muted">{{ e.roleLabel }}</p></ng-template>
        <ng-template nxCell="action" let-e><span class="text-[13px] text-ink">{{ e.action }}</span></ng-template>
        <ng-template nxCell="resource" let-e><p class="text-[13px] text-ink">{{ e.resourceLabel }}</p><p class="mono text-[11px] text-faint">{{ e.resourceType }}</p></ng-template>
        <ng-template nxCell="result" let-e><nx-badge [tone]="tone(e)">{{ label(e) }}</nx-badge></ng-template>
      </nx-table>
    </div>

    <nx-drawer [(open)]="drawer" title="Détail de l’événement" [subtitle]="selected()?.action">
      @if (selected(); as e) {
        <dl class="grid grid-cols-[120px_1fr] gap-x-4 gap-y-3 text-[13px]">
          <dt class="text-muted">Date</dt><dd class="text-ink">{{ e.at | date: 'dd MMMM y, HH:mm:ss' }}</dd>
          <dt class="text-muted">Utilisateur</dt><dd class="text-ink">{{ e.userName }} — {{ e.roleLabel }}</dd>
          <dt class="text-muted">Action</dt><dd class="font-semibold text-ink">{{ e.action }}</dd>
          <dt class="text-muted">Ressource</dt><dd class="text-ink">{{ e.resourceLabel }} <span class="mono text-xs text-faint">({{ e.resourceType }} · {{ e.resourceId }})</span></dd>
          <dt class="text-muted">Résultat</dt><dd><nx-badge [tone]="tone(e)">{{ label(e) }}</nx-badge></dd>
          <dt class="text-muted">Contexte</dt><dd class="text-ink">{{ e.context || '—' }}</dd>
          <dt class="text-muted">Adresse IP</dt><dd class="mono text-ink">{{ e.ip }}</dd>
        </dl>
      }
    </nx-drawer>
  `,
})
export class ActivityPage {
  protected readonly audit = inject(AuditService);
  private readonly toast = inject(ToastService);

  protected readonly result = signal('');
  protected readonly resource = signal('');
  protected readonly user = signal('');
  protected readonly period = signal('0');
  protected readonly selected = signal<AuditEvent | null>(null);
  protected readonly drawer = signal(false);

  protected readonly resources = computed(() => [...new Set(this.audit.events().map((e) => e.resourceType))].sort());
  protected readonly users = computed(() => [...new Set(this.audit.events().map((e) => e.userName))].sort((a, b) => a.localeCompare(b, 'fr')));
  protected readonly hasFilters = computed(() => !!(this.result() || this.resource() || this.user() || this.period() !== '0'));

  protected readonly filtered = computed(() => {
    const days = Number(this.period());
    const since = days ? Date.now() - days * 86_400_000 : 0;
    return this.audit.events().filter((e) =>
      (!this.result() || e.result === this.result()) && (!this.resource() || e.resourceType === this.resource()) &&
      (!this.user() || e.userName === this.user()) && (!since || Date.parse(e.at) >= since));
  });

  protected readonly searchText = (e: AuditEvent): string => `${e.context} ${e.resourceId}`;

  protected readonly columns: Column<AuditEvent>[] = [
    { key: 'at', label: 'Date', sortable: true, value: (e) => e.at, width: '170px' },
    { key: 'user', label: 'Utilisateur', sortable: true, hideBelow: 'md', value: (e) => `${e.userName} ${e.roleLabel}` },
    { key: 'action', label: 'Action', sortable: true, value: (e) => e.action },
    { key: 'resource', label: 'Ressource', hideBelow: 'lg', value: (e) => `${e.resourceLabel} ${e.resourceType}` },
    { key: 'result', label: 'Résultat', sortable: true, value: (e) => RESULT_LABEL[e.result] },
  ];

  protected label(e: AuditEvent): string { return RESULT_LABEL[e.result]; }
  protected tone(e: AuditEvent): 'success' | 'warning' | 'danger' { return e.result === 'success' ? 'success' : e.result === 'denied' ? 'warning' : 'danger'; }

  protected clear(): void { this.result.set(''); this.resource.set(''); this.user.set(''); this.period.set('0'); }

  protected exportLog(): void {
    this.toast.info('Export simulé', `${this.filtered().length} événement(s) seraient exportés au format CSV.`);
  }
}
