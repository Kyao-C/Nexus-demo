import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Incident } from '../../../core/models/operations.model';
import { AuthService } from '../../../core/services/auth.service';
import { AuditService, IdentityService } from '../../../core/services/audit-notification-identity.service';
import { OperationsService } from '../../../core/services/operations.service';
import { ConfirmService, ToastService } from '../../../core/services/ui.service';
import { NX_UI } from '../../../shared/ui';

type IncidentStatus = Incident['status'];

export const FLOW: { key: IncidentStatus; label: string }[] = [
  { key: 'open', label: 'Ouvert' }, { key: 'investigating', label: 'En analyse' }, { key: 'resolved', label: 'Résolu' }, { key: 'closed', label: 'Clôturé' },
];
export const NEXT: Partial<Record<IncidentStatus, { to: IncidentStatus; label: string; icon: string; message: string }>> = {
  open: { to: 'investigating', label: 'Démarrer l’analyse', icon: 'search', message: 'L’incident passera en cours d’analyse.' },
  investigating: { to: 'resolved', label: 'Marquer comme résolu', icon: 'circle-check', message: 'L’incident sera marqué comme résolu (date de résolution enregistrée).' },
  resolved: { to: 'closed', label: 'Clôturer', icon: 'archive', message: 'L’incident sera clôturé définitivement.' },
};

