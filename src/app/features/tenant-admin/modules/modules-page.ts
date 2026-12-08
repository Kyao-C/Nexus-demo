import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MODULE_LABEL, PLAN_BY_KEY } from '../../../core/data/seed-catalog';
import { ModuleKey } from '../../../core/models/auth.model';
import { AuditService } from '../../../core/services/audit-notification-identity.service';
import { PlatformService } from '../../../core/services/platform.service';
import { TenantContextService } from '../../../core/services/tenant-context.service';
import { ConfirmService, ToastService } from '../../../core/services/ui.service';
import { NX_UI } from '../../../shared/ui';
import { NxSwitch } from '../shared/nx-switch';
import { ALL_MODULES, MODULE_INFO } from '../shared/module-info';

type ModuleState = 'enabled' | 'available' | 'locked';

/** Modules Nexus : activation selon le plan souscrit ; les modules hors plan se demandent à Kyao Consulting. */
@Component({
  selector: 'nx-modules-page',
  imports: [...NX_UI, NxSwitch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      @if (tenant(); as t) {
        <nx-page-header title="Modules" [subtitle]="'Plan ' + planName() + ' : ' + t.modules.length + ' module(s) activé(s) sur 6. Les modules hors plan sont verrouillés.'" eyebrow="Administration" />

        <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          @for (m of modules(); track m.key + '-' + nonce()) {
            <article class="card card-pad flex flex-col" [class.opacity-90]="m.state === 'locked'">
              <div class="flex items-start gap-3">
                <span class="grid size-11 shrink-0 place-items-center rounded-xl" [class]="m.state === 'enabled' ? 'bg-brand-soft text-brand' : 'bg-surface-2 text-faint'"><nx-icon [name]="m.state === 'locked' ? 'lock' : m.icon" [size]="22" /></span>
                <div class="min-w-0 flex-1">
                  <h2 class="text-[15px] font-semibold text-ink">{{ m.label }}</h2>
                  <p class="text-xs font-medium text-muted">{{ m.tagline }}</p>
                </div>
                @if (m.state !== 'locked') { <nx-switch [checked]="m.state === 'enabled'" [disabled]="m.key === 'operations'" [label]="'Activer ' + m.label" (checkedChange)="toggle(m.key, $event)" /> }
              </div>
              <p class="mt-3 flex-1 text-[13px] text-muted">{{ m.description }}</p>
              <div class="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3">
                @switch (m.state) {
                  @case ('enabled') { <nx-badge tone="success">Activé</nx-badge><span class="text-xs text-muted">{{ m.key === 'operations' ? 'Socle obligatoire' : 'Inclus dans votre plan' }}</span> }
                  @case ('available') { <nx-badge tone="warning">Désactivé</nx-badge><span class="text-xs text-muted">Inclus dans votre plan</span> }
                  @default {
                    <nx-badge>Hors plan</nx-badge>
                    @if (requested().includes(m.key)) { <span class="inline-flex items-center gap-1 text-xs font-semibold text-success"><nx-icon name="check" [size]="14" />Demande envoyée</span> }
                    @else { <button type="button" class="btn btn-secondary btn-sm" (click)="request(m.key)"><nx-icon name="send" [size]="14" />Demander l’activation</button> }
                  }
                }
              </div>
            </article>
          }
        </div>
        <p class="mt-4 text-xs text-muted">La disponibilité des modules est fixée par le plan souscrit auprès de Kyao Consulting. Les demandes d’activation sont transmises à l’équipe plateforme (simulation).</p>
      }
    </div>
  `,
})
export class ModulesPage {
  protected readonly tenant = inject(TenantContextService).tenant;
  private readonly platform = inject(PlatformService);
  private readonly audit = inject(AuditService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  protected readonly requested = signal<ModuleKey[]>([]);
  /** Recrée les interrupteurs quand une confirmation est annulée (retour à l'état réel). */
  protected readonly nonce = signal(0);
  protected readonly planName = computed(() => { const t = this.tenant(); return t ? PLAN_BY_KEY[t.plan].name : ''; });

  protected readonly modules = computed(() => {
    const t = this.tenant();
    if (!t) return [];
    const plan = PLAN_BY_KEY[t.plan].modules;
    return ALL_MODULES.map((key) => {
      const state: ModuleState = t.modules.includes(key) ? 'enabled' : plan.includes(key) ? 'available' : 'locked';
      return { key, state, label: MODULE_LABEL[key], ...MODULE_INFO[key] };
    });
  });

  protected async toggle(key: ModuleKey, enable: boolean): Promise<void> {
    const t = this.tenant();
    if (!t) return;
    const label = MODULE_LABEL[key];
    const ok = await this.confirm.ask(enable
      ? { title: `Activer ${label} ?`, message: 'Le module deviendra visible dans la navigation selon les droits de chaque rôle.', confirmLabel: 'Activer' }
      : { title: `Désactiver ${label} ?`, message: 'Le module disparaîtra de la navigation pour tous les utilisateurs. Les données sont conservées.', confirmLabel: 'Désactiver', tone: 'danger' });
    if (!ok) { this.nonce.update((n) => n + 1); return; }
    const modules = enable ? [...t.modules, key] : t.modules.filter((m) => m !== key);
    this.platform.update({ ...t, modules }, `a ${enable ? 'activé' : 'désactivé'} le module ${label}`);
    this.audit.log({ action: enable ? 'Module activé' : 'Module désactivé', resourceType: 'module', resourceId: key, resourceLabel: label, context: `${modules.length} module(s) actif(s)` });
    this.toast.success(enable ? 'Module activé' : 'Module désactivé', label);
  }

  protected async request(key: ModuleKey): Promise<void> {
    const t = this.tenant();
    if (!t) return;
    const label = MODULE_LABEL[key];
    const ok = await this.confirm.ask({ title: `Demander l’activation de ${label} ?`, message: `${label} n’est pas inclus dans le plan ${this.planName()}. Une demande sera transmise à Kyao Consulting.`, confirmLabel: 'Envoyer la demande' });
    if (!ok) return;
    this.platform.logPlatformAction(`${t.name} demande l’activation du module ${label} (plan ${this.planName()})`, 'info');
    this.audit.log({ action: 'Activation de module demandée', resourceType: 'module', resourceId: key, resourceLabel: label, context: 'Demande transmise à Kyao Consulting' });
    this.requested.update((l) => [...l, key]);
    this.toast.success('Demande envoyée', `Kyao Consulting a été notifié pour ${label} (simulation).`);
  }
}
