/** Utilitaires de couleur (WCAG 2.x) pour la personnalisation de la marque. */

export const HEX_RE = /^#[0-9a-f]{6}$/i;

export const BRAND_SUGGESTIONS = ['#2563EB', '#0891B2', '#0F766E', '#16A34A', '#D97706', '#EA580C', '#DC2626', '#BE185D', '#7C3AED', '#122B45'];

function channel(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  if (!HEX_RE.test(hex)) return 0;
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Couleur de texte lisible sur la couleur donnée (même règle que le contexte de tenant). */
export function inkFor(hex: string): string {
  if (!HEX_RE.test(hex)) return '#ffffff';
  const n = parseInt(hex.slice(1), 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.68 ? '#0b1220' : '#ffffff';
}

export interface ContrastVerdict { ratio: number; label: string; tone: 'success' | 'warning' | 'danger' }

export function verdict(ratio: number): ContrastVerdict {
  const r = Math.round(ratio * 10) / 10;
  if (ratio >= 4.5) return { ratio: r, label: 'Excellent (AA)', tone: 'success' };
  if (ratio >= 3) return { ratio: r, label: 'Limite (grands textes)', tone: 'warning' };
  return { ratio: r, label: 'Insuffisant', tone: 'danger' };
}
