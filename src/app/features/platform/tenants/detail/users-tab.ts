import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ROLE_BY_KEY } from '../../../../core/data/seed-catalog';
import { User } from '../../../../core/models/auth.model';
import { Tenant } from '../../../../core/models/tenant.model';
import { Column, NX_UI } from '../../../../shared/ui';
import { PlatformAnalyticsService } from '../../shared/platform-analytics.service';
import { TenantActionsService } from '../../shared/tenant-actions.service';

/** Onglet « Utilisateurs » : consommation des licences et liste des comptes (lecture seule côté plateforme). */
@Component({
  selector: 'nx-tenant-users-tab',
  imports: [DatePipe, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-5">
      <section class="card card-pad">
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div><h3 class="card-title">Licences utilisateurs</h3><p class="card-sub">{{ staff().length }} comptes internes sur {{ tenant().usersLimit }} autorisés par le plan</p></div>
          <button type="button" class="btn btn-secondary btn-sm" (click)="manage()"><nx-icon name="user-cog" [size]="15" />Gérer les utilisateurs</button>
        </div>
        <div class="mt-4 flex items-center gap-4">
          <nx-progress class="flex-1" [value]="pct()" [color]="pct() >= 90 ? 'var(--danger)' : pct() >= 75 ? 'var(--warning)' : 'var(--brand)'" />
          <b class="mono text-sm">{{ pct() }} %</b>
        </div>
        @if (pct() >= 90) { <p class="mt-3 flex items-center gap-2 text-[13px] text-warning"><nx-icon name="triangle-alert" [size]="15" />Limite de licences presque atteinte : proposez un changement de plan.</p> }
      </section>
      <nx-table [columns]="columns" [rows]="users()" [loading]="analytics.loading()" searchPlaceholder="Rechercher un utilisateur…" emptyIcon="users" emptyTitle="Aucun utilisateur">
        <ng-template nxCell="name" let-u>
          <span class="flex items-center gap-3"><nx-avatar [text]="initials(u)" [color]="u.avatarColor" [size]="30" /><span class="min-w-0"><b class="block truncate text-ink">{{ u.firstName }} {{ u.lastName }}</b><span class="block truncate text-xs text-muted">{{ u.email }}</span></span></span>
        </ng-template>
        <ng-template nxCell="status" let-u><nx-status kind="user" [value]="u.status" /></ng-template>
        <ng-template nxCell="lastLogin" let-u><span class="text-[13px] text-muted">{{ u.lastLoginAt | date:'dd MMM y, HH:mm' }}</span></ng-template>
      </nx-table>
    </div>
  `,
})
export class NxTenantUsersTab {
  readonly tenant = input.required<Tenant>();
  protected readonly analytics = inject(PlatformAnalyticsService);
  private readonly actions = inject(TenantActionsService);

  protected readonly users = computed(() => this.analytics.users()[this.tenant().id] ?? []);
  protected readonly staff = computed(() => this.users().filter((u) => u.roleKey !== 'external_client'));
  protected readonly pct = computed(() => Math.min(100, Math.round((this.staff().length / Math.max(1, this.tenant().usersLimit)) * 100)));

  protected readonly columns: Column<User>[] = [
    { key: 'name', label: 'Utilisateur', value: (u) => `${u.firstName} ${u.lastName} ${u.email}`, sortable: true },
    { key: 'role', label: 'Rôle', value: (u) => ROLE_BY_KEY[u.roleKey].label, sortable: true, hideBelow: 'md' },
    { key: 'status', label: 'Statut', value: (u) => u.status, sortable: true },
    { key: 'lastLogin', label: 'Dernière connexion', value: (u) => u.lastLoginAt, sortable: true, hideBelow: 'lg' },
  ];

  protected initials(u: User): string { return (u.firstName[0] + u.lastName[0]).toUpperCase(); }
  protected manage(): void { this.actions.actAs(this.tenant(), '/app/admin/users'); }
}
