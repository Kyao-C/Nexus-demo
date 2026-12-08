import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Invoice } from '../../../core/models/operations.model';
import { OperationsService, effectiveInvoiceStatus } from '../../../core/services/operations.service';
import { TenantContextService } from '../../../core/services/tenant-context.service';
import { NX_UI } from '../../../shared/ui';

export const INVOICE_PRINT_ID = 'invoice-print-area';
const VAT_RATE = 0.18;

interface Line { label: string; amountXof: number }

/** Mise en page d'une facture (aperçu et impression) — toujours sur fond clair. */
@Component({
  selector: 'nx-invoice-sheet',
  imports: [...NX_UI, DatePipe, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article [id]="printId" class="relative overflow-hidden rounded-lg border border-slate-200 bg-white p-7 text-[12.5px] text-slate-800 shadow-card">
      @if (stamp(); as st) {
        <span class="pointer-events-none absolute top-24 right-8 -rotate-12 rounded-md border-[3px] px-3 py-1 text-xl font-extrabold tracking-[.2em] uppercase opacity-25" [class]="st.cls">{{ st.label }}</span>
      }
      <header class="flex items-start justify-between gap-6">
        <div class="flex items-start gap-3">
          @if (tenant(); as t) {
            <nx-tenant-logo [monogram]="t.branding.monogram" [color]="t.branding.primaryColor" [logoUrl]="t.branding.logoUrl" [size]="44" />
            <div>
              <p class="text-[15px] font-bold text-slate-900">{{ t.name }}</p>
              <p class="text-slate-500">{{ t.address }}, {{ t.city }} — {{ t.country }}</p>
              <p class="text-slate-500">{{ t.phone }} · {{ t.email }}</p>
              <p class="text-slate-500">NIF {{ t.taxId }} · RCCM {{ t.rccm }}</p>
            </div>
          }
        </div>
        <div class="text-right">
          <p class="text-[22px] font-extrabold tracking-tight text-slate-900">FACTURE</p>
          <p class="mono font-semibold text-slate-700">{{ invoice().number }}</p>
        </div>
      </header>

      <div class="mt-6 grid gap-4 sm:grid-cols-2">
        <div class="rounded-lg bg-slate-50 p-3.5">
          <p class="text-[10.5px] font-bold tracking-widest text-slate-400 uppercase">Facturé à</p>
          <p class="mt-1 text-[13.5px] font-semibold text-slate-900">{{ client()?.name }}</p>
          <p class="text-slate-500">{{ client()?.contactName }}</p>
          <p class="text-slate-500">{{ client()?.city }}, {{ client()?.country }}</p>
          <p class="text-slate-500">{{ client()?.email }}</p>
        </div>
        <dl class="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg bg-slate-50 p-3.5">
          <dt class="text-slate-400">Date d’émission</dt><dd class="text-right font-medium">{{ invoice().issuedAt | date: 'dd MMM y' }}</dd>
          <dt class="text-slate-400">Échéance</dt><dd class="text-right font-medium">{{ invoice().dueAt | date: 'dd MMM y' }}</dd>
          <dt class="text-slate-400">Dossier</dt><dd class="mono text-right font-medium">{{ shipment()?.reference }}</dd>
          <dt class="text-slate-400">Conditions</dt><dd class="text-right font-medium">{{ client()?.paymentTermsDays === 0 ? 'Comptant' : client()?.paymentTermsDays + ' jours' }}</dd>
        </dl>
      </div>

      @if (shipment(); as s) {
        <p class="mt-4 text-slate-500">Objet : {{ s.goods }} — {{ s.origin.city }} → {{ s.destination.city }} ({{ s.incoterm }}) · {{ s.packages }} colis · {{ s.weightKg | number: '1.0-0' }} kg</p>
      }

      <table class="mt-4 w-full border-collapse">
        <thead><tr class="border-b-2 border-slate-200 text-left text-[10.5px] tracking-widest text-slate-400 uppercase"><th class="py-2">Désignation</th><th class="py-2 text-right">Montant (FCFA)</th></tr></thead>
        <tbody>
          @for (l of lines(); track $index) { <tr class="border-b border-slate-100"><td class="py-2.5 pr-4">{{ l.label }}</td><td class="mono py-2.5 text-right">{{ l.amountXof | xof: 'bare' }}</td></tr> }
        </tbody>
      </table>

      <div class="mt-4 ml-auto w-full max-w-xs space-y-1.5">
        <div class="flex justify-between text-slate-500"><span>Total HT</span><span class="mono">{{ ht() | xof }}</span></div>
        <div class="flex justify-between text-slate-500"><span>TVA ({{ vatPct }} %)</span><span class="mono">{{ invoice().amountXof - ht() | xof }}</span></div>
        <div class="flex justify-between border-t border-slate-200 pt-2 text-[14px] font-bold text-slate-900"><span>Total TTC</span><span class="mono">{{ invoice().amountXof | xof }}</span></div>
        <div class="flex justify-between text-emerald-600"><span>Déjà réglé</span><span class="mono">{{ invoice().paidXof | xof }}</span></div>
        <div class="flex justify-between rounded-md bg-slate-900 px-3 py-2 font-bold text-white"><span>Reste à payer</span><span class="mono">{{ invoice().amountXof - invoice().paidXof | xof }}</span></div>
      </div>

      <footer class="mt-6 border-t border-slate-200 pt-3 text-[11px] text-slate-400">
        Règlement par virement ou chèque à l’ordre de {{ tenant()?.legalName }}. Toute somme non payée à l’échéance pourra donner lieu à des pénalités de retard.
        Document généré par Kyao Nexus (démonstration).
      </footer>
    </article>
  `,
})
export class InvoiceSheet {
  private readonly ops = inject(OperationsService);
  private readonly tenantCtx = inject(TenantContextService);

  readonly invoice = input.required<Invoice>();

  protected readonly printId = INVOICE_PRINT_ID;
  protected readonly vatPct = VAT_RATE * 100;
  protected readonly tenant = this.tenantCtx.tenant;
  protected readonly client = computed(() => this.ops.clientById(this.invoice().clientId));
  protected readonly shipment = computed(() => this.ops.shipmentById(this.invoice().shipmentId));
  protected readonly ht = computed(() => Math.round(this.invoice().amountXof / (1 + VAT_RATE)));

  protected readonly lines = computed<Line[]>(() => {
    const total = this.ht();
    const expenses = this.ops.expensesFor(this.invoice().shipmentId).filter((e) => e.status !== 'rejected' && e.status !== 'draft');
    const spent = expenses.reduce((n, e) => n + e.amountXof, 0);
    if (!expenses.length || spent >= total) return [{ label: `Prestations de transit et logistique — ${this.shipment()?.goods ?? 'dossier'}`, amountXof: total }];
    return [
      ...expenses.map((e) => ({ label: `Débours — ${e.label}`, amountXof: e.amountXof })),
      { label: 'Honoraires de transit et commission de service', amountXof: total - spent },
    ];
  });

  protected readonly stamp = computed(() => {
    const st = effectiveInvoiceStatus(this.invoice());
    const map: Partial<Record<typeof st, { label: string; cls: string }>> = {
      paid: { label: 'Payée', cls: 'border-emerald-600 text-emerald-600' },
      overdue: { label: 'En retard', cls: 'border-red-600 text-red-600' },
      cancelled: { label: 'Annulée', cls: 'border-slate-500 text-slate-500' },
      draft: { label: 'Brouillon', cls: 'border-slate-500 text-slate-500' },
    };
    return map[st] ?? null;
  });
}
