import { ChangeDetectionStrategy, Component, computed, effect, inject, input, model, output } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { Priority, Shipment } from '../../../../core/models/operations.model';
import { ROLE_BY_KEY } from '../../../../core/data/seed-catalog';
import { IdentityService } from '../../../../core/services/audit-notification-identity.service';
import { OperationsService } from '../../../../core/services/operations.service';
import { TenantContextService } from '../../../../core/services/tenant-context.service';
import { ToastService } from '../../../../core/services/ui.service';
import { NX_UI } from '../../../../shared/ui';
import { PRIORITY_OPTIONS } from '../../shared/shipment-meta';

/** Modification rapide d'un dossier : échéance, priorité, responsable et agence (Reactive Form). */
@Component({
  selector: 'nx-shipment-edit-drawer',
  imports: [...NX_UI, ReactiveFormsModule, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nx-drawer [(open)]="open" title="Modifier le dossier" [subtitle]="shipment()?.reference ?? ''" [width]="480">
      @if (shipment(); as s) {
        <div class="mb-5 flex items-center gap-3 rounded-xl border border-line bg-surface-2 p-3.5">
          <nx-tone-icon icon="package" tone="info" [size]="40" />
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm font-semibold text-ink">{{ ops.clientName(s.clientId) }}</p>
            <p class="truncate text-xs text-muted">{{ s.goods }} · ouvert le {{ s.openedAt | date: 'dd MMM y' }}</p>
          </div>
          <nx-status kind="shipment" [value]="s.status" [late]="ops.isLate(s)" />
        </div>

        <form id="shipment-edit-form" [formGroup]="form" (ngSubmit)="save()" class="space-y-4" novalidate>
          <div>
            <label class="label" for="se-due">Échéance</label>
            <input id="se-due" class="input" type="date" formControlName="dueAt" [min]="s.openedAt" />
            @if (form.controls.dueAt.touched && form.controls.dueAt.errors; as err) {
              <p class="error">{{ err['required'] ? 'L’échéance est obligatoire.' : 'L’échéance ne peut pas précéder l’ouverture du dossier.' }}</p>
            }
          </div>
          <div>
            <label class="label" for="se-prio">Priorité</label>
            <select id="se-prio" class="select" formControlName="priority">
              @for (p of priorities; track p.value) { <option [value]="p.value">{{ p.label }}</option> }
            </select>
          </div>
          <div>
            <label class="label" for="se-manager">Responsable du dossier</label>
            <select id="se-manager" class="select" formControlName="managerId">
              <option value="">Sélectionner…</option>
              @for (m of managers(); track m.id) { <option [value]="m.id">{{ m.name }}</option> }
            </select>
            @if (form.controls.managerId.touched && form.controls.managerId.errors) { <p class="error">Choisissez un responsable.</p> }
          </div>
          <div>
            <label class="label" for="se-agency">Agence</label>
            <select id="se-agency" class="select" formControlName="agencyId">
              <option value="">Sélectionner…</option>
              @for (a of agencies(); track a.id) { <option [value]="a.id">{{ a.name }}</option> }
            </select>
            @if (form.controls.agencyId.touched && form.controls.agencyId.errors) { <p class="error">Choisissez une agence.</p> }
          </div>
          <p class="hint">Les modifications sont enregistrées dans l’historique du dossier et dans le journal d’audit.</p>
        </form>
      }
      <div footer>
        <button type="button" class="btn btn-secondary" (click)="open.set(false)">Annuler</button>
        <button type="submit" form="shipment-edit-form" class="btn btn-primary"><nx-icon name="save" [size]="16" />Enregistrer</button>
      </div>
    </nx-drawer>
  `,
})
export class ShipmentEditDrawer {
  protected readonly ops = inject(OperationsService);
  private readonly identity = inject(IdentityService);
  private readonly tenantCtx = inject(TenantContextService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;

  readonly open = model(false);
  readonly shipment = input<Shipment | null>(null);
  readonly saved = output<string>();

  protected readonly priorities = PRIORITY_OPTIONS;
  protected readonly agencies = computed(() => this.tenantCtx.tenant()?.agencies ?? []);
  protected readonly managers = computed(() =>
    this.identity.staff().filter((u) => u.status !== 'suspended' && ROLE_BY_KEY[u.roleKey].permissions.includes('operations:write'))
      .map((u) => ({ id: u.id, name: `${u.firstName} ${u.lastName}` })),
  );

  protected readonly form = this.fb.group({
    dueAt: ['', [Validators.required, (c: AbstractControl): ValidationErrors | null => (this.shipment() && c.value && c.value < this.shipment()!.openedAt ? { beforeOpening: true } : null)]],
    priority: ['normal' as Priority],
    managerId: ['', Validators.required],
    agencyId: ['', Validators.required],
  });

  constructor() {
    effect(() => {
      const s = this.shipment();
      if (s && this.open()) this.form.reset({ dueAt: s.dueAt, priority: s.priority, managerId: s.managerId, agencyId: s.agencyId });
    });
  }

  protected save(): void {
    const s = this.shipment();
    if (!s) return;
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    const changes: Partial<Shipment> = {};
    const notes: string[] = [];
    if (v.dueAt !== s.dueAt) { changes.dueAt = v.dueAt; notes.push(`Échéance ${s.dueAt} → ${v.dueAt}`); }
    if (v.priority !== s.priority) { changes.priority = v.priority; notes.push(`Priorité ${this.priorityLabel(s.priority)} → ${this.priorityLabel(v.priority)}`); }
    if (v.managerId !== s.managerId) { changes.managerId = v.managerId; notes.push(`Responsable ${this.identity.fullName(s.managerId)} → ${this.identity.fullName(v.managerId)}`); }
    if (v.agencyId !== s.agencyId) { changes.agencyId = v.agencyId; notes.push(`Agence ${this.agencyName(s.agencyId)} → ${this.agencyName(v.agencyId)}`); }
    if (!notes.length) { this.toast.info('Aucune modification', 'Les informations du dossier sont inchangées.'); this.open.set(false); return; }
    this.ops.updateShipment(s.id, changes, notes.join(' ; '));
    this.toast.success('Dossier mis à jour', `${s.reference} — ${notes.length} modification(s) enregistrée(s).`);
    this.saved.emit(s.id);
    this.open.set(false);
  }

  private priorityLabel(p: Priority): string { return PRIORITY_OPTIONS.find((o) => o.value === p)?.label ?? p; }
  private agencyName(id: string): string { return this.agencies().find((a) => a.id === id)?.name ?? '—'; }
}
