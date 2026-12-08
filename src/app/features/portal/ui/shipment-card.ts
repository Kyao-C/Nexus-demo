import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Shipment } from '../../../core/models/operations.model';
import { NX_UI } from '../../../shared/ui';
import { PortalService } from '../portal.service';
import { etaLabel, modeIcon, routeFraction } from '../tracking';

/** Carte dépliable d'un dossier : résumé, avancement, derniers événements visibles par le client. */
@Component({
  selector: 'nx-portal-shipment-card',
  imports: [RouterLink, DatePipe, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="card overflow-hidden transition-shadow" [class.!border-brand]="expanded()" [class.shadow-card]="expanded()">
      <button type="button" class="flex w-full items-center gap-3 p-4 text-left" [attr.aria-expanded]="expanded()" (click)="toggle.emit(shipment().id)">
        <nx-tone-icon [icon]="icon()" [tone]="expanded() ? 'info' : 'neutral'" [size]="40" />
        <span class="min-w-0 flex-1">
          <span class="block text-[11px] text-muted">Dossier</span>
          <b class="mono block text-[14px] text-ink">{{ shipment().reference }}</b>
          <span class="block truncate text-xs text-muted">{{ shipment().origin.city }} → {{ shipment().destination.city }}</span>
        </span>
        <nx-status kind="shipment" [value]="shipment().status" />
        <nx-icon name="chevron-down" [size]="18" class="text-faint transition-transform" [class.rotate-180]="expanded()" />
      </button>

      @if (expanded()) {
        <div class="animate-fade-in border-t border-line px-4 pt-4 pb-3">
          <div class="mb-1 flex items-center justify-between text-xs text-muted"><span>{{ shipment().origin.code }}</span><b class="text-brand">{{ eta() }}</b><span>{{ shipment().destination.code }}</span></div>
          <nx-progress [value]="fraction() * 100" />
          <p class="mt-1.5 text-xs text-muted">{{ shipment().goods }} · {{ shipment().packages }} colis · {{ shipment().weightKg }} kg</p>

          <ol class="mt-4 space-y-3 border-l-2 border-line pl-4">
            @for (e of events(); track e.id; let first = $first) {
              <li class="relative">
                <span class="absolute top-1 -left-[23px] size-3 rounded-full border-2 border-surface" [class]="first ? 'bg-brand ring-4 ring-brand/15' : 'bg-faint'"></span>
                <p class="text-[11px] text-faint">{{ e.at | date: 'dd MMM y, HH:mm' }}</p>
                <p class="text-[13px] font-semibold text-ink">{{ e.title }}</p>
                @if (e.location) { <p class="text-xs text-muted">{{ e.location }}</p> }
              </li>
            } @empty { <li class="text-xs text-muted">Aucun événement publié pour le moment.</li> }
          </ol>
        </div>
        <footer class="flex items-center gap-3 border-t border-line bg-surface-2 px-4 py-3">
          @if (manager(); as m) {
            <nx-avatar [text]="m.firstName[0] + m.lastName[0]" [color]="m.avatarColor" [size]="34" />
            <span class="min-w-0 flex-1 leading-tight"><span class="block text-[11px] text-muted">Gestionnaire</span><b class="block truncate text-[13px] text-ink">{{ m.firstName }} {{ m.lastName }}</b></span>
          } @else { <span class="flex-1"></span> }
          <button type="button" class="btn btn-secondary btn-icon btn-sm" aria-label="Contacter le gestionnaire" (click)="portal.openContact(shipment().id)"><nx-icon name="message-circle" [size]="16" /></button>
          <a [routerLink]="['/portal/shipments', shipment().id]" class="btn btn-primary btn-sm">Suivi détaillé</a>
        </footer>
      }
    </article>
  `,
})
export class PortalShipmentCard {
  protected readonly portal = inject(PortalService);
  readonly shipment = input.required<Shipment>();
  readonly expanded = input(false);
  readonly toggle = output<string>();

  protected readonly icon = computed(() => modeIcon(this.shipment().mode));
  protected readonly eta = computed(() => etaLabel(this.shipment()));
  protected readonly fraction = computed(() => routeFraction(this.shipment()));
  protected readonly events = computed(() => this.portal.events(this.shipment().id).slice(0, 4));
  protected readonly manager = computed(() => this.portal.managerFor(this.shipment()));
}
