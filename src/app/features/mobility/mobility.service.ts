import { Injectable, computed, inject, signal } from '@angular/core';
import { AuthService } from '../../core/services/auth.service';
import { AuditService, IdentityService } from '../../core/services/audit-notification-identity.service';
import { ACTIVE_STATUSES, OperationsService, uid } from '../../core/services/operations.service';
import { TenantStoreFactory } from '../../core/services/tenant-store';
import { ToastService } from '../../core/services/ui.service';
import { Incident, Intervention, Place, Shipment, ShipmentStatus, STATUS_LABEL } from '../../core/models/operations.model';

export type MobTab = 'missions' | 'photo' | 'incidents' | 'history' | 'profile';
export type MobSheet = 'status' | 'proof' | null;
export type MissionFilter = 'all' | 'late' | 'transit' | 'customs' | 'delivery';

export interface PendingAction {
  id: string;
  label: string;
  reference: string;
  kind: Intervention['kind'];
  at: string;
  run: () => void;
}

export interface GeoPoint { lat: number; lng: number; accuracyM: number }

export const INTERVENTION_LABEL: Record<Intervention['kind'], string> = {
  status_update: 'Mise à jour de statut',
  photo: 'Photos ajoutées',
  incident: 'Incident signalé',
  delivery_proof: 'Preuve de livraison',
  check: 'Contrôle terrain',
};

export const INTERVENTION_ICON: Record<Intervention['kind'], string> = {
  status_update: 'refresh-cw',
  photo: 'camera',
  incident: 'triangle-alert',
  delivery_proof: 'package-check',
  check: 'clipboard-check',
};

const FILTER_STATUSES: Record<Exclude<MissionFilter, 'all' | 'late'>, ShipmentStatus[]> = {
  transit: ['opened', 'in_transit'],
  customs: ['customs', 'released'],
  delivery: ['arrived', 'unloading', 'delivered'],
};

/**
 * État et actions de l'interface terrain. Les mutations métier passent par OperationsService (audit, notifications,
 * portail client) ; chaque action laisse en plus une trace dans la collection `interventions` du tenant.
 */
@Injectable({ providedIn: 'root' })
export class MobilityService {
  private readonly ops = inject(OperationsService);
  private readonly auth = inject(AuthService);
  private readonly audit = inject(AuditService);
  private readonly identity = inject(IdentityService);
  private readonly toast = inject(ToastService);
  private readonly interventionStore = inject(TenantStoreFactory).create('interventions');

  readonly tab = signal<MobTab>('missions');
  readonly selectedId = signal<string | null>(null);
  readonly sheet = signal<MobSheet>(null);
  readonly search = signal('');
  readonly filter = signal<MissionFilter>('all');
  readonly offline = signal(false);
  readonly pending = signal<PendingAction[]>([]);

  readonly loading = computed(() => this.ops.shipmentStore.loading() || this.interventionStore.loading());
  readonly userId = computed(() => this.auth.user()?.id ?? '');
  readonly userName = this.auth.fullName;

  /** Dossiers affectés à l'agent ; à défaut, les opérations routières actives (démonstration depuis un autre profil). */
  readonly assigned = computed(() => this.ops.liveShipments().filter((s) => s.agentId === this.userId() && s.status !== 'closed' && s.status !== 'cancelled'));
  readonly usingFallback = computed(() => this.assigned().length === 0);
  readonly missions = computed<Shipment[]>(() => {
    const base = this.usingFallback()
      ? this.ops.liveShipments().filter((s) => s.mode === 'road' && ACTIVE_STATUSES.includes(s.status))
      : this.assigned();
    return [...base].sort((a, b) => Number(a.status === 'delivered') - Number(b.status === 'delivered') || a.dueAt.localeCompare(b.dueAt));
  });

