import { ChangeDetectionStrategy, Component, computed, effect, inject, input, model } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Priority, Shipment } from '../../../../core/models/operations.model';
import { IdentityService } from '../../../../core/services/audit-notification-identity.service';
import { OperationsService } from '../../../../core/services/operations.service';
import { TenantContextService } from '../../../../core/services/tenant-context.service';
import { ToastService } from '../../../../core/services/ui.service';
import { NX_UI } from '../../../../shared/ui';
import { CUSTOMS_REGIMES, INCOTERMS, PRIORITY_OPTIONS } from '../../shared/shipment-meta';

/** Modification des informations d'un dossier (le type, le mode, l'itinéraire et le client restent figés). */
@Component({
  selector: 'nx-shipment-edit',
  imports: [...NX_UI, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nx-modal [(open)]="open" [title]="'Modifier ' + shipment().reference" subtitle="Le type d’opération, le client et l’itinéraire ne sont pas modifiables." [width]="780">
      <form [formGroup]="form" class="space-y-5" (ngSubmit)="save()">
        <fieldset class="grid gap-4 sm:grid-cols-3">
          <legend class="eyebrow col-span-full mb-1">Informations générales</legend>
          <div><label class="label" for="e-priority">Priorité</label><select id="e-priority" class="select" formControlName="priority">@for (p of priorities; track p.value) { <option [value]="p.value">{{ p.label }}</option> }</select></div>
          <div><label class="label" for="e-incoterm">Incoterm</label><select id="e-incoterm" class="select" formControlName="incoterm">@for (i of incoterms; track i) { <option [value]="i">{{ i }}</option> }</select></div>
          <div><label class="label" for="e-regime">Régime douanier</label><select id="e-regime" class="select" formControlName="customsRegime">@for (r of regimes(); track r) { <option [value]="r">{{ r }}</option> }</select></div>
          <div><label class="label" for="e-eta">ETA *</label><input id="e-eta" class="input" type="date" formControlName="eta" />@if (invalid('eta')) { <p class="error">Date requise.</p> }</div>
          <div><label class="label" for="e-due">Échéance *</label><input id="e-due" class="input" type="date" formControlName="dueAt" />@if (invalid('dueAt')) { <p class="error">Date requise.</p> }</div>
          <div><label class="label" for="e-decl">N° de déclaration</label><input id="e-decl" class="input mono" formControlName="declarationNo" /></div>
          <label class="flex cursor-pointer items-center gap-2.5 text-[13px] font-medium text-ink sm:col-span-3"><input type="checkbox" class="size-4 accent-[var(--brand)]" formControlName="sensitive" />Dossier sensible (soumis à validation de conformité)</label>
        </fieldset>

        <fieldset class="grid gap-4 sm:grid-cols-3">
          <legend class="eyebrow col-span-full mb-1">Transport</legend>
          <div class="sm:col-span-3"><label class="label" for="e-carrier">Transporteur *</label><input id="e-carrier" class="input" formControlName="carrier" />@if (invalid('carrier')) { <p class="error">Transporteur requis.</p> }</div>
          <div class="sm:col-span-2"><label class="label" for="e-ref">N° de transport</label><input id="e-ref" class="input mono" formControlName="transportRef" /></div>
          <div><label class="label" for="e-container">Conteneur / véhicule</label><input id="e-container" class="input mono uppercase" formControlName="containerNo" /></div>
        </fieldset>

        <fieldset class="grid gap-4 sm:grid-cols-3">
          <legend class="eyebrow col-span-full mb-1">Marchandise</legend>
          <div class="sm:col-span-2"><label class="label" for="e-goods">Désignation *</label><input id="e-goods" class="input" formControlName="goods" />@if (invalid('goods')) { <p class="error">Désignation requise.</p> }</div>
          <div><label class="label" for="e-hs">Code SH</label><input id="e-hs" class="input mono" formControlName="hsCode" /></div>
          <div><label class="label" for="e-pkg">Colis</label><input id="e-pkg" class="input mono" type="number" min="1" formControlName="packages" />@if (invalid('packages')) { <p class="error">Au moins 1.</p> }</div>
          <div><label class="label" for="e-weight">Poids (kg)</label><input id="e-weight" class="input mono" type="number" min="1" formControlName="weightKg" />@if (invalid('weightKg')) { <p class="error">Poids requis.</p> }</div>
          <div><label class="label" for="e-volume">Volume (m³)</label><input id="e-volume" class="input mono" type="number" min="0" formControlName="volumeM3" /></div>
          <div class="sm:col-span-3"><label class="label" for="e-value">Valeur déclarée (FCFA)</label><input id="e-value" class="input mono" type="number" min="1" formControlName="valueXof" />@if (invalid('valueXof')) { <p class="error">Valeur requise.</p> }</div>
        </fieldset>

        <fieldset class="grid gap-4 sm:grid-cols-3">
          <legend class="eyebrow col-span-full mb-1">Affectation</legend>
          <div><label class="label" for="e-manager">Responsable *</label><select id="e-manager" class="select" formControlName="managerId">@for (u of staff(); track u.id) { <option [value]="u.id">{{ u.firstName }} {{ u.lastName }}</option> }</select></div>
          <div><label class="label" for="e-agent">Agent</label><select id="e-agent" class="select" formControlName="agentId"><option value="">Aucun</option>@for (u of staff(); track u.id) { <option [value]="u.id">{{ u.firstName }} {{ u.lastName }}</option> }</select></div>
          <div><label class="label" for="e-agency">Agence *</label><select id="e-agency" class="select" formControlName="agencyId">@for (a of agencies(); track a.id) { <option [value]="a.id">{{ a.name }}</option> }</select></div>
        </fieldset>
      </form>
      <div footer>
        <button type="button" class="btn btn-secondary" (click)="open.set(false)">Annuler</button>
        <button type="button" class="btn btn-primary" (click)="save()"><nx-icon name="save" [size]="16" />Enregistrer</button>
      </div>
    </nx-modal>
  `,
})
export class ShipmentEdit {
  private readonly ops = inject(OperationsService);
  private readonly identity = inject(IdentityService);
  private readonly ctx = inject(TenantContextService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;

  readonly open = model(false);
  readonly shipment = input.required<Shipment>();

  protected readonly priorities = PRIORITY_OPTIONS;
  protected readonly incoterms = INCOTERMS;
  protected readonly staff = this.identity.staff;
  protected readonly agencies = computed(() => this.ctx.tenant()?.agencies ?? []);
  protected readonly regimes = computed(() => {
    const s = this.shipment();
    const list = CUSTOMS_REGIMES[s.type];
    return list.includes(s.customsRegime) ? list : [s.customsRegime, ...list];
  });

  protected readonly form = this.fb.group({
    priority: this.fb.control<Priority>('normal'),
    incoterm: this.fb.control(''),
    customsRegime: this.fb.control(''),
    eta: this.fb.control('', Validators.required),
    dueAt: this.fb.control('', Validators.required),
    declarationNo: this.fb.control(''),
    sensitive: this.fb.control(false),
    carrier: this.fb.control('', Validators.required),
    transportRef: this.fb.control(''),
    containerNo: this.fb.control(''),
    goods: this.fb.control('', Validators.required),
    hsCode: this.fb.control(''),
    packages: this.fb.control(1, [Validators.required, Validators.min(1)]),
    weightKg: this.fb.control(0, [Validators.required, Validators.min(1)]),
    volumeM3: this.fb.control(0, Validators.min(0)),
    valueXof: this.fb.control(0, [Validators.required, Validators.min(1)]),
    managerId: this.fb.control('', Validators.required),
    agentId: this.fb.control(''),
    agencyId: this.fb.control('', Validators.required),
  });

  constructor() {
    effect(() => {
      if (!this.open()) return;
      const s = this.shipment();
      this.form.reset({
        priority: s.priority, incoterm: s.incoterm, customsRegime: s.customsRegime, eta: s.eta.slice(0, 10), dueAt: s.dueAt.slice(0, 10), declarationNo: s.declarationNo ?? '', sensitive: s.sensitive,
        carrier: s.carrier, transportRef: s.transportRef, containerNo: s.containerNo ?? '', goods: s.goods, hsCode: s.hsCode, packages: s.packages, weightKg: s.weightKg,
        volumeM3: s.volumeM3, valueXof: s.valueXof, managerId: s.managerId, agentId: s.agentId ?? '', agencyId: s.agencyId,
      });
    });
  }

  protected invalid(name: string): boolean {
    const c = this.form.get(name);
    return !!c && c.invalid && c.touched;
  }

  protected save(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const s = this.shipment();
    const v = this.form.getRawValue();
    const changes: Partial<Shipment> = {
      priority: v.priority, incoterm: v.incoterm, customsRegime: v.customsRegime, eta: v.eta, dueAt: v.dueAt, declarationNo: v.declarationNo.trim() || undefined, sensitive: v.sensitive,
      carrier: v.carrier.trim(), transportRef: v.transportRef.trim(), containerNo: v.containerNo.trim().toUpperCase() || undefined, goods: v.goods.trim(), hsCode: v.hsCode.trim(),
      packages: Number(v.packages), weightKg: Number(v.weightKg), volumeM3: Number(v.volumeM3), valueXof: Number(v.valueXof), managerId: v.managerId, agentId: v.agentId || undefined, agencyId: v.agencyId,
    };
    const changed = (Object.keys(changes) as (keyof Shipment)[]).filter((k) => changes[k] !== s[k]);
    if (!changed.length) { this.open.set(false); this.toast.info('Aucune modification'); return; }
    this.ops.updateShipment(s.id, changes, `${changed.length} champ(s) modifié(s) : ${changed.join(', ')}`);
    this.toast.success('Dossier mis à jour', s.reference);
    this.open.set(false);
  }
}
