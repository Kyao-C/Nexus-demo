import { ChangeDetectionStrategy, Component, input, model, output } from '@angular/core';
import { MODE_LABEL, OPERATION_TYPE_LABEL, OperationType, STATUS_LABEL, TransportMode } from '../../../../core/models/operations.model';
import { NxIcon } from '../../../../shared/ui';
import { ALL_STATUSES, PRIORITY_OPTIONS } from '../../shared/shipment-meta';
import { ArchiveScope, ShipmentFilters } from './shipments-query';

export interface Option { id: string; name: string }

/** Panneau de filtres dynamiques de la liste des dossiers. */
@Component({
  selector: 'nx-shipment-filters',
  imports: [NxIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card card-pad mb-4 animate-fade-in" aria-label="Filtres">
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label class="block"><span class="label">Statut</span>
          <select class="select select-sm" [value]="filters().status" (change)="set('status', $any($event.target).value)">
            <option value="">Tous les statuts</option>
            @for (s of statuses; track s) { <option [value]="s" [selected]="filters().status === s">{{ statusLabel[s] }}</option> }
          </select>
        </label>
        @if (!typeLocked()) {
          <label class="block"><span class="label">Type d’opération</span>
            <select class="select select-sm" [value]="filters().type" (change)="set('type', $any($event.target).value)">
              <option value="">Tous les types</option>
              @for (t of types; track t) { <option [value]="t" [selected]="filters().type === t">{{ typeLabel[t] }}</option> }
            </select>
          </label>
        }
        <label class="block"><span class="label">Mode de transport</span>
          <select class="select select-sm" [value]="filters().mode" (change)="set('mode', $any($event.target).value)">
            <option value="">Tous les modes</option>
            @for (m of modes; track m) { <option [value]="m" [selected]="filters().mode === m">{{ modeLabel[m] }}</option> }
          </select>
        </label>
        <label class="block"><span class="label">Agence</span>
          <select class="select select-sm" [value]="filters().agencyId" (change)="set('agencyId', $any($event.target).value)">
            <option value="">Toutes les agences</option>
            @for (a of agencies(); track a.id) { <option [value]="a.id" [selected]="filters().agencyId === a.id">{{ a.name }}</option> }
          </select>
        </label>
        <label class="block"><span class="label">Responsable</span>
          <select class="select select-sm" [value]="filters().managerId" (change)="set('managerId', $any($event.target).value)">
            <option value="">Tous les responsables</option>
            @for (m of managers(); track m.id) { <option [value]="m.id" [selected]="filters().managerId === m.id">{{ m.name }}</option> }
          </select>
        </label>
        <label class="block"><span class="label">Priorité</span>
          <select class="select select-sm" [value]="filters().priority" (change)="set('priority', $any($event.target).value)">
            <option value="">Toutes les priorités</option>
            @for (p of priorities; track p.value) { <option [value]="p.value" [selected]="filters().priority === p.value">{{ p.label }}</option> }
          </select>
        </label>
        <label class="block"><span class="label">Archives</span>
          <select class="select select-sm" [value]="filters().archived" (change)="set('archived', $any($event.target).value)">
            <option value="hide" [selected]="filters().archived === 'hide'">Masquer les archivés</option>
            <option value="all" [selected]="filters().archived === 'all'">Inclure les archivés</option>
            <option value="only" [selected]="filters().archived === 'only'">Archivés uniquement</option>
          </select>
        </label>
        <div class="flex items-end">
          <label class="flex h-[34px] cursor-pointer items-center gap-2 text-[13px] font-medium text-ink">
            <input type="checkbox" class="size-4 accent-[var(--brand)]" [checked]="filters().lateOnly" (change)="set('lateOnly', $any($event.target).checked)" />
            Dossiers en retard uniquement
          </label>
        </div>
      </div>
      <div class="mt-3 flex items-center justify-between border-t border-line pt-3 text-xs text-muted">
        <span>{{ count() }} filtre(s) actif(s)</span>
        <button type="button" class="btn btn-ghost btn-sm" [disabled]="count() === 0" (click)="reset.emit()"><nx-icon name="rotate-ccw" [size]="14" />Réinitialiser</button>
      </div>
    </section>
  `,
})
export class ShipmentFilterPanel {
  readonly filters = model.required<ShipmentFilters>();
  readonly agencies = input.required<Option[]>();
  readonly managers = input.required<Option[]>();
  readonly typeLocked = input(false);
  readonly count = input(0);
  readonly reset = output<void>();

  protected readonly statuses = ALL_STATUSES;
  protected readonly statusLabel = STATUS_LABEL;
  protected readonly types = ['import', 'export', 'transport', 'transit'] as OperationType[];
  protected readonly typeLabel = OPERATION_TYPE_LABEL;
  protected readonly modes = ['sea', 'air', 'road', 'rail'] as TransportMode[];
  protected readonly modeLabel = MODE_LABEL;
  protected readonly priorities = PRIORITY_OPTIONS;

  protected set<K extends keyof ShipmentFilters>(key: K, value: ShipmentFilters[K] | ArchiveScope): void {
    this.filters.update((f) => ({ ...f, [key]: value }));
  }
}
