import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { Branding, Tenant } from '../../../core/models/tenant.model';
import { AuditService } from '../../../core/services/audit-notification-identity.service';
import { AuthService } from '../../../core/services/auth.service';
import { PlatformService } from '../../../core/services/platform.service';
import { ToastService } from '../../../core/services/ui.service';
import { NX_UI } from '../../../shared/ui';
import { NxColorField } from './color-field';
import { contrastRatio, inkFor, verdict } from './color-utils';

const MAX_LOGO_BYTES = 300 * 1024;
const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp'];

/** Éditeur de marque : logo, couleurs, contraste et aperçu en direct. Réutilisé par l'administration plateforme et entreprise. */
@Component({
  selector: 'nx-brand-editor',
  imports: [...NX_UI, NxColorField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div class="space-y-5">
        <section class="card card-pad">
          <h3 class="card-title">Logo</h3>
          <p class="card-sub">PNG, JPEG, SVG ou WebP — 300 Ko maximum. Le logo remplace le monogramme dans toute l’interface.</p>
          <div class="mt-4 flex flex-wrap items-center gap-4">
            <nx-tenant-logo [monogram]="monogram() || '?'" [color]="primary()" [logoUrl]="logoUrl()" [size]="72" />
            <div class="space-y-2">
              <div class="flex flex-wrap gap-2">
                <label class="btn btn-secondary btn-sm cursor-pointer"><nx-icon name="upload" [size]="15" />Téléverser un logo
                  <input type="file" class="sr-only" accept="image/png,image/jpeg,image/svg+xml,image/webp" (change)="onFile($event)" />
                </label>
                @if (logoUrl()) { <button type="button" class="btn btn-ghost btn-sm" (click)="logoUrl.set(null)"><nx-icon name="trash2" [size]="15" />Retirer</button> }
              </div>
              @if (logoError()) { <p class="error !mt-0">{{ logoError() }}</p> } @else { <p class="hint !mt-0">{{ logoUrl() ? 'Logo personnalisé (aperçu ci-contre).' : 'Aucun logo : le monogramme est utilisé.' }}</p> }
            </div>
            <div class="ml-auto w-28">
              <label class="label" for="monogram">Monogramme</label>
              <input id="monogram" class="input uppercase" maxlength="3" [value]="monogram()" (input)="monogram.set($any($event.target).value.toUpperCase())" />
            </div>
          </div>
        </section>

        <section class="card card-pad">
          <h3 class="card-title">Couleurs</h3>
          <p class="card-sub">La couleur principale s’applique aux boutons, liens actifs et indicateurs de toute l’interface.</p>
          <div class="mt-4 grid gap-6 md:grid-cols-2">
            <nx-color-field label="Couleur principale" [(value)]="primary" />
            <nx-color-field label="Couleur secondaire" [(value)]="secondary" />
          </div>
          <div class="mt-5 grid gap-2 rounded-xl bg-surface-2 p-3 text-[13px] sm:grid-cols-2">
            <div class="flex items-center justify-between gap-2"><span class="text-muted">Texte sur boutons principaux</span><span class="flex items-center gap-2"><span class="mono font-semibold">{{ onButton().ratio }}:1</span><nx-badge [tone]="onButton().tone">{{ onButton().label }}</nx-badge></span></div>
            <div class="flex items-center justify-between gap-2"><span class="text-muted">Couleur sur fond blanc</span><span class="flex items-center gap-2"><span class="mono font-semibold">{{ onWhite().ratio }}:1</span><nx-badge [tone]="onWhite().tone">{{ onWhite().label }}</nx-badge></span></div>
          </div>
        </section>
      </div>

      <aside class="card card-pad h-fit xl:sticky xl:top-20">
        <h3 class="card-title">Aperçu en direct</h3>
        <p class="card-sub">Rendu simplifié de l’interface avec cette marque.</p>
        <div class="mt-4 overflow-hidden rounded-xl border border-line bg-bg">
          <div class="flex h-[210px]">
            <div class="flex w-24 flex-col gap-2 p-3" style="background:#122B45">
              <nx-tenant-logo [monogram]="monogram() || '?'" [color]="primary()" [logoUrl]="logoUrl()" [size]="26" />
              @for (i of [0, 1, 2, 3]; track i) {
                <span class="h-2 rounded-full" [style.background]="i === 0 ? primary() : 'rgb(255 255 255 / 18%)'" [style.width.%]="i === 0 ? 88 : 60 + i * 8"></span>
              }
            </div>
            <div class="flex-1 space-y-3 p-3">
              <div class="flex items-center justify-between"><span class="h-2.5 w-20 rounded-full bg-line"></span><span class="h-5 w-5 rounded-full" [style.background]="secondary()"></span></div>
              <div class="rounded-lg border border-line bg-surface p-2.5">
                <p class="text-[11px] font-semibold text-ink">Dossier TR-2026-001</p>
                <div class="mt-2 flex items-center gap-1.5">
                  <span class="rounded-full px-2 py-0.5 text-[10px] font-semibold" [style.background]="'color-mix(in srgb,' + primary() + ' 14%, transparent)'" [style.color]="primary()">En transit</span>
                  <span class="rounded-full px-2 py-0.5 text-[10px] font-semibold" [style.background]="'color-mix(in srgb,' + secondary() + ' 14%, transparent)'" [style.color]="secondary()">Import</span>
                </div>
                <div class="mt-2.5 h-1.5 overflow-hidden rounded-full bg-line"><span class="block h-full w-2/3 rounded-full" [style.background]="primary()"></span></div>
              </div>
              <span class="inline-flex h-7 items-center rounded-lg px-3 text-[11px] font-semibold" [style.background]="primary()" [style.color]="ink()">Enregistrer</span>
            </div>
          </div>
        </div>
      </aside>
    </div>

    <div class="mt-5 flex flex-wrap items-center justify-end gap-2">
      @if (dirty()) { <span class="mr-auto text-[13px] text-warning">Modifications non enregistrées</span> }
      <button type="button" class="btn btn-secondary" [disabled]="!dirty()" (click)="reset()"><nx-icon name="rotate-ccw" [size]="15" />Annuler</button>
      <button type="button" class="btn btn-primary" [disabled]="!dirty() || !valid()" (click)="save()"><nx-icon name="save" [size]="15" />Enregistrer la marque</button>
    </div>
  `,
})
export class NxBrandEditor {
  readonly tenant = input.required<Tenant>();
  readonly saved = output<Branding>();

  private readonly platform = inject(PlatformService);
  private readonly toast = inject(ToastService);
  private readonly audit = inject(AuditService);
  private readonly auth = inject(AuthService);

  protected readonly primary = linkedSignal(() => this.tenant().branding.primaryColor);
  protected readonly secondary = linkedSignal(() => this.tenant().branding.secondaryColor);
  protected readonly logoUrl = linkedSignal<string | null>(() => this.tenant().branding.logoUrl);
  protected readonly monogram = linkedSignal(() => this.tenant().branding.monogram);
  protected readonly logoError = signal<string | null>(null);

  protected readonly ink = computed(() => inkFor(this.primary()));
  protected readonly onButton = computed(() => verdict(contrastRatio(this.primary(), this.ink())));
  protected readonly onWhite = computed(() => verdict(contrastRatio(this.primary(), '#ffffff')));
  protected readonly valid = computed(() => this.monogram().trim().length > 0);
  protected readonly dirty = computed(() => {
    const b = this.tenant().branding;
    return b.primaryColor !== this.primary() || b.secondaryColor !== this.secondary() || b.logoUrl !== this.logoUrl() || b.monogram !== this.monogram();
  });

  protected onFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!LOGO_TYPES.includes(file.type)) { this.logoError.set('Format non supporté (PNG, JPEG, SVG ou WebP).'); return; }
    if (file.size > MAX_LOGO_BYTES) { this.logoError.set(`Fichier trop volumineux (${Math.round(file.size / 1024)} Ko) — 300 Ko maximum.`); return; }
    const reader = new FileReader();
    reader.onload = () => { this.logoUrl.set(String(reader.result)); this.logoError.set(null); };
    reader.onerror = () => this.logoError.set('Lecture du fichier impossible.');
    reader.readAsDataURL(file);
  }

  protected reset(): void {
    const b = this.tenant().branding;
    this.primary.set(b.primaryColor); this.secondary.set(b.secondaryColor); this.logoUrl.set(b.logoUrl); this.monogram.set(b.monogram); this.logoError.set(null);
  }

  protected save(): void {
    const t = this.tenant();
    const branding: Branding = { monogram: this.monogram().trim().slice(0, 3), logoUrl: this.logoUrl(), primaryColor: this.primary(), secondaryColor: this.secondary() };
    this.platform.update({ ...t, branding }, 'a mis à jour l’identité visuelle');
    if (this.auth.tenantId() === t.id) {
      this.audit.log({ action: 'Marque mise à jour', resourceType: 'tenant', resourceId: t.id, resourceLabel: t.name, context: `Couleur ${branding.primaryColor}${branding.logoUrl ? ', logo personnalisé' : ''}` });
    }
    this.toast.success('Marque enregistrée', 'L’identité visuelle est appliquée immédiatement à l’interface.');
    this.saved.emit(branding);
  }
}
