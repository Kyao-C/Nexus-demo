import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, NonNullableFormBuilder, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { map, startWith } from 'rxjs';
import { PLACES } from '../../../../core/data/seed-catalog';
import { DocumentKind, OperationType, Place, Priority, TransportMode } from '../../../../core/models/operations.model';
import { IdentityService } from '../../../../core/services/audit-notification-identity.service';
import { AuthService } from '../../../../core/services/auth.service';
import { NewShipmentInput, OperationsService, todayIso } from '../../../../core/services/operations.service';
import { TenantContextService } from '../../../../core/services/tenant-context.service';
import { ConfirmService, ToastService } from '../../../../core/services/ui.service';
import { isoDaysFromNow } from '../../common/ops-utils';
import { CUSTOMS_REGIMES, expectedDocuments } from '../../shared/shipment-meta';

/** Document déposé dans l'assistant : seul le nom est conservé (simulation, aucun fichier n'est transmis). */
export interface StagedDoc { name: string; kind: DocumentKind; sizeKb: number }

export interface WizardStep { key: string; label: string; group: 'general' | 'client' | 'transport' | 'goods' | 'assignment' | null }

export const WIZARD_STEPS: WizardStep[] = [
  { key: 'general', label: 'Informations générales', group: 'general' },
  { key: 'client', label: 'Client & interlocuteurs', group: 'client' },
  { key: 'transport', label: 'Transport', group: 'transport' },
  { key: 'goods', label: 'Marchandise', group: 'goods' },
  { key: 'documents', label: 'Documents', group: null },
  { key: 'assignment', label: 'Affectation', group: 'assignment' },
  { key: 'summary', label: 'Récapitulatif', group: null },
];

export interface PlaceOption { key: string; label: string; place: Place }

export const PLACE_OPTIONS: PlaceOption[] = Object.entries(PLACES)
  .map(([key, place]) => ({ key, place, label: `${place.city} (${place.code}) — ${place.country}` }))
  .sort((a, b) => a.label.localeCompare(b.label, 'fr'));

const notBeforeToday: ValidatorFn = (c: AbstractControl): ValidationErrors | null => (c.value && c.value < todayIso() ? { past: true } : null);

/** Origine et destination distinctes ; n° de conteneur ISO 6346 (4 lettres + 7 chiffres) pour le maritime. */
const transportRules: ValidatorFn = (g: AbstractControl): ValidationErrors | null => {
  const v = (g as { getRawValue(): { mode: TransportMode; originKey: string; destinationKey: string; containerNo: string } }).getRawValue();
  const errors: ValidationErrors = {};
  if (v.originKey && v.originKey === v.destinationKey) errors['samePlace'] = true;
  if (v.mode === 'sea' && v.containerNo.trim() && !/^[A-Za-z]{4}\d{7}$/.test(v.containerNo.trim())) errors['container'] = true;
  return Object.keys(errors).length ? errors : null;
};

export function createWizardForm(fb: NonNullableFormBuilder) {
  return fb.group({
    general: fb.group({
      type: fb.control<OperationType>('import'),
      priority: fb.control<Priority>('normal'),
      incoterm: fb.control('FOB', Validators.required),
      customsRegime: fb.control(CUSTOMS_REGIMES.import[0], Validators.required),
      dueAt: fb.control(isoDaysFromNow(14), [Validators.required, notBeforeToday]),
      eta: fb.control(isoDaysFromNow(10), Validators.required),
      sensitive: fb.control(false),
      notes: fb.control(''),
    }),
    client: fb.group({
      clientId: fb.control('', Validators.required),
      contactName: fb.control(''),
      contactEmail: fb.control('', Validators.email),
      contactPhone: fb.control(''),
    }),
    transport: fb.group({
      mode: fb.control<TransportMode>('sea'),
      originKey: fb.control('', Validators.required),
      destinationKey: fb.control('', Validators.required),
      carrier: fb.control('', Validators.required),
      transportRef: fb.control(''),
      containerNo: fb.control(''),
    }, { validators: transportRules }),
    goods: fb.group({
      goods: fb.control('', Validators.required),
      hsCode: fb.control('', Validators.pattern(/^\d{4}([. ]?\d{2}){0,3}$/)),
      packages: fb.control(1, [Validators.required, Validators.min(1)]),
      weightKg: fb.control(0, [Validators.required, Validators.min(1)]),
      volumeM3: fb.control(0, [Validators.required, Validators.min(0)]),
      valueXof: fb.control(0, [Validators.required, Validators.min(1)]),
    }),
    documents: fb.control<StagedDoc[]>([]),
    assignment: fb.group({
      managerId: fb.control('', Validators.required),
      agentId: fb.control(''),
      agencyId: fb.control('', Validators.required),
    }),
  });
}