  readonly filtered = computed(() => {
    const q = this.search().trim().toLowerCase();
    const f = this.filter();
    return this.missions().filter((s) => {
      if (f === 'late' && !this.ops.isLate(s)) return false;
      if (f !== 'all' && f !== 'late' && !FILTER_STATUSES[f].includes(s.status)) return false;
      if (!q) return true;
      return [s.reference, s.goods, this.ops.clientName(s.clientId), s.destination.city, s.origin.city].some((v) => v.toLowerCase().includes(q));
    });
  });

  readonly counts = computed(() => {
    const list = this.missions();
    return {
      all: list.length,
      late: list.filter((s) => this.ops.isLate(s)).length,
      transit: list.filter((s) => FILTER_STATUSES.transit.includes(s.status)).length,
      customs: list.filter((s) => FILTER_STATUSES.customs.includes(s.status)).length,
      delivery: list.filter((s) => FILTER_STATUSES.delivery.includes(s.status)).length,
    };
  });

  readonly selected = computed(() => this.ops.shipmentById(this.selectedId()));

  /** Historique des interventions de l'agent connecté (plus récentes d'abord). */
  readonly history = computed(() => this.interventionStore.items()
    .filter((i) => i.agentId === this.userId())
    .sort((a, b) => b.at.localeCompare(a.at)));

  readonly myIncidents = computed(() => {
    const ids = new Set(this.missions().map((s) => s.id));
    return this.ops.incidents()
      .filter((i) => i.reportedBy === this.userId() || (i.shipmentId && ids.has(i.shipmentId) && i.source === 'field'))
      .sort((a, b) => b.reportedAt.localeCompare(a.reportedAt));
  });

  /** Photos récentes de l'agent pour la galerie. */
  readonly gallery = computed(() => this.history()
    .filter((i) => i.kind !== 'delivery_proof' || i.photos.length > 1)
    .flatMap((i) => (i.kind === 'delivery_proof' ? i.photos.slice(1) : i.photos).map((src) => ({ src, shipmentId: i.shipmentId, at: i.at })))
    .slice(0, 12));

  /* ---------------------------------------------------------- navigation */

  go(tab: MobTab): void {
    if (tab === this.tab() && tab === 'missions') { this.selectedId.set(null); this.sheet.set(null); return; }
    this.sheet.set(null);
    this.tab.set(tab);
  }

  open(id: string): void {
    this.selectedId.set(id);
    this.sheet.set(null);
    this.tab.set('missions');
  }

  back(): void {
    if (this.sheet()) this.sheet.set(null);
    else this.selectedId.set(null);
  }

  /* ----------------------------------------------------------- helpers */

  reference(id: string | null | undefined): string { return this.ops.shipmentById(id)?.reference ?? '—'; }

  fieldAgentName(id: string): string { return this.identity.fullName(id); }

  /** Position GPS simulée autour de la destination du dossier. */
  simulatePosition(place: Place): GeoPoint {
    const jitter = () => (Math.random() - 0.5) * 0.004;
    return { lat: place.lat + jitter(), lng: place.lng + jitter(), accuracyM: 8 + Math.round(Math.random() * 14) };
  }

  /* ------------------------------------------------------------ actions */

  setOffline(value: boolean): void {
    this.offline.set(value);
    if (value) this.toast.warning('Mode hors-ligne', 'Vos actions seront mises en file d’attente.');
    else this.sync();
  }

  /** Rejoue la file d'attente hors-ligne. */
  sync(): void {
    const queue = this.pending();
    if (!queue.length) { this.toast.success('Connexion rétablie'); return; }
    this.pending.set([]);
    queue.forEach((a) => a.run());
    this.toast.success('Synchronisation terminée', `${queue.length} action(s) transmise(s) au bureau.`);
  }

  updateStatus(shipmentId: string, status: ShipmentStatus, note: string): void {
    const s = this.ops.shipmentById(shipmentId);
    if (!s || s.status === status) return;
    const at = new Date().toISOString();
    const text = note.trim() || `Statut : ${STATUS_LABEL[s.status]} → ${STATUS_LABEL[status]}`;
    this.execute({
      label: `Statut « ${STATUS_LABEL[status]} »`, reference: s.reference, kind: 'status_update', at,
      run: () => {
        this.ops.changeStatus(shipmentId, status, note.trim() || undefined);
        this.record(shipmentId, 'status_update', text, [], undefined, at);
      },
    }, `Statut mis à jour : ${STATUS_LABEL[status]}`);
  }

