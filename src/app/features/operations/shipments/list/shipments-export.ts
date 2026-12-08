import { MODE_LABEL, OPERATION_TYPE_LABEL, STATUS_LABEL } from '../../../../core/models/operations.model';
import { downloadCsv } from '../../common/ops-utils';
import { PRIORITY_OPTIONS } from '../../shared/shipment-meta';
import { ShipmentRow } from './shipments-query';

const HEADER = ['Référence', 'Client', 'Type', 'Mode', 'Origine', 'Destination', 'Marchandise', 'Responsable', 'Agence', 'Ouverture', 'Échéance', 'Statut', 'Priorité', 'Retard (jours)', 'Progression (%)', 'Archivé'];

/** Export CSV réel de la sélection courante (téléchargement navigateur). */
export function exportShipmentsCsv(rows: ShipmentRow[], filename: string): void {
  const priority = (p: string): string => PRIORITY_OPTIONS.find((o) => o.value === p)?.label ?? p;
  downloadCsv(filename, HEADER, rows.map(({ s, clientName, managerName, agencyName, daysLate }) => [
    s.reference, clientName, OPERATION_TYPE_LABEL[s.type], MODE_LABEL[s.mode], `${s.origin.city} (${s.origin.country})`, `${s.destination.city} (${s.destination.country})`,
    s.goods, managerName, agencyName, s.openedAt, s.dueAt, STATUS_LABEL[s.status], priority(s.priority), daysLate, s.progress, s.archived ? 'Oui' : 'Non',
  ]));
}