export type WizardForm = ReturnType<typeof createWizardForm>;

/**
 * État de l'assistant de création : formulaire unique à 7 étapes, navigation, validation par étape et création.
 * Fourni au niveau du composant de page (une instance par assistant) et partagé avec les composants d'étape.
 */
@Injectable()
export class WizardState {
  readonly ops = inject(OperationsService);
  readonly identity = inject(IdentityService);
  readonly auth = inject(AuthService);
  private readonly ctx = inject(TenantContextService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly form = createWizardForm(inject(FormBuilder).nonNullable);
  readonly steps = WIZARD_STEPS;
  readonly current = signal(0);
  readonly submitting = signal(false);
  /** Incrémenté à chaque « tentative de validation » : force l'affichage des erreurs dans les étapes OnPush. */
  readonly tick = signal(0);

  readonly value = toSignal(this.form.valueChanges.pipe(map(() => this.form.getRawValue()), startWith(this.form.getRawValue())), { requireSync: true });
  private readonly status = toSignal(this.form.statusChanges.pipe(startWith(this.form.status)), { requireSync: true });

  readonly agencies = computed(() => this.ctx.tenant()?.agencies ?? []);
  readonly stepValid = computed(() => {
    this.value(); this.status();
    return WIZARD_STEPS.map((s) => (s.group ? this.form.controls[s.group].valid : true));
  });
  readonly allValid = computed(() => this.stepValid().every(Boolean));
  readonly expectedDocs = computed(() => expectedDocuments(this.value().general.type, this.value().transport.mode));
  readonly client = computed(() => this.ops.clientById(this.value().client.clientId));

  constructor() {
    const presetType = this.route.snapshot.queryParamMap.get('type') as OperationType | null;
    if (presetType && presetType in CUSTOMS_REGIMES) {
      this.form.controls.general.patchValue({ type: presetType, customsRegime: CUSTOMS_REGIMES[presetType][0] });
    }
    this.form.controls.general.controls.type.valueChanges.pipe(takeUntilDestroyed()).subscribe((type) => {
      const regime = this.form.controls.general.controls.customsRegime;
      if (!CUSTOMS_REGIMES[type].includes(regime.value)) regime.setValue(CUSTOMS_REGIMES[type][0]);
      this.applyHomePlace(type);
    });

    effect(() => {
      const staff = this.identity.staff();
      const agencies = this.agencies();
      const clients = this.ops.clients();
      untracked(() => {
        const a = this.form.controls.assignment.controls;
        const me = this.auth.user();
        if (!a.managerId.value && staff.length) a.managerId.setValue(staff.find((u) => u.id === me?.id)?.id ?? staff.find((u) => u.roleKey === 'transit_manager')?.id ?? staff[0].id);
        if (!a.agencyId.value && agencies.length) a.agencyId.setValue(agencies.some((g) => g.id === me?.agencyId) ? me!.agencyId! : agencies[0].id);
        const preset = this.route.snapshot.queryParamMap.get('client');
        const clientCtrl = this.form.controls.client.controls.clientId;
        if (preset && !clientCtrl.value && clients.some((c) => c.id === preset)) clientCtrl.setValue(preset);
        this.applyHomePlace(this.form.controls.general.controls.type.value);
      });
    });
  }

  /** Pré-remplit le port/ville de l'entreprise (destination pour un import, origine pour un export). */
  private applyHomePlace(type: OperationType): void {
    const city = this.agencies()[0]?.city;
    const home = PLACE_OPTIONS.find((p) => p.place.city.toLowerCase() === city?.toLowerCase());
    if (!home) return;
    const t = this.form.controls.transport.controls;
    const target = type === 'export' ? t.originKey : t.destinationKey;
    if (!target.value) target.setValue(home.key);
  }

  showError(c: AbstractControl | null): boolean {
    this.tick();
    return !!c && c.invalid && c.touched;
  }

  go(index: number): void {
    this.current.set(Math.max(0, Math.min(WIZARD_STEPS.length - 1, index)));
  }

  /** Valide l'étape courante avant d'avancer. */
  next(): void {
    const step = WIZARD_STEPS[this.current()];
    if (step.group) {
      const group = this.form.controls[step.group];
      if (group.invalid) {
        group.markAllAsTouched();
        this.tick.update((n) => n + 1);
        this.toast.warning('Informations manquantes', 'Complétez les champs obligatoires de cette étape pour continuer.');
        return;
      }
    }
    this.go(this.current() + 1);
  }

  prev(): void { this.go(this.current() - 1); }

  async cancel(): Promise<void> {
    if (this.form.dirty) {
      const ok = await this.confirm.ask({ title: 'Abandonner la création ?', message: 'Les informations saisies seront perdues. Vous pouvez aussi les conserver en enregistrant un brouillon.', confirmLabel: 'Abandonner', tone: 'danger' });
      if (!ok) return;
    }
    await this.router.navigate(['/app/operations/shipments']);
  }

  /** Construit la commande de création ; un brouillon accepte des valeurs par défaut pour les champs non renseignés. */
  buildInput(asDraft: boolean): NewShipmentInput {
    const v = this.form.getRawValue();
    const g = v.general;
    const contact = [v.client.contactName, v.client.contactEmail, v.client.contactPhone].filter((x) => x.trim()).join(' · ');
    const notes = [g.notes.trim(), contact ? `Interlocuteur du dossier : ${contact}` : ''].filter(Boolean).join('\n');
    return {
      clientId: v.client.clientId, type: g.type, mode: v.transport.mode,
      origin: PLACES[v.transport.originKey] ?? PLACES['abidjan'], destination: PLACES[v.transport.destinationKey] ?? PLACES['abidjan'],
      goods: v.goods.goods.trim() || 'Marchandise à préciser', hsCode: v.goods.hsCode.trim(), packages: Number(v.goods.packages) || 1,
      weightKg: Number(v.goods.weightKg) || 0, volumeM3: Number(v.goods.volumeM3) || 0, containerNo: v.transport.containerNo.trim().toUpperCase() || undefined,
      incoterm: g.incoterm, carrier: v.transport.carrier.trim() || '—', transportRef: v.transport.transportRef.trim(), customsRegime: g.customsRegime,
      valueXof: Number(v.goods.valueXof) || 0, managerId: v.assignment.managerId, agentId: v.assignment.agentId || undefined, agencyId: v.assignment.agencyId,
      dueAt: g.dueAt, eta: g.eta, priority: g.priority, sensitive: g.sensitive, documents: v.documents.map((d) => ({ kind: d.kind, name: d.name })),
      notes: notes || undefined, asDraft,
    };
  }

  submit(asDraft: boolean): void {
    if (!this.auth.can('operations:write') || this.submitting()) return;
    if (asDraft) {
      const client = this.form.controls.client.controls.clientId;
      if (client.invalid) {
        client.markAsTouched();
        this.tick.update((n) => n + 1);
        this.go(1);
        this.toast.warning('Client requis', 'Sélectionnez au minimum le client pour enregistrer un brouillon.');
        return;
      }
    } else {
      const bad = this.stepValid().findIndex((ok) => !ok);
      if (bad >= 0) {
        const group = WIZARD_STEPS[bad].group;
        if (group) this.form.controls[group].markAllAsTouched();
        this.tick.update((n) => n + 1);
        this.go(bad);
        this.toast.warning('Dossier incomplet', `Complétez l’étape « ${WIZARD_STEPS[bad].label} » avant de créer le dossier.`);
        return;
      }
    }
    this.submitting.set(true);
    const shipment = this.ops.createShipment(this.buildInput(asDraft));
    this.form.markAsPristine();
    if (asDraft) this.toast.success('Brouillon enregistré', `${shipment.reference} — reprenez-le depuis la fiche du dossier.`);
    else if (shipment.sensitive) this.toast.warning(`Dossier ${shipment.reference} créé`, 'Dossier sensible : une validation de conformité a été demandée.');
    else this.toast.success(`Dossier ${shipment.reference} créé`, 'Le client peut déjà suivre son dossier depuis le portail.');
    void this.router.navigate(['/app/operations/shipments', shipment.id]);
  }
}