  addPhotos(shipmentId: string, photos: string[], note: string): void {
    const s = this.ops.shipmentById(shipmentId);
    if (!s || !photos.length) return;
    const at = new Date().toISOString();
    this.execute({
      label: `${photos.length} photo(s)`, reference: s.reference, kind: 'photo', at,
      run: () => {
        this.record(shipmentId, 'photo', note.trim() || `${photos.length} photo(s) prise(s) sur le terrain.`, photos, undefined, at);
        this.ops.addTimelineEvent(shipmentId, { title: 'Photos terrain ajoutées', description: `${photos.length} photo(s) transmise(s) par l’agent terrain.`, kind: 'note', clientVisible: false });
        this.audit.log({ action: 'Ajout de photos terrain', resourceType: 'dossier', resourceId: shipmentId, resourceLabel: s.reference, context: `${photos.length} photo(s)` });
      },
    }, 'Photos enregistrées');
  }

  reportIncident(input: Pick<Incident, 'title' | 'description' | 'severity' | 'category' | 'shipmentId'>, photos: string[]): void {
    const s = this.ops.shipmentById(input.shipmentId);
    const at = new Date().toISOString();
    this.execute({
      label: `Incident « ${input.title} »`, reference: s?.reference ?? '—', kind: 'incident', at,
      run: () => {
        this.ops.createIncident({ ...input, source: 'field' });
        if (input.shipmentId) this.record(input.shipmentId, 'incident', `${input.title} — ${input.description}`, photos, undefined, at);
      },
    }, 'Incident signalé au bureau');
  }

  /** Preuve de livraison : intervention + passage du dossier à « Livré ». La signature est stockée en première image. */
  submitDeliveryProof(shipmentId: string, input: { receiver: string; signature: string; photos: string[]; position: GeoPoint; note: string }): void {
    const s = this.ops.shipmentById(shipmentId);
    if (!s) return;
    const at = new Date().toISOString();
    const geo = `${input.position.lat.toFixed(5)}, ${input.position.lng.toFixed(5)} (±${input.position.accuracyM} m)`;
    const note = `Livraison réceptionnée par ${input.receiver} le ${new Date(at).toLocaleString('fr-FR')}. Position GPS simulée : ${geo}.${input.note.trim() ? ' ' + input.note.trim() : ''}`;
    this.execute({
      label: 'Preuve de livraison', reference: s.reference, kind: 'delivery_proof', at,
      run: () => {
        this.record(shipmentId, 'delivery_proof', note, [input.signature, ...input.photos], input.receiver, at);
        if (s.status !== 'delivered') this.ops.changeStatus(shipmentId, 'delivered', `Livraison confirmée par ${input.receiver} (preuve signée).`);
        this.audit.log({ action: 'Preuve de livraison', resourceType: 'dossier', resourceId: shipmentId, resourceLabel: s.reference, context: `Réceptionnaire : ${input.receiver}` });
      },
    }, 'Livraison confirmée');
    this.sheet.set(null);
  }

  /* ------------------------------------------------------------ interne */

  private execute(action: Omit<PendingAction, 'id'>, successTitle: string): void {
    if (this.offline()) {
      this.pending.update((list) => [{ ...action, id: uid('pend') }, ...list]);
      this.toast.info('Enregistré hors-ligne', 'Sera synchronisé au retour de la connexion.');
      return;
    }
    action.run();
    this.toast.success(successTitle);
  }

  private record(shipmentId: string, kind: Intervention['kind'], note: string, photos: string[], signatureName: string | undefined, at: string): void {
    this.interventionStore.upsert({
      id: uid('iv'), tenantId: this.auth.tenantId() ?? '', shipmentId, agentId: this.userId(), at, kind, note, photos, signatureName,
    });
  }
}
