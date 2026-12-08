import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, effect, inject, input, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { OperationsService } from '../../../core/services/operations.service';
import { ConfirmService } from '../../../core/services/ui.service';
import { NX_UI, Tone } from '../../../shared/ui';
import { DOC_TYPE_BY_KIND } from './document-catalog';
import { DocAnalysis, ExtractedField, ProposalMode } from './document-analysis.types';
import { DocumentAnalysisService } from './document-analysis.service';
import { DocumentEngineService } from './document-engine.service';
import { DocProposal, ProposalDecision } from './doc-proposal';

const confTone = (c: number): Tone => (c >= 0.9 ? 'success' : c >= 0.75 ? 'warning' : 'danger');

/** Panneau de résultat : type reconnu, champs éditables avec confiance, manques, incohérences, proposition et décision humaine. */
@Component({
  selector: 'nx-doc-result',
  imports: [...NX_UI, ReactiveFormsModule, RouterLink, DocProposal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let a = analysis();
    <div class="space-y-5 animate-rise">
      <section class="card card-pad">
        <div class="flex flex-wrap items-start gap-4">
          <nx-tone-icon [icon]="def().icon" tone="info" [size]="46" />
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="truncate text-[16px] font-semibold text-ink">{{ a.fileName }}</h2>
              @switch (a.status) {
                @case ('review') { <nx-badge tone="warning">À valider</nx-badge> }
                @case ('validated') { <nx-badge tone="success">Validé</nx-badge> }
                @default { <nx-badge tone="neutral">Rejeté</nx-badge> }
              }
            </div>
            <p class="mt-0.5 text-[12.5px] text-muted">{{ a.sizeKb }} Ko · analysé {{ a.at | ago }} · réponse simulée</p>
          </div>
          <div class="w-full min-w-[220px] sm:w-64">
            <div class="flex items-baseline justify-between"><span class="text-[12px] text-muted">Type reconnu</span><span class="mono text-[13px] font-bold" [class]="toneText(a.kindConfidence)">{{ pct(a.kindConfidence) }} %</span></div>
            <p class="text-[14px] font-semibold text-ink">{{ def().label }}</p>
            <nx-progress [value]="a.kindConfidence * 100" [color]="toneColor(a.kindConfidence)" class="mt-1.5 block" />
            <p class="mt-1 text-[11.5px] text-faint">{{ a.kindSource }}</p>
          </div>
        </div>
        @for (n of a.notes; track n) { <p class="mt-3 flex items-start gap-2 rounded-lg bg-warning/10 px-3 py-2 text-[12.5px] text-ink"><nx-icon name="triangle-alert" [size]="14" class="mt-0.5 shrink-0 text-warning" />{{ n }}</p> }
        @if (a.outcome; as o) {
          <div class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-3" [class]="a.status === 'validated' ? 'border-success/30 bg-success/10' : 'border-line bg-surface-2'">
            <p class="flex items-center gap-2 text-[13px] font-medium text-ink"><nx-icon [name]="a.status === 'validated' ? 'circle-check' : 'circle-x'" [size]="16" [class]="a.status === 'validated' ? 'text-success' : 'text-muted'" />{{ o.label }}</p>
            @if (o.shipmentId) { <a class="btn btn-secondary btn-sm" [routerLink]="['/app/operations/shipments', o.shipmentId]"><nx-icon name="arrow-up-right" [size]="14" />Ouvrir le dossier</a> }
          </div>
        }
      </section>

      <section class="card">
        <header class="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <div><h3 class="card-title">Champs extraits</h3><p class="card-sub">{{ filled() }} / {{ a.fields.length }} champs renseignés{{ locked() ? '' : ' — corrigez-les si nécessaire' }}</p></div>
          @if (!locked()) { <button type="button" class="btn btn-ghost btn-sm" [disabled]="!edited()" (click)="restore()"><nx-icon name="undo2" [size]="14" />Rétablir l’extraction</button> }
        </header>
        <form [formGroup]="form" class="divide-y divide-line">
          @for (f of a.fields; track f.key) {
            <div class="grid items-center gap-2 px-5 py-2.5 sm:grid-cols-[210px_minmax(0,1fr)_auto]">
              <label class="text-[12.5px] font-medium text-muted" [for]="'f-' + f.key">{{ f.label }}@if (f.required) { <span class="text-danger"> *</span> }@if (f.unit) { <span class="text-faint"> ({{ f.unit }})</span> }</label>
              <input class="input input-sm" [id]="'f-' + f.key" [formControlName]="f.key" [type]="f.format === 'date' ? 'date' : 'text'" [attr.inputmode]="f.format === 'number' ? 'decimal' : null"
                [class.!border-danger]="isMissing(f)" [class.!border-warning]="!isMissing(f) && hasIssue(f.key)" [placeholder]="f.required ? 'Non détecté — à saisir' : 'Non détecté'" />
              <span class="flex items-center gap-2 sm:justify-end">
                @if (isEdited(f)) { <nx-badge tone="info">Modifié</nx-badge> }
                @else if (!f.value) { <nx-badge tone="danger">Non détecté</nx-badge> }
                @else { <nx-badge [tone]="tone(f.confidence)">{{ pct(f.confidence) }} %</nx-badge> }
              </span>
            </div>
          }
        </form>
      </section>

      <div class="grid gap-5 lg:grid-cols-2">
        <section class="card card-pad">
          <h3 class="card-title flex items-center gap-2"><nx-icon name="file-warning" [size]="16" class="text-warning" />Informations manquantes</h3>
          @if (missing().length) {
            <ul class="mt-3 space-y-2">
              @for (f of missing(); track f.key) { <li class="flex items-start gap-2 text-[13px] text-ink"><nx-icon name="circle-alert" [size]="15" class="mt-0.5 shrink-0 text-danger" /><span><strong class="font-semibold">{{ f.label }}</strong> — champ obligatoire non renseigné.</span></li> }
            </ul>
          } @else { <p class="mt-3 flex items-center gap-2 text-[13px] text-muted"><nx-icon name="circle-check" [size]="15" class="text-success" />Tous les champs obligatoires sont renseignés.</p> }
        </section>
        <section class="card card-pad">
          <h3 class="card-title flex items-center gap-2"><nx-icon name="scale" [size]="16" class="text-warning" />Incohérences détectées</h3>
          @if (issues().length) {
            <ul class="mt-3 space-y-2.5">
              @for (i of issues(); track i.id) {
                <li class="flex items-start gap-2 text-[13px]">
                  <nx-icon [name]="i.severity === 'info' ? 'info' : 'triangle-alert'" [size]="15" class="mt-0.5 shrink-0" [class]="i.severity === 'danger' ? 'text-danger' : i.severity === 'warning' ? 'text-warning' : 'text-brand'" />
                  <span><strong class="font-semibold text-ink">{{ i.title }}</strong><span class="block text-[12.5px] text-muted">{{ i.detail }}</span></span>
                </li>
              }
            </ul>
          } @else { <p class="mt-3 flex items-center gap-2 text-[13px] text-muted"><nx-icon name="circle-check" [size]="15" class="text-success" />{{ mode() === 'update' && shipmentId() ? 'Aucune incohérence avec le dossier ciblé.' : 'Aucune incohérence interne détectée.' }}</p> }
        </section>
      </div>

      <nx-doc-proposal [analysis]="a" [values]="values()" [missingCount]="missing().length" [canWrite]="canWrite()" [locked]="locked()" [(mode)]="mode" [(shipmentId)]="shipmentId" [(clientId)]="clientId" (decided)="validate($event)" (reject)="reject()" />
    </div>
  `,
})
export class DocResult implements OnInit {
  private readonly svc = inject(DocumentAnalysisService);
  private readonly engine = inject(DocumentEngineService);
  private readonly ops = inject(OperationsService);
  private readonly confirm = inject(ConfirmService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  readonly analysis = input.required<DocAnalysis>();

  protected form = new FormGroup<Record<string, FormControl<string>>>({});
  protected readonly values = signal<Record<string, string>>({});
  protected readonly mode = signal<ProposalMode>('update');
  protected readonly shipmentId = signal<string | null>(null);
  protected readonly clientId = signal<string | null>(null);

  protected readonly def = computed(() => DOC_TYPE_BY_KIND[this.analysis().kind]);
  protected readonly locked = computed(() => this.analysis().status !== 'review');
  protected readonly canWrite = computed(() => this.auth.can('operations:write'));
  protected readonly missing = computed(() => this.engine.missing(this.analysis().fields, this.values()));
  protected readonly filled = computed(() => Object.values(this.values()).filter((v) => v.trim()).length);
  protected readonly edited = computed(() => this.analysis().fields.some((f) => this.isEdited(f)));
  protected readonly issues = computed(() => {
    const s = this.mode() === 'update' ? this.ops.shipmentById(this.shipmentId()) : undefined;
    return this.engine.check(this.analysis(), this.values(), s, s ? this.ops.documentsFor(s.id) : []);
  });
  private readonly issueKeys = computed(() => new Set(this.issues().map((i) => i.fieldKey).filter(Boolean)));

  constructor() {
    effect(() => { if (this.locked()) this.form.disable({ emitEvent: false }); else this.form.enable({ emitEvent: false }); });
  }

  ngOnInit(): void {
    const a = this.analysis();
    this.form = new FormGroup(Object.fromEntries(a.fields.map((f) => [f.key, new FormControl(f.value, { nonNullable: true })])));
    this.values.set(this.form.getRawValue());
    const sub = this.form.valueChanges.subscribe(() => this.values.set(this.form.getRawValue()));
    this.destroyRef.onDestroy(() => sub.unsubscribe());
    this.mode.set(a.suggestedMode);
    this.shipmentId.set(a.matchedShipmentId ?? null);
    this.clientId.set(a.suggestedClientId ?? null);
    if (this.locked()) this.form.disable({ emitEvent: false });
  }

  protected tone(c: number): Tone { return confTone(c); }
  protected toneText(c: number): string { return { success: 'text-success', warning: 'text-warning', danger: 'text-danger', neutral: '', info: '', cyan: '', violet: '' }[confTone(c)]; }
  protected toneColor(c: number): string { return `var(--${confTone(c)})`; }
  protected pct(c: number): number { return Math.round(c * 100); }
  protected isEdited(f: ExtractedField): boolean { return (this.values()[f.key] ?? f.value) !== f.value; }
  protected isMissing(f: ExtractedField): boolean { return f.required && !(this.values()[f.key] ?? '').trim(); }
  protected hasIssue(key: string): boolean { return this.issueKeys().has(key); }
  protected restore(): void { this.form.reset(Object.fromEntries(this.analysis().fields.map((f) => [f.key, f.value]))); }

  protected async validate(d: ProposalDecision): Promise<void> {
    const dangers = this.issues().filter((i) => i.severity !== 'info').length;
    const ok = await this.confirm.ask({
      title: 'Valider cette extraction ?',
      message: `${d.mode === 'create' ? 'Un nouveau dossier sera créé' : 'Le dossier sélectionné sera mis à jour'} à partir des données ci-dessus.${dangers ? ` ${dangers} incohérence${dangers > 1 ? 's restent' : ' reste'} signalée${dangers > 1 ? 's' : ''} : vérifiez-les avant de confirmer.` : ''} L’action sera inscrite au journal d’audit.`,
      confirmLabel: 'Valider et appliquer',
      tone: 'primary',
    });
    if (ok) this.svc.validate(this.analysis().id, { ...d, values: this.values() });
  }

  protected async reject(): Promise<void> {
    const ok = await this.confirm.ask({ title: 'Rejeter cette extraction ?', message: 'Aucune donnée ne sera enregistrée. Le document restera visible dans l’historique de la session.', confirmLabel: 'Rejeter', tone: 'danger' });
    if (ok) this.svc.reject(this.analysis().id);
  }
}
