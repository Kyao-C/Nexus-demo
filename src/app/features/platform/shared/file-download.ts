/** Déclenche le téléchargement d'un fichier généré côté navigateur. */
export function downloadFile(filename: string, content: string, mime = 'text/plain'): void {
  const url = URL.createObjectURL(new Blob([content], { type: `${mime};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Sérialise des lignes en CSV (séparateur « ; », BOM UTF-8 pour Excel). */
export function toCsv(headers: string[], rows: (string | number | null | undefined)[][]): string {
  const esc = (v: string | number | null | undefined) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return '\uFEFF' + [headers, ...rows].map((r) => r.map(esc).join(';')).join('\r\n');
}
