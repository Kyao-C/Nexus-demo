import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { ROLE_BY_KEY } from '../../../../core/data/seed-catalog';
import { ACTIVE_STATUSES } from '../../../../core/services/operations.service';
import { NX_UI } from '../../../../shared/ui';
import { WizardState } from './wizard-state';

/** Étape 6 — Responsable, agent de terrain et agence en charge du dossier. */
@Component({
  selector: 'nx-step-assignment',
  imports: [...NX_UI, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form [formGroup]="g" class="space-y-6">
      <section>
        <p class="label">Responsable du dossier *</p>
        <div class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          @for (u of staff(); track u.id) {
            <button type="button" class="flex items-center gap-3 rounded-xl border p-3 text-left transition-colors" [class]="managerId() === u.id ? 'border-brand bg-brand-soft' : 'border-line hover:bg-surface-2'" (click)="pickManager(u.id)">
              <nx-avatar [text]="w.identity.initials(u.id)" [color]="u.avatarColor" [size]="38" />
              <span class="min-w-0 flex-1"><span class="block truncate text-[13.5px] font-semibold text-ink">{{ u.firstName }} {{ u.lastName }}</span><span class="block truncate text-xs text-muted">{{ roleLabel(u.roleKey) }}</span></span>
              <span class="shrink-0 text-right"><span class="mono block text-sm font-bold text-ink">{{ load(u.id) }}</span><span class="block text-[10.5px] text-muted">en cours</span></span>
            </button>
          }
        </div>
        @if (w.showError(g.controls.managerId)) { <p class="error">Désignez un responsable pour ce dossier.</p> }
      </section>

      <section class="grid gap-4 md:grid-cols-2">
        <div>
          <label class="label" for="a-agent">Agent de transit / terrain</label>
          <select id="a-agent" class="select" formControlName="agentId">
            <option value="">Aucun pour le moment</option>
            @for (u of agents(); track u.id) { <option [value]="u.id">{{ u.firstName }} {{ u.lastName }} — {{ roleLabel(u.roleKey) }}</option> }
          </select>
          <p class="hint">L’agent verra le dossier dans Nexus Mobility.</p>
        </div>
        <div>
          <label class="label" for="a-agency">Agence / site *</label>
          <select id="a-agency" class="select" formControlName="agencyId">
            <option value="">Sélectionner…</option>
            @for (a of w.agencies(); track a.id) { <option [value]="a.id">{{ a.name }} — {{ a.city }}</option> }
          </select>
          @if (w.showError(g.controls.agencyId)) { <p class="error">Sélectionnez l’agence en charge.</p> }
        </div>
      </section>
    </form>
  `,
})
export class StepAssignment {
  protected readonly w = inject(WizardState);
  protected readonly g = this.w.form.controls.assignment;
  protected readonly staff = this.w.identity.staff;
  protected readonly managerId = computed(() => this.w.value().assignment.managerId);
  protected readonly agents = computed(() => this.staff().filter((u) => u.roleKey === 'transit_agent' || u.roleKey === 'field_agent'));

  private readonly loads = computed(() => {
    const map = new Map<string, number>();
    for (const s of this.w.ops.liveShipments()) if (ACTIVE_STATUSES.includes(s.status)) map.set(s.managerId, (map.get(s.managerId) ?? 0) + 1);
    return map;
  });

  protected load(userId: string): number { return this.loads().get(userId) ?? 0; }
  protected roleLabel(key: keyof typeof ROLE_BY_KEY): string { return ROLE_BY_KEY[key].label; }
  protected pickManager(id: string): void { this.g.controls.managerId.setValue(id); this.g.markAsDirty(); }
}
