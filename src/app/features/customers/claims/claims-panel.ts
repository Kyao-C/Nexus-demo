import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Claim } from '../../../core/models/operations.model';
import { OperationsService } from '../../../core/services/operations.service';
import { ConfirmService, ToastService } from '../../../core/services/ui.service';
import { Column, NX_UI } from '../../../shared/ui';
import { CustomerService } from '../customers.service';

type ClaimFilter = 'all' | 'open' | 'in_review' | 'done';

@Component({
  selector: 'nx-claims-panel',
  imports: [DatePipe, RouterLink, ReactiveFormsModule, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <nx-stat label="Réclamations ouvertes" [value]="count('open')" icon="triangle-alert" [tone]="count('open') ? 'danger' : 'success'" hint="À prendre en charge" />
      <nx-stat label="En analyse" [value]="count('in_review')" icon="search" tone="warning" hint="Traitement en cours" />
      <nx-stat label="Résolues" [value]="count('done')" icon="circle-check" tone="success" hint="Résolues ou clôturées" />
      <nx-stat label="Délai moyen" [value]="avgAge()" unit="j" icon="timer" tone="cyan" hint="Ancienneté des réclamations ouvertes" />
    </div>

    <nx-table [columns]="columns" [rows]="rows()" [loading]="customers.loading()" [clickable]="true" (rowClick)="selectedId.set($event.id)"
      searchPlaceholder="Rechercher une réclamation, un client…" emptyIcon="headset" emptyTitle="Aucune réclamation" emptyText="Aucune réclamation ne correspond à ce filtre.">
      <div toolbar class="flex flex-wrap gap-1.5">
        @for (f of filters; track f.key) { <button type="button" class="chip" [class.active]="filter() === f.key" (click)="filter.set(f.key)">{{ f.label }}</button> }
      </div>
      <ng-template nxCell="reference" let-row><b class="mono text-[13px] text-ink">{{ $any(row).reference }}</b></ng-template>
      <ng-template nxCell="subject" let-row><span class="block max-w-[320px] truncate text-ink">{{ $any(row).subject }}</span></ng-template>
      <ng-template nxCell="priority" let-row><nx-status kind="priority" [value]="$any(row).priority" /></ng-template>
      <ng-template nxCell="status" let-row><nx-status kind="claim" [value]="$any(row).status" /></ng-template>
      <ng-template nxCell="age" let-row><span class="text-muted">{{ age($any(row)) }} j</span></ng-template>
    </nx-table>

    <nx-drawer [open]="!!selected()" (openChange)="!$event && selectedId.set(null)" [title]="selected()?.reference ?? ''" [subtitle]="selected() ? ops.clientName(selected()!.clientId) : ''" [width]="520">
      @if (selected(); as c) {
        <div class="space-y-5">
          <div class="flex flex-wrap items-center gap-2"><nx-status kind="claim" [value]="c.status" /><nx-status kind="priority" [value]="c.priority" /><span class="text-xs text-muted">Ouverte le {{ c.createdAt | date: 'dd MMM y' }}</span></div>
          <div>
            <h3 class="text-[15px] font-semibold text-ink">{{ c.subject }}</h3>
            <p class="mt-1.5 text-[13.5px] leading-relaxed text-muted">{{ c.description }}</p>
          </div>
          @if (c.shipmentId) {
            <a [routerLink]="['/app/operations/shipments', c.shipmentId]" class="flex items-center gap-3 rounded-xl border border-line p-3 hover:bg-surface-2">
              <nx-tone-icon icon="package" tone="info" [size]="36" /><span class="min-w-0 flex-1"><span class="block text-xs text-muted">Dossier lié</span><b class="mono text-[13px] text-ink">{{ ops.shipmentById(c.shipmentId)?.reference }}</b></span><nx-icon name="arrow-right" [size]="16" class="text-faint" />
            </a>
          }
          @if (canWrite() && c.status !== 'resolved' && c.status !== 'rejected') {
            <div>
              <label class="label" for="claim-response">Réponse au client</label>
              <textarea id="claim-response" class="textarea" rows="5" [formControl]="response" placeholder="Décrivez l'analyse et les actions menées. Le client sera notifié dans son portail."></textarea>
              @if (response.touched && response.invalid) { <p class="error">Une réponse d'au moins 10 caractères est requise pour résoudre ou rejeter.</p> }
            </div>
          } @else if (c.response) { <div class="rounded-xl bg-surface-2 p-3.5 text-[13px] text-muted"><b class="mb-1 block text-xs text-ink">Réponse apportée @if (c.resolvedAt) { · {{ c.resolvedAt | date: 'dd MMM y' }} }</b>{{ c.response }}</div> }
        </div>
      }
      <div footer>
        @if (selected(); as c) {
          @if (canWrite() && c.status !== 'resolved' && c.status !== 'rejected') {
            @if (c.status === 'open') { <button type="button" class="btn btn-secondary" (click)="review(c)"><nx-icon name="search" [size]="15" />Prendre en charge</button> }
            <button type="button" class="btn btn-danger" (click)="close(c, 'rejected')">Rejeter</button>
            <button type="button" class="btn btn-primary" (click)="close(c, 'resolved')"><nx-icon name="check" [size]="15" />Marquer comme résolue</button>
          } @else { <button type="button" class="btn btn-secondary" (click)="selectedId.set(null)">Fermer</button> }
        }
      </div>
    </nx-drawer>
  `,
})
export class ClaimsPanel {
  protected readonly customers = inject(CustomerService);
  protected readonly ops = inject(OperationsService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  readonly canWrite = input(false);

  protected readonly filters: { key: ClaimFilter; label: string }[] = [
    { key: 'all', label: 'Toutes' }, { key: 'open', label: 'Ouvertes' }, { key: 'in_review', label: 'En analyse' }, { key: 'done', label: 'Clôturées' },
  ];
  protected readonly filter = signal<ClaimFilter>('all');
  protected readonly selectedId = signal<string | null>(null);
  protected readonly response = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(10)] });

  protected readonly selected = computed(() => this.customers.claimStore.byId(this.selectedId()));
  protected readonly rows = computed(() => this.customers.claims().filter((c) => this.matches(c, this.filter())));
  protected readonly avgAge = computed(() => {
    const open = this.customers.claims().filter((c) => c.status === 'open' || c.status === 'in_review');
    return open.length ? Math.round(open.reduce((n, c) => n + this.customers.ageDays(c.createdAt), 0) / open.length) : 0;
  });

  protected readonly columns: Column<Claim>[] = [
    { key: 'reference', label: 'Référence', value: (c) => c.reference, sortable: true },
    { key: 'client', label: 'Client', value: (c) => this.ops.clientName(c.clientId), sortable: true, hideBelow: 'md' },
    { key: 'subject', label: 'Objet', value: (c) => c.subject },
    { key: 'priority', label: 'Priorité', value: (c) => ['low', 'normal', 'high', 'urgent'].indexOf(c.priority), sortable: true },
    { key: 'status', label: 'Statut', value: (c) => c.status, sortable: true },
    { key: 'age', label: 'Ancienneté', value: (c) => this.customers.ageDays(c.createdAt), sortable: true, hideBelow: 'lg' },
  ];

  constructor() {
    effect(() => { this.selectedId(); untracked(() => this.response.reset('')); });
  }

  protected age(c: Claim): number { return this.customers.ageDays(c.createdAt); }
  protected count(f: ClaimFilter): number { return this.customers.claims().filter((c) => this.matches(c, f)).length; }

  private matches(c: Claim, f: ClaimFilter): boolean {
    switch (f) {
      case 'open': return c.status === 'open';
      case 'in_review': return c.status === 'in_review';
      case 'done': return c.status === 'resolved' || c.status === 'rejected';
      default: return true;
    }
  }

  protected review(c: Claim): void {
    this.customers.respondClaim(c.id, 'in_review', this.response.value);
    this.toast.info('Réclamation prise en charge', `${c.reference} — le client est informé.`);
  }

  protected async close(c: Claim, status: 'resolved' | 'rejected'): Promise<void> {
    if (this.response.invalid) { this.response.markAsTouched(); return; }
    const resolve = status === 'resolved';
    const ok = await this.confirm.ask({
      title: resolve ? `Résoudre la réclamation ${c.reference} ?` : `Rejeter la réclamation ${c.reference} ?`,
      message: 'Votre réponse sera transmise au client dans son portail et l’action sera tracée dans le journal d’audit.',
      confirmLabel: resolve ? 'Résoudre' : 'Rejeter',
      tone: resolve ? 'primary' : 'danger',
    });
    if (!ok) return;
    this.customers.respondClaim(c.id, status, this.response.value);
    this.toast.success(resolve ? 'Réclamation résolue' : 'Réclamation rejetée', c.reference);
  }
}
