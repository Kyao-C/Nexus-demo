import { DocumentKind, OperationType, Priority, Shipment, ShipmentStatus, TransportMode } from '../../../core/models/operations.model';
import { Tone } from '../../../shared/ui/badge';

/** Métadonnées d'affichage et règles métier partagées par les écrans « dossiers ». */

export const MODE_ICON: Record<TransportMode, string> = { sea: 'ship', air: 'plane', road: 'truck', rail: 'train' };
export const TYPE_ICON: Record<OperationType, string> = { import: 'arrow-down-right', export: 'arrow-up-right', transport: 'truck', transit: 'route' };
export const TYPE_TONE: Record<OperationType, Tone> = { import: 'info', export: 'cyan', transport: 'violet', transit: 'warning' };
export const TYPE_COLOR: Record<OperationType, string> = { import: 'var(--brand)', export: 'var(--cyan)', transport: 'var(--violet)', transit: 'var(--warning)' };

export const STATUS_COLOR: Record<ShipmentStatus, string> = {
  draft: 'var(--faint)', opened: 'var(--brand)', in_transit: 'var(--cyan)', arrived: 'var(--violet)', customs: 'var(--warning)', released: 'var(--success)',
  unloading: 'var(--violet)', delivered: 'var(--success)', closed: 'var(--muted)', on_hold: 'var(--warning)', cancelled: 'var(--danger)',
};

export const PRIORITY_OPTIONS: { value: Priority; label: string }[] = [
  { value: 'low', label: 'Basse' },
  { value: 'normal', label: 'Normale' },
  { value: 'high', label: 'Haute' },
  { value: 'urgent', label: 'Urgente' },
];

