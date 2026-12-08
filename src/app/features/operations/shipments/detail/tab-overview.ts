import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ROLE_BY_KEY } from '../../../../core/data/seed-catalog';
import { MODE_LABEL, OPERATION_TYPE_LABEL, Shipment } from '../../../../core/models/operations.model';
import { IdentityService } from '../../../../core/services/audit-notification-identity.service';
import { AuthService } from '../../../../core/services/auth.service';
import { OperationsService } from '../../../../core/services/operations.service';
import { TenantContextService } from '../../../../core/services/tenant-context.service';
import { MapMarker, MapRoute, NX_UI, arcPoints } from '../../../../shared/ui';
import { MODE_ICON, routeProgress } from '../../shared/shipment-meta';
import { InfoCard, InfoRow } from './info-card';

const fmtDate = (iso: string | undefined): string => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '');
const num = (n: number, unit = ''): string => `${n.toLocaleString('fr-FR')}${unit}`;

/** Onglet « Vue d'ensemble » : cartes d'informations, équipe, incidents liés et mini-carte de l'itinéraire. */
@Component({
  selector: 'nx-tab-overview',
  imports: [...NX_UI, InfoCard, DatePipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid gap-4 xl:grid-cols-3">
      <div class="grid gap-4 sm:grid-cols-2 xl:col-span-2">
        <nx-info-card title="Informations générales" icon="folder-open" [rows]="general()" />
        <nx-info-card title="Client" icon="building2" tone="cyan" [rows]="clientRows()">
          @if (client()) { <a actions class="btn btn-ghost btn-sm" routerLink="/app/operations/clients">Clients</a> }
        </nx-info-card>
        <nx-info-card title="Transport" [icon]="modeIcon[shipment().mode]" tone="violet" [rows]="transport()" />
        <nx-info-card title="Marchandise" icon="package" tone="warning" [rows]="goods()" />
      </div>

      <div class="space-y-4">
        <article class="card overflow-hidden">
          <nx-map [markers]="markers()" [routes]="routes()" [height]="250" [zoom]="3" />
          <p class="flex items-center justify-between gap-2 border-t border-line px-4 py-2.5 text-xs text-muted"><span>{{ shipment().origin.city }} → {{ shipment().destination.city }}</span><span>Position simulée</span></p>
        </article>

        <article class="card card-pad">
          <h3 class="mb-3 text-sm font-semibold text-ink">Équipe en charge</h3>
          <ul class="space-y-3">
            @for (p of team(); track p.role) {
              <li class="flex items-center gap-3"><nx-avatar [text]="p.initials" [color]="p.color" [size]="34" /><div class="min-w-0"><p class="truncate text-[13px] font-semibold text-ink">{{ p.name }}</p><p class="truncate text-xs text-muted">{{ p.role }}</p></div></li>
            }
          </ul>
          <p class="mt-3 border-t border-line pt-3 text-xs text-muted"><nx-icon name="building2" [size]="13" class="mr-1 inline" />{{ agency() }}</p>
        </article>

        <article class="card card-pad">
          <header class="mb-3 flex items-center justify-between gap-2"><h3 class="text-sm font-semibold text-ink">Incidents liés</h3>@if (canWrite()) { <button type="button" class="btn btn-ghost btn-sm" (click)="addIncident.emit()"><nx-icon name="plus" [size]="14" />Signaler</button> }</header>
          @if (incidents().length) {
            <ul class="space-y-2.5">
              @for (i of incidents(); track i.id) {
                <li class="flex items-start gap-2.5 text-[13px]"><nx-status kind="severity" [value]="i.severity" /><div class="min-w-0 flex-1"><p class="truncate font-medium text-ink">{{ i.title }}</p><p class="text-xs text-muted">{{ i.reportedAt | date: 'dd MMM y' }}</p></div><nx-status kind="incident" [value]="i.status" /></li>
              }
            </ul>
          } @else { <p class="text-[13px] text-muted">Aucun incident signalé sur ce dossier.</p> }
        </article>
      </div>
    </div>
  `,
})
export class TabOverview {
  private readonly ops = inject(OperationsService);
  private readonly identity = inject(IdentityService);
  private readonly auth = inject(AuthService);
  private readonly ctx = inject(TenantContextService);

  readonly shipment = input.required<Shipment>();
  readonly addIncident = output<void>();

  protected readonly modeIcon = MODE_ICON;
  protected readonly canWrite = computed(() => this.auth.can('operations:write'));
  protected readonly client = computed(() => this.ops.clientById(this.shipment().clientId));
  protected readonly incidents = computed(() => this.ops.incidentsFor(this.shipment().id));
  protected readonly agency = computed(() => this.ctx.tenant()?.agencies.find((a) => a.id === this.shipment().agencyId)?.name ?? 'Agence non renseignée');

  protected readonly general = computed<InfoRow[]>(() => {
    const s = this.shipment();
    return [
      { label: 'Type d’opération', value: OPERATION_TYPE_LABEL[s.type] }, { label: 'Incoterm', value: s.incoterm }, { label: 'Régime douanier', value: s.customsRegime },
      { label: 'N° de déclaration', value: s.declarationNo, mono: true }, { label: 'Ouverture', value: fmtDate(s.openedAt) }, { label: 'ETA', value: fmtDate(s.eta) },
      { label: 'Échéance', value: fmtDate(s.dueAt) }, { label: 'Clôture', value: fmtDate(s.closedAt) },
    ];
  });

  protected readonly clientRows = computed<InfoRow[]>(() => {
    const c = this.client();
    return [
      { label: 'Raison sociale', value: c?.name }, { label: 'Secteur', value: c?.sector }, { label: 'Contact', value: c?.contactName }, { label: 'E-mail', value: c?.email },
      { label: 'Téléphone', value: c?.phone }, { label: 'Localisation', value: c ? `${c.city}, ${c.country}` : '' }, { label: 'Paiement', value: c ? (c.paymentTermsDays === 0 ? 'Comptant' : `${c.paymentTermsDays} jours`) : '' },
    ];
  });

  protected readonly transport = computed<InfoRow[]>(() => {
    const s = this.shipment();
    return [
      { label: 'Mode', value: MODE_LABEL[s.mode] }, { label: 'Origine', value: `${s.origin.city}, ${s.origin.country}` }, { label: 'Destination', value: `${s.destination.city}, ${s.destination.country}` },
      { label: 'Transporteur', value: s.carrier }, { label: 'N° de transport', value: s.transportRef, mono: true }, { label: 'Conteneur / véhicule', value: s.containerNo, mono: true },
    ];
  });

  protected readonly goods = computed<InfoRow[]>(() => {
    const s = this.shipment();
    return [
      { label: 'Désignation', value: s.goods }, { label: 'Code SH', value: s.hsCode, mono: true }, { label: 'Colis', value: num(s.packages) },
      { label: 'Poids brut', value: num(s.weightKg, ' kg') }, { label: 'Volume', value: num(s.volumeM3, ' m³') }, { label: 'Valeur déclarée', value: num(s.valueXof, ' FCFA'), mono: true },
    ];
  });

  protected readonly team = computed(() => {
    const s = this.shipment();
    const row = (id: string | undefined, fallback: string) => {
      const u = this.identity.byId(id);
      return { name: u ? `${u.firstName} ${u.lastName}` : 'Non affecté', role: u ? ROLE_BY_KEY[u.roleKey].label : fallback, initials: this.identity.initials(id), color: u?.avatarColor ?? '#94A3B8' };
    };
    return s.agentId ? [row(s.managerId, 'Responsable'), row(s.agentId, 'Agent')] : [row(s.managerId, 'Responsable')];
  });

  private readonly progress = computed(() => routeProgress(this.shipment()));
  protected readonly routes = computed<MapRoute[]>(() => {
    const s = this.shipment();
    return [{ id: s.id, from: [s.origin.lat, s.origin.lng], to: [s.destination.lat, s.destination.lng], progress: this.progress(), highlighted: true }];
  });
  protected readonly markers = computed<MapMarker[]>(() => {
    const s = this.shipment();
    const out: MapMarker[] = [
      { id: 'o', lat: s.origin.lat, lng: s.origin.lng, icon: 'map-pin', tone: 'info', label: s.origin.city },
      { id: 'd', lat: s.destination.lat, lng: s.destination.lng, icon: 'flag', tone: 'success', label: s.destination.city },
    ];
    if (s.progress > 0 && s.progress < 96 && s.status !== 'cancelled') {
      const pts = arcPoints([s.origin.lat, s.origin.lng], [s.destination.lat, s.destination.lng]);
      const [lat, lng] = pts[Math.round(this.progress() * (pts.length - 1))];
      out.push({ id: 'now', lat, lng, icon: MODE_ICON[s.mode], tone: 'cyan', label: 'Position estimée' });
    }
    return out;
  });
}
