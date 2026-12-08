import { ChangeDetectionStrategy, Component, computed, effect, inject, input, model, untracked } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { IdentityService } from '../../../core/services/audit-notification-identity.service';
import { ComplianceService } from '../../../core/services/compliance.service';
import { ToastService } from '../../../core/services/ui.service';
import { NX_UI } from '../../../shared/ui';
import { addDaysStr, todayStr } from '../shared/compliance-helpers';
import { ComplianceRegistry } from '../shared/compliance-registry.service';

/** Formulaire de création d'une action corrective, éventuellement rattachée à une non-conformité. */
@Component({
  selector: 'cp-action-form-modal',
  imports: [...NX_UI, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nx-modal [(open)]="open" title="Nouvelle action corrective" [width]="540">
      <form id="action-form" [formGroup]="form" class="grid gap-4 sm:grid-cols-2" (ngSubmit)="save()">
        <div class="sm:col-span-2"><label class="label" for="ac-title">Intitulé <span class="text-danger">*</span></label><input id="ac-title" class="input" formControlName="title" />
          @if (f.title.invalid && f.title.touched) { <p class="error mt-1">Intitulé requis (5 caractères minimum).</p> }</div>
        <div class="sm:col-span-2"><label class="label" for="ac-nc">Non-conformité liée</label>
          <select id="ac-nc" class="select" formControlName="nonConformityId"><option value="">Aucune</option>@for (n of core.nonConformities(); track n.id) { <option [value]="n.id">{{ n.reference }} — {{ n.title }}</option> }</select></div>
        <div><label class="label" for="ac-owner">Responsable</label><select id="ac-owner" class="select" formControlName="ownerId">@for (u of identity.staff(); track u.id) { <option [value]="u.id">{{ u.firstName }} {{ u.lastName }}</option> }</select></div>
        <div><label class="label" for="ac-due">Échéance <span class="text-danger">*</span></label><input id="ac-due" type="date" class="input" formControlName="dueAt" />
          @if (f.dueAt.invalid && f.dueAt.touched) { <p class="error mt-1">Échéance requise.</p> }</div>
      </form>
      <div footer><button type="button" class="btn btn-secondary" (click)="open.set(false)">Annuler</button><button type="submit" form="action-form" class="btn btn-primary">Créer l’action</button></div>
    </nx-modal>
  `,
})
export class ActionFormModal {
  protected readonly core = inject(ComplianceService);
  protected readonly identity = inject(IdentityService);
  private readonly registry = inject(ComplianceRegistry);
  private readonly toast = inject(ToastService);

  readonly open = model(false);
  readonly nonConformityId = input<string>('');

  protected readonly form = new FormGroup({
    title: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(5)] }),
    nonConformityId: new FormControl('', { nonNullable: true }),
    ownerId: new FormControl('', { nonNullable: true }),
    dueAt: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });
  protected readonly f = this.form.controls;
  private readonly defaultOwner = computed(() => this.identity.staff()[0]?.id ?? '');

  constructor() {
    effect(() => {
      if (!this.open()) return;
      untracked(() => this.form.reset({ title: '', nonConformityId: this.nonConformityId(), ownerId: this.defaultOwner(), dueAt: addDaysStr(todayStr(), 30) }));
    });
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const a = this.registry.createAction({ title: v.title.trim(), nonConformityId: v.nonConformityId || undefined, ownerId: v.ownerId, dueAt: v.dueAt });
    this.toast.success('Action corrective créée', a.title);
    this.open.set(false);
  }
}
