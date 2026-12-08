import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MODE_LABEL, OPERATION_TYPE_LABEL, Shipment, TRACKING_STEPS } from '../../../core/models/operations.model';
import { OperationsService } from '../../../core/services/operations.service';
import { NX_UI } from '../../../shared/ui';
import { MODE_ICON } from '../common/ops-utils';
import { etaText, formatCoords, trackInfo } from './tracking.util';

/** Panneau « Transit en direct » de l'expédition sélectionnée (positions simulées, sans GPS réel). */
@Component({
  selector: 'nx-tracking-live',
  imports: [...NX_UI, DatePipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card overflow-hidden">
      <header class="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
        <div class="flex items-center gap-2.5">
          <h2 class="card-title">Transit en direct</h2>
          <span class="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-2 py-0.5 text-[11px] font-semibold text-success"><i class="size-1.5 animate-pulse-soft rounded-full bg-success"></i>Simulation</span>
        </div>
        <span class="chip active"><nx-icon [name]="icon()" [size]="14" />{{ modeLabel() }}</span>
      </header>

      <div class="relative flex items-center justify-between gap-4 overflow-hidden bg-navy px-6 py-6 text-white">
        <div class="relative z-10">
          <p class="mono text-[26px] font-bold tracking-tight">{{ shipment().origin.code }} <span class="mx-1 text-white/40">→</span> {{ shipment().destination.code }}</p>
          <p class="mt-1 text-[12.5px] text-white/70">{{ shipment().goods }} · {{ typeLabel() }} · {{ shipment().containerNo || shipment().packages + ' colis' }}</p>
        </div>
        <nx-icon [name]="icon()" [size]="84" [stroke]="1.1" class="relative z-10 shrink-0 text-white/85" />
        <span class="pointer-events-none absolute -right-10 -bottom-16 size-56 rounded-full bg-white/5"></span>
        <span class="pointer-events-none absolute -top-16 right-24 size-40 rounded-full bg-white/5"></span>
      </div>

      <div class="space-y-5 p-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex min-w-0 items-center gap-3">
            <nx-tone-icon [icon]="icon()" tone="info" [size]="38" />
            <div class="min-w-0">
              <p class="truncate text-[13.5px] font-semibold text-ink">Expédié via {{ shipment().carrier }}</p>
              <p class="truncate text-xs text-muted">Réf. transport {{ shipment().transportRef || '—' }} · Position estimée {{ coords() }}</p>
            </div>
          </div>
          <nx-status kind="shipment" [value]="shipment().status" [late]="late()" />
        </div>

        <div class="grid gap-3 sm:grid-cols-2">
          <div class="rounded-xl border border-line p-3.5">
            <div class="flex items-center justify-between"><p class="mono text-[15px] font-bold">{{ shipment().origin.code }}</p><span class="eyebrow">Départ</span></div>
            <p class="truncate text-xs text-muted">{{ shipment().origin.city }}, {{ shipment().origin.country }}</p>
            <dl class="mt-3 space-y-1.5 text-[12px]">
              <div class="flex justify-between"><dt class="text-muted">Planifié</dt><dd class="mono font-medium text-ink">{{ info().departurePlanned | date: 'dd MMM, HH:mm' }}</dd></div>
              <div class="flex justify-between"><dt class="text-muted">{{ info().departed ? 'Réel' : 'Estimé' }}</dt><dd class="mono font-medium" [class]="info().departureEstimated > info().departurePlanned ? 'text-warning' : 'text-success'">{{ info().departureEstimated | date: 'dd MMM, HH:mm' }}</dd></div>
            </dl>
          </div>
          <div class="rounded-xl border border-line p-3.5">
            <div class="flex items-center justify-between"><p class="mono text-[15px] font-bold">{{ shipment().destination.code }}</p><span class="eyebrow">Arrivée</span></div>
            <p class="truncate text-xs text-muted">{{ shipment().destination.city }}, {{ shipment().destination.country }}</p>
            <dl class="mt-3 space-y-1.5 text-[12px]">
              <div class="flex justify-between"><dt class="text-muted">Planifié</dt><dd class="mono font-medium text-ink">{{ info().arrivalPlanned | date: 'dd MMM, HH:mm' }}</dd></div>
              <div class="flex justify-between"><dt class="text-muted">{{ info().arrived ? 'Réel' : 'Estimé' }}</dt><dd class="mono font-medium" [class]="info().delayHours > 0 ? 'text-warning' : 'text-success'">{{ info().arrivalEstimated | date: 'dd MMM, HH:mm' }}</dd></div>
            </dl>
          </div>
        </div>

        <div>
          <div class="mb-2 flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
            <span class="font-semibold text-ink">Étape : {{ info().currentStep }}</span>
            <span [class]="eta().late ? 'font-semibold text-danger' : 'text-muted'">ETA : <b [class]="eta().late ? 'text-danger' : 'text-ink'">{{ eta().text }}</b></span>
          </div>
          <div class="flex gap-1" role="img" [attr.aria-label]="'Avancement : ' + info().stepsDone + ' étapes sur 6'">
            @for (st of steps; track st.key; let i = $index) {
              <div class="h-2 flex-1 rounded-full transition-colors" [title]="st.label"
                [class]="i < info().stepsDone ? 'bg-success' : i === info().stepsDone ? (late() ? 'bg-danger' : 'bg-brand') : 'bg-line'"></div>
            }
          </div>
          <div class="mt-1.5 hidden justify-between text-[10.5px] text-faint sm:flex">@for (st of steps; track st.key) { <span class="flex-1 truncate text-center">{{ st.label }}</span> }</div>
        </div>

        @if (events().length) {
          <div>
            <p class="eyebrow mb-2">Derniers événements</p>
            <ul class="space-y-2">
              @for (e of events(); track e.id) {
                <li class="flex items-start gap-3 text-[12.5px]">
                  <span class="mt-1.5 size-2 shrink-0 rounded-full bg-brand"></span>
                  <div class="min-w-0 flex-1"><p class="truncate font-medium text-ink">{{ e.title }}</p>@if (e.description) { <p class="truncate text-muted">{{ e.description }}</p> }</div>
                  <time class="shrink-0 text-faint">{{ e.at | ago }}</time>
                </li>
              }
            </ul>
          </div>
        }

        <div class="flex flex-wrap gap-2 border-t border-line pt-4">
          <a class="btn btn-primary" [routerLink]="['/app/operations/shipments', shipment().id]"><nx-icon name="arrow-up-right" [size]="16" />Ouvrir le dossier</a>
          @if (canWrite()) { <button type="button" class="btn btn-secondary" (click)="addEvent.emit()"><nx-icon name="plus" [size]="16" />Ajouter un événement</button> }
        </div>
      </div>
    </section>
  `,
})
export class TrackingLive {
  private readonly ops = inject(OperationsService);
  readonly shipment = input.required<Shipment>();
  readonly canWrite = input(false);
  readonly addEvent = output<void>();

  protected readonly steps = TRACKING_STEPS;
  protected readonly info = computed(() => trackInfo(this.shipment()));
  protected readonly eta = computed(() => etaText(this.info()));
  protected readonly late = computed(() => this.ops.isLate(this.shipment()));
  protected readonly icon = computed(() => MODE_ICON[this.shipment().mode]);
  protected readonly modeLabel = computed(() => MODE_LABEL[this.shipment().mode]);
  protected readonly typeLabel = computed(() => OPERATION_TYPE_LABEL[this.shipment().type]);
  protected readonly coords = computed(() => formatCoords(this.info().position));
  protected readonly events = computed(() => this.ops.timelineFor(this.shipment().id).slice(0, 3));
}