export const INCOTERMS = ['EXW', 'FCA', 'FAS', 'FOB', 'CFR', 'CIF', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP'];

export const CUSTOMS_REGIMES: Record<OperationType, string[]> = {
  import: ['IM4 — Mise à la consommation', 'IM5 — Admission temporaire', 'IM7 — Entrepôt sous douane'],
  export: ['EX1 — Exportation définitive', 'EX2 — Exportation temporaire'],
  transit: ['T1 — Transit international', 'T2 — Transit communautaire'],
  transport: ['Transport national'],
};

export const ALL_STATUSES: ShipmentStatus[] = ['draft', 'opened', 'in_transit', 'arrived', 'customs', 'released', 'unloading', 'delivered', 'closed', 'on_hold', 'cancelled'];

export interface ExpectedDocument { kind: DocumentKind; label: string; required: boolean }

/** Documents attendus selon le type d'opération et le mode de transport. */
export function expectedDocuments(type: OperationType, mode: TransportMode): ExpectedDocument[] {
  const transportDoc: ExpectedDocument =
    mode === 'sea' ? { kind: 'bill_of_lading', label: 'Connaissement maritime (B/L)', required: true }
    : mode === 'air' ? { kind: 'bill_of_lading', label: 'Lettre de transport aérien (LTA)', required: true }
    : { kind: 'other', label: mode === 'rail' ? 'Lettre de voiture ferroviaire' : 'Lettre de voiture CMR', required: true };
  if (type === 'transport') {
    return [transportDoc, { kind: 'delivery_note', label: 'Bon de livraison', required: true }, { kind: 'insurance', label: 'Attestation d’assurance', required: false }];
  }
  const docs: ExpectedDocument[] = [
    { kind: 'commercial_invoice', label: 'Facture commerciale', required: true },
    { kind: 'packing_list', label: 'Liste de colisage', required: true },
    transportDoc,
    { kind: 'declaration', label: 'Déclaration en douane', required: type !== 'transit' },
    { kind: 'certificate_origin', label: 'Certificat d’origine', required: false },
    { kind: 'insurance', label: 'Attestation d’assurance', required: false },
  ];
  return docs;
}

/** Déduit le type de document à partir du nom d'un fichier déposé. */
export function guessDocumentKind(fileName: string): DocumentKind {
  const n = fileName.toLowerCase();
  if (/factur|invoice/.test(n)) return 'commercial_invoice';
  if (/b[-_ ]?l\b|connaiss|lading|lta|awb/.test(n)) return 'bill_of_lading';
  if (/colis|packing/.test(n)) return 'packing_list';
  if (/declar|dam|sydam/.test(n)) return 'declaration';
  if (/livraison|delivery|bl_/.test(n)) return 'delivery_note';
  if (/origine|origin|eur1/.test(n)) return 'certificate_origin';
  if (/assur|insur/.test(n)) return 'insurance';
  return 'other';
}

export interface StatusAction {
  key: string;
  label: string;
  icon: string;
  target: ShipmentStatus;
  tone?: 'default' | 'danger' | 'primary';
  /** Permission requise en plus de `operations:write`. */
  requiresClose?: boolean;
  confirm?: { title: string; message: string; confirmLabel: string };
}

const NEXT: Partial<Record<ShipmentStatus, { target: ShipmentStatus; label: string; icon: string }>> = {
  draft: { target: 'opened', label: 'Ouvrir le dossier', icon: 'folder-open' },
  opened: { target: 'in_transit', label: 'Marchandise expédiée', icon: 'send' },
  in_transit: { target: 'arrived', label: 'Arrivée à destination', icon: 'map-pin' },
  arrived: { target: 'customs', label: 'Démarrer les formalités douanières', icon: 'landmark' },
  customs: { target: 'released', label: 'Mainlevée accordée', icon: 'badge-check' },
  released: { target: 'unloading', label: 'Démarrer le déchargement', icon: 'package-search' },
  unloading: { target: 'delivered', label: 'Confirmer la livraison', icon: 'package-check' },
  delivered: { target: 'closed', label: 'Clôturer le dossier', icon: 'check-check' },
};

/** Actions contextuelles de changement de statut selon l'état courant du dossier. */
export function statusActions(status: ShipmentStatus): StatusAction[] {
  const out: StatusAction[] = [];
  const next = NEXT[status];
  if (next) {
    const closing = next.target === 'closed';
    out.push({
      key: 'next', label: next.label, icon: next.icon, target: next.target, tone: 'primary', requiresClose: closing,
      confirm: closing ? { title: 'Clôturer ce dossier ?', message: 'La clôture est définitive pour le suivi : le client verra le dossier comme terminé. Vous pourrez le rouvrir si nécessaire.', confirmLabel: 'Clôturer' } : undefined,
    });
  }
  if (status === 'unloading') {
    out.push({ key: 'close-early', label: 'Clôturer le dossier', icon: 'check-check', target: 'closed', requiresClose: true,
      confirm: { title: 'Clôturer avant livraison ?', message: 'La marchandise n’est pas encore marquée comme livrée. Confirmez-vous la clôture du dossier ?', confirmLabel: 'Clôturer quand même' } });
  }
  if (status === 'on_hold') {
    (['opened', 'in_transit', 'arrived', 'customs'] as ShipmentStatus[]).forEach((target) =>
      out.push({ key: `resume-${target}`, label: `Reprendre — ${RESUME_LABEL[target]}`, icon: 'play', target }));
  }
  if (['opened', 'in_transit', 'arrived', 'customs', 'released', 'unloading'].includes(status)) {
    out.push({ key: 'hold', label: 'Mettre en attente', icon: 'pause', target: 'on_hold',
      confirm: { title: 'Mettre le dossier en attente ?', message: 'Le dossier sera suspendu et le client en sera informé dans son suivi.', confirmLabel: 'Mettre en attente' } });
  }
  if (status === 'closed') {
    out.push({ key: 'reopen', label: 'Rouvrir le dossier', icon: 'rotate-ccw', target: 'delivered', requiresClose: true,
      confirm: { title: 'Rouvrir le dossier ?', message: 'Le dossier repassera au statut « Livré ».', confirmLabel: 'Rouvrir' } });
  }
  if (status === 'cancelled') {
    out.push({ key: 'reopen', label: 'Rouvrir le dossier', icon: 'rotate-ccw', target: 'opened',
      confirm: { title: 'Rouvrir le dossier annulé ?', message: 'Le dossier repassera au statut « Ouvert ».', confirmLabel: 'Rouvrir' } });
  }
  if (!['closed', 'cancelled', 'delivered'].includes(status)) {
    out.push({ key: 'cancel', label: 'Annuler le dossier', icon: 'ban', target: 'cancelled', tone: 'danger',
      confirm: { title: 'Annuler ce dossier ?', message: 'Le dossier sera annulé et n’avancera plus. Cette action est tracée dans le journal d’audit.', confirmLabel: 'Annuler le dossier' } });
  }
  return out;
}

const RESUME_LABEL: Record<string, string> = { opened: 'ouvert', in_transit: 'en transit', arrived: 'arrivé', customs: 'en douane' };

/** Position estimée du mobile sur l'itinéraire (0..1) selon la progression du dossier. */
export function routeProgress(s: Pick<Shipment, 'progress' | 'status'>): number {
  if (s.status === 'draft' || s.status === 'cancelled') return 0;
  const p = s.progress / 100;
  return Math.max(0.04, Math.min(1, (p - 0.12) / 0.78 + 0.02));
}

/** Dossier modifiable : droit d'écriture + (agent de transit : uniquement ses dossiers). */
export function isDeadlinePassed(s: Shipment, today: string): boolean {
  return s.dueAt < today;
}

/**
 * Règle de modification simulée : permission `operations:write` ; un agent de transit ne modifie que « ses » dossiers
 * (dont il est l'agent ou le responsable). Simulation frontend — la vraie règle sera appliquée côté backend.
 */
export function canEditShipment(s: Shipment, user: { id: string; roleKey: string } | null, canWrite: boolean): boolean {
  if (!canWrite || !user) return false;
  if (user.roleKey === 'transit_agent') return s.agentId === user.id || s.managerId === user.id;
  return true;
}
