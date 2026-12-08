import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuditEvent, AuditResult } from '../../../core/models/compliance.model';
import { NX_UI, Tone } from '../../../shared/ui';
import { resourceLink } from '../shared/compliance-helpers';

export const RESULT_META: Record<AuditResult, { label: string; tone: Tone }> = {
  success: { label: 'Succès', tone: 'success' },
  denied: { label: 'Refusé', tone: 'warning' },
  failure: { label: 'Échec', tone: 'danger' },
};

/** Détail complet d'un événement d'audit et des événements liés à la même ressource. */
@Component({
  selector: 'cp-audit-drawer',
  imports: [...NX_UI, DatePipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nx-drawer [(open)]="open" title="Événement d’audit" [subtitle]="event()?.action" [width]="520">
      @if (event(); as e) {
        <div class="flex flex-wrap items-center gap-2">
          <nx-badge [tone]="meta[e.result].tone">{{ meta[e.result].label }}</nx-badge>
          @if (inSession()) { <nx-badge tone="cyan">Généré dans cette session</nx-badge> }
        </div>
        <dl class="mt-5 grid grid-cols-2 gap-x-4 gap-y-5 text-[13px]">
          <div><dt class="eyebrow">Date et heure</dt><dd class="mono mt-1 font-medium text-ink">{{ e.at | date: 'dd MMM y, HH:mm:ss' }}</dd></div>
          <div><dt class="eyebrow">Adresse IP</dt><dd class="mono mt-1 font-medium text-ink">{{ e.ip }}</dd></div>
          <div><dt class="eyebrow">Utilisateur</dt><dd class="mt-1 font-medium text-ink">{{ e.userName }}</dd></div>
          <div><dt class="eyebrow">Rôle</dt><dd class="mt-1 font-medium text-ink">{{ e.roleLabel }}</dd></div>
          <div><dt class="eyebrow">Type de ressource</dt><dd class="mt-1 font-medium capitalize text-ink">{{ e.resourceType }}</dd></div>
          <div><dt class="eyebrow">Ressource</dt><dd class="mt-1 font-medium text-ink">
            @if (link(); as l) { <a class="text-brand hover:underline" [routerLink]="l" (click)="open.set(false)">{{ e.resourceLabel }}</a> } @else { {{ e.resourceLabel }} }</dd></div>
          <div class="col-span-2"><dt class="eyebrow">Contexte</dt><dd class="mt-1 rounded-xl bg-surface-2 p-3 text-ink">{{ e.context || 'Aucun contexte complémentaire.' }}</dd></div>
          <div class="col-span-2"><dt class="eyebrow">Identifiant d’événement</dt><dd class="mono mt-1 break-all text-xs text-muted">{{ e.id }}</dd></div>
        </dl>
        <h3 class="eyebrow mt-7 mb-3">Autres événements sur cette ressource ({{ related().length }})</h3>
        @if (!related().length) { <p class="rounded-xl bg-surface-2 p-4 text-[13px] text-muted">Aucun autre événement pour cette ressource.</p> }
        <ol class="space-y-3 border-l border-line pl-4">
          @for (r of related(); track r.id) {
            <li class="relative"><i class="absolute top-1.5 -left-[21px] size-2.5 rounded-full ring-4 ring-surface" [class]="r.result === 'success' ? 'bg-success' : r.result === 'denied' ? 'bg-warning' : 'bg-danger'"></i>
              <p class="text-[13px] font-semibold text-ink">{{ r.action }}</p><p class="text-xs text-muted">{{ r.userName }} · {{ r.at | date: 'dd MMM y, HH:mm' }}</p></li>
          }
        </ol>
      }
      <div footer><button type="button" class="btn btn-secondary" (click)="open.set(false)">Fermer</button></div>
    </nx-drawer>
  `,
})
export class AuditDrawer {
  readonly open = model(false);
  readonly event = input<AuditEvent | null>(null);
  readonly all = input.required<AuditEvent[]>();
  readonly sessionStart = input.required<string>();

  protected readonly meta = RESULT_META;
  protected readonly inSession = computed(() => (this.event()?.at ?? '') >= this.sessionStart());
  protected readonly link = computed(() => { const e = this.event(); return e ? resourceLink(e.resourceType, e.resourceId) : null; });
  protected readonly related = computed(() => {
    const e = this.event();
    return e ? this.all().filter((x) => x.id !== e.id && x.resourceId === e.resourceId && x.resourceType === e.resourceType).slice(0, 8) : [];
  });
}
