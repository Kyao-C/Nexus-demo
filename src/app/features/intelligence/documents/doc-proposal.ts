import { ChangeDetectionStrategy, Component, computed, inject, input, model, output, signal } from '@angular/core';
import { OperationsService } from '../../../core/services/operations.service';
import { NX_UI } from '../../../shared/ui';
import { DocAnalysis, ProposalMode } from './document-analysis.types';
import { toNumber } from './document-engine.service';

export interface ProposalDecision { mode: ProposalMode; shipmentId?: string; clientId?: string; applyKeys: string[] }

interface DiffRow { key: string; label: string; current: string; proposed: string; apply: boolean }

const fmtNumber = (v: number): string => v.toLocaleString('fr-FR', { maximumFractionDigits: 1 });

/** Proposition de l'IA : créer un dossier ou mettre à jour un dossier existant, avec décision humaine (Valider / Rejeter). */
@Component({
  selector: 'nx-doc-proposal',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card card-pad">
      <div class="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 class="card-title flex items-center gap-2"><nx-icon name="wand-sparkles" [size]="16" class="text-brand" />Proposition de l’assistant</h3>
          <p class="card-sub">{{ reason() }}</p>
        </div>
        <div class="inline-flex rounded-lg border border-line bg-surface-2 p-0.5" role="radiogroup" aria-label="Type de proposition">
          <button type="button" role="radio" class="rounded-md px-3 py-1.5 text-[12.5px] font-semibold transition-colors" [attr.aria-checked]="mode() === 'update'" [class]="mode() === 'update' ? 'bg-surface text-brand shadow-card' : 'text-muted hover:text-ink'" (click)="mode.set('update')">Mettre à jour un dossier</button>
          <button type="button" role="radio" class="rounded-md px-3 py-1.5 text-[12.5px] font-semibold transition-colors" [attr.aria-checked]="mode() === 'create'" [class]="mode() === 'create' ? 'bg-surface text-brand shadow-card' : 'text-muted hover:text-ink'" (click)="mode.set('create')">Créer un dossier</button>
        </div>
      </div>

      @if (mode() === 'update') {
        <label class="label" for="prop-shipment">Dossier à mettre à jour</label>
        <select id="prop-shipment" class="select mb-4" [value]="shipmentId() ?? ''" (change)="shipmentId.set($any($event.target).value || null)">
          <option value="">— Sélectionner un dossier —</option>
          @for (s of shipments(); track s.id) { <option [value]="s.id" [selected]="s.id === shipmentId()">{{ s.reference }} · {{ ops.clientName(s.clientId) }} · {{ s.goods }}</option> }
        </select>
        @if (analysis().matchedShipmentId && shipmentId() === analysis().matchedShipmentId) {
          <p class="mb-3 flex items-center gap-1.5 text-[12px] text-muted"><nx-icon name="sparkles" [size]="13" class="text-brand" />Dossier suggéré — correspondance estimée à {{ matchPct() }} %.</p>
        }
        @if (rows().length) {
          <p class="eyebrow mb-2">Mises à jour proposées ({{ appliedCount() }} / {{ rows().length }})</p>
          <div class="overflow-x-auto rounded-xl border border-line">
            <table class="table-x">
              <thead><tr><th class="w-10"></th><th>Champ</th><th>Valeur actuelle</th><th>Valeur du document</th></tr></thead>
              <tbody>
                @for (r of rows(); track r.key) {
                  <tr>
                    <td><input type="checkbox" class="size-4 accent-[var(--brand)]" [checked]="r.apply" [disabled]="locked()" (change)="toggle(r.key)" [attr.aria-label]="'Appliquer ' + r.label" /></td>
                    <td class="font-medium text-ink">{{ r.label }}</td>
                    <td class="text-muted">{{ r.current }}</td>
                    <td class="font-semibold text-ink">{{ r.proposed }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else if (shipmentId()) {
          <p class="rounded-xl bg-surface-2 px-3.5 py-3 text-[13px] text-muted">Les informations du document sont identiques à celles du dossier : seul le document sera rattaché.</p>
        } @else {
          <p class="rounded-xl bg-surface-2 px-3.5 py-3 text-[13px] text-muted">Sélectionnez un dossier pour comparer les valeurs extraites.</p>
        }
      } @else {
        <label class="label" for="prop-client">Client du nouveau dossier</label>
        <select id="prop-client" class="select mb-4" [value]="clientId() ?? ''" (change)="clientId.set($any($event.target).value || null)">
          <option value="">— Sélectionner un client —</option>
          @for (c of ops.clients(); track c.id) { <option [value]="c.id" [selected]="c.id === clientId()">{{ c.name }}</option> }
        </select>
        <p class="eyebrow mb-2">Dossier qui sera créé</p>
        <dl class="grid gap-x-6 gap-y-2 rounded-xl border border-line p-3.5 text-[13px] sm:grid-cols-2">
          @for (s of summary(); track s.label) { <div class="flex justify-between gap-3"><dt class="text-muted">{{ s.label }}</dt><dd class="truncate text-right font-semibold text-ink">{{ s.value }}</dd></div> }
        </dl>
        <p class="mt-2 text-[12px] text-muted">Le dossier est ouvert avec le statut « Ouvert » ; le document est rattaché comme valide.</p>
      }

      @if (!locked()) {
        <footer class="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <p class="flex max-w-md items-start gap-1.5 text-[12px]" [class]="blocker() ? 'text-warning' : 'text-muted'">
            <nx-icon [name]="blocker() ? 'triangle-alert' : 'shield-check'" [size]="14" class="mt-0.5 shrink-0" />{{ blocker() ?? 'Rien n’est enregistré tant que vous n’avez pas validé : vous gardez la main sur chaque donnée.' }}
          </p>
          <div class="flex gap-2">
            <button type="button" class="btn btn-secondary" (click)="reject.emit()"><nx-icon name="x" [size]="15" />Rejeter</button>
            <button type="button" class="btn btn-primary" [disabled]="!!blocker()" (click)="submit()"><nx-icon name="check" [size]="15" />Valider et appliquer</button>
          </div>
        </footer>
      }
    </section>
  `,
})
export class DocProposal {
  protected readonly ops = inject(OperationsService);

  readonly analysis = input.required<DocAnalysis>();
  readonly values = input.required<Record<string, string>>();
  readonly missingCount = input(0);
  readonly canWrite = input(true);
  readonly locked = input(false);
  readonly mode = model.required<ProposalMode>();
  readonly shipmentId = model<string | null>(null);
  readonly clientId = model<string | null>(null);
  readonly decided = output<ProposalDecision>();
  readonly reject = output<void>();

  private readonly skipped = signal<ReadonlySet<string>>(new Set());

  protected readonly shipments = computed(() => this.ops.liveShipments().filter((s) => s.status !== 'cancelled'));
  protected readonly reason = computed(() => {
    const a = this.analysis();
    const s = this.ops.shipmentById(a.matchedShipmentId);
    return a.suggestedMode === 'update' && s
      ? `Ce document correspond au dossier ${s.reference} (${this.ops.clientName(s.clientId)}) : rattachement et mise à jour proposés.`
      : `Aucun dossier existant ne correspond à ce document (meilleure similarité ${Math.round(a.matchScore * 100)} %) : la création d’un dossier est proposée.`;
  });

  protected readonly matchPct = computed(() => Math.round(this.analysis().matchScore * 100));

  protected readonly rows = computed<DiffRow[]>(() => {
    const s = this.ops.shipmentById(this.shipmentId());
    if (!s) return [];
    const out: DiffRow[] = [];
    for (const f of this.analysis().fields) {
      const raw = (this.values()[f.key] ?? '').trim();
      if (!f.shipmentKey || !raw) continue;
      const current = s[f.shipmentKey];
      const numeric = f.format === 'number';
      const same = numeric ? Number(current) === toNumber(raw) : String(current ?? '').trim().toLowerCase() === raw.toLowerCase();
      if (same) continue;
      const show = (v: unknown): string => (numeric ? `${fmtNumber(Number(v) || 0)}${f.unit ? ` ${f.unit}` : ''}` : String(v ?? '') || '—');
      out.push({ key: f.key, label: f.label, current: current === undefined || current === '' ? '—' : show(current), proposed: numeric ? show(toNumber(raw)) : raw, apply: !this.skipped().has(f.key) });
    }
    return out;
  });
  protected readonly appliedCount = computed(() => this.rows().filter((r) => r.apply).length);

  protected readonly summary = computed(() => {
    const v = this.values();
    const num = (k: string, unit: string): string => (v[k]?.trim() ? `${fmtNumber(toNumber(v[k]))} ${unit}` : '—');
    const a = this.analysis().truth;
    return [
      { label: 'Marchandise', value: v['goods']?.trim() || a.goods },
      { label: 'Itinéraire', value: `${v['pol']?.trim() || a.origin.city} → ${v['pod']?.trim() || v['place']?.trim() || a.destination.city}` },
      { label: 'Colis', value: num('packages', 'colis') },
      { label: 'Poids brut', value: num('weightKg', 'kg') },
      { label: 'Valeur', value: num('valueXof', 'FCFA') },
      { label: 'Incoterm', value: v['incoterm']?.trim() || a.incoterm },
    ];
  });

  protected readonly blocker = computed<string | null>(() => {
    if (!this.canWrite()) return 'Votre rôle ne permet pas de modifier les dossiers (lecture seule).';
    if (this.missingCount() > 0) return `Complétez ${this.missingCount()} champ${this.missingCount() > 1 ? 's' : ''} obligatoire${this.missingCount() > 1 ? 's' : ''} avant de valider.`;
    if (this.mode() === 'update' && !this.shipmentId()) return 'Sélectionnez le dossier à mettre à jour.';
    if (this.mode() === 'create' && !this.clientId()) return 'Sélectionnez le client du nouveau dossier.';
    return null;
  });

  protected toggle(key: string): void {
    this.skipped.update((s) => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  }

  protected submit(): void {
    const update = this.mode() === 'update';
    this.decided.emit({
      mode: this.mode(), shipmentId: update ? (this.shipmentId() ?? undefined) : undefined, clientId: update ? undefined : (this.clientId() ?? undefined),
      applyKeys: update ? this.rows().filter((r) => r.apply).map((r) => r.key) : [],
    });
  }
}
