import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MODE_LABEL, PartnerCategory, TransportMode } from '../../../../core/models/operations.model';
import { MapMarker, MapRoute, NX_UI } from '../../../../shared/ui';
import { MODE_ICON } from '../../shared/shipment-meta';
import { PLACE_OPTIONS, WizardState } from './wizard-state';

const REF_LABEL: Record<TransportMode, string> = { sea: 'N° de connaissement (B/L)', air: 'N° de LTA (AWB)', road: 'N° de lettre de voiture (CMR)', rail: 'N° de lettre de voiture ferroviaire' };
const EQUIPMENT_LABEL: Partial<Record<TransportMode, string>> = { sea: 'N° de conteneur', road: 'Immatriculation du camion', rail: 'N° de wagon' };
const CARRIER_CATEGORIES: Record<TransportMode, PartnerCategory[]> = {
  sea: ['compagnie maritime', 'agent'], air: ['compagnie aérienne', 'agent'], road: ['transporteur'], rail: ['transporteur'],
};

/** Étape 3 — Itinéraire, mode de transport, transporteur et références. */
@Component({
  selector: 'nx-step-transport',
  imports: [...NX_UI, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form [formGroup]="g" class="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
      <div class="space-y-6">
        <section>
          <p class="label">Mode de transport *</p>
          <div class="grid grid-cols-2 gap-3 md:grid-cols-4">
            @for (m of modes; track m) {
              <button type="button" class="flex flex-col items-center gap-2 rounded-xl border p-3.5 transition-colors" [class]="mode() === m ? 'border-brand bg-brand-soft text-brand' : 'border-line text-muted hover:bg-surface-2'" (click)="g.controls.mode.setValue(m); g.markAsDirty()">
                <nx-icon [name]="icons[m]" [size]="22" /><span class="text-[13px] font-semibold">{{ labels[m] }}</span>
              </button>
            }
          </div>
        </section>

        <section class="grid gap-4 sm:grid-cols-2">
          <div>
            <label class="label" for="t-origin">Origine *</label>
            <select id="t-origin" class="select" formControlName="originKey"><option value="">Sélectionner…</option>@for (p of places; track p.key) { <option [value]="p.key">{{ p.label }}</option> }</select>
            @if (w.showError(g.controls.originKey)) { <p class="error">L’origine est obligatoire.</p> }
          </div>
          <div>
            <label class="label" for="t-dest">Destination *</label>
            <select id="t-dest" class="select" formControlName="destinationKey"><option value="">Sélectionner…</option>@for (p of places; track p.key) { <option [value]="p.key">{{ p.label }}</option> }</select>
            @if (w.showError(g.controls.destinationKey)) { <p class="error">La destination est obligatoire.</p> }
          </div>
          @if (g.hasError('samePlace')) { <p class="error sm:col-span-2">L’origine et la destination doivent être différentes.</p> }
        </section>

        <section class="grid gap-4 sm:grid-cols-2">
          <div class="sm:col-span-2">
            <label class="label" for="t-carrier">Transporteur / compagnie *</label>
            <input id="t-carrier" class="input" formControlName="carrier" list="carrier-list" placeholder="Rechercher dans vos partenaires ou saisir un nom" autocomplete="off" />
            <datalist id="carrier-list">@for (c of carriers(); track c) { <option [value]="c"></option> }</datalist>
            @if (w.showError(g.controls.carrier)) { <p class="error">Le transporteur est obligatoire.</p> }
          </div>
          <div><label class="label" for="t-ref">{{ refLabel() }}</label><input id="t-ref" class="input mono" formControlName="transportRef" /></div>
          @if (equipmentLabel(); as eq) {
            <div>
              <label class="label" for="t-eq">{{ eq }}</label>
              <input id="t-eq" class="input mono uppercase" formControlName="containerNo" [placeholder]="mode() === 'sea' ? 'MSCU1234567' : ''" />
              @if (g.hasError('container')) { <p class="error">Format attendu : 4 lettres suivies de 7 chiffres (ex. MSCU1234567).</p> }
            </div>
          }
        </section>
      </div>

      <aside class="space-y-3">
        <div class="card overflow-hidden"><nx-map [markers]="markers()" [routes]="routes()" [height]="240" [zoom]="3" /></div>
        <p class="text-xs text-muted">{{ routeLabel() }}</p>
      </aside>
    </form>
  `,
})
export class StepTransport {
  protected readonly w = inject(WizardState);
  protected readonly g = this.w.form.controls.transport;
  protected readonly modes = Object.keys(MODE_LABEL) as TransportMode[];
  protected readonly labels = MODE_LABEL;
  protected readonly icons = MODE_ICON;
  protected readonly places = PLACE_OPTIONS;
  protected readonly mode = computed(() => this.w.value().transport.mode);
  protected readonly refLabel = computed(() => REF_LABEL[this.mode()]);
  protected readonly equipmentLabel = computed(() => EQUIPMENT_LABEL[this.mode()] ?? null);

  protected readonly carriers = computed(() => {
    const categories = CARRIER_CATEGORIES[this.mode()];
    const partners = this.w.ops.partners().filter((p) => p.status === 'active');
    const matching = partners.filter((p) => categories.includes(p.category));
    return (matching.length ? matching : partners).map((p) => p.name);
  });

  private readonly origin = computed(() => PLACE_OPTIONS.find((p) => p.key === this.w.value().transport.originKey)?.place);
  private readonly destination = computed(() => PLACE_OPTIONS.find((p) => p.key === this.w.value().transport.destinationKey)?.place);
  protected readonly markers = computed<MapMarker[]>(() => {
    const o = this.origin(); const d = this.destination();
    return [...(o ? [{ id: 'o', lat: o.lat, lng: o.lng, icon: 'map-pin', tone: 'info' as const, label: o.city }] : []), ...(d ? [{ id: 'd', lat: d.lat, lng: d.lng, icon: 'flag', tone: 'success' as const, label: d.city }] : [])];
  });
  protected readonly routes = computed<MapRoute[]>(() => {
    const o = this.origin(); const d = this.destination();
    return o && d ? [{ id: 'r', from: [o.lat, o.lng], to: [d.lat, d.lng], progress: 0, highlighted: true }] : [];
  });
  protected readonly routeLabel = computed(() => {
    const o = this.origin(); const d = this.destination();
    return o && d ? `${o.city} → ${d.city} · ${MODE_LABEL[this.mode()].toLowerCase()}` : 'Sélectionnez l’origine et la destination pour visualiser l’itinéraire.';
  });
}
