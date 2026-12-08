import { Severity } from '../../../core/models/compliance.model';
import { Tone } from '../../../shared/ui';

export const todayStr = (): string => new Date().toISOString().slice(0, 10);

export function addDaysStr(iso: string, days: number): string {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Nombre de jours (signé) entre aujourd'hui et la date donnée. */
export function daysUntil(iso: string | undefined | null): number {
  if (!iso) return Number.POSITIVE_INFINITY;
  return Math.round((Date.parse(iso.slice(0, 10)) - Date.parse(todayStr())) / 86_400_000);
}

export function dueLabel(iso: string | undefined | null): { text: string; tone: Tone } {
  const d = daysUntil(iso);
  if (!Number.isFinite(d)) return { text: '—', tone: 'neutral' };
  if (d < 0) return { text: `Expiré depuis ${-d} j`, tone: 'danger' };
  if (d === 0) return { text: 'Aujourd’hui', tone: 'danger' };
  if (d <= 30) return { text: `Dans ${d} j`, tone: 'danger' };
  if (d <= 60) return { text: `Dans ${d} j`, tone: 'warning' };
  return { text: `Dans ${d} j`, tone: 'success' };
}

export const SEVERITY_OPTIONS: { value: Severity; label: string }[] = [
  { value: 'low', label: 'Faible' },
  { value: 'medium', label: 'Moyenne' },
  { value: 'high', label: 'Élevée' },
  { value: 'critical', label: 'Critique' },
];

export const SOURCE_LABEL: Record<string, string> = {
  'audit interne': 'Audit interne', client: 'Client', douane: 'Douane', contrôle: 'Contrôle', incident: 'Incident',
};

export const CATEGORY_LABEL: Record<string, string> = {
  douane: 'Douane', finance: 'Finance', sécurité: 'Sécurité', qualité: 'Qualité', 'ressources humaines': 'Ressources humaines', client: 'Client',
};

export const INCIDENT_CATEGORY_LABEL: Record<string, string> = {
  retard: 'Retard', avarie: 'Avarie', document: 'Document', douane: 'Douane', sécurité: 'Sécurité', litige: 'Litige',
};

export const FREQUENCY_DAYS: Record<string, number> = { quotidien: 1, hebdomadaire: 7, mensuel: 30, trimestriel: 90 };

export const VALIDATION_TYPE_META: Record<string, { label: string; icon: string }> = {
  expense: { label: 'Dépense', icon: 'wallet' },
  sensitive_file: { label: 'Dossier sensible', icon: 'shield-alert' },
  document: { label: 'Document', icon: 'file-check' },
  operation: { label: 'Opération', icon: 'briefcase' },
};

/** Chemin d'une ressource du journal d'audit, lorsqu'une page de détail existe. */
export function resourceLink(type: string, id: string): string[] | null {
  if ((type === 'dossier' || type === 'shipment') && id && !id.includes(' ')) return ['/app/operations/shipments', id];
  return null;
}

function csvCell(value: string | number | null | undefined): string {
  const s = String(value ?? '');
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Export CSV réel (séparateur « ; », BOM UTF-8 pour Excel). */
export function downloadCsv(filename: string, header: string[], rows: (string | number | null | undefined)[][]): void {
  const body = [header, ...rows].map((r) => r.map(csvCell).join(';')).join('\r\n');
  const blob = new Blob(['\ufeff' + body], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
