import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DOCUMENT_KIND_LABEL, DocumentStatus, NexusDocument } from '../../../core/models/operations.model';
import { AuthService } from '../../../core/services/auth.service';
import { IdentityService } from '../../../core/services/audit-notification-identity.service';
import { OperationsService } from '../../../core/services/operations.service';
import { ConfirmService, ToastService } from '../../../core/services/ui.service';
import { NX_UI } from '../../../shared/ui';

/** Aperçu (fictif) et gestion d'un document : validation, rejet, téléchargement simulé. */
@Component({
  selector: 'nx-document-drawer',
  imports: [...NX_UI, DatePipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nx-drawer [(open)]="open" [title]="doc()?.name ?? 'Document'" [subtitle]="kindLabel()" [width]="560">
      @if (doc(); as d) {
        <div class="space-y-5">
          <div class="flex flex-wrap items-center gap-2">
            <nx-status kind="document" [value]="d.status" />
            @if (d.clientVisible) { <span class="badge badge-cyan badge-plain"><nx-icon name="eye" [size]="12" />Visible du client</span> }
            @if (expiry(); as e) { <span class="badge badge-plain" [class]="e.cls">{{ e.label }}</span> }
          </div>

          <div class="relative mx-auto aspect-[1/1.3] w-full max-w-[360px] overflow-hidden rounded-lg border border-line bg-white p-6 shadow-card" aria-label="Aperçu fictif du document">
            <div class="flex items-center justify-between"><span class="h-3 w-24 rounded bg-slate-200"></span><span class="h-3 w-12 rounded bg-slate-200"></span></div>
            <p class="mt-5 text-[11px] font-bold tracking-[.14em] text-slate-500 uppercase">{{ kindLabel() }}</p>
            <div class="mt-3 space-y-2">@for (w of lines; track $index) { <span class="block h-2 rounded bg-slate-100" [style.width.%]="w"></span> }</div>
            <div class="mt-6 grid grid-cols-2 gap-3"><span class="h-12 rounded border border-slate-200"></span><span class="h-12 rounded border border-slate-200"></span></div>
            <div class="mt-5 space-y-2">@for (w of lines2; track $index) { <span class="block h-2 rounded bg-slate-100" [style.width.%]="w"></span> }</div>
            <span class="absolute right-5 bottom-6 -rotate-12 rounded-md border-2 px-2.5 py-1 text-[13px] font-extrabold tracking-widest uppercase opacity-70" [class]="stamp().cls">{{ stamp().label }}</span>
          </div>

          <dl class="grid gap-x-6 gap-y-3 text-[13px] sm:grid-cols-2">
            <div><dt class="text-xs text-muted">Dossier</dt><dd class="font-medium text-ink">@if (shipment(); as s) { <a class="text-brand hover:underline" [routerLink]="['/app/operations/shipments', s.id]">{{ s.reference }}</a> } @else { Général }</dd></div>
            <div><dt class="text-xs text-muted">Taille</dt><dd class="font-medium text-ink">{{ sizeText() }}</dd></div>
            <div><dt class="text-xs text-muted">Ajouté par</dt><dd class="font-medium text-ink">{{ identity.fullName(d.uploadedBy) }}</dd></div>
            <div><dt class="text-xs text-muted">Ajouté le</dt><dd class="font-medium text-ink">{{ d.uploadedAt | date: 'dd MMM y, HH:mm' }}</dd></div>
            @if (d.expiresAt) { <div><dt class="text-xs text-muted">Expire le</dt><dd class="font-medium text-ink">{{ d.expiresAt | date: 'dd MMM y' }}</dd></div> }
          </dl>
        </div>
      }
      <div footer>
        <button type="button" class="btn btn-secondary" (click)="download()"><nx-icon name="download" [size]="16" />Télécharger</button>
        @if (doc() && canWrite()) {
          @if (doc()!.status !== 'rejected') { <button type="button" class="btn btn-secondary text-danger" (click)="change('rejected')"><nx-icon name="circle-x" [size]="16" />Rejeter</button> }
          @if (doc()!.status !== 'valid') { <button type="button" class="btn btn-primary" (click)="change('valid')"><nx-icon name="check" [size]="16" />Valider</button> }
        }
      </div>
    </nx-drawer>
  `,
})
export class DocumentDrawer {
  private readonly ops = inject(OperationsService);
  protected readonly identity = inject(IdentityService);
  private readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  readonly open = model(false);
  readonly doc = input<NexusDocument | null>(null);

  protected readonly lines = [92, 78, 86, 64, 90, 55];
  protected readonly lines2 = [88, 70, 82, 46];
  protected readonly canWrite = computed(() => this.auth.can('operations:write'));
  protected readonly kindLabel = computed(() => (this.doc() ? DOCUMENT_KIND_LABEL[this.doc()!.kind] : ''));
  protected readonly shipment = computed(() => this.ops.shipmentById(this.doc()?.shipmentId));
  protected readonly sizeText = computed(() => {
    const kb = this.doc()?.sizeKb ?? 0;
    return kb >= 1024 ? `${(kb / 1024).toFixed(1)} Mo` : `${kb} Ko`;
  });
  protected readonly stamp = computed(() => {
    const map: Record<DocumentStatus, { label: string; cls: string }> = {
      valid: { label: 'Validé', cls: 'border-emerald-600 text-emerald-600' },
      pending: { label: 'En attente', cls: 'border-amber-600 text-amber-600' },
      missing: { label: 'Manquant', cls: 'border-red-600 text-red-600' },
      expired: { label: 'Expiré', cls: 'border-red-600 text-red-600' },
      rejected: { label: 'Rejeté', cls: 'border-red-600 text-red-600' },
    };
    return map[this.doc()?.status ?? 'pending'];
  });
  protected readonly expiry = computed(() => {
    const e = this.doc()?.expiresAt;
    if (!e) return null;
    const days = Math.round((Date.parse(e) - Date.now()) / 86_400_000);
    if (days < 0) return { label: `Expiré depuis ${-days} j`, cls: 'badge-danger' };
    if (days <= 30) return { label: `Expire dans ${days} j`, cls: 'badge-warning' };
    return null;
  });

  protected download(): void {
    const d = this.doc();
    if (d) this.toast.info('Téléchargement simulé', `« ${d.name} » — aucun fichier réel n’est stocké dans la démonstration.`);
  }

  protected async change(status: DocumentStatus): Promise<void> {
    const d = this.doc();
    if (!d) return;
    const valid = status === 'valid';
    const ok = await this.confirm.ask({
      title: valid ? 'Valider ce document ?' : 'Rejeter ce document ?',
      message: valid ? `« ${d.name} » sera marqué comme conforme.` : `« ${d.name} » sera rejeté et devra être redéposé.`,
      confirmLabel: valid ? 'Valider' : 'Rejeter',
      tone: valid ? 'primary' : 'danger',
    });
    if (!ok) return;
    this.ops.setDocumentStatus(d.id, status);
    this.toast.success(valid ? 'Document validé' : 'Document rejeté', d.name);
  }
}
