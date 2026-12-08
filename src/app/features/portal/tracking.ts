import { Shipment } from '../../core/models/operations.model';
import { arcPoints } from '../../shared/ui';

const DAY = 86_400_000;
const ARRIVED = ['arrived', 'customs', 'released', 'unloading', 'delivered', 'closed'];

/** Distance à vol d'oiseau entre l'origine et la destination (km, formule de haversine). */
export function distanceKm(s: Shipment): number {
  const rad = (d: number): number => (d * Math.PI) / 180;
  const dLat = rad(s.destination.lat - s.origin.lat);
  const dLng = rad(s.destination.lng - s.origin.lng);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(s.origin.lat)) * Math.cos(rad(s.destination.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(12_742 * Math.asin(Math.sqrt(a)));
}

/** Fraction (0..1) du trajet parcourue, estimée à partir des dates et du statut. */
export function routeFraction(s: Shipment): number {
  if (ARRIVED.includes(s.status)) return 1;
  if (s.status !== 'in_transit') return 0;
  const start = Date.parse(s.openedAt);
  const end = Date.parse(s.eta);
  const frac = end > start ? (Date.now() - start) / (end - start) : 0.5;
  return Math.max(0.08, Math.min(0.92, frac));
}

/** Position estimée sur la trajectoire (même courbe que celle tracée par la carte). */
export function estimatedPosition(s: Shipment): [number, number] {
  const pts = arcPoints([s.origin.lat, s.origin.lng], [s.destination.lat, s.destination.lng]);
  return pts[Math.round(routeFraction(s) * (pts.length - 1))];
}

export function daysUntil(iso: string): number {
  return Math.round((Date.parse(iso) - Date.parse(new Date().toISOString().slice(0, 10))) / DAY);
}

export function modeIcon(mode: Shipment['mode']): string {
  return { sea: 'ship', air: 'plane', road: 'truck', rail: 'train' }[mode];
}

/** Libellé court de l'ETA : « dans 4 jours », « livré », « en retard de 2 jours »… */
export function etaLabel(s: Shipment): string {
  if (s.status === 'delivered' || s.status === 'closed') return 'Livré';
  const d = daysUntil(s.eta);
  if (d === 0) return "Aujourd'hui";
  if (d === 1) return 'Demain';
  return d > 0 ? `Dans ${d} jours` : `Retard de ${-d} j`;
}
