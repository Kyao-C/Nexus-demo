import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { MODE_LABEL, OPERATION_TYPE_LABEL } from '../../core/models/operations.model';
import { OperationsService } from '../../core/services/operations.service';
import { IdentityService } from '../../core/services/audit-notification-identity.service';
import { NX_UI } from '../../shared/ui';
import { MobilityService } from './mobility.service';
import { MobHeader } from './mob-header';

/** Détail d'une opération : itinéraire, client, marchandise, contact, timeline courte et actions terrain. */
@Component({
  selector: 'mob-operation-detail',
  imports: [...NX_UI, DatePipe, DecimalPipe, MobHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (s(); as s) {
      <div class="mob-screen">
        <mob-header [title]="s.reference" [subtitle]="ops.clientName(s.clientId)" [backable]="true" (back)="mob.back()">
          <nx-status kind="shipment" [value]="s.status" [late]="ops.isLate(s)" />
        </mob-header>

        <div class="space-y-3 px-4 pb-6">
          <div class="mob-card p-4">
            <div class="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-faint"><span>Itinéraire</span><span>{{ modeLabel() }} · {{ typeLabel() }}</span></div>
            <div class="mt-3 flex items-stretch gap-3">
              <div class="flex flex-col items-center py-1"><span class="size-3 rounded-full border-2 border-brand bg-surface"></span><span class="my-1 w-px flex-1 bg-line"></span><span class="size-3 rounded-full bg-brand"></span></div>
              <div class="flex flex-1 flex-col justify-between gap-4">
                <div><p class="text-[15px] font-semibold text-ink">{{ s.origin.city }}</p><p class="text-[12px] text-muted">{{ s.origin.country }} · {{ s.origin.code }}</p></div>
                <div><p class="text-[15px] font-semibold text-ink">{{ s.destination.city }}</p><p class="text-[12px] text-muted">{{ s.destination.country }} · ETA {{ s.eta | date: 'dd MMM y' }}</p></div>
              </div>
            </div>
            <a class="mob-btn mob-btn-soft mt-4" [href]="routeUrl()" target="_blank" rel="noopener noreferrer"><nx-icon name="navigation" [size]="18" />Ouvrir l’itinéraire</a>
          </div>

          <div class="mob-card divide-y divide-line">
            <div class="flex items-center gap-3 p-4">
              <nx-avatar [text]="clientInitials()" [size]="42" />
              <div class="min-w-0 flex-1">
                <p class="truncate text-[14.5px] font-semibold text-ink">{{ ops.clientName(s.clientId) }}</p>
                <p class="truncate text-[12.5px] text-muted">{{ client()?.contactName }} · {{ client()?.city }}</p>
              </div>
              @if (client()?.phone; as phone) {
                <a class="grid size-12 flex-none place-items-center rounded-full bg-success/10 text-success active:scale-95" [href]="'tel:' + phoneDigits(phone)" aria-label="Appeler le contact client"><nx-icon name="phone" [size]="20" /></a>
              }
            </div>
            <dl class="grid grid-cols-2 gap-x-4 gap-y-3 p-4 text-[13px]">
              <div class="col-span-2"><dt class="text-[11px] font-semibold uppercase tracking-wide text-faint">Marchandise</dt><dd class="mt-0.5 font-medium text-ink">{{ s.goods }}</dd></div>
              <div><dt class="text-[11px] font-semibold uppercase tracking-wide text-faint">Colis</dt><dd class="mt-0.5 font-medium text-ink">{{ s.packages }}</dd></div>
              <div><dt class="text-[11px] font-semibold uppercase tracking-wide text-faint">Poids</dt><dd class="mt-0.5 font-medium text-ink">{{ s.weightKg | number: '1.0-0' }} kg</dd></div>
              @if (s.containerNo) { <div><dt class="text-[11px] font-semibold uppercase tracking-wide text-faint">Conteneur</dt><dd class="mono mt-0.5 font-medium text-ink">{{ s.containerNo }}</dd></div> }
              <div><dt class="text-[11px] font-semibold uppercase tracking-wide text-faint">Transporteur</dt><dd class="mt-0.5 font-medium text-ink">{{ s.carrier }}</dd></div>
              <div><dt class="text-[11px] font-semibold uppercase tracking-wide text-faint">Échéance</dt><dd class="mt-0.5 font-medium" [class.text-danger]="ops.isLate(s)">{{ s.dueAt | date: 'dd MMM y' }}</dd></div>
              <div><dt class="text-[11px] font-semibold uppercase tracking-wide text-faint">Responsable</dt><dd class="mt-0.5 font-medium text-ink">{{ identity.fullName(s.managerId) }}</dd></div>
            </dl>
          </div>

          <div class="mob-card p-4">
            <p class="mb-3 text-[11px] font-semibold uppercase tracking-wide text-faint">Dernières étapes</p>
            <ol class="space-y-3.5">
              @for (e of events(); track e.id) {
                <li class="flex gap-3">
                  <span class="mt-1.5 size-2.5 flex-none rounded-full bg-brand"></span>
                  <div class="min-w-0"><p class="text-[13.5px] font-semibold text-ink">{{ e.title }}</p><p class="text-[12px] text-muted">{{ e.at | date: 'dd MMM, HH:mm' }}{{ e.location ? ' · ' + e.location : '' }}</p></div>
                </li>
              } @empty { <li class="text-[13px] text-muted">Aucun évènement enregistré.</li> }
            </ol>
          </div>

          <div class="grid grid-cols-2 gap-3 pt-1">
            @if (canUpdate()) {
              <button type="button" class="mob-btn mob-btn-primary col-span-2" (click)="mob.sheet.set('status')"><nx-icon name="refresh-cw" [size]="18" />Mettre à jour le statut</button>
              <button type="button" class="mob-btn mob-btn-soft col-span-2" (click)="mob.sheet.set('proof')"><nx-icon name="package-check" [size]="18" />Preuve de livraison</button>
            }
            <button type="button" class="mob-btn" (click)="mob.go('photo')"><nx-icon name="camera" [size]="18" />Photos</button>
            <button type="button" class="mob-btn mob-btn-warn" (click)="mob.go('incidents')"><nx-icon name="triangle-alert" [size]="18" />Incident</button>
          </div>
        </div>
      </div>
    } @else {
      <div class="mob-screen">
        <mob-header title="Opération" [backable]="true" (back)="mob.back()" />
        <nx-empty icon="package-search" title="Dossier introuvable" text="Ce dossier n’est plus disponible pour cette entreprise.">
          <button type="button" class="mob-btn mob-btn-soft" (click)="mob.back()">Retour aux missions</button>
        </nx-empty>
      </div>
    }
  `,
})
export class MobOperationDetail {
  protected readonly mob = inject(MobilityService);
  protected readonly ops = inject(OperationsService);
  protected readonly identity = inject(IdentityService);

  protected readonly s = this.mob.selected;
  protected readonly client = computed(() => this.ops.clientById(this.s()?.clientId));
  protected readonly clientInitials = computed(() => (this.client()?.name ?? '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase());
  protected readonly events = computed(() => { const s = this.s(); return s ? this.ops.timelineFor(s.id).slice(0, 4) : []; });
  protected readonly modeLabel = computed(() => { const s = this.s(); return s ? MODE_LABEL[s.mode] : ''; });
  protected readonly typeLabel = computed(() => { const s = this.s(); return s ? OPERATION_TYPE_LABEL[s.type] : ''; });
  protected readonly canUpdate = computed(() => { const s = this.s(); return !!s && !['closed', 'cancelled', 'draft'].includes(s.status); });
  protected readonly routeUrl = computed(() => {
    const s = this.s();
    if (!s) return '';
    return `https://www.google.com/maps/dir/?api=1&origin=${s.origin.lat},${s.origin.lng}&destination=${s.destination.lat},${s.destination.lng}`;
  });

  protected phoneDigits(phone: string): string { return phone.replace(/[^+\d]/g, ''); }
}
