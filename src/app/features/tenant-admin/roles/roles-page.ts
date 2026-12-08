import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { PERMISSION_LABEL, ROLES } from '../../../core/data/seed-catalog';
import { RoleDefinition, RoleKey } from '../../../core/models/auth.model';
import { IdentityService } from '../../../core/services/audit-notification-identity.service';
import { ConfirmService, ToastService } from '../../../core/services/ui.service';
import { NX_UI } from '../../../shared/ui';
import { NxRoleMatrix } from './role-matrix';
import { RoleMatrixService } from './role-matrix.service';

/** Rôles & permissions : cartes de rôles et matrice éditable (simulation frontend). */
@Component({
  selector: 'nx-roles-page',
  imports: [...NX_UI, NxRoleMatrix],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header title="Rôles & permissions" subtitle="Profils de l’entreprise et droits associés. Sélectionnez un rôle pour le mettre en évidence dans la matrice." eyebrow="Administration">
        <button type="button" class="btn btn-secondary" [disabled]="!matrix.changes()" (click)="reset()"><nx-icon name="rotate-ccw" [size]="16" />Rétablir les droits par défaut @if (matrix.changes()) { ({{ matrix.changes() }}) }</button>
      </nx-page-header>

      <div class="mb-5 flex items-start gap-3 rounded-xl border border-warning/40 bg-warning/10 p-4 text-[13px]" role="note">
        <nx-icon name="triangle-alert" [size]="18" class="mt-0.5 shrink-0 text-warning" />
        <p class="text-ink"><b>Droits simulés côté frontend.</b> Cette matrice illustre la gestion des habilitations : les modifications restent en mémoire du navigateur, n’affectent pas les accès réels de la démonstration et ne constituent pas une sécurité. En production, rôles et permissions seront portés par Keycloak et appliqués par Spring Security (isolation par <span class="mono">tenant_id</span>).</p>
      </div>

      <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        @for (r of roles; track r.key) {
          <button type="button" class="card card-pad text-left transition-all hover:-translate-y-0.5 hover:shadow-pop" [class.ring-2]="selected() === r.key" [class.ring-brand]="selected() === r.key" (click)="select(r)">
            <div class="flex items-center justify-between gap-2"><span class="grid size-8 place-items-center rounded-lg bg-brand-soft text-brand"><nx-icon [name]="icon(r)" [size]="16" /></span><nx-badge>{{ count(r.key) }} utilisateur{{ count(r.key) > 1 ? 's' : '' }}</nx-badge></div>
            <h3 class="mt-3 text-[13.5px] font-semibold leading-snug text-ink">{{ r.label }}</h3>
            <p class="mt-1 line-clamp-2 text-xs text-muted">{{ r.description }}</p>
            <p class="mt-2 text-[11px] font-medium text-faint">{{ matrix.count(r.key) }} permissions · niveau {{ r.level }}</p>
          </button>
        }
      </div>

      <h2 class="card-title mt-8 mb-3">Matrice rôles × permissions</h2>
      <nx-role-matrix [highlight]="selected()" />
      <p class="mt-3 text-xs text-muted">Légende : <span class="text-brand">■</span> accordé · <span class="text-warning">■</span> modifié par rapport au profil standard · le droit « Administrer l’entreprise » de l’administrateur est verrouillé.</p>
    </div>

    <nx-drawer [(open)]="drawerOpen" [title]="current()?.label ?? ''" [subtitle]="current()?.description">
      @if (current(); as r) {
        <h3 class="eyebrow mb-2">Permissions du profil standard</h3>
        <ul class="mb-6 space-y-1.5">
          @for (p of r.permissions; track p) { <li class="flex items-center gap-2 text-[13px] text-ink"><nx-icon name="check" [size]="15" class="text-success" />{{ labels[p] }}<span class="mono ml-auto text-[11px] text-faint">{{ p }}</span></li> }
        </ul>
        <h3 class="eyebrow mb-2">Utilisateurs ({{ members().length }})</h3>
        @if (members().length === 0) { <p class="text-[13px] text-muted">Aucun utilisateur n’a ce rôle.</p> }
        <ul class="space-y-2">
          @for (u of members(); track u.id) { <li class="flex items-center gap-3"><nx-avatar [text]="identity.initials(u.id)" [color]="u.avatarColor" [size]="30" /><span class="text-[13px] text-ink">{{ u.firstName }} {{ u.lastName }}</span><nx-status class="ml-auto" kind="user" [value]="u.status" /></li> }
        </ul>
      }
    </nx-drawer>
  `,
})
export class RolesPage {
  protected readonly matrix = inject(RoleMatrixService);
  protected readonly identity = inject(IdentityService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  protected readonly roles = ROLES.filter((r) => r.scope === 'tenant');
  protected readonly labels = PERMISSION_LABEL;
  protected readonly selected = signal<RoleKey | null>(null);
  protected readonly drawerOpen = signal(false);
  protected readonly current = computed(() => this.roles.find((r) => r.key === this.selected()) ?? null);
  protected readonly members = computed(() => this.identity.staff().filter((u) => u.roleKey === this.selected()));

  protected count(role: RoleKey): number { return this.identity.staff().filter((u) => u.roleKey === role).length; }

  protected select(r: RoleDefinition): void {
    this.selected.set(r.key);
    this.drawerOpen.set(true);
  }

  protected icon(r: RoleDefinition): string {
    return r.level >= 4 ? 'shield-check' : r.level >= 2 ? 'user-cog' : r.key === 'field_agent' ? 'smartphone' : 'user';
  }

  protected async reset(): Promise<void> {
    const ok = await this.confirm.ask({ title: 'Rétablir les droits par défaut ?', message: 'Les modifications de la matrice (en mémoire) seront annulées.', confirmLabel: 'Rétablir' });
    if (!ok) return;
    this.matrix.reset();
    this.toast.success('Droits rétablis', 'Simulation : matrice remise aux profils standards.');
  }
}
