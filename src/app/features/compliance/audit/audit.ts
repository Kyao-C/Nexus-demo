import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { AuditEvent, AuditResult } from '../../../core/models/compliance.model';
import { AuditService } from '../../../core/services/audit-notification-identity.service';
import { ToastService } from '../../../core/services/ui.service';
import { Column, NX_UI } from '../../../shared/ui';
import { downloadCsv } from '../shared/compliance-helpers';
import { ChipOption, FilterChips } from '../shared/filter-chips';
import { AuditDrawer, RESULT_META } from './audit-drawer';

/** Début de la session navigateur : sert à repérer les événements générés par les interactions de la démo. */
const SESSION_START = new Date(performance.timeOrigin).toISOString();

@Component({
  selector: 'cp-audit',
  imports: [...NX_UI, DatePipe, FilterChips, AuditDrawer],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header eyebrow="Nexus Compliance · audit:read" title="Journal d’audit" subtitle="Traçabilité complète des actions : qui a fait quoi, sur quelle ressource, quand et avec quel résultat.">
        <button type="button" class="btn btn-secondary" [disabled]="!filtered().length" (click)="exportCsv()"><nx-icon name="download" [size]="16" />Exporter en CSV ({{ filtered().length }})</button>
      </nx-page-header>

      <section class="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <nx-stat label="Événements enregistrés" [value]="events().length" icon="history" tone="info" hint="Sur l’ensemble de la période" />
        <nx-stat label="Générés dans cette session" [value]="sessionCount()" icon="activity" tone="cyan" hint="Produits par vos interactions" />
        <nx-stat label="Accès refusés" [value]="counts().denied" icon="lock" [tone]="counts().denied ? 'warning' : 'success'" hint="Tentatives hors périmètre" />
        <nx-stat label="Échecs" [value]="counts().failure" icon="circle-x" [tone]="counts().failure ? 'danger' : 'success'" hint="Opérations en erreur" />
      </section>

      <nx-table [columns]="columns" [rows]="filtered()" [loading]="audit.loading()" [pageSize]="20" [searchable]="false" [clickable]="true" emptyIcon="history" emptyTitle="Aucun événement" emptyText="Aucun événement ne correspond à vos filtres." (rowClick)="open($event)">
        <div toolbar class="flex w-full flex-col gap-3">
          <div class="flex flex-wrap items-center gap-2">
            <label class="relative min-w-52 flex-1 sm:max-w-sm">
              <nx-icon name="search" [size]="16" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-faint" />
              <input class="input input-sm !pl-9" type="search" placeholder="Rechercher utilisateur, action, ressource, contexte, IP…" [value]="query()" (input)="query.set($any($event.target).value)" />
            </label>
            <select class="select select-sm !w-auto" aria-label="Utilisateur" [value]="user()" (change)="user.set($any($event.target).value)">
              <option value="">Tous les utilisateurs</option>@for (u of users(); track u) { <option [value]="u" [selected]="u === user()">{{ u }}</option> }
            </select>
            <select class="select select-sm !w-auto" aria-label="Type de ressource" [value]="resource()" (change)="resource.set($any($event.target).value)">
              <option value="">Toutes les ressources</option>@for (r of resources(); track r) { <option [value]="r" [selected]="r === resource()">{{ r }}</option> }
            </select>
            <input type="date" class="input input-sm !w-auto" aria-label="Du" [value]="from()" (change)="from.set($any($event.target).value)" />
            <input type="date" class="input input-sm !w-auto" aria-label="Au" [value]="to()" (change)="to.set($any($event.target).value)" />
            @if (hasFilters()) { <button type="button" class="btn btn-ghost btn-sm" (click)="reset()"><nx-icon name="rotate-ccw" [size]="14" />Réinitialiser</button> }
          </div>
          <div class="flex flex-wrap items-center gap-3">
            <cp-filter-chips [options]="resultOptions()" [(value)]="result" label="Résultat" />
            <button type="button" class="chip" [class.active]="sessionOnly()" [attr.aria-pressed]="sessionOnly()" (click)="sessionOnly.set(!sessionOnly())"><i class="size-1.5 rounded-full bg-cyan"></i>Cette session <span class="mono text-[11px] opacity-70">{{ sessionCount() }}</span></button>
          </div>
        </div>
        <ng-template nxCell="at" let-row><span class="mono whitespace-nowrap text-xs">{{ row.at | date: 'dd MMM y HH:mm' }}</span>@if (isNew(row)) { <i class="ml-1.5 inline-block size-1.5 rounded-full bg-cyan align-middle" title="Généré dans cette session"></i> }</ng-template>
        <ng-template nxCell="user" let-row><div class="min-w-0"><p class="truncate font-medium text-ink">{{ row.userName }}</p><p class="truncate text-xs text-muted">{{ row.roleLabel }}</p></div></ng-template>
        <ng-template nxCell="action" let-row><span class="font-medium text-ink">{{ row.action }}</span></ng-template>
        <ng-template nxCell="resource" let-row><div class="min-w-0"><p class="truncate text-ink">{{ row.resourceLabel }}</p><p class="text-xs capitalize text-muted">{{ row.resourceType }}</p></div></ng-template>
        <ng-template nxCell="result" let-row><nx-badge [tone]="rm(row.result).tone">{{ rm(row.result).label }}</nx-badge></ng-template>
        <ng-template nxCell="context" let-row><span class="line-clamp-1 text-muted" [title]="row.context">{{ row.context || '—' }}</span></ng-template>
        <ng-template nxCell="ip" let-row><span class="mono text-xs text-muted">{{ row.ip }}</span></ng-template>
      </nx-table>
    </div>

    <cp-audit-drawer [(open)]="drawerOpen" [event]="selected()" [all]="events()" [sessionStart]="sessionStart" />
  `,
})
export class AuditPage {
  protected readonly audit = inject(AuditService);
  private readonly toast = inject(ToastService);

  protected readonly sessionStart = SESSION_START;
  protected readonly events = this.audit.events;

  protected readonly query = signal('');
  protected readonly result = signal('all');
  protected readonly user = signal('');
  protected readonly resource = signal('');
  protected readonly from = signal('');
  protected readonly to = signal('');
  protected readonly sessionOnly = signal(false);
  protected readonly drawerOpen = signal(false);
  protected readonly selected = signal<AuditEvent | null>(null);

  protected readonly columns: Column<AuditEvent>[] = [
    { key: 'at', label: 'Date', value: (e) => e.at, sortable: true, width: '150px' },
    { key: 'user', label: 'Utilisateur', value: (e) => `${e.userName} ${e.roleLabel}`, sortable: true },
    { key: 'action', label: 'Action', value: (e) => e.action, sortable: true },
    { key: 'resource', label: 'Ressource', value: (e) => `${e.resourceLabel} ${e.resourceType}`, hideBelow: 'md' },
    { key: 'result', label: 'Résultat', value: (e) => e.result, sortable: true },
    { key: 'context', label: 'Contexte', value: (e) => e.context, hideBelow: 'xl' },
    { key: 'ip', label: 'IP', value: (e) => e.ip, hideBelow: 'lg' },
  ];

  protected readonly sessionCount = computed(() => this.events().filter((e) => e.at >= SESSION_START).length);
  protected readonly counts = computed(() => ({ denied: this.events().filter((e) => e.result === 'denied').length, failure: this.events().filter((e) => e.result === 'failure').length }));
  protected readonly users = computed(() => [...new Set(this.events().map((e) => e.userName))].sort((a, b) => a.localeCompare(b, 'fr')));
  protected readonly resources = computed(() => [...new Set(this.events().map((e) => e.resourceType))].sort((a, b) => a.localeCompare(b, 'fr')));
  protected readonly resultOptions = computed<ChipOption[]>(() => {
    const all = this.events();
    return [{ key: 'all', label: 'Tous', count: all.length }, ...(['success', 'denied', 'failure'] as const).map((k) => ({ key: k, label: RESULT_META[k].label, count: all.filter((e) => e.result === k).length }))];
  });

  protected readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    const [from, to, user, resource, result, sessionOnly] = [this.from(), this.to(), this.user(), this.resource(), this.result(), this.sessionOnly()];
    return this.events().filter((e) =>
      (result === 'all' || e.result === result) && (!user || e.userName === user) && (!resource || e.resourceType === resource)
      && (!from || e.at.slice(0, 10) >= from) && (!to || e.at.slice(0, 10) <= to) && (!sessionOnly || e.at >= SESSION_START)
      && (!q || `${e.userName} ${e.roleLabel} ${e.action} ${e.resourceLabel} ${e.resourceType} ${e.context} ${e.ip}`.toLowerCase().includes(q)));
  });

  protected readonly hasFilters = computed(() => !!(this.query() || this.user() || this.resource() || this.from() || this.to() || this.sessionOnly() || this.result() !== 'all'));

  protected rm(r: AuditResult) { return RESULT_META[r]; }
  protected isNew(e: AuditEvent): boolean { return e.at >= SESSION_START; }

  protected open(e: AuditEvent): void {
    this.selected.set(e);
    this.drawerOpen.set(true);
  }

  protected reset(): void {
    this.query.set(''); this.user.set(''); this.resource.set(''); this.from.set(''); this.to.set(''); this.result.set('all'); this.sessionOnly.set(false);
  }

  protected exportCsv(): void {
    const rows = this.filtered();
    downloadCsv(`journal-audit-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Date', 'Utilisateur', 'Rôle', 'Action', 'Type de ressource', 'Ressource', 'Résultat', 'Contexte', 'IP'],
      rows.map((e) => [e.at, e.userName, e.roleLabel, e.action, e.resourceType, e.resourceLabel, RESULT_META[e.result].label, e.context, e.ip]));
    this.audit.log({ action: 'Export du journal d’audit', resourceType: 'audit', resourceId: 'journal', resourceLabel: 'Journal d’audit', context: `Export CSV — ${rows.length} événement(s)` });
    this.toast.success('Export CSV généré', `${rows.length} événement(s) exporté(s).`);
  }
}
