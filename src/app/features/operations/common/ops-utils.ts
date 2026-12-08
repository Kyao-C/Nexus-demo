import { TransportMode } from '../../../core/models/operations.model';

/** Hash déterministe (FNV-1a) : sert à simuler des valeurs stables par dossier (positions, retards, heures). */
export function hashOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Export CSV réel (téléchargement navigateur) — séparateur « ; » et BOM pour Excel. */
export function downloadCsv(filename: string, header: string[], rows: (string | number)[][]): void {
  const esc = (v: string | number): string => `"${String(v).replace(/"/g, '""')}"`;
  const body = [header, ...rows].map((r) => r.map(esc).join(';')).join('\n');
  const blob = new Blob(['\ufeff' + body], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const MODE_ICON: Record<TransportMode, string> = { sea: 'ship', air: 'plane', road: 'truck', rail: 'train' };

export function isoDaysFromNow(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(toIso.slice(0, 10)) - Date.parse(fromIso.slice(0, 10))) / 86_400_000);
}

/** Impression fiable d'un fragment de page : clone les feuilles de style dans un iframe masqué puis appelle `print()`. */
export function printElement(el: HTMLElement, title: string): void {
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument;
  const win = iframe.contentWindow;
  if (!doc || !win) { iframe.remove(); window.print(); return; }
  const styles = Array.from(document.querySelectorAll('link[rel="stylesheet"], style')).map((n) => n.outerHTML).join('');
  const root = document.documentElement;
  doc.open();
  doc.write(`<!doctype html><html lang="fr" data-theme="light" style="${root.getAttribute('style') ?? ''}"><head><meta charset="utf-8"><title>${title}</title>${styles}<style>body{background:#fff;margin:0;padding:24px}@page{margin:14mm}</style></head><body>${el.outerHTML}</body></html>`);
  doc.close();
  setTimeout(() => {
    win.focus();
    win.print();
    setTimeout(() => iframe.remove(), 1500);
  }, 350);
}
