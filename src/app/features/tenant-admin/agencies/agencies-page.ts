import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { PLACES } from '../../../core/data/seed-catalog';
import { Agency } from '../../../core/models/tenant.model';
import { AuditService, IdentityService } from '../../../core/services/audit-notification-identity.service';
import { PlatformService } from '../../../core/services/platform.service';
import { TenantContextService } from '../../../core/services/tenant-context.service';
import { ConfirmService, ToastService } from '../../../core/services/ui.service';
import { MapMarker, NX_UI, Tone } from '../../../shared/ui';
import { NxAgencyFormModal } from './agency-form-modal';

const TYPE_ICON: Record<Agency['type'], string> = { 'siège': 'landmark', agence: 'building-2', 'site portuaire': 'anchor', 'entrepôt': 'warehouse' };
const TYPE_TONE: Record<Agency['type'], Tone> = { 'siège': 'info', agence: 'cyan', 'site portuaire': 'violet', 'entrepôt': 'warning' };

/** Agences & sites de l'entreprise : CRUD sur `Tenant.agencies` + carte par ville. */
@Component({
  selector: 'nx-agencies-page',
  imports: [...NX_UI, NxAgencyFormModal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header title="Agences & sites" subtitle="Implantations de l’entreprise : siège, agences, sites portuaires et entrepôts." eyebrow="Administration">
        <button type="button" class="btn btn-primary" (click)="openCreate()"><nx-icon name="plus" [size]="16" />Nouvelle agence</button>
      </nx-page-header>

      <div class="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,460px)]">
        <section class="space-y-3">
          @for (a of agencies(); track a.id) {
            <article class="card card-pad flex items-start gap-4 transition-shadow" [class.ring-2]="selectedId() === a.id" [class.ring-brand]="selectedId() === a.id">
              <button type="button" class="flex min-w-0 flex-1 items-start gap-4 text-left" (click)="selectedId.set(a.id)" [attr.aria-label]="'Voir ' + a.name + ' sur la carte'">
                <nx-tone-icon [icon]="icon(a)" [tone]="tone(a)" [size]="42" />
                <span class="min-w-0 flex-1">
                  <span class="flex flex-wrap items-center gap-2"><span class="text-[14px] font-semibold text-ink">{{ a.name }}</span><nx-badge [tone]="tone(a)">{{ a.type }}</nx-badge></span>
                  <span class="mt-1 block text-[13px] text-muted">{{ a.city }}@if (a.address) { · {{ a.address }} }</span>
                  <span class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                    @if (a.phone) { <span class="inline-flex items-center gap-1"><nx-icon name="phone" [size]="13" />{{ a.phone }}</span> }
                    <span class="inline-flex items-center gap-1"><nx-icon name="user" [size]="13" />{{ a.managerId ? identity.fullName(a.managerId) : 'Responsable non défini' }}</span>
                    <span class="inline-flex items-center gap-1"><nx-icon name="users" [size]="13" />{{ memberCount(a.id) }} collaborateur(s)</span>
                  </span>
                </span>
              </button>
              <div class="flex shrink-0 gap-1">
                <button type="button" class="btn btn-ghost btn-icon btn-sm" (click)="openEdit(a)" [attr.aria-label]="'Modifier ' + a.name"><nx-icon name="pencil" [size]="16" /></button>
                <button type="button" class="btn btn-ghost btn-icon btn-sm text-danger" (click)="remove(a)" [attr.aria-label]="'Supprimer ' + a.name"><nx-icon name="trash2" [size]="16" /></button>
              </div>
            </article>
          } @empty {
            <div class="card"><nx-empty icon="warehouse" title="Aucune agence" text="Ajoutez le siège ou une première implantation."><button type="button" class="btn btn-primary btn-sm" (click)="openCreate()">Nouvelle agence</button></nx-empty></div>
          }
        </section>

        <aside class="card h-fit overflow-hidden xl:sticky xl:top-20">
          <div class="border-b border-line px-5 py-3.5"><h2 class="card-title">Carte des implantations</h2><p class="card-sub">{{ agencies().length }} site(s) — cliquez sur un marqueur pour le sélectionner.</p></div>
          <nx-map [markers]="markers()" [height]="400" [selectedId]="selectedId()" [zoom]="6" [center]="[7, -5]" (markerClick)="selectedId.set($event)" />
        </aside>
      </div>
    </div>
    <nx-agency-form-modal [(open)]="formOpen" [agency]="editing()" (saved)="save($event)" />
  `,
})
export class AgenciesPage {
  protected readonly identity = inject(IdentityService);
  private readonly ctx = inject(TenantContextService);
  private readonly platform = inject(PlatformService);
  private readonly audit = inject(AuditService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  protected readonly agencies = computed(() => this.ctx.tenant()?.agencies ?? []);
  protected readonly selectedId = signal<string | null>(null);
  protected readonly formOpen = signal(false);
  protected readonly editing = signal<Agency | null>(null);

  protected readonly markers = computed<MapMarker[]>(() => {
    const seen = new Map<string, number>();
    return this.agencies().flatMap((a) => {
      const place = Object.values(PLACES).find((p) => p.city === a.city);
      if (!place) return [];
      const n = seen.get(a.city) ?? 0;
      seen.set(a.city, n + 1);
      // Décalage léger quand plusieurs sites partagent la même ville.
      return [{ id: a.id, lat: place.lat + n * 0.03, lng: place.lng + n * 0.04, icon: TYPE_ICON[a.type], tone: TYPE_TONE[a.type], label: `${a.name} — ${a.city}` }];
    });
  });

  protected icon(a: Agency): string { return TYPE_ICON[a.type]; }
  protected tone(a: Agency): Tone { return TYPE_TONE[a.type]; }
  protected memberCount(id: string): number { return this.identity.staff().filter((u) => u.agencyId === id && u.status !== 'suspended').length; }

  protected openCreate(): void { this.editing.set(null); this.formOpen.set(true); }
  protected openEdit(a: Agency): void { this.editing.set(a); this.formOpen.set(true); }

  protected save(agency: Agency): void {
    const t = this.ctx.tenant();
    if (!t) return;
    const exists = t.agencies.some((a) => a.id === agency.id);
    const agencies = exists ? t.agencies.map((a) => (a.id === agency.id ? agency : a)) : [...t.agencies, agency];
    this.platform.update({ ...t, agencies }, exists ? `a modifié l’agence ${agency.name}` : `a créé l’agence ${agency.name}`);
    this.audit.log({ action: exists ? 'Agence modifiée' : 'Agence créée', resourceType: 'agency', resourceId: agency.id, resourceLabel: agency.name, context: `${agency.type} — ${agency.city}` });
    this.selectedId.set(agency.id);
    this.toast.success(exists ? 'Agence mise à jour' : 'Agence créée', `${agency.name} — ${agency.city}`);
  }

  protected async remove(a: Agency): Promise<void> {
    const t = this.ctx.tenant();
    if (!t) return;
    if (t.agencies.length <= 1) { this.toast.warning('Suppression impossible', 'L’entreprise doit conserver au moins une implantation.'); return; }
    const members = this.identity.staff().filter((u) => u.agencyId === a.id);
    const ok = await this.confirm.ask({
      title: 'Supprimer cette agence ?',
      message: members.length ? `${a.name} sera supprimée ; ${members.length} utilisateur(s) rattaché(s) seront rattachés à « Toutes les agences ».` : `${a.name} sera définitivement supprimée.`,
      confirmLabel: 'Supprimer', tone: 'danger',
    });
    if (!ok) return;
    members.forEach((u) => this.identity.upsert({ ...u, agencyId: undefined }));
    this.platform.update({ ...t, agencies: t.agencies.filter((x) => x.id !== a.id) }, `a supprimé l’agence ${a.name}`);
    this.audit.log({ action: 'Agence supprimée', resourceType: 'agency', resourceId: a.id, resourceLabel: a.name, context: `${a.type} — ${a.city}` });
    if (this.selectedId() === a.id) this.selectedId.set(null);
    this.toast.success('Agence supprimée', a.name);
  }
}
