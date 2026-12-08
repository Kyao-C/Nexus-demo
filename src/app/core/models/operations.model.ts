/** Modèle métier Nexus Operations (transit, transport, facturation). Montants en FCFA (XOF). */

export type OperationType = 'import' | 'export' | 'transport' | 'transit';
export type TransportMode = 'sea' | 'air' | 'road' | 'rail';
export type Priority = 'low' | 'normal' | 'high' | 'urgent';

export type ShipmentStatus =
  | 'draft'
  | 'opened'
  | 'in_transit'
  | 'arrived'
  | 'customs'
  | 'released'
  | 'unloading'
  | 'delivered'
  | 'closed'
  | 'on_hold'
  | 'cancelled';

export interface Place {
  city: string;
  country: string;
  lat: number;
  lng: number;
  /** Code court (ex. ABJ, SHA, CDG). */
  code: string;
}

export interface Shipment {
  id: string;
  tenantId: string;
  reference: string;
  clientId: string;
  type: OperationType;
  mode: TransportMode;
  origin: Place;
  destination: Place;
  goods: string;
  hsCode: string;
  packages: number;
  weightKg: number;
  volumeM3: number;
  containerNo?: string;
  containerType?: string;
  incoterm: string;
  carrier: string;
  transportRef: string;
  customsRegime: string;
  declarationNo?: string;
  valueXof: number;
  managerId: string;
  agentId?: string;
  agencyId: string;
  openedAt: string;
  dueAt: string;
  eta: string;
  closedAt?: string;
  status: ShipmentStatus;
  priority: Priority;
  archived: boolean;
  /** Dossier sensible : nécessite une validation de conformité. */
  sensitive: boolean;
  tags: string[];
  /** Avancement global 0–100. */
  progress: number;
}

export type TimelineKind = 'created' | 'shipped' | 'arrived' | 'customs' | 'unloading' | 'delivery' | 'status' | 'note' | 'incident' | 'document';

export interface TimelineEvent {
  id: string;
  tenantId: string;
  shipmentId: string;
  at: string;
  kind: TimelineKind;
  title: string;
  description?: string;
  authorId: string;
  location?: string;
  /** Visible dans le suivi du portail client. */
  clientVisible: boolean;
}

export interface Comment {
  id: string;
  tenantId: string;
  shipmentId: string;
  authorId: string;
  at: string;
  text: string;
}

export interface Client {
  id: string;
  tenantId: string;
  name: string;
  sector: string;
  contactName: string;
  email: string;
  phone: string;
  city: string;
  country: string;
  paymentTermsDays: number;
  creditLimitXof: number;
  accountManagerId: string;
  status: 'active' | 'prospect' | 'inactive';
  since: string;
}

export type PartnerCategory = 'transporteur' | 'compagnie maritime' | 'compagnie aérienne' | 'douane' | 'agent' | 'assureur' | 'entrepôt' | 'banque';

export interface Partner {
  id: string;
  tenantId: string;
  name: string;
  category: PartnerCategory;
  contactName: string;
  email: string;
  phone: string;
  country: string;
  rating: number;
  status: 'active' | 'inactive';
}

export type DocumentKind =
  | 'commercial_invoice'
  | 'bill_of_lading'
  | 'packing_list'
  | 'declaration'
  | 'delivery_note'
  | 'certificate_origin'
  | 'insurance'
  | 'other';

export type DocumentStatus = 'valid' | 'pending' | 'missing' | 'expired' | 'rejected';

export interface NexusDocument {
  id: string;
  tenantId: string;
  shipmentId?: string;
  name: string;
  kind: DocumentKind;
  status: DocumentStatus;
  sizeKb: number;
  uploadedBy: string;
  uploadedAt: string;
  expiresAt?: string;
  clientVisible: boolean;
}

export type ExpenseCategory = 'douane' | 'port' | 'transport' | 'manutention' | 'assurance' | 'stockage' | 'frais bancaires' | 'autre';
export type ExpenseStatus = 'draft' | 'pending_approval' | 'approved' | 'paid' | 'rejected';

export interface Expense {
  id: string;
  tenantId: string;
  shipmentId: string;
  label: string;
  category: ExpenseCategory;
  amountXof: number;
  date: string;
  supplier: string;
  status: ExpenseStatus;
  createdBy: string;
  validationId?: string;
}

export type InvoiceStatus = 'draft' | 'sent' | 'partial' | 'paid' | 'overdue' | 'cancelled';

export interface Invoice {
  id: string;
  tenantId: string;
  number: string;
  shipmentId: string;
  clientId: string;
  issuedAt: string;
  dueAt: string;
  amountXof: number;
  paidXof: number;
  status: InvoiceStatus;
}

export type Severity = 'low' | 'medium' | 'high' | 'critical';

