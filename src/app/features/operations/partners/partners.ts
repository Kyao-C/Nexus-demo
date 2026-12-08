import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Partner, PartnerCategory } from '../../../core/models/operations.model';
import { AuthService } from '../../../core/services/auth.service';
import { OperationsService } from '../../../core/services/operations.service';
import { ToastService } from '../../../core/services/ui.service';
import { Column, NX_UI } from '../../../shared/ui';
import { downloadCsv } from '../common/ops-utils';
import { PartnerDrawer, stars } from './partner-drawer';
import { PARTNER_CATEGORIES, PartnerForm } from './partner-form';

interface PartnerRow { id: string; partner: Partner; shipments: number }

@Component({
  selector: 'nx-partners-page',
  imports: [...NX_UI, PartnerDrawer, PartnerForm],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header title="Partenaires" subtitle="Transporteurs, compagnies, douane, assureurs et prestataires du réseau.">
        <button type="button" class="btn btn-secondary" (click)="exportCsv()"><nx-icon name="download" [size]="16" />Exporter</button>
        @if (canWrite()) { <button type="button" class="btn btn-primary" (click)="create()"><nx-icon name="plus" [size]="16" />Nouveau partenaire</button> }
      </nx-page-header>

      <div class="mb-4 flex flex-wrap gap-1.5">
        @for (c of chips(); track c.key) { <button type="button" class="chip" [class.active]="category() === c.key" (click)="category.set(c.key)">{{ c.label }} <span class="text-faint">{{ c.count }}</span></button> }
      </div>

      <nx-table [columns]="columns" [rows]="rows()" [loading]="ops.loading()" [clickable]="true" searchPlaceholder="Rechercher un partenaire, un contact, un pays…" emptyIcon="handshake" emptyTitle="Aucun partenaire" emptyText="Aucun partenaire dans cette catégorie." (rowClick)="open($event)">
        <ng-template nxCell="name" let-row>
          <div class="flex items-center gap-3">
            <nx-tone-icon icon="handshake" tone="cyan" [size]="34" />
            <div class="min-w-0"><p class="truncate font-semibold text-ink">{{ row.partner.name }}</p><p class="truncate text-xs text-muted">{{ row.partner.country }}</p></div>
          </div>
        </ng-template>
        <ng-template nxCell="category" let-row><nx-badge tone="cyan" [plain]="true">{{ row.partner.category }}</nx-badge></ng-template>
        <ng-template nxCell="contact" let-row><p class="truncate text-ink">{{ row.partner.contactName }}</p><p class="truncate text-xs text-muted">{{ row.partner.email }}</p></ng-template>
        <ng-template nxCell="rating" let-row><span class="whitespace-nowrap text-warning" [title]="row.partner.rating + ' / 5'">{{ stars(row.partner.rating) }}</span> <span class="mono text-xs text-muted">{{ row.partner.rating }}</span></ng-template>
        <ng-template nxCell="status" let-row><nx-badge [tone]="row.partner.status === 'active' ? 'success' : 'neutral'">{{ row.partner.status === 'active' ? 'Actif' : 'Inactif' }}</nx-badge></ng-template>
        <div empty>@if (canWrite()) { <button type="button" class="btn btn-primary btn-sm" (click)="create()"><nx-icon name="plus" [size]="14" />Nouveau partenaire</button> }</div>
      </nx-table>
    </div>

    <nx-partner-drawer [(open)]="drawerOpen" [partner]="selected()" (edit)="edit($event)" />
    <nx-partner-form [(open)]="formOpen" [partner]="editing()" (saved)="selectedId.set($event.id)" />
  `,
})
export class PartnersPage {
  protected readonly ops = inject(OperationsService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  protected readonly stars = stars;
  protected readonly category = signal<'all' | PartnerCategory>('all');
  protected readonly drawerOpen = signal(false);
  protected readonly formOpen = signal(false);
  protected readonly selectedId = signal<string | null>(null);
  protected readonly editing = signal<Partner | null>(null);
  protected readonly canWrite = computed(() => this.auth.can('operations:write'));

  protected readonly columns: Column<PartnerRow>[] = [
    { key: 'name', label: 'Partenaire', sortable: true, value: (r) => r.partner.name },
    { key: 'category', label: 'Catégorie', sortable: true, value: (r) => r.partner.category, hideBelow: 'sm' },
    { key: 'contact', label: 'Contact', value: (r) => r.partner.contactName + ' ' + r.partner.email, hideBelow: 'md' },
    { key: 'rating', label: 'Note', sortable: true, value: (r) => r.partner.rating },
    { key: 'shipments', label: 'Dossiers', sortable: true, align: 'center', value: (r) => r.shipments, hideBelow: 'lg' },
    { key: 'status', label: 'Statut', value: (r) => r.partner.status },
  ];

  private readonly all = computed<PartnerRow[]>(() => {
    const counts = new Map<string, number>();
    for (const s of this.ops.shipments()) counts.set(s.carrier, (counts.get(s.carrier) ?? 0) + 1);
    return this.ops.partners().map((partner) => ({ id: partner.id, partner, shipments: counts.get(partner.name) ?? 0 }));
  });
  protected readonly rows = computed(() => this.all().filter((r) => this.category() === 'all' || r.partner.category === this.category()));
  protected readonly chips = computed(() => {
    const all = this.all();
    const present = PARTNER_CATEGORIES.filter((c) => all.some((r) => r.partner.category === c));
    return [
      { key: 'all' as 'all' | PartnerCategory, label: 'Tous', count: all.length },
      ...present.map((c) => ({ key: c as 'all' | PartnerCategory, label: c.charAt(0).toUpperCase() + c.slice(1), count: all.filter((r) => r.partner.category === c).length })),
    ];
  });
  protected readonly selected = computed(() => this.ops.partnerById(this.selectedId() ?? '') ?? null);

  protected open(row: PartnerRow): void { this.selectedId.set(row.id); this.drawerOpen.set(true); }
  protected create(): void { this.editing.set(null); this.formOpen.set(true); }
  protected edit(p: Partner): void { this.drawerOpen.set(false); this.editing.set(p); this.formOpen.set(true); }

  protected exportCsv(): void {
    const rows = this.rows().map((r) => [r.partner.name, r.partner.category, r.partner.contactName, r.partner.email, r.partner.country, r.partner.rating, r.shipments, r.partner.status]);
    downloadCsv('partenaires.csv', ['Partenaire', 'Catégorie', 'Contact', 'E-mail', 'Pays', 'Note', 'Dossiers', 'Statut'], rows);
    this.toast.success('Export généré', `${rows.length} partenaire(s) exporté(s) au format CSV.`);
  }
}
