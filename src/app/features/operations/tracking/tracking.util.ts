import { Shipment, TRACKING_STEPS, trackingStepsDone } from '../../../core/models/operations.model';
import { arcPoints } from '../../../shared/ui';
import { hashOf } from '../common/ops-utils';

const HOUR = 3_600_000;

export interface TrackInfo {
  /** Part du trajet géographique parcourue (0..1) — simulée, aucun GPS réel. */
  geo: number;
  position: [number, number];
  stepsDone: number;
  currentStep: string;
  departurePlanned: number;
  departureEstimated: number;
  departed: boolean;
  arrivalPlanned: number;
  arrivalEstimated: number;
  arrived: boolean;
  delayHours: number;
  /** Millisecondes restantes avant l'arrivée estimée (négatif = en retard). */
  remainingMs: number;
}

/** Position et horaires estimés d'une expédition, déterministes par dossier. */
export function trackInfo(s: Shipment, now = Date.now()): TrackInfo {
  const h = hashOf(s.id + s.reference);
  const stepsDone = trackingStepsDone(s.status);
  const departed = !['draft', 'opened', 'on_hold'].includes(s.status);
  const arrived = ['arrived', 'customs', 'released', 'unloading', 'delivered', 'closed'].includes(s.status);
  const geo = arrived ? 1 : departed ? 0.18 + ((h % 1000) / 1000) * 0.6 : 0.02;
  const pts = arcPoints([s.origin.lat, s.origin.lng], [s.destination.lat, s.destination.lng]);
  const position = pts[Math.round(geo * (pts.length - 1))];

  const departurePlanned = Date.parse(s.openedAt + 'T00:00:00Z') + (2 * 24 + 6 + (h % 12)) * HOUR;
  const depShift = ((h >> 3) % 7 - 2) * HOUR;
  const departureEstimated = departurePlanned + depShift;
  const arrivalPlanned = Date.parse(s.eta + 'T00:00:00Z') + (8 + ((h >> 5) % 9)) * HOUR;
  const delayHours = ((h >> 7) % 40) - 8;
  const arrivalEstimated = arrivalPlanned + delayHours * HOUR;

  return {
    geo, position, stepsDone, departed, arrived,
    currentStep: TRACKING_STEPS[Math.min(stepsDone, TRACKING_STEPS.length - 1)].label,
    departurePlanned, departureEstimated, arrivalPlanned, arrivalEstimated, delayHours,
    remainingMs: arrivalEstimated - now,
  };
}

/** « Dans 3 j 4 h » / « Retard de 2 j » / « Arrivé ». */
export function etaText(info: TrackInfo): { text: string; late: boolean } {
  if (info.arrived) return { text: 'Arrivé à destination', late: false };
  const abs = Math.abs(info.remainingMs);
  const d = Math.floor(abs / 86_400_000);
  const hrs = Math.floor((abs % 86_400_000) / HOUR);
  const span = d > 0 ? `${d} j ${hrs} h` : `${hrs} h`;
  return info.remainingMs < 0 ? { text: `Retard de ${span}`, late: true } : { text: `Dans ${span}`, late: false };
}

export function formatCoords(p: [number, number]): string {
  const lat = `${Math.abs(p[0]).toFixed(2)}° ${p[0] >= 0 ? 'N' : 'S'}`;
  const lng = `${Math.abs(p[1]).toFixed(2)}° ${p[1] >= 0 ? 'E' : 'O'}`;
  return `${lat}, ${lng}`;
}
