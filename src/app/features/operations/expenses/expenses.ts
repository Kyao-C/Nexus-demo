import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ValidationRequest } from '../../../core/models/compliance.model';
import { Expense, ExpenseCategory, ExpenseStatus } from '../../../core/models/operations.model';
import { AuthService } from '../../../core/services/auth.service';
import { ComplianceService } from '../../../core/services/compliance.service';
import { OperationsService, daysAgoIso, todayIso } from '../../../core/services/operations.service';
import { ConfirmService, ToastService } from '../../../core/services/ui.service';
import { Column, DonutSlice, NX_UI } from '../../../shared/ui';
import { downloadCsv } from '../common/ops-utils';
import { EXPENSE_CATEGORIES, ExpenseForm } from './expense-form';

interface ExpenseRow { id: string; expense: Expense; shipmentRef: string; validation?: ValidationRequest }
type Period = 'all' | 'month' | '30d' | '90d';

const CATEGORY_COLOR: Record<ExpenseCategory, string> = {
  douane: 'var(--brand)', port: 'var(--cyan)', transport: 'var(--violet)', manutention: 'var(--success)', assurance: 'var(--warning)', stockage: 'var(--navy)', 'frais bancaires': 'var(--danger)', autre: 'var(--faint)',
};
const STATUS_OPTIONS: { key: ExpenseStatus; label: string }[] = [
  { key: 'pending_approval', label: 'À valider' }, { key: 'approved', label: 'Approuvée' }, { key: 'paid', label: 'Payée' }, { key: 'rejected', label: 'Rejetée' }, { key: 'draft', label: 'Brouillon' },
];

