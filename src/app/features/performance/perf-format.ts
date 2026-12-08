import { formatXof } from '../../shared/pipes/format.pipes';
import { ComparisonRow } from './performance-analytics.service';

/** Mise en forme d'une valeur d'indicateur selon son type. */
export function formatValue(kind: ComparisonRow['kind'], v: number | null): string {
  if (v === null) return '—';
  switch (kind) {
    case 'xof': return formatXof(v, 'compact');
    case 'days': return `${v.toLocaleString('fr-FR')} j`;
    case 'pct': return `${v.toLocaleString('fr-FR')} %`;
    case 'count': return v.toLocaleString('fr-FR');
  }
}

export const formatPct = (v: number | null): string => (v === null ? '—' : `${v.toLocaleString('fr-FR')} %`);
export const formatDays = (v: number | null): string => (v === null ? '—' : `${v.toLocaleString('fr-FR')} j`);