/** Détail d'un incident : workflow de statut avec confirmation et chronologie issue du journal d'audit. */
@Component({
  selector: 'nx-incident-drawer',
  imports: [...NX_UI, DatePipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nx-drawer [(open)]="open" [title]="incident()?.title ?? 'Incident'" [subtitle]="incident() ? category() : ''" [width]="560">
      @if (incident(); as i) {
        <div class="space-y-5">
          <div class="flex flex-wrap items-center gap-2">
            <nx-status kind="incident" [value]="i.status" /><nx-status kind="severity" [value]="i.severity" />
            <span class="badge badge-plain capitalize">{{ i.category }}</span>
            <span class="badge badge-plain">{{ sourceLabel() }}</span>
          </div>
          <p class="rounded-xl bg-surface-2 p-3.5 text-[13px] leading-relaxed text-ink">{{ i.description }}</p>

          <dl class="grid gap-x-6 gap-y-3 text-[13px] sm:grid-cols-2">
            <div><dt class="text-xs text-muted">Dossier</dt><dd class="font-medium">@if (shipment(); as s) { <a class="text-brand hover:underline" [routerLink]="['/app/operations/shipments', s.id]">{{ s.reference }}</a> } @else { <span class="text-ink">Général</span> }</dd></div>
            <div><dt class="text-xs text-muted">Signalé par</dt><dd class="font-medium text-ink">{{ identity.fullName(i.reportedBy) }}</dd></div>
            <div><dt class="text-xs text-muted">Signalé le</dt><dd class="font-medium text-ink">{{ i.reportedAt | date: 'dd MMM y, HH:mm' }}</dd></div>
            <div><dt class="text-xs text-muted">Résolu le</dt><dd class="font-medium text-ink">{{ i.resolvedAt ? (i.resolvedAt | date: 'dd MMM y, HH:mm') : '—' }}</dd></div>
          </dl>

          <div>
            <p class="eyebrow mb-3">Workflow</p>
            <ol class="flex items-center">
              @for (st of flow; track st.key; let n = $index) {
                <li class="flex items-center" [class.flex-1]="n < flow.length - 1">
                  <span class="grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold" [class]="n < stepIndex() ? 'bg-success text-white' : n === stepIndex() ? 'bg-brand text-brand-ink ring-4 ring-brand/15' : 'bg-line text-muted'">
                    @if (n < stepIndex()) { <nx-icon name="check" [size]="14" [stroke]="2.5" /> } @else { {{ n + 1 }} }
                  </span>
                  <span class="ml-2 hidden text-xs font-semibold sm:inline" [class]="n === stepIndex() ? 'text-ink' : 'text-muted'">{{ st.label }}</span>
                  @if (n < flow.length - 1) { <span class="mx-2 h-px flex-1" [class]="n < stepIndex() ? 'bg-success' : 'bg-line'"></span> }
                </li>
              }
            </ol>
          </div>

          <div>
            <p class="eyebrow mb-3">Chronologie</p>
            <ol class="relative space-y-4 border-l border-line pl-5">
              @for (e of timeline(); track e.key) {
                <li class="relative">
                  <span class="absolute top-1 -left-[26px] size-2.5 rounded-full border-2 border-surface bg-brand"></span>
                  <p class="text-[13px] font-semibold text-ink">{{ e.title }}</p>
                  <p class="text-xs text-muted">{{ e.who }} · {{ e.at | date: 'dd MMM y, HH:mm' }}@if (e.detail) { · {{ e.detail }} }</p>
                </li>
              }
            </ol>
          </div>
        </div>
      }
      <div footer>
        @if (incident() && canWrite()) {
          @if (incident()!.status === 'resolved' || incident()!.status === 'closed') { <button type="button" class="btn btn-secondary" (click)="reopen()"><nx-icon name="rotate-ccw" [size]="16" />Rouvrir</button> }
          @if (next(); as n) { <button type="button" class="btn btn-primary" (click)="advance()"><nx-icon [name]="n.icon" [size]="16" />{{ n.label }}</button> }
        } @else { <button type="button" class="btn btn-secondary" (click)="open.set(false)">Fermer</button> }
      </div>
    </nx-drawer>
  `,
})
export class IncidentDrawer {
  private readonly ops = inject(OperationsService);
  private readonly audit = inject(AuditService);
  private readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  protected readonly identity = inject(IdentityService);

  readonly open = model(false);
  readonly incident = input<Incident | null>(null);

  protected readonly flow = FLOW;
  protected readonly canWrite = computed(() => this.auth.can('operations:write'));
  protected readonly shipment = computed(() => this.ops.shipmentById(this.incident()?.shipmentId));
  protected readonly stepIndex = computed(() => FLOW.findIndex((f) => f.key === this.incident()?.status));
  protected readonly next = computed(() => NEXT[this.incident()?.status ?? 'closed'] ?? null);
  protected readonly category = computed(() => this.shipment()?.reference ?? 'Incident général');
  protected readonly sourceLabel = computed(() => ({ office: 'Bureau', field: 'Terrain', client: 'Client' })[this.incident()?.source ?? 'office']);

  protected readonly timeline = computed(() => {
    const i = this.incident();
    if (!i) return [];
    const base = [{ key: 'reported', at: i.reportedAt, title: 'Incident signalé', who: this.identity.fullName(i.reportedBy), detail: '' }];
    const events = this.audit.events().filter((e) => e.resourceType === 'incident' && e.resourceId === i.id && e.action !== 'Signalement d’incident')
      .map((e) => ({ key: e.id, at: e.at, title: e.action, who: e.userName, detail: e.context }));
    return [...base, ...events].sort((a, b) => a.at.localeCompare(b.at));
  });

  protected async advance(): Promise<void> {
    const i = this.incident();
    const n = this.next();
    if (!i || !n) return;
    const ok = await this.confirm.ask({ title: `${n.label} ?`, message: `${i.title} — ${n.message}`, confirmLabel: 'Confirmer' });
    if (!ok) return;
    this.ops.setIncidentStatus(i.id, n.to);
    this.toast.success('Statut mis à jour', `${i.title} → ${FLOW.find((f) => f.key === n.to)!.label}`);
  }

  protected async reopen(): Promise<void> {
    const i = this.incident();
    if (!i) return;
    const ok = await this.confirm.ask({ title: 'Rouvrir l’incident ?', message: `« ${i.title} » repassera au statut « Ouvert ».`, confirmLabel: 'Rouvrir' });
    if (!ok) return;
    this.ops.setIncidentStatus(i.id, 'open');
    this.toast.info('Incident rouvert', i.title);
  }
}
