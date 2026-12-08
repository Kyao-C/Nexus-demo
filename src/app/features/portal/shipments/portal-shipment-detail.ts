import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { DOCUMENT_KIND_LABEL, MODE_LABEL, OPERATION_TYPE_LABEL, TimelineKind } from '../../../core/models/operations.model';
import { PageMetaService } from '../../../core/services/nav.service';
import { NX_UI } from '../../../shared/ui';
import { PortalService } from '../portal.service';
import { LiveTracking } from '../ui/live-tracking';
import { TrackingSteps } from '../ui/tracking-steps';

const KIND_ICON: Record<TimelineKind, string> = {
  created: 'file-check', shipped: 'ship', arrived: 'anchor', customs: 'landmark', unloading: 'boxes', delivery: 'package-check',
  status: 'refresh-cw', note: 'message-square', incident: 'triangle-alert', document: 'file-text',
};

@Component({
  selector: 'nx-portal-shipment-detail',
  imports: [RouterLink, DatePipe, LiveTracking, TrackingSteps, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      @if (portal.loading()) {
        <nx-skeleton variant="block" [height]="520" />
      } @else if (shipment(); as s) {
        <a routerLink="/portal/shipments" class="mb-3 inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted hover:text-ink"><nx-icon name="arrow-left" [size]="15" />Mes dossiers</a>
        <nx-page-header [title]="s.reference" [subtitle]="s.origin.city + ' → ' + s.destination.city + ' · ' + s.goods">
          <nx-status kind="shipment" [value]="s.status" />
          <button type="button" class="btn btn-secondary" (click)="portal.openContact(s.id)"><nx-icon name="message-circle" [size]="16" />Contacter mon gestionnaire</button>
          <a routerLink="/portal/claims" [queryParams]="{ new: 1, shipmentId: s.id }" class="btn btn-secondary"><nx-icon name="triangle-alert" [size]="16" />Signaler un problème</a>
        </nx-page-header>

        <nx-live-tracking [shipment]="s" />

        <section class="card card-pad mt-6" aria-label="Avancement du dossier"><nx-tracking-steps [status]="s.status" /></section>

        <div class="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
          <article class="card card-pad">
            <h2 class="card-title mb-4">Historique du suivi</h2>
            <ol class="relative space-y-5 border-l-2 border-line pl-6">
              @for (e of events(); track e.id; let first = $first) {
                <li class="relative">
                  <span class="absolute top-0 -left-[37px] grid size-7 place-items-center rounded-full border-2 border-surface" [class]="first ? 'bg-brand text-white ring-4 ring-brand/15' : 'bg-surface-2 text-muted'"><nx-icon [name]="kindIcon[e.kind]" [size]="13" /></span>
                  <p class="text-[11.5px] text-faint">{{ e.at | date: 'dd MMMM y, HH:mm' }}</p>
                  <h3 class="text-[14px] font-semibold text-ink">{{ e.title }}</h3>
                  @if (e.description) { <p class="text-[13px] text-muted">{{ e.description }}</p> }
                  @if (e.location) { <p class="mt-0.5 inline-flex items-center gap-1 text-xs text-muted"><nx-icon name="map-pin" [size]="12" />{{ e.location }}</p> }
                </li>
              } @empty { <li><nx-empty icon="history" title="Aucun événement publié" text="Les étapes de votre expédition apparaîtront ici." /></li> }
            </ol>
          </article>

          <aside class="space-y-6">
            <article class="card card-pad">
              <h2 class="card-title mb-3">Détails de l'expédition</h2>
              <dl class="grid grid-cols-2 gap-x-4 gap-y-3 text-[13px]">
                @for (d of details(); track d.label) { <div><dt class="text-xs text-muted">{{ d.label }}</dt><dd class="font-semibold text-ink">{{ d.value }}</dd></div> }
              </dl>
            </article>

            <article class="card">
              <header class="flex items-center justify-between border-b border-line px-5 py-3.5"><h2 class="card-title">Documents</h2><span class="badge">{{ documents().length }}</span></header>
              <ul class="divide-y divide-line">
                @for (d of documents(); track d.id) {
                  <li class="flex items-center gap-3 px-5 py-3">
                    <nx-tone-icon icon="file-text" tone="info" [size]="36" />
                    <span class="min-w-0 flex-1"><b class="block truncate text-[13px] text-ink">{{ d.name }}</b><span class="text-xs text-muted">{{ kindLabel[d.kind] }}</span></span>
                    <button type="button" class="btn btn-ghost btn-icon btn-sm" [attr.aria-label]="'Télécharger ' + d.name" (click)="download(d.id)"><nx-icon name="download" [size]="16" /></button>
                  </li>
                } @empty { <li><nx-empty icon="file-text" title="Aucun document partagé" /></li> }
              </ul>
            </article>

            <article class="card">
              <header class="flex items-center justify-between border-b border-line px-5 py-3.5"><h2 class="card-title">Factures</h2><a routerLink="/portal/invoices" class="text-xs font-semibold text-brand">Tout voir</a></header>
              <ul class="divide-y divide-line">
                @for (i of invoices(); track i.id) {
                  <li class="flex items-center gap-3 px-5 py-3">
                    <span class="min-w-0 flex-1"><b class="mono block text-[13px] text-ink">{{ i.number }}</b><span class="text-xs text-muted">{{ i.amountXof | xof }}</span></span>
                    <nx-status kind="invoice" [value]="portal.invoiceStatus(i)" />
                    <button type="button" class="btn btn-ghost btn-icon btn-sm" [attr.aria-label]="'Télécharger la facture ' + i.number" (click)="portal.downloadInvoice(i)"><nx-icon name="download" [size]="16" /></button>
                  </li>
                } @empty { <li><nx-empty icon="receipt" title="Aucune facture émise" /></li> }
              </ul>
            </article>

            @if (claims().length) {
              <article class="card">
                <header class="border-b border-line px-5 py-3.5"><h2 class="card-title">Réclamations liées</h2></header>
                <ul class="divide-y divide-line">
                  @for (c of claims(); track c.id) {
                    <li class="flex items-center gap-3 px-5 py-3"><span class="min-w-0 flex-1"><b class="block truncate text-[13px] text-ink">{{ c.subject }}</b><span class="mono text-xs text-muted">{{ c.reference }}</span></span><nx-status kind="claim" [value]="c.status" /></li>
                  }
                </ul>
              </article>
            }
          </aside>
        </div>
      } @else {
        <div class="card mx-auto mt-10 max-w-xl">
          <nx-empty icon="package-search" title="Dossier introuvable" text="Ce dossier n'existe pas ou n'est pas rattaché à votre compte.">
            <a routerLink="/portal/shipments" class="btn btn-primary btn-sm">Retour à mes dossiers</a>
          </nx-empty>
        </div>
      }
    </div>
  `,
})
export class PortalShipmentDetail {
  protected readonly portal = inject(PortalService);
  private readonly pageMeta = inject(PageMetaService);
  private readonly id = toSignal(inject(ActivatedRoute).paramMap.pipe(map((p) => p.get('id'))), { initialValue: null });

  protected readonly kindIcon = KIND_ICON;
  protected readonly kindLabel = DOCUMENT_KIND_LABEL;

  /** Retourne undefined si le dossier n'appartient pas au client connecté (« introuvable »). */
  protected readonly shipment = computed(() => this.portal.shipment(this.id()));
  protected readonly events = computed(() => { const s = this.shipment(); return s ? this.portal.events(s.id) : []; });
  protected readonly documents = computed(() => { const s = this.shipment(); return s ? this.portal.documentsFor(s.id) : []; });
  protected readonly invoices = computed(() => { const s = this.shipment(); return s ? this.portal.invoicesFor(s.id) : []; });
  protected readonly claims = computed(() => this.portal.claims().filter((c) => c.shipmentId === this.id()));
  protected readonly details = computed(() => {
    const s = this.shipment();
    if (!s) return [];
    return [
      { label: 'Type', value: OPERATION_TYPE_LABEL[s.type] }, { label: 'Mode', value: MODE_LABEL[s.mode] },
      { label: 'Marchandise', value: s.goods }, { label: 'Colis', value: `${s.packages} · ${s.volumeM3} m³` },
      { label: 'Transporteur', value: s.carrier }, { label: 'Réf. transport', value: s.transportRef },
      ...(s.containerNo ? [{ label: 'Conteneur', value: s.containerNo }] : []), { label: 'Incoterm', value: s.incoterm },
    ];
  });

  constructor() {
    effect(() => { const s = this.shipment(); untracked(() => this.pageMeta.set(s?.reference ?? 'Introuvable')); });
    inject(DestroyRef).onDestroy(() => this.pageMeta.set(null));
  }

  protected download(docId: string): void {
    const d = this.documents().find((x) => x.id === docId);
    if (d) this.portal.downloadDocument(d);
  }
}
