import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ROLES, ROLE_BY_KEY } from '../../../core/data/seed-catalog';
import { User, UserStatus } from '../../../core/models/auth.model';
import { AuditService, IdentityService } from '../../../core/services/audit-notification-identity.service';
import { AuthService } from '../../../core/services/auth.service';
import { TenantContextService } from '../../../core/services/tenant-context.service';
import { ConfirmService, ToastService } from '../../../core/services/ui.service';
import { Column, NX_UI } from '../../../shared/ui';
import { LicenseService } from '../shared/license.service';
import { NxUserFormModal } from './user-form-modal';

/** Gestion des utilisateurs du tenant : invitation, modification, suspension / réactivation. */
@Component({
  selector: 'nx-users-page',
  imports: [...NX_UI, RouterLink, NxUserFormModal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header title="Utilisateurs" subtitle="Comptes internes de l’entreprise, rôles et accès. Les droits sont simulés côté frontend (démonstration)." eyebrow="Administration">
        <a routerLink="/app/admin/roles" class="btn btn-secondary"><nx-icon name="lock" [size]="16" />Rôles & permissions</a>
        <button type="button" class="btn btn-primary" (click)="openCreate()"><nx-icon name="user-plus" [size]="16" />Inviter un collaborateur</button>
      </nx-page-header>

      <div class="card card-pad mb-4 flex flex-wrap items-center gap-4">
        <div class="min-w-56 flex-1">
          <div class="mb-1.5 flex items-center justify-between text-[13px]"><span class="font-semibold text-ink">Licences : {{ license.used() }} / {{ license.limit() }}</span><span class="text-muted">Plan {{ license.planName() }}</span></div>
          <nx-progress [value]="license.percent()" [color]="license.reached() ? 'var(--danger)' : 'var(--brand)'" />
        </div>
        @if (license.reached()) {
          <p class="flex items-center gap-2 text-[13px] text-danger"><nx-icon name="triangle-alert" [size]="16" />Limite atteinte : suspendez un compte pour en inviter un nouveau.</p>
        } @else { <p class="text-[13px] text-muted">{{ license.remaining() }} licence(s) disponible(s)</p> }
      </div>

      <nx-table [columns]="columns" [rows]="filtered()" [loading]="identity.loading()" searchPlaceholder="Rechercher un nom, un e-mail, un rôle…" emptyIcon="users" emptyTitle="Aucun utilisateur" emptyText="Aucun compte ne correspond à vos filtres.">
        <div toolbar class="flex flex-wrap items-center gap-2">
          <select class="select select-sm !w-auto" aria-label="Filtrer par rôle" [value]="role()" (change)="role.set($any($event.target).value)">
            <option value="">Tous les rôles</option>
            @for (r of roles; track r.key) { <option [value]="r.key">{{ r.label }}</option> }
          </select>
          <select class="select select-sm !w-auto" aria-label="Filtrer par statut" [value]="status()" (change)="status.set($any($event.target).value)">
            <option value="">Tous les statuts</option>
            <option value="active">Actifs</option><option value="invited">Invités</option><option value="suspended">Suspendus</option>
          </select>
          <select class="select select-sm !w-auto" aria-label="Filtrer par agence" [value]="agency()" (change)="agency.set($any($event.target).value)">
            <option value="">Toutes les agences</option>
            @for (a of agencies(); track a.id) { <option [value]="a.id">{{ a.name }}</option> }
          </select>
          @if (hasFilters()) { <button type="button" class="btn btn-ghost btn-sm" (click)="clearFilters()"><nx-icon name="x" [size]="14" />Réinitialiser</button> }
        </div>
        <ng-template nxCell="user" let-u>
          <div class="flex items-center gap-3">
            <nx-avatar [text]="identity.initials(u.id)" [color]="u.avatarColor" [size]="34" />
            <div class="min-w-0"><p class="truncate text-[13.5px] font-semibold text-ink">{{ u.firstName }} {{ u.lastName }}@if (u.id === me()?.id) { <span class="ml-1.5 text-[11px] font-medium text-muted">(vous)</span> }</p><p class="truncate text-xs text-muted">{{ u.email }}</p></div>
          </div>
        </ng-template>
        <ng-template nxCell="role" let-u><span class="text-[13px] text-ink">{{ roleLabel(u) }}</span></ng-template>
        <ng-template nxCell="status" let-u><nx-status kind="user" [value]="u.status" /></ng-template>
        <ng-template nxCell="login" let-u><span class="text-[13px] text-muted">{{ u.status === 'invited' ? 'Jamais connecté' : (u.lastLoginAt | ago) }}</span></ng-template>
        <ng-template nxCell="actions" let-u>
          <div class="flex justify-end gap-1">
            <button type="button" class="btn btn-ghost btn-icon btn-sm" (click)="openEdit(u)" [attr.aria-label]="'Modifier ' + u.firstName"><nx-icon name="pencil" [size]="16" /></button>
            @if (u.status === 'suspended') {
              <button type="button" class="btn btn-ghost btn-icon btn-sm" (click)="toggle(u)" [attr.aria-label]="'Réactiver ' + u.firstName" title="Réactiver"><nx-icon name="user-check" [size]="16" /></button>
            } @else if (u.id !== me()?.id) {
              <button type="button" class="btn btn-ghost btn-icon btn-sm text-danger" (click)="toggle(u)" [attr.aria-label]="'Suspendre ' + u.firstName" title="Suspendre"><nx-icon name="ban" [size]="16" /></button>
            }
          </div>
        </ng-template>
      </nx-table>
    </div>
    <nx-user-form-modal [(open)]="formOpen" [user]="editing()" />
  `,
})
export class UsersPage {
  protected readonly identity = inject(IdentityService);
  protected readonly license = inject(LicenseService);
  private readonly audit = inject(AuditService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  protected readonly me = inject(AuthService).user;
  private readonly ctx = inject(TenantContextService);
  protected readonly agencies = computed(() => this.ctx.tenant()?.agencies ?? []);
  private readonly agencyById = computed(() => new Map(this.agencies().map((a) => [a.id, a.name])));

  protected readonly roles = ROLES.filter((r) => r.scope === 'tenant');
  protected readonly role = signal('');
  protected readonly status = signal('');
  protected readonly agency = signal('');
  protected readonly formOpen = signal(false);
  protected readonly editing = signal<User | null>(null);

  protected readonly hasFilters = computed(() => !!(this.role() || this.status() || this.agency()));
  protected readonly filtered = computed(() => this.identity.staff().filter((u) =>
    (!this.role() || u.roleKey === this.role()) && (!this.status() || u.status === this.status()) && (!this.agency() || u.agencyId === this.agency())));

  protected readonly columns: Column<User>[] = [
    { key: 'user', label: 'Utilisateur', sortable: true, value: (u) => `${u.firstName} ${u.lastName} ${u.email}` },
    { key: 'role', label: 'Rôle', sortable: true, hideBelow: 'md', value: (u) => ROLE_BY_KEY[u.roleKey].label },
    { key: 'agency', label: 'Agence', sortable: true, hideBelow: 'lg', value: (u) => this.agencyById().get(u.agencyId ?? '') ?? 'Toutes' },
    { key: 'status', label: 'Statut', sortable: true, value: (u) => u.status },
    { key: 'login', label: 'Dernière connexion', hideBelow: 'xl', value: (u) => u.lastLoginAt },
    { key: 'actions', label: '', align: 'right', width: '100px' },
  ];

  protected roleLabel(u: User): string { return ROLE_BY_KEY[u.roleKey].label; }

  protected openCreate(): void {
    if (this.license.reached()) {
      this.toast.warning('Limite de licences atteinte', `Le plan ${this.license.planName()} autorise ${this.license.limit()} utilisateurs. Suspendez un compte ou changez de plan.`);
      return;
    }
    this.editing.set(null);
    this.formOpen.set(true);
  }

  protected openEdit(u: User): void { this.editing.set(u); this.formOpen.set(true); }

  protected clearFilters(): void {
    this.role.set(''); this.status.set(''); this.agency.set('');
  }

  protected async toggle(u: User): Promise<void> {
    const name = `${u.firstName} ${u.lastName}`;
    const suspend = u.status !== 'suspended';
    if (!suspend && this.license.reached()) {
      this.toast.warning('Limite de licences atteinte', 'Libérez une licence avant de réactiver ce compte.');
      return;
    }
    const ok = await this.confirm.ask(suspend
      ? { title: 'Suspendre ce compte ?', message: `${name} ne pourra plus se connecter (simulation). Sa licence sera libérée.`, confirmLabel: 'Suspendre', tone: 'danger' }
      : { title: 'Réactiver ce compte ?', message: `${name} retrouvera l’accès avec le rôle ${this.roleLabel(u)} et consommera une licence.`, confirmLabel: 'Réactiver' });
    if (!ok) return;
    const next: UserStatus = suspend ? 'suspended' : 'active';
    this.identity.upsert({ ...u, status: next });
    this.audit.log({ action: suspend ? 'Utilisateur suspendu' : 'Utilisateur réactivé', resourceType: 'user', resourceId: u.id, resourceLabel: name, context: `Rôle : ${this.roleLabel(u)}` });
    this.toast.success(suspend ? 'Compte suspendu' : 'Compte réactivé', name);
  }
}
