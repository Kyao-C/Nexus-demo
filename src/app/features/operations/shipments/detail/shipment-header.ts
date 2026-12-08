import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MODE_LABEL, OPERATION_TYPE_LABEL, Shipment, STATUS_LABEL, TRACKING_STEPS, trackingStepsDone } from '../../../../core/models/operations.model';
import { IdentityService } from '../../../../core/services/audit-notification-identity.service';
import { AuthService } from '../../../../core/services/auth.service';
import { OperationsService } from '../../../../core/services/operations.service';
import { ConfirmService, ToastService } from '../../../../core/services/ui.service';
import { NX_UI } from '../../../../shared/ui';
import { MODE_ICON, STATUS_COLOR, StatusAction, TYPE_ICON, statusActions } from '../../shared/shipment-meta';

export type QuickAdd = 'expense' | 'invoice' | 'document' | 'incident';

/** En-tête du dossier : identité, progression, menu d'actions de statut contextuel et actions rapides. */
@Component({
  selector: 'nx-shipment-header',
  imports: [...NX_UI, DatePipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let s = shipment();
    <section class="card card-pad">
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div class="flex min-w-0 items-start gap-3.5">
          <nx-tone-icon [icon]="typeIcon[s.type]" [size]="48" />
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h1 class="mono text-[22px] font-bold tracking-tight text-ink">{{ s.reference }}</h1>
              <nx-status kind="shipment" [value]="s.status" [late]="late()" />
              <nx-status kind="priority" [value]="s.priority" />
              @if (s.sensitive) { <span class="badge badge-warning"><nx-icon name="shield-alert" [size]="12" />Sensible</span> }
              @if (s.archived) { <span class="badge"><nx-icon name="archive" [size]="12" />Archivé</span> }
            </div>
            <p class="mt-1 text-[13.5px] text-muted">
              <a class="font-semibold text-ink hover:text-brand hover:underline" routerLink="/app/operations/clients">{{ ops.clientName(s.clientId) }}</a>
              · {{ typeLabels[s.type] }} {{ modeLabels[s.mode].toLowerCase() }} · {{ s.goods }}
            </p>
            <p class="mt-1.5 flex flex-wrap items-center gap-2 text-[13px] font-medium text-ink">
              <nx-icon [name]="modeIcon[s.mode]" [size]="15" class="text-brand" />{{ s.origin.city }} <span class="text-faint">({{ s.origin.code }})</span>
              <nx-icon name="arrow-right" [size]="14" class="text-faint" />{{ s.destination.city }} <span class="text-faint">({{ s.destination.code }})</span>
            </p>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          @if (canWrite()) {
            <div class="relative flex" (nxClickOutside)="statusMenu.set(false)">
              @if (primary(); as p) {
                <button type="button" class="btn btn-primary !rounded-r-none" [disabled]="locked(p)" [attr.title]="locked(p) ? closeHint : null" (click)="run(p)"><nx-icon [name]="locked(p) ? 'lock' : p.icon" [size]="16" />{{ p.label }}</button>
                @if (others().length) {
                  <button type="button" class="btn btn-primary !rounded-l-none border-l border-white/25 !px-2.5" (click)="statusMenu.set(!statusMenu())" aria-label="Autres actions de statut" [attr.aria-expanded]="statusMenu()"><nx-icon name="chevron-down" [size]="16" /></button>
                }
              } @else {
                <button type="button" class="btn btn-secondary" (click)="statusMenu.set(!statusMenu())"><nx-icon name="flag" [size]="16" />Changer le statut<nx-icon name="chevron-down" [size]="16" /></button>
              }
              @if (statusMenu()) {
                <ul class="absolute top-full right-0 z-30 mt-1.5 w-72 animate-rise overflow-hidden rounded-xl border border-line bg-surface p-1.5 shadow-pop" role="menu">
                  @for (a of others(); track a.key) {
                    <li><button type="button" role="menuitem" class="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium hover:bg-surface-2 disabled:opacity-50" [class]="a.tone === 'danger' ? 'text-danger' : 'text-ink'" [disabled]="locked(a)" [attr.title]="locked(a) ? closeHint : null" (click)="run(a)"><nx-icon [name]="locked(a) ? 'lock' : a.icon" [size]="16" />{{ a.label }}</button></li>
                  }
                </ul>
              }
            </div>
            <button type="button" class="btn btn-secondary" (click)="edit.emit()"><nx-icon name="pencil" [size]="16" />Modifier</button>
          }
          <div class="relative" (nxClickOutside)="moreMenu.set(false)">
            <button type="button" class="btn btn-secondary btn-icon" (click)="moreMenu.set(!moreMenu())" aria-label="Plus d’actions" [attr.aria-expanded]="moreMenu()"><nx-icon name="ellipsis-vertical" [size]="18" /></button>
            @if (moreMenu()) {
              <ul class="absolute top-full right-0 z-30 mt-1.5 w-64 animate-rise overflow-hidden rounded-xl border border-line bg-surface p-1.5 shadow-pop" role="menu">
                @if (canWrite()) {
                  @for (m of quick(); track m.key) {
                    <li><button type="button" role="menuitem" class="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-ink hover:bg-surface-2" (click)="add.emit(m.key); moreMenu.set(false)"><nx-icon [name]="m.icon" [size]="16" class="text-muted" />{{ m.label }}</button></li>
                  }
                  <li class="my-1 border-t border-line"></li>
                }
                <li><button type="button" role="menuitem" class="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-ink hover:bg-surface-2" (click)="print.emit(); moreMenu.set(false)"><nx-icon name="printer" [size]="16" class="text-muted" />Imprimer la fiche</button></li>
                @if (canWrite()) {
                  <li><button type="button" role="menuitem" class="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-ink hover:bg-surface-2" (click)="toggleArchive()"><nx-icon [name]="s.archived ? 'archive-restore' : 'archive'" [size]="16" class="text-muted" />{{ s.archived ? 'Restaurer le dossier' : 'Archiver le dossier' }}</button></li>
                }
              </ul>
            }
          </div>
        </div>
      </div>

      <div class="mt-5 grid gap-x-8 gap-y-4 border-t border-line pt-4 md:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))]">
        <div>
          <div class="mb-1.5 flex items-center justify-between text-xs"><span class="font-semibold text-ink">{{ stepLabel() }}</span><span class="mono font-bold text-ink">{{ s.progress }} %</span></div>
          <nx-progress [value]="s.progress" [color]="color()" />
          <p class="mt-1.5 text-xs text-muted">Étape {{ stepsDone() }} / {{ totalSteps }} du suivi client</p>
        </div>
        <div><p class="text-xs text-muted">ETA</p><p class="text-[13.5px] font-semibold text-ink">{{ s.eta | date: 'dd MMM y' }}</p></div>
        <div><p class="text-xs text-muted">Échéance</p><p class="text-[13.5px] font-semibold" [class]="late() ? 'text-danger' : 'text-ink'">{{ s.dueAt | date: 'dd MMM y' }}@if (late()) { <span class="text-xs font-medium"> · {{ ops.daysLate(s) }} j de retard</span> }</p></div>
        <div><p class="text-xs text-muted">Responsable</p><p class="flex items-center gap-2 text-[13.5px] font-semibold text-ink"><nx-avatar [text]="identity.initials(s.managerId)" [color]="identity.byId(s.managerId)?.avatarColor ?? '#2563EB'" [size]="22" />{{ identity.fullName(s.managerId) }}</p></div>
      </div>
    </section>
  `,
})
export class ShipmentHeader {
  protected readonly ops = inject(OperationsService);
  protected readonly identity = inject(IdentityService);
  private readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  readonly shipment = input.required<Shipment>();
  readonly edit = output<void>();
  readonly add = output<QuickAdd>();
  readonly print = output<void>();

  protected readonly typeIcon = TYPE_ICON;
  protected readonly modeIcon = MODE_ICON;
  protected readonly typeLabels = OPERATION_TYPE_LABEL;
  protected readonly modeLabels = MODE_LABEL;
  protected readonly totalSteps = TRACKING_STEPS.length;
  protected readonly closeHint = 'La clôture est réservée aux profils disposant du droit « Clôturer les dossiers ».';
  private readonly allQuick: { key: QuickAdd; label: string; icon: string }[] = [
    { key: 'expense', label: 'Ajouter une dépense', icon: 'receipt' },
    { key: 'invoice', label: 'Créer une facture', icon: 'banknote' },
    { key: 'document', label: 'Ajouter un document', icon: 'file-plus' },
    { key: 'incident', label: 'Signaler un incident', icon: 'triangle-alert' },
  ];
  protected readonly quick = computed(() => this.allQuick.filter((m) => m.key !== 'invoice' || this.auth.can('finance:write')));

  protected readonly statusMenu = signal(false);
  protected readonly moreMenu = signal(false);
  protected readonly canWrite = computed(() => this.auth.can('operations:write'));
  protected readonly late = computed(() => this.ops.isLate(this.shipment()));
  protected readonly color = computed(() => STATUS_COLOR[this.shipment().status]);
  protected readonly stepsDone = computed(() => trackingStepsDone(this.shipment().status));
  protected readonly stepLabel = computed(() => STATUS_LABEL[this.shipment().status]);
  private readonly actions = computed(() => statusActions(this.shipment().status));
  protected readonly primary = computed<StatusAction | undefined>(() => this.actions().find((a) => a.key === 'next'));
  protected readonly others = computed(() => this.actions().filter((a) => a !== this.primary()));

  protected locked(a: StatusAction): boolean { return !!a.requiresClose && !this.auth.can('operations:close'); }

  protected async run(a: StatusAction): Promise<void> {
    this.statusMenu.set(false);
    if (this.locked(a)) return;
    if (a.confirm) {
      const ok = await this.confirm.ask({ ...a.confirm, tone: a.tone === 'danger' ? 'danger' : 'primary' });
      if (!ok) return;
    }
    const s = this.shipment();
    this.ops.changeStatus(s.id, a.target);
    this.toast.success(`${s.reference} — ${STATUS_LABEL[a.target]}`, a.target === 'closed' ? 'Le client voit désormais ce dossier comme terminé.' : 'Timeline, portail client et journal d’audit mis à jour.');
  }

  protected async toggleArchive(): Promise<void> {
    this.moreMenu.set(false);
    const s = this.shipment();
    const ok = await this.confirm.ask(s.archived
      ? { title: 'Restaurer ce dossier ?', message: 'Le dossier réapparaîtra dans les listes actives.', confirmLabel: 'Restaurer' }
      : { title: 'Archiver ce dossier ?', message: 'Le dossier sera masqué des listes actives et des indicateurs. Vous pourrez le restaurer à tout moment.', confirmLabel: 'Archiver' });
    if (!ok) return;
    this.ops.archive(s.id, !s.archived);
    this.toast.success(s.archived ? 'Dossier restauré' : 'Dossier archivé', s.reference);
  }
}
