import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DOCUMENT_KIND_LABEL, MODE_LABEL, OPERATION_TYPE_LABEL } from '../../../../core/models/operations.model';
import { NX_UI } from '../../../../shared/ui';
import { MODE_ICON, PRIORITY_OPTIONS, TYPE_ICON } from '../../shared/shipment-meta';
import { PLACE_OPTIONS, WizardState } from './wizard-state';

interface Section { title: string; icon: string; step: number; rows: { label: string; value: string }[] }

/** Étape 7 — Récapitulatif avant création ; chaque bloc renvoie vers l'étape correspondante. */
@Component({
  selector: 'nx-step-summary',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-5">
      <div class="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface-2 p-4">
        <nx-tone-icon [icon]="typeIcon[v().general.type]" [size]="42" />
        <div class="min-w-0 flex-1">
          <p class="eyebrow">Référence prévue</p>
          <p class="mono text-lg font-bold text-ink">{{ reference }}</p>
        </div>
        <nx-status kind="priority" [value]="v().general.priority" />
        @if (v().general.sensitive) { <span class="badge badge-warning"><nx-icon name="shield-alert" [size]="12" />Dossier sensible</span> }
      </div>

      @if (!w.allValid()) {
        <div class="flex gap-3 rounded-xl border border-danger/30 bg-danger/10 p-3.5 text-[13px] text-ink">
          <nx-icon name="triangle-alert" [size]="18" class="mt-0.5 shrink-0 text-danger" />
          <p>Certaines étapes sont incomplètes : {{ incomplete() }}. Complétez-les pour créer le dossier, ou enregistrez-le en brouillon.</p>
        </div>
      }
      @if (v().general.sensitive) {
        <div class="flex gap-3 rounded-xl border border-warning/30 bg-warning/10 p-3.5 text-[13px] text-ink">
          <nx-icon name="shield-check" [size]="18" class="mt-0.5 shrink-0 text-warning" />
          <p>Ce dossier est <b>sensible</b> : une demande de validation sera automatiquement transmise à Nexus Compliance à la création.</p>
        </div>
      }

      <div class="grid gap-4 lg:grid-cols-2">
        @for (s of sections(); track s.title) {
          <article class="card card-pad">
            <header class="mb-3 flex items-center gap-2.5">
              <nx-tone-icon [icon]="s.icon" [size]="30" />
              <h3 class="flex-1 text-sm font-semibold text-ink">{{ s.title }}</h3>
              @if (!w.stepValid()[s.step]) { <span class="badge badge-danger">Incomplet</span> }
              <button type="button" class="btn btn-ghost btn-sm" (click)="w.go(s.step)"><nx-icon name="pencil" [size]="14" />Modifier</button>
            </header>
            <dl class="space-y-2 text-[13px]">
              @for (r of s.rows; track r.label) { <div class="flex justify-between gap-4"><dt class="shrink-0 text-muted">{{ r.label }}</dt><dd class="text-right font-medium text-ink">{{ r.value || '—' }}</dd></div> }
            </dl>
          </article>
        }
        <article class="card card-pad">
          <header class="mb-3 flex items-center gap-2.5">
            <nx-tone-icon icon="paperclip" tone="cyan" [size]="30" />
            <h3 class="flex-1 text-sm font-semibold text-ink">Documents</h3>
            <button type="button" class="btn btn-ghost btn-sm" (click)="w.go(4)"><nx-icon name="pencil" [size]="14" />Modifier</button>
          </header>
          @if (v().documents.length) {
            <ul class="space-y-1.5 text-[13px]">@for (d of v().documents; track d.name) { <li class="flex justify-between gap-3"><span class="truncate text-ink">{{ d.name }}</span><span class="shrink-0 text-xs text-muted">{{ kinds[d.kind] }}</span></li> }</ul>
          } @else { <p class="text-[13px] text-muted">Aucun document déposé. Les {{ requiredMissing() }} document(s) requis resteront à fournir depuis le dossier.</p> }
        </article>
      </div>
    </div>
  `,
})
export class StepSummary {
  protected readonly w = inject(WizardState);
  protected readonly v = this.w.value;
  protected readonly typeIcon = TYPE_ICON;
  protected readonly kinds = DOCUMENT_KIND_LABEL;
  protected readonly reference = this.w.ops.nextReference();

  protected readonly incomplete = computed(() => this.w.steps.filter((s, i) => !this.w.stepValid()[i]).map((s) => s.label).join(', '));
  protected readonly requiredMissing = computed(() => this.w.expectedDocs().filter((d) => d.required && !this.v().documents.some((f) => f.kind === d.kind)).length);

  protected readonly sections = computed<Section[]>(() => {
    const v = this.v();
    const place = (key: string): string => { const p = PLACE_OPTIONS.find((o) => o.key === key)?.place; return p ? `${p.city} (${p.code}), ${p.country}` : ''; };
    const user = (id: string): string => (id ? this.w.identity.fullName(id) : '');
    const agency = this.w.agencies().find((a) => a.id === v.assignment.agencyId)?.name ?? '';
    const client = this.w.client();
    const priority = PRIORITY_OPTIONS.find((p) => p.value === v.general.priority)?.label ?? '';
    const date = (iso: string): string => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '');
    return [
      { title: 'Informations générales', icon: 'folder-open', step: 0, rows: [
        { label: 'Type', value: OPERATION_TYPE_LABEL[v.general.type] }, { label: 'Priorité', value: priority }, { label: 'Incoterm', value: v.general.incoterm },
        { label: 'Régime douanier', value: v.general.customsRegime }, { label: 'ETA', value: date(v.general.eta) }, { label: 'Échéance', value: date(v.general.dueAt) },
      ] },
      { title: 'Client & interlocuteur', icon: 'building2', step: 1, rows: [
        { label: 'Client', value: client?.name ?? '' }, { label: 'Interlocuteur', value: v.client.contactName || client?.contactName || '' },
        { label: 'E-mail', value: v.client.contactEmail || client?.email || '' }, { label: 'Téléphone', value: v.client.contactPhone || client?.phone || '' },
      ] },
      { title: 'Transport', icon: MODE_ICON[v.transport.mode], step: 2, rows: [
        { label: 'Mode', value: MODE_LABEL[v.transport.mode] }, { label: 'Origine', value: place(v.transport.originKey) }, { label: 'Destination', value: place(v.transport.destinationKey) },
        { label: 'Transporteur', value: v.transport.carrier }, { label: 'N° de transport', value: v.transport.transportRef }, { label: 'Conteneur / véhicule', value: v.transport.containerNo.toUpperCase() },
      ] },
      { title: 'Marchandise', icon: 'package', step: 3, rows: [
        { label: 'Désignation', value: v.goods.goods }, { label: 'Code SH', value: v.goods.hsCode }, { label: 'Colis', value: String(v.goods.packages) },
        { label: 'Poids · Volume', value: `${v.goods.weightKg} kg · ${v.goods.volumeM3} m³` }, { label: 'Valeur', value: `${(v.goods.valueXof || 0).toLocaleString('fr-FR')} FCFA` },
      ] },
      { title: 'Affectation', icon: 'users', step: 5, rows: [
        { label: 'Responsable', value: user(v.assignment.managerId) }, { label: 'Agent', value: user(v.assignment.agentId) }, { label: 'Agence', value: agency },
      ] },
    ];
  });
}
