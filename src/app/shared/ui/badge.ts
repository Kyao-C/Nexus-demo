import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NxIcon } from './icon';

export type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'cyan' | 'violet';

const TONE_CLASS: Record<Tone, string> = {
  neutral: '', success: 'badge-success', warning: 'badge-warning', danger: 'badge-danger', info: 'badge-info', cyan: 'badge-cyan', violet: 'badge-violet',
};

@Component({
  selector: 'nx-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="badge" [class]="cls()"><ng-content /></span>`,
})
export class NxBadge {
  readonly tone = input<Tone>('neutral');
  readonly plain = input(false);
  protected readonly cls = computed(() => `${TONE_CLASS[this.tone()]} ${this.plain() ? 'badge-plain' : ''}`);
}

/** Cartographie statut → libellé + couleur, pour tous les types de ressources. */
export type StatusKind = 'shipment' | 'invoice' | 'expense' | 'document' | 'incident' | 'severity' | 'priority' | 'validation' | 'quote' | 'claim' | 'tenant' | 'user' | 'control' | 'nc' | 'action' | 'procedure' | 'habilitation' | 'client' | 'run';

const MAPS: Record<StatusKind, Record<string, [string, Tone]>> = {
  shipment: {
    draft: ['Brouillon', 'neutral'], opened: ['Ouvert', 'info'], in_transit: ['En transit', 'info'], arrived: ['Arrivé', 'cyan'], customs: ['En douane', 'warning'], released: ['Mainlevée', 'cyan'],
    unloading: ['Déchargement', 'violet'], delivered: ['Livré', 'success'], closed: ['Clôturé', 'success'], on_hold: ['En attente', 'warning'], cancelled: ['Annulé', 'neutral'], late: ['En retard', 'danger'],
  },
  invoice: { draft: ['Brouillon', 'neutral'], sent: ['Envoyée', 'info'], partial: ['Partielle', 'warning'], paid: ['Payée', 'success'], overdue: ['En retard', 'danger'], cancelled: ['Annulée', 'neutral'] },
  expense: { draft: ['Brouillon', 'neutral'], pending_approval: ['À valider', 'warning'], approved: ['Approuvée', 'info'], paid: ['Payée', 'success'], rejected: ['Rejetée', 'danger'] },
  document: { valid: ['Valide', 'success'], pending: ['En attente', 'warning'], missing: ['Manquant', 'danger'], expired: ['Expiré', 'danger'], rejected: ['Rejeté', 'danger'] },
  incident: { open: ['Ouvert', 'danger'], investigating: ['En analyse', 'warning'], resolved: ['Résolu', 'success'], closed: ['Clôturé', 'neutral'] },
  severity: { low: ['Faible', 'neutral'], medium: ['Moyenne', 'warning'], high: ['Élevée', 'danger'], critical: ['Critique', 'danger'] },
  priority: { low: ['Basse', 'neutral'], normal: ['Normale', 'info'], high: ['Haute', 'warning'], urgent: ['Urgente', 'danger'] },
  validation: { pending: ['En attente', 'warning'], approved: ['Approuvée', 'success'], rejected: ['Rejetée', 'danger'], waiting: ['À venir', 'neutral'] },
  quote: { new: ['Nouveau', 'info'], in_progress: ['En cours', 'warning'], sent: ['Envoyé', 'cyan'], accepted: ['Accepté', 'success'], rejected: ['Refusé', 'danger'] },
  claim: { open: ['Ouverte', 'danger'], in_review: ['En analyse', 'warning'], resolved: ['Résolue', 'success'], rejected: ['Rejetée', 'neutral'] },
  tenant: { active: ['Actif', 'success'], trial: ['Essai', 'warning'], suspended: ['Suspendu', 'danger'] },
  user: { active: ['Actif', 'success'], invited: ['Invité', 'warning'], suspended: ['Suspendu', 'danger'] },
  control: { pass: ['Conforme', 'success'], partial: ['Partiel', 'warning'], fail: ['Non conforme', 'danger'], planned: ['Planifié', 'neutral'] },
  nc: { open: ['Ouverte', 'danger'], analysis: ['En analyse', 'warning'], action: ['Action en cours', 'info'], closed: ['Clôturée', 'success'] },
  action: { planned: ['Planifiée', 'neutral'], in_progress: ['En cours', 'info'], done: ['Terminée', 'success'], late: ['En retard', 'danger'] },
  procedure: { active: ['Active', 'success'], draft: ['Brouillon', 'neutral'], review: ['En revue', 'warning'], retired: ['Retirée', 'neutral'] },
  habilitation: { valid: ['Valide', 'success'], expiring: ['Expire bientôt', 'warning'], expired: ['Expirée', 'danger'] },
  client: { active: ['Actif', 'success'], prospect: ['Prospect', 'info'], inactive: ['Inactif', 'neutral'] },
  run: { success: ['Succès', 'success'], warning: ['À vérifier', 'warning'], failed: ['Échec', 'danger'] },
};

export function statusMeta(kind: StatusKind, value: string): { label: string; tone: Tone } {
  const hit = MAPS[kind]?.[value];
  return hit ? { label: hit[0], tone: hit[1] } : { label: value, tone: 'neutral' };
}

@Component({
  selector: 'nx-status',
  imports: [NxBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<nx-badge [tone]="meta().tone">{{ meta().label }}</nx-badge>`,
})
export class NxStatus {
  readonly kind = input.required<StatusKind>();
  readonly value = input.required<string>();
  /** Force l'affichage « En retard » pour un dossier échu. */
  readonly late = input(false);
  protected readonly meta = computed(() => (this.late() && this.kind() === 'shipment' ? statusMeta('shipment', 'late') : statusMeta(this.kind(), this.value())));
}

@Component({
  selector: 'nx-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="inline-grid shrink-0 place-items-center rounded-full font-bold text-white select-none" [style.width.px]="size()" [style.height.px]="size()" [style.background]="color()" [style.font-size.px]="size() * 0.38">{{ text() }}</span>`,
})
export class NxAvatar {
  readonly text = input.required<string>();
  readonly color = input('#2563EB');
  readonly size = input(32);
}

@Component({
  selector: 'nx-progress',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="h-1.5 w-full overflow-hidden rounded-full bg-line"><div class="h-full rounded-full transition-all duration-500" [style.width.%]="clamped()" [style.background]="color()"></div></div>`,
})
export class NxProgress {
  readonly value = input.required<number>();
  readonly color = input('var(--brand)');
  protected readonly clamped = computed(() => Math.max(0, Math.min(100, this.value())));
}

@Component({
  selector: 'nx-tone-icon',
  imports: [NxIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="inline-grid shrink-0 place-items-center rounded-xl" [style.width.px]="size()" [style.height.px]="size()" [style.color]="fg()" [style.background]="bg()"><nx-icon [name]="icon()" [size]="size() * 0.5" /></span>`,
})
export class NxToneIcon {
  readonly icon = input.required<string>();
  readonly tone = input<Tone>('info');
  readonly size = input(38);
  protected readonly fg = computed(() => toneColor(this.tone()));
  protected readonly bg = computed(() => `color-mix(in srgb, ${toneColor(this.tone())} 12%, transparent)`);
}

export function toneColor(tone: Tone): string {
  return { neutral: 'var(--muted)', success: 'var(--success)', warning: 'var(--warning)', danger: 'var(--danger)', info: 'var(--brand)', cyan: 'var(--cyan)', violet: 'var(--violet)' }[tone];
}
