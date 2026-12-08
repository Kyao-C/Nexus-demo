import { OperationType, Priority, Shipment, ShipmentStatus, TransportMode } from '../../../../core/models/operations.model';
import { Tone } from '../../../../shared/ui/badge';
import { ACTIVE_STATUSES } from '../../../../core/services/operations.service';

export type QuickView = 'all' | 'active' | 'late' | 'closed' | 'draft' | 'mine';
export type ArchiveScope = 'hide' | 'only' | 'all';

export interface ShipmentFilters {
  status: ShipmentStatus | '';
  type: OperationType | '';
  mode: TransportMode | '';
  agencyId: string;
  managerId: string;
  priority: Priority | '';
  lateOnly: boolean;
  archived: ArchiveScope;
}

export const EMPTY_FILTERS: ShipmentFilters = { status: '', type: '', mode: '', agencyId: '', managerId: '', priority: '', lateOnly: false, archived: 'hide' };

export const QUICK_VIEWS: { key: QuickView; label: string; icon: string }[] = [
  { key: 'all', label: 'Tous', icon: 'layers' },
  { key: 'active', label: 'Actifs', icon: 'activity' },
  { key: 'late', label: 'En retard', icon: 'triangle-alert' },
  { key: 'closed', label: 'Clôturés', icon: 'check-check' },
  { key: 'draft', label: 'Brouillons', icon: 'pen-line' },
  { key: 'mine', label: 'Mes dossiers', icon: 'user-check' },
];

/** Ligne affichée dans la table : le dossier enrichi des libellés calculés (évite les recherches dans le template). */
export interface ShipmentRow {
  id: string;
  s: Shipment;
  clientName: string;
  managerName: string;
  managerInitials: string;
  managerColor: string;
  agencyName: string;
  late: boolean;
  daysLate: number;
  canEdit: boolean;
  typeLabel: string;
  modeLabel: string;
  modeIcon: string;
  typeTone: Tone;
  statusColor: string;
}

export function matchesView(row: ShipmentRow, view: QuickView, userId: string): boolean {
  switch (view) {
    case 'active': return ACTIVE_STATUSES.includes(row.s.status);
    case 'late': return row.late;
    case 'closed': return row.s.status === 'closed';
    case 'draft': return row.s.status === 'draft';
    case 'mine': return row.s.managerId === userId || row.s.agentId === userId;
    default: return true;
  }
}

export function matchesFilters(row: ShipmentRow, f: ShipmentFilters): boolean {
  const s = row.s;
  if (f.archived === 'hide' && s.archived) return false;
  if (f.archived === 'only' && !s.archived) return false;
  if (f.status && s.status !== f.status) return false;
  if (f.type && s.type !== f.type) return false;
  if (f.mode && s.mode !== f.mode) return false;
  if (f.agencyId && s.agencyId !== f.agencyId) return false;
  if (f.managerId && s.managerId !== f.managerId) return false;
  if (f.priority && s.priority !== f.priority) return false;
  if (f.lateOnly && !row.late) return false;
  return true;
}

/** Nombre de filtres actifs (le type verrouillé par la route n'est pas compté). */
export function activeFilterCount(f: ShipmentFilters, typeLocked: boolean): number {
  return [f.status, !typeLocked && f.type, f.mode, f.agencyId, f.managerId, f.priority, f.lateOnly, f.archived !== 'hide'].filter(Boolean).length;
}

/** Texte indexé par la recherche multicritère (en plus des colonnes visibles). */
export function searchHaystack(r: ShipmentRow): string {
  const s = r.s;
  return [s.reference, r.clientName, s.goods, s.hsCode, s.origin.city, s.origin.country, s.destination.city, s.destination.country, s.containerNo, s.declarationNo, s.transportRef, s.carrier, r.managerName, r.agencyName, s.tags.join(' ')]
    .filter(Boolean).join(' ');
}