export interface Incident {
  id: string;
  tenantId: string;
  shipmentId?: string;
  title: string;
  description: string;
  severity: Severity;
  category: 'retard' | 'avarie' | 'document' | 'douane' | 'sécurité' | 'litige';
  status: 'open' | 'investigating' | 'resolved' | 'closed';
  reportedBy: string;
  reportedAt: string;
  resolvedAt?: string;
  source: 'office' | 'field' | 'client';
}

export type QuoteStatus = 'new' | 'in_progress' | 'sent' | 'accepted' | 'rejected';

export interface Quote {
  id: string;
  tenantId: string;
  reference: string;
  clientId: string;
  subject: string;
  originLabel: string;
  destinationLabel: string;
  mode: TransportMode;
  status: QuoteStatus;
  amountXof: number;
  createdAt: string;
  validUntil: string;
  assignedTo: string;
  /** Renseignés lorsque la demande provient du portail client. */
  goods?: string;
  weightKg?: number;
  volumeM3?: number;
  desiredDate?: string;
  notes?: string;
  source?: 'portal' | 'internal';
}

export interface Claim {
  id: string;
  tenantId: string;
  reference: string;
  clientId: string;
  shipmentId?: string;
  subject: string;
  description: string;
  status: 'open' | 'in_review' | 'resolved' | 'rejected';
  priority: Priority;
  createdAt: string;
  /** Réponse apportée au client et date de résolution. */
  response?: string;
  resolvedAt?: string;
}

export interface AppNotification {
  id: string;
  tenantId: string;
  /** Destinataire interne (null = tous les collaborateurs). */
  userId?: string;
  /** Destinataire externe (portail client). */
  clientId?: string;
  title: string;
  body: string;
  at: string;
  read: boolean;
  level: 'info' | 'success' | 'warning' | 'danger';
  link?: string;
}

export interface Intervention {
  id: string;
  tenantId: string;
  shipmentId: string;
  agentId: string;
  at: string;
  kind: 'status_update' | 'photo' | 'incident' | 'delivery_proof' | 'check';
  note: string;
  /** Photos encodées en data URL (démo). */
  photos: string[];
  signatureName?: string;
}

export const OPERATION_TYPE_LABEL: Record<OperationType, string> = {
  import: 'Import',
  export: 'Export',
  transport: 'Transport',
  transit: 'Transit',
};

export const MODE_LABEL: Record<TransportMode, string> = {
  sea: 'Maritime',
  air: 'Aérien',
  road: 'Routier',
  rail: 'Ferroviaire',
};

export const STATUS_LABEL: Record<ShipmentStatus, string> = {
  draft: 'Brouillon',
  opened: 'Ouvert',
  in_transit: 'En transit',
  arrived: 'Arrivé',
  customs: 'En douane',
  released: 'Mainlevée',
  unloading: 'Déchargement',
  delivered: 'Livré',
  closed: 'Clôturé',
  on_hold: 'En attente',
  cancelled: 'Annulé',
};

export const DOCUMENT_KIND_LABEL: Record<DocumentKind, string> = {
  commercial_invoice: 'Facture commerciale',
  bill_of_lading: 'Connaissement maritime',
  packing_list: 'Liste de colisage',
  declaration: 'Déclaration en douane',
  delivery_note: 'Bon de livraison',
  certificate_origin: "Certificat d'origine",
  insurance: "Attestation d'assurance",
  other: 'Autre document',
};

/** Étapes du suivi client, dans l'ordre. */
export const TRACKING_STEPS = [
  { key: 'created', label: 'Dossier créé' },
  { key: 'shipped', label: 'Marchandise expédiée' },
  { key: 'arrived', label: 'Arrivée à destination' },
  { key: 'customs', label: 'Formalités douanières' },
  { key: 'unloading', label: 'Déchargement' },
  { key: 'delivery', label: 'Livraison' },
] as const;

export type TrackingStepKey = (typeof TRACKING_STEPS)[number]['key'];

/** Nombre d'étapes de suivi franchies pour un statut donné (0..6). */
export function trackingStepsDone(status: ShipmentStatus): number {
  switch (status) {
    case 'draft': return 0;
    case 'opened': return 1;
    case 'on_hold': return 1;
    case 'in_transit': return 2;
    case 'arrived': return 3;
    case 'customs': return 3;
    case 'released': return 4;
    case 'unloading': return 5;
    case 'delivered': return 6;
    case 'closed': return 6;
    case 'cancelled': return 0;
  }
}

export const PROGRESS_BY_STATUS: Record<ShipmentStatus, number> = {
  draft: 0, opened: 12, on_hold: 12, in_transit: 38, arrived: 55, customs: 66, released: 78, unloading: 88, delivered: 96, closed: 100, cancelled: 0,
};
