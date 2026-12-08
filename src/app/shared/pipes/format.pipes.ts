import { Pipe, PipeTransform } from '@angular/core';

/** Montant en FCFA : `1250000 | xof` → « 1 250 000 FCFA » ; `| xof:'compact'` → « 1,25 M FCFA ». */
@Pipe({ name: 'xof' })
export class XofPipe implements PipeTransform {
  transform(value: number | null | undefined, mode: 'full' | 'compact' | 'bare' = 'full'): string {
    return formatXof(value, mode);
  }
}

export function formatXof(value: number | null | undefined, mode: 'full' | 'compact' | 'bare' = 'full'): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const abs = Math.abs(value);
  let text: string;
  if (mode === 'compact') {
    if (abs >= 1e9) text = `${trim(value / 1e9)} Md`;
    else if (abs >= 1e6) text = `${trim(value / 1e6)} M`;
    else if (abs >= 1e3) text = `${trim(value / 1e3)} k`;
    else text = String(Math.round(value));
  } else {
    text = Math.round(value).toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ');
  }
  return mode === 'bare' ? text : `${text} FCFA`;
}

function trim(n: number): string {
  return (Math.round(n * 10) / 10).toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ');
}

/** « il y a 3 h », « hier », « 12 nov. » */
@Pipe({ name: 'ago' })
export class AgoPipe implements PipeTransform {
  transform(iso: string | null | undefined): string {
    if (!iso) return '—';
    const d = new Date(iso);
    const diff = Date.now() - d.getTime();
    const min = Math.round(diff / 60_000);
    if (min < 1) return 'à l’instant';
    if (min < 60) return `il y a ${min} min`;
    const h = Math.round(min / 60);
    if (h < 24) return `il y a ${h} h`;
    const days = Math.round(h / 24);
    if (days === 1) return 'hier';
    if (days < 7) return `il y a ${days} j`;
    return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
  }
}

export function initialsOf(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
}
