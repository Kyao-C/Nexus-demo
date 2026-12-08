import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, model, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MODE_LABEL, Partner } from '../../../core/models/operations.model';
import { AuthService } from '../../../core/services/auth.service';
import { OperationsService } from '../../../core/services/operations.service';
import { NX_UI } from '../../../shared/ui';
import { MODE_ICON } from '../common/ops-utils';

export function stars(rating: number): string {
  const n = Math.max(0, Math.min(5, Math.round(rating)));
  return '★'.repeat(n) + '☆'.repeat(5 - n);
}

/** Fiche partenaire : coordonnées, performance et dossiers où il intervient comme transporteur. */
@Component({
  selector: 'nx-partner-drawer',
  imports: [...NX_UI, DatePipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nx-drawer [(open)]="open" [title]="partner()?.name ?? 'Partenaire'" [subtitle]="partner()?.category" [width]="540">
      @if (partner(); as p) {
        <div class="space-y-5">
          <div class="flex flex-wrap items-center gap-3">
            <nx-badge [tone]="p.status === 'active' ? 'success' : 'neutral'">{{ p.status === 'active' ? 'Actif' : 'Inactif' }}</nx-badge>
            <span class="text-[15px] tracking-wider text-warning" [attr.aria-label]="'Note ' + p.rating + ' sur 5'">{{ starText() }}</span>
            <b class="mono text-[13px] text-ink">{{ p.rating }}/5</b>
          </div>
          <dl class="grid gap-x-6 gap-y-3 text-[13px] sm:grid-cols-2">
            <div><dt class="text-xs text-muted">Contact</dt><dd class="font-medium text-ink">{{ p.contactName }}</dd></div>
            <div><dt class="text-xs text-muted">Pays</dt><dd class="font-medium text-ink">{{ p.country }}</dd></div>
            <div><dt class="text-xs text-muted">E-mail</dt><dd><a class="font-medium text-brand hover:underline" [href]="'mailto:' + p.email">{{ p.email }}</a></dd></div>
            <div><dt class="text-xs text-muted">Téléphone</dt><dd><a class="font-medium text-brand hover:underline" [href]="'tel:' + p.phone">{{ p.phone || '—' }}</a></dd></div>
          </dl>
          <div class="grid grid-cols-3 gap-3">
            <div class="rounded-xl border border-line p-3"><p class="eyebrow">Dossiers</p><p class="mono mt-1 text-lg font-bold text-ink">{{ shipments().length }}</p></div>
            <div class="rounded-xl border border-line p-3"><p class="eyebrow">En cours</p><p class="mono mt-1 text-lg font-bold text-ink">{{ activeCount() }}</p></div>
            <div class="rounded-xl border border-line p-3"><p class="eyebrow">En retard</p><p class="mono mt-1 text-lg font-bold" [class]="lateCount() ? 'text-danger' : 'text-ink'">{{ lateCount() }}</p></div>
          </div>
          <div>
            <h3 class="card-title mb-2">Dossiers confiés</h3>
            <ul class="divide-y divide-line rounded-xl border border-line">
              @for (s of shipments(); track s.id) {
                <li>
                  <a class="flex items-center gap-3 px-3.5 py-2.5 transition-colors hover:bg-surface-2" [routerLink]="['/app/operations/shipments', s.id]">
                    <nx-tone-icon [icon]="icon(s.mode)" tone="info" [size]="32" />
                    <div class="min-w-0 flex-1"><p class="mono truncate text-[13px] font-semibold text-ink">{{ s.reference }}</p><p class="truncate text-xs text-muted">{{ modeLabel[s.mode] }} · {{ s.origin.code }} → {{ s.destination.code }} · ETA {{ s.eta | date: 'dd MMM' }}</p></div>
                    <nx-status kind="shipment" [value]="s.status" [late]="ops.isLate(s)" />
                  </a>
                </li>
              } @empty { <li><nx-empty icon="truck" title="Aucun dossier" text="Ce partenaire n’est transporteur d’aucun dossier." /></li> }
            </ul>
          </div>
        </div>
      }
      <div footer>
        @if (partner() && canWrite()) { <button type="button" class="btn btn-primary" (click)="edit.emit(partner()!)"><nx-icon name="pencil" [size]="16" />Modifier</button> }
        @else { <button type="button" class="btn btn-secondary" (click)="open.set(false)">Fermer</button> }
      </div>
    </nx-drawer>
  `,
})
export class PartnerDrawer {
  protected readonly ops = inject(OperationsService);
  private readonly auth = inject(AuthService);

  readonly open = model(false);
  readonly partner = input<Partner | null>(null);
  readonly edit = output<Partner>();

  protected readonly modeLabel = MODE_LABEL;
  protected readonly canWrite = computed(() => this.auth.can('operations:write'));
  protected readonly starText = computed(() => stars(this.partner()?.rating ?? 0));
  protected readonly shipments = computed(() => {
    const name = this.partner()?.name;
    return this.ops.shipments().filter((s) => s.carrier === name).sort((a, b) => b.openedAt.localeCompare(a.openedAt));
  });
  protected readonly activeCount = computed(() => this.shipments().filter((s) => ['opened', 'in_transit', 'arrived', 'customs', 'released', 'unloading'].includes(s.status)).length);
  protected readonly lateCount = computed(() => this.shipments().filter((s) => this.ops.isLate(s)).length);
  protected icon(mode: keyof typeof MODE_ICON): string { return MODE_ICON[mode]; }
}
