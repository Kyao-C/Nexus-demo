import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal } from '@angular/core';
import { NotificationSettings } from '../../../core/models/tenant.model';
import { AuditService, NotificationService } from '../../../core/services/audit-notification-identity.service';
import { AuthService } from '../../../core/services/auth.service';
import { PlatformService } from '../../../core/services/platform.service';
import { TenantContextService } from '../../../core/services/tenant-context.service';
import { ToastService } from '../../../core/services/ui.service';
import { NX_UI } from '../../../shared/ui';
import { NxSwitch } from '../shared/nx-switch';

interface SettingMeta { key: keyof NotificationSettings; icon: string; title: string; description: string; group: 'internal' | 'external' }

const SETTINGS: SettingMeta[] = [
  { key: 'emailOnDelay', icon: 'clock', title: 'Alerte e-mail en cas de retard', description: 'Prévient le responsable du dossier lorsque l’échéance est dépassée.', group: 'internal' },
  { key: 'emailOnInvoiceOverdue', icon: 'receipt', title: 'Alerte e-mail sur factures échues', description: 'Informe la direction financière des créances en retard de paiement.', group: 'internal' },
  { key: 'pushOnStatusChange', icon: 'bell', title: 'Notification à chaque changement de statut', description: 'Notifications dans l’application lors de l’évolution d’un dossier.', group: 'internal' },
  { key: 'dailyDigest', icon: 'newspaper', title: 'Synthèse quotidienne', description: 'Résumé des dossiers, validations et incidents envoyé chaque matin.', group: 'internal' },
  { key: 'clientNotifications', icon: 'users', title: 'Notifications du portail client', description: 'Informe les clients externes des jalons de leurs expéditions et de leurs factures.', group: 'external' },
];

const EMPTY: NotificationSettings = { emailOnDelay: false, emailOnInvoiceOverdue: false, pushOnStatusChange: false, dailyDigest: false, clientNotifications: false };

/** Paramétrage des notifications de l'entreprise (`Tenant.notificationSettings`). */
@Component({
  selector: 'nx-notifications-page',
  imports: [...NX_UI, NxSwitch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header title="Notifications" subtitle="Choisissez les alertes envoyées aux collaborateurs et aux clients du portail." eyebrow="Administration">
        <button type="button" class="btn btn-secondary" (click)="sendTest()"><nx-icon name="send" [size]="16" />Envoyer une notification test</button>
      </nx-page-header>

      @if (tenant()) {
        <div class="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div class="space-y-5">
            @for (g of groups; track g.key) {
              <section class="card">
                <header class="border-b border-line px-5 py-4"><h2 class="card-title">{{ g.title }}</h2><p class="card-sub">{{ g.sub }}</p></header>
                <ul class="divide-y divide-line">
                  @for (s of g.items; track s.key) {
                    <li class="flex items-center gap-4 px-5 py-4">
                      <span class="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-2 text-brand"><nx-icon [name]="s.icon" [size]="19" /></span>
                      <span class="min-w-0 flex-1"><span class="block text-[13.5px] font-semibold text-ink">{{ s.title }}</span><span class="block text-xs text-muted">{{ s.description }}</span></span>
                      <nx-switch [checked]="draft()[s.key]" [label]="s.title" (checkedChange)="set(s.key, $event)" />
                    </li>
                  }
                </ul>
              </section>
            }
            <div class="flex flex-wrap items-center justify-end gap-2">
              @if (dirty()) { <span class="mr-auto text-[13px] text-warning">Modifications non enregistrées</span> }
              <button type="button" class="btn btn-secondary" [disabled]="!dirty()" (click)="reset()"><nx-icon name="rotate-ccw" [size]="15" />Annuler</button>
              <button type="button" class="btn btn-primary" [disabled]="!dirty()" (click)="save()"><nx-icon name="save" [size]="15" />Enregistrer</button>
            </div>
          </div>

          <aside class="card card-pad h-fit">
            <h2 class="card-title">Récapitulatif</h2>
            <p class="card-sub">{{ activeCount() }} alerte(s) active(s) sur {{ items.length }}.</p>
            <nx-progress class="mt-4 block" [value]="(activeCount() / items.length) * 100" />
            <p class="mt-4 text-[13px] text-muted">Les envois d’e-mails sont simulés dans cette démonstration : les alertes apparaissent dans la cloche de notifications. Utilisez « Envoyer une notification test » pour vérifier le rendu.</p>
          </aside>
        </div>
      }
    </div>
  `,
})
export class NotificationsPage {
  protected readonly tenant = inject(TenantContextService).tenant;
  private readonly platform = inject(PlatformService);
  private readonly audit = inject(AuditService);
  private readonly notifications = inject(NotificationService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  protected readonly items = SETTINGS;
  protected readonly groups = [
    { key: 'internal', title: 'Collaborateurs', sub: 'Alertes destinées aux équipes internes.', items: SETTINGS.filter((s) => s.group === 'internal') },
    { key: 'external', title: 'Clients externes', sub: 'Communications envoyées via Nexus Customer.', items: SETTINGS.filter((s) => s.group === 'external') },
  ];

  protected readonly draft = linkedSignal<NotificationSettings>(() => ({ ...(this.tenant()?.notificationSettings ?? EMPTY) }));
  protected readonly dirty = computed(() => {
    const saved = this.tenant()?.notificationSettings;
    return !!saved && SETTINGS.some((s) => saved[s.key] !== this.draft()[s.key]);
  });
  protected readonly activeCount = computed(() => SETTINGS.filter((s) => this.draft()[s.key]).length);

  protected set(key: keyof NotificationSettings, value: boolean): void { this.draft.update((d) => ({ ...d, [key]: value })); }
  protected reset(): void { this.draft.set({ ...(this.tenant()?.notificationSettings ?? EMPTY) }); }

  protected save(): void {
    const t = this.tenant();
    if (!t) return;
    const changed = SETTINGS.filter((s) => t.notificationSettings[s.key] !== this.draft()[s.key]).map((s) => s.title);
    this.platform.update({ ...t, notificationSettings: { ...this.draft() } }, 'a modifié les paramètres de notification');
    this.audit.log({ action: 'Paramètres de notification modifiés', resourceType: 'tenant', resourceId: t.id, resourceLabel: t.name, context: changed.join(' ; ') });
    this.toast.success('Préférences enregistrées', `${changed.length} paramètre(s) modifié(s).`);
  }

  protected sendTest(): void {
    this.notifications.notify({ title: 'Notification de test', body: 'Ceci est une notification de démonstration envoyée depuis l’administration.', level: 'info', userId: this.auth.user()?.id });
    this.toast.success('Notification test envoyée', 'Consultez la cloche de notifications en haut de page.');
  }
}
