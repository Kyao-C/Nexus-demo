import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { PLAN_BY_KEY } from '../../../core/data/seed-catalog';
import { PlanKey, Tenant, TenantStatus } from '../../../core/models/tenant.model';
import { AuthService } from '../../../core/services/auth.service';
import { PlatformService } from '../../../core/services/platform.service';
import { PlatformAnalyticsService } from './platform-analytics.service';
import { ConfirmService, ToastService } from '../../../core/services/ui.service';
import { formatXof } from '../../../shared/ui';

/** Actions sensibles sur un tenant (avec confirmation, retour utilisateur et journalisation par PlatformService). */
@Injectable({ providedIn: 'root' })
export class TenantActionsService {
  private readonly platform = inject(PlatformService);
  private readonly analytics = inject(PlatformAnalyticsService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  actAs(tenant: Tenant, target = '/app/dashboard'): void {
    this.auth.actAsTenant(tenant.id);
    this.toast.info(`Vous agissez pour ${tenant.name}`, 'Utilisez le sélecteur d’entreprise pour revenir à la plateforme.');
    void this.router.navigateByUrl(target);
  }

  async setStatus(tenant: Tenant, status: TenantStatus): Promise<boolean> {
    const suspend = status === 'suspended';
    const users = this.analytics.staffCount(tenant.id);
    const ok = await this.confirm.ask({
      title: suspend ? `Suspendre ${tenant.name} ?` : `Activer ${tenant.name} ?`,
      message: suspend
        ? `Les ${users} utilisateurs de l’entreprise ne pourront plus accéder à Kyao Nexus et le portail client sera indisponible. Cette action est journalisée.`
        : 'L’entreprise et ses utilisateurs retrouveront immédiatement l’accès à leurs modules souscrits.',
      confirmLabel: suspend ? 'Suspendre l’entreprise' : 'Activer l’entreprise',
      tone: suspend ? 'danger' : 'primary',
    });
    if (!ok) return false;
    this.platform.setStatus(tenant.id, status);
    if (suspend) this.toast.warning('Entreprise suspendue', tenant.name); else this.toast.success('Entreprise activée', tenant.name);
    return true;
  }

  async changePlan(tenant: Tenant, plan: PlanKey): Promise<boolean> {
    const target = PLAN_BY_KEY[plan];
    const users = this.analytics.staffCount(tenant.id);
    if (users > target.usersLimit) {
      this.toast.error('Changement impossible', `${tenant.name} compte ${users} utilisateurs ; le plan ${target.name} est limité à ${target.usersLimit}.`);
      return false;
    }
    const ok = await this.confirm.ask({
      title: `Passer ${tenant.name} au plan ${target.name} ?`,
      message: `Nouveau tarif : ${formatXof(target.priceMonthlyXof)} / mois (actuellement ${formatXof(tenant.mrrXof)}). Limite : ${target.usersLimit} utilisateurs. Les modules du plan seront activés.`,
      confirmLabel: 'Confirmer le changement',
    });
    if (!ok) return false;
    this.platform.changePlan(tenant.id, plan);
    this.toast.success(`Plan ${target.name} appliqué`, tenant.name);
    return true;
  }
}
