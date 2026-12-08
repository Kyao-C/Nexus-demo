import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { MODULE_LABEL, PLANS, PLAN_BY_KEY } from '../../../../core/data/seed-catalog';
import { ModuleKey } from '../../../../core/models/auth.model';
import { Tenant } from '../../../../core/models/tenant.model';
import { PlatformService } from '../../../../core/services/platform.service';
import { ConfirmService, ToastService } from '../../../../core/services/ui.service';
import { NX_UI } from '../../../../shared/ui';
import { MODULE_INFO } from '../../../tenant-admin/shared/module-info';

const MODULES = Object.keys(MODULE_LABEL) as ModuleKey[];

/** Onglet « Modules souscrits » : activation par module, bornée par le plan d'abonnement. */
@Component({
  selector: 'nx-tenant-modules-tab',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card card-pad">
      <header class="flex flex-wrap items-start justify-between gap-3">
        <div><h3 class="card-title">Modules souscrits</h3>
          <p class="card-sub">{{ tenant().modules.length }} modules actifs sur {{ rows().length }} · plan {{ plan().name }}</p></div>
        <button type="button" class="btn btn-secondary btn-sm" (click)="openSubscription.emit()"><nx-icon name="credit-card" [size]="15" />Changer de plan</button>
      </header>
      <ul class="mt-4 divide-y divide-line">
        @for (m of rows(); track m.key) {
          <li class="flex items-center gap-4 py-3.5">
            <nx-tone-icon [icon]="m.icon" [tone]="m.enabled ? 'info' : 'neutral'" [size]="40" />
            <div class="min-w-0 flex-1">
              <p class="flex flex-wrap items-center gap-2 text-[14px] font-semibold text-ink">{{ m.label }}
                @if (m.core) { <nx-badge tone="neutral">Socle</nx-badge> }
                @else if (!m.inPlan) { <nx-badge tone="warning">Hors plan</nx-badge> }</p>
              <p class="text-xs text-muted">{{ m.description }}</p>
              @if (!m.inPlan) { <p class="mt-1 text-xs text-warning">Disponible à partir du plan {{ m.minPlan }}.</p> }
            </div>
            <button type="button" role="switch" class="relative inline-flex h-[22px] w-10 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50"
              [attr.aria-checked]="m.enabled" [attr.aria-label]="(m.enabled ? 'Désactiver ' : 'Activer ') + m.label" [disabled]="m.core || !m.inPlan"
              [style.background]="m.enabled ? 'var(--brand)' : 'color-mix(in srgb, var(--faint) 45%, transparent)'" (click)="toggle(m.key)">
              <span class="absolute left-0.5 size-[18px] rounded-full bg-white shadow transition-transform duration-150" [style.transform]="m.enabled ? 'translateX(18px)' : 'translateX(0)'"></span>
            </button>
          </li>
        }
      </ul>
    </section>
  `,
})
export class NxTenantModulesTab {
  readonly tenant = input.required<Tenant>();
  readonly openSubscription = output<void>();

  private readonly platform = inject(PlatformService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  protected readonly plan = computed(() => PLAN_BY_KEY[this.tenant().plan]);
  protected readonly rows = computed(() => {
    const t = this.tenant();
    return MODULES.map((key) => ({
      key, label: MODULE_LABEL[key], icon: MODULE_INFO[key].icon, description: MODULE_INFO[key].description,
      enabled: t.modules.includes(key), inPlan: this.plan().modules.includes(key), core: key === 'operations',
      minPlan: PLANS.find((p) => p.modules.includes(key))?.name ?? '',
    }));
  });

  protected async toggle(key: ModuleKey): Promise<void> {
    const t = this.tenant();
    const label = MODULE_LABEL[key];
    if (t.modules.includes(key)) {
      const ok = await this.confirm.ask({
        title: `Désactiver ${label} ?`,
        message: `Les utilisateurs de ${t.name} perdront immédiatement l’accès à ce module. Les données sont conservées et le module pourra être réactivé.`,
        confirmLabel: 'Désactiver le module', tone: 'danger',
      });
      if (!ok) return;
      this.platform.setModules(t.id, t.modules.filter((m) => m !== key));
      this.toast.warning(`${label} désactivé`, t.name);
    } else {
      this.platform.setModules(t.id, [...t.modules, key]);
      this.toast.success(`${label} activé`, t.name);
    }
  }
}