@Component({
  selector: 'nx-expenses-page',
  imports: [...NX_UI, DatePipe, RouterLink, ExpenseForm],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header title="Dépenses" subtitle="Débours, frais de douane et de transport engagés — validation multi-niveaux au-delà du seuil.">
        <button type="button" class="btn btn-secondary" (click)="exportCsv()"><nx-icon name="download" [size]="16" />Exporter</button>
        @if (canCreate()) { <button type="button" class="btn btn-primary" (click)="formOpen.set(true)"><nx-icon name="plus" [size]="16" />Nouvelle dépense</button> }
      </nx-page-header>

      <div class="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <nx-stat label="Total (filtre en cours)" [value]="total() | xof: 'compact'" icon="coins" tone="info" [hint]="rows().length + ' dépense(s)'" />
        <nx-stat label="À valider" [value]="kpi().pending" icon="shield-check" tone="warning" [hint]="kpi().pendingXof | xof: 'compact'" />
        <nx-stat label="Approuvées à payer" [value]="kpi().toPayXof | xof: 'compact'" icon="wallet" tone="cyan" [hint]="kpi().toPay + ' dépense(s)'" />
        <nx-stat label="Payées" [value]="kpi().paidXof | xof: 'compact'" icon="circle-check" tone="success" [hint]="kpi().paid + ' dépense(s)'" />
      </div>

      <div class="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <nx-table [columns]="columns" [rows]="rows()" [loading]="ops.loading()" [searchText]="searchText" searchPlaceholder="Rechercher un libellé, un fournisseur, un dossier…" emptyIcon="receipt" emptyTitle="Aucune dépense" emptyText="Aucune dépense ne correspond à vos filtres.">
          <div toolbar class="flex flex-wrap items-center gap-2">
            <select class="select select-sm !w-auto" [value]="category()" (change)="category.set($any($event.target).value)" aria-label="Catégorie"><option value="all">Toutes catégories</option>@for (c of categories; track c) { <option [value]="c">{{ c }}</option> }</select>
            <select class="select select-sm !w-auto" [value]="status()" (change)="status.set($any($event.target).value)" aria-label="Statut"><option value="all">Tous statuts</option>@for (s of statusOptions; track s.key) { <option [value]="s.key">{{ s.label }}</option> }</select>
            <select class="select select-sm !w-auto" [value]="period()" (change)="period.set($any($event.target).value)" aria-label="Période">
              <option value="all">Toute période</option><option value="month">Ce mois</option><option value="30d">30 derniers jours</option><option value="90d">90 derniers jours</option>
            </select>
            <select class="select select-sm !w-auto max-w-44" [value]="shipmentId()" (change)="shipmentId.set($any($event.target).value)" aria-label="Dossier"><option value="all">Tous dossiers</option>@for (s of shipments(); track s.id) { <option [value]="s.id">{{ s.reference }}</option> }</select>
            @if (hasFilters()) { <button type="button" class="btn btn-ghost btn-sm" (click)="reset()"><nx-icon name="x" [size]="14" />Réinitialiser</button> }
          </div>
          <ng-template nxCell="label" let-row><p class="truncate font-medium text-ink">{{ row.expense.label }}</p><p class="truncate text-xs text-muted">{{ row.expense.supplier }}</p></ng-template>
          <ng-template nxCell="date" let-row><span class="text-muted">{{ row.expense.date | date: 'dd MMM y' }}</span></ng-template>
          <ng-template nxCell="shipment" let-row><a class="mono text-[12.5px] text-brand hover:underline" [routerLink]="['/app/operations/shipments', row.expense.shipmentId]">{{ row.shipmentRef }}</a></ng-template>
          <ng-template nxCell="category" let-row><span class="inline-flex items-center gap-1.5 text-[12.5px] capitalize"><i class="size-2 rounded-full" [style.background]="colorOf(row.expense.category)"></i>{{ row.expense.category }}</span></ng-template>
          <ng-template nxCell="amount" let-row><span class="mono font-semibold text-ink">{{ row.expense.amountXof | xof }}</span></ng-template>
          <ng-template nxCell="status" let-row>
            <div class="flex flex-col items-start gap-1">
              <nx-status kind="expense" [value]="row.expense.status" />
              @if (row.validation && row.expense.status === 'pending_approval') { <span class="text-[11px] text-muted">Niveau {{ row.validation.currentLevel }}/{{ row.validation.levels.length }} — {{ row.validation.levels[row.validation.currentLevel - 1].label }}</span> }
            </div>
          </ng-template>
          <ng-template nxCell="actions" let-row>
            <div class="flex justify-end gap-1.5">
              @if (row.expense.status === 'pending_approval') {
                @if (canDecide(row)) {
                  <button type="button" class="btn btn-soft btn-sm" (click)="approve(row)"><nx-icon name="check" [size]="14" />Approuver</button>
                  <button type="button" class="btn btn-secondary btn-sm text-danger" (click)="reject(row)"><nx-icon name="x" [size]="14" />Rejeter</button>
                } @else if (row.validation && canSeeCompliance()) {
                  <a class="btn btn-secondary btn-sm" routerLink="/app/compliance/validations"><nx-icon name="shield-check" [size]="14" />Workflow</a>
                }
              }
              @if (row.expense.status === 'approved' && canFinance()) { <button type="button" class="btn btn-soft btn-sm" (click)="pay(row)"><nx-icon name="banknote" [size]="14" />Payer</button> }
            </div>
          </ng-template>
          <div empty>@if (canCreate()) { <button type="button" class="btn btn-primary btn-sm" (click)="formOpen.set(true)"><nx-icon name="plus" [size]="14" />Nouvelle dépense</button> }</div>
        </nx-table>

        <aside class="card card-pad">
          <h2 class="card-title">Répartition par catégorie</h2>
          <p class="card-sub">Dépenses hors rejetées / brouillons, selon les filtres</p>
          <div class="mt-4 flex justify-center"><nx-donut [slices]="slices()" [size]="170" [thickness]="20" [centerValue]="(splitTotal() | xof: 'compact')" centerLabel="Total" /></div>
          <ul class="mt-5 space-y-2.5">
            @for (s of slices(); track s.label) {
              <li class="flex items-center gap-2.5 text-[12.5px]">
                <i class="size-2.5 shrink-0 rounded-full" [style.background]="s.color"></i><span class="flex-1 capitalize text-ink">{{ s.label }}</span>
                <b class="mono text-ink">{{ s.value | xof: 'compact' }}</b><span class="mono w-9 text-right text-muted">{{ splitTotal() ? round(s.value / splitTotal() * 100) : 0 }}%</span>
              </li>
            } @empty { <li class="text-[13px] text-muted">Aucune donnée à afficher.</li> }
          </ul>
        </aside>
      </div>
    </div>
    <nx-expense-form [(open)]="formOpen" [presetShipmentId]="shipmentId() === 'all' ? '' : shipmentId()" />
  `,
})
export class ExpensesPage {
  protected readonly ops = inject(OperationsService);
  private readonly auth = inject(AuthService);
  private readonly compliance = inject(ComplianceService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);

  protected readonly categories = EXPENSE_CATEGORIES;
  protected readonly statusOptions = STATUS_OPTIONS;
  protected readonly colors = CATEGORY_COLOR;
  protected colorOf(c: ExpenseCategory): string { return CATEGORY_COLOR[c]; }
  protected readonly round = Math.round;

  protected readonly category = signal<'all' | ExpenseCategory>('all');
  protected readonly status = signal<'all' | ExpenseStatus>('all');
  protected readonly period = signal<Period>('all');
  protected readonly shipmentId = signal('all');
  protected readonly formOpen = signal(false);

  protected readonly canCreate = computed(() => this.auth.canAny('operations:write', 'finance:write'));
  protected readonly canFinance = computed(() => this.auth.can('finance:write'));
  protected readonly canSeeCompliance = computed(() => this.auth.can('compliance:read'));

  protected readonly columns: Column<ExpenseRow>[] = [
    { key: 'date', label: 'Date', sortable: true, value: (r) => r.expense.date, hideBelow: 'md' },
    { key: 'label', label: 'Dépense', sortable: true, value: (r) => r.expense.label + ' ' + r.expense.supplier },
    { key: 'shipment', label: 'Dossier', sortable: true, value: (r) => r.shipmentRef, hideBelow: 'lg' },
    { key: 'category', label: 'Catégorie', sortable: true, value: (r) => r.expense.category, hideBelow: 'sm' },
    { key: 'amount', label: 'Montant', sortable: true, align: 'right', value: (r) => r.expense.amountXof },
    { key: 'status', label: 'Statut', value: (r) => r.expense.status },
    { key: 'actions', label: '', align: 'right' },
  ];
  protected readonly searchText = (r: ExpenseRow): string => r.shipmentRef;

  protected readonly shipments = computed(() => this.ops.liveShipments().slice().sort((a, b) => b.openedAt.localeCompare(a.openedAt)));
  private readonly all = computed<ExpenseRow[]>(() => {
    const validations = new Map(this.compliance.validations().filter((v) => v.resourceType === 'expense').map((v) => [v.resourceId, v]));
    return this.ops.expenses()
      .map((expense) => ({ id: expense.id, expense, shipmentRef: this.ops.shipmentById(expense.shipmentId)?.reference ?? '—', validation: validations.get(expense.id) }))
      .sort((a, b) => b.expense.date.localeCompare(a.expense.date));
  });
  protected readonly rows = computed(() => {
    const c = this.category(), st = this.status(), sh = this.shipmentId();
    const since = this.period() === 'month' ? todayIso().slice(0, 7) + '-01' : this.period() === '30d' ? daysAgoIso(30) : this.period() === '90d' ? daysAgoIso(90) : '';
    return this.all().filter((r) => (c === 'all' || r.expense.category === c) && (st === 'all' || r.expense.status === st) && (sh === 'all' || r.expense.shipmentId === sh) && (!since || r.expense.date >= since));
  });
  protected readonly hasFilters = computed(() => this.category() !== 'all' || this.status() !== 'all' || this.period() !== 'all' || this.shipmentId() !== 'all');
  protected readonly total = computed(() => this.rows().reduce((n, r) => n + r.expense.amountXof, 0));
  protected readonly kpi = computed(() => {
    const list = this.all().map((r) => r.expense);
    const sum = (s: ExpenseStatus): { n: number; x: number } => { const l = list.filter((e) => e.status === s); return { n: l.length, x: l.reduce((a, e) => a + e.amountXof, 0) }; };
    const p = sum('pending_approval'), a = sum('approved'), d = sum('paid');
    return { pending: p.n, pendingXof: p.x, toPay: a.n, toPayXof: a.x, paid: d.n, paidXof: d.x };
  });
  private readonly counted = computed(() => this.rows().filter((r) => r.expense.status !== 'rejected' && r.expense.status !== 'draft'));
  protected readonly splitTotal = computed(() => this.counted().reduce((n, r) => n + r.expense.amountXof, 0));
  protected readonly slices = computed<DonutSlice[]>(() =>
    EXPENSE_CATEGORIES.map((c) => ({ label: c, color: CATEGORY_COLOR[c], value: this.counted().filter((r) => r.expense.category === c).reduce((n, r) => n + r.expense.amountXof, 0) }))
      .filter((s) => s.value > 0).sort((a, b) => b.value - a.value),
  );

  constructor() {
    const sid = this.route.snapshot.queryParamMap.get('shipmentId');
    if (sid) this.shipmentId.set(sid);
  }

  protected canDecide(row: ExpenseRow): boolean {
    if (!this.canFinance()) return false;
    return row.validation ? this.compliance.canAct(row.validation) : true;
  }

  protected reset(): void { this.category.set('all'); this.status.set('all'); this.period.set('all'); this.shipmentId.set('all'); }

  protected async approve(row: ExpenseRow): Promise<void> {
    const v = row.validation;
    const last = !v || v.currentLevel >= v.levels.length;
    const ok = await this.confirm.ask({
      title: 'Approuver cette dépense ?',
      message: `${row.expense.label} — ${row.expense.amountXof.toLocaleString('fr-FR')} FCFA.${v && !last ? ` Vous validez le niveau ${v.currentLevel}/${v.levels.length} ; la demande passera au niveau suivant.` : ''}`,
      confirmLabel: 'Approuver',
    });
    if (!ok) return;
    if (v) this.compliance.approve(v.id, 'Approuvé depuis la liste des dépenses');
    else this.ops.setExpenseStatus(row.id, 'approved');
    this.toast.success(last ? 'Dépense approuvée' : 'Niveau validé', row.expense.label);
  }

  protected async reject(row: ExpenseRow): Promise<void> {
    const ok = await this.confirm.ask({ title: 'Rejeter cette dépense ?', message: `« ${row.expense.label} » sera rejetée. Cette décision est tracée dans le journal d’audit.`, confirmLabel: 'Rejeter', tone: 'danger' });
    if (!ok) return;
    if (row.validation) this.compliance.reject(row.validation.id, 'Rejeté depuis la liste des dépenses');
    else this.ops.setExpenseStatus(row.id, 'rejected');
    this.toast.warning('Dépense rejetée', row.expense.label);
  }

  protected async pay(row: ExpenseRow): Promise<void> {
    const ok = await this.confirm.ask({ title: 'Marquer comme payée ?', message: `Règlement de ${row.expense.amountXof.toLocaleString('fr-FR')} FCFA à ${row.expense.supplier}.`, confirmLabel: 'Confirmer le paiement' });
    if (!ok) return;
    this.ops.setExpenseStatus(row.id, 'paid');
    this.toast.success('Paiement enregistré', `${row.expense.supplier} — ${row.expense.label}`);
  }

  protected exportCsv(): void {
    const rows = this.rows().map((r) => [r.expense.date, r.expense.label, r.expense.supplier, r.shipmentRef, r.expense.category, r.expense.amountXof, r.expense.status]);
    downloadCsv('depenses.csv', ['Date', 'Libellé', 'Fournisseur', 'Dossier', 'Catégorie', 'Montant (FCFA)', 'Statut'], rows);
    this.toast.success('Export généré', `${rows.length} dépense(s) exportée(s) au format CSV.`);
  }
}
