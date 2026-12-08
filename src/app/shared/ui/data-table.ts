import { ChangeDetectionStrategy, Component, Directive, TemplateRef, computed, contentChildren, effect, inject, input, output, signal, untracked } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { NxIcon } from './icon';
import { NxEmpty, NxSkeleton } from './layout-ui';

export interface Column<T> {
  key: string;
  label: string;
  /** Valeur textuelle/numérique utilisée pour l'affichage par défaut, le tri et la recherche. */
  value?: (row: T) => string | number | null | undefined;
  sortable?: boolean;
  align?: 'left' | 'right' | 'center';
  width?: string;
  hideBelow?: 'sm' | 'md' | 'lg' | 'xl';
}

/** Gabarit de cellule personnalisé : `<ng-template nxCell="status" let-row>…</ng-template>`. */
@Directive({ selector: 'ng-template[nxCell]' })
export class NxCell {
  readonly name = input.required<string>({ alias: 'nxCell' });
  readonly template = inject<TemplateRef<{ $implicit: unknown }>>(TemplateRef);
}

const HIDE: Record<string, string> = { sm: 'hidden sm:table-cell', md: 'hidden md:table-cell', lg: 'hidden lg:table-cell', xl: 'hidden xl:table-cell' };

@Component({
  selector: 'nx-table',
  imports: [NgTemplateOutlet, NxIcon, NxEmpty, NxSkeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="card overflow-hidden">
      <div class="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3 empty:hidden">
        @if (searchable()) {
          <label class="relative min-w-52 flex-1 sm:max-w-sm">
            <nx-icon name="search" [size]="16" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-faint" />
            <input class="input input-sm !pl-9" type="search" [placeholder]="searchPlaceholder()" [value]="query()" (input)="query.set($any($event.target).value)" />
          </label>
        }
        <ng-content select="[toolbar]" />
      </div>

      @if (loading()) {
        <nx-skeleton [count]="6" />
      } @else if (processed().total === 0) {
        <nx-empty [icon]="emptyIcon()" [title]="emptyTitle()" [text]="emptyText()"><ng-content select="[empty]" /></nx-empty>
      } @else {
        <div class="overflow-x-auto">
          <table class="table-x">
            <thead>
              <tr>
                @for (c of columns(); track c.key) {
                  <th [class]="hideClass(c)" [style.width]="c.width" [style.text-align]="c.align ?? 'left'" [attr.aria-sort]="sortKey() === c.key ? (sortDir() === 'asc' ? 'ascending' : 'descending') : null">
                    @if (c.sortable) {
                      <button type="button" class="inline-flex items-center gap-1 uppercase tracking-[inherit] hover:text-ink" (click)="toggleSort(c.key)">
                        {{ c.label }}
                        <nx-icon [name]="sortKey() === c.key ? (sortDir() === 'asc' ? 'arrow-up' : 'arrow-down') : 'arrow-up-down'" [size]="12" [class.opacity-40]="sortKey() !== c.key" />
                      </button>
                    } @else { {{ c.label }} }
                  </th>
                }
              </tr>
            </thead>
            <tbody>
              @for (row of processed().rows; track trackBy()(row)) {
                <tr [class.row-click]="clickable()" (click)="clickable() && rowClick.emit(row)">
                  @for (c of columns(); track c.key) {
                    <td [class]="hideClass(c)" [style.text-align]="c.align ?? 'left'">
                      @if (cellTemplate(c.key); as tpl) { <ng-container [ngTemplateOutlet]="tpl" [ngTemplateOutletContext]="{ $implicit: row }" /> }
                      @else { <span class="text-ink">{{ display(c, row) }}</span> }
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
        <footer class="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-[13px] text-muted">
          <span>{{ processed().from }}–{{ processed().to }} sur {{ processed().total }}</span>
          <div class="flex items-center gap-3">
            <label class="hidden items-center gap-2 sm:flex">Lignes
              <select class="select select-sm !w-[72px]" [value]="size()" (change)="size.set(+$any($event.target).value); page.set(0)">
                @for (n of [10, 20, 50]; track n) { <option [value]="n" [selected]="n === size()">{{ n }}</option> }
              </select>
            </label>
            <div class="flex items-center gap-1">
              <button type="button" class="btn btn-secondary btn-icon btn-sm" [disabled]="page() === 0" (click)="page.set(page() - 1)" aria-label="Page précédente"><nx-icon name="chevron-left" [size]="16" /></button>
              <span class="mono px-2 font-semibold text-ink">{{ page() + 1 }} / {{ processed().pages }}</span>
              <button type="button" class="btn btn-secondary btn-icon btn-sm" [disabled]="page() + 1 >= processed().pages" (click)="page.set(page() + 1)" aria-label="Page suivante"><nx-icon name="chevron-right" [size]="16" /></button>
            </div>
          </div>
        </footer>
      }
    </div>
  `,
})
export class NxTable<T extends { id: string }> {
  readonly columns = input.required<Column<T>[]>();
  readonly rows = input.required<T[]>();
  readonly loading = input(false);
  readonly pageSize = input(10);
  readonly clickable = input(false);
  readonly searchable = input(true);
  readonly searchPlaceholder = input('Rechercher…');
  readonly emptyTitle = input('Aucun résultat');
  readonly emptyText = input('Modifiez vos filtres ou votre recherche.');
  readonly emptyIcon = input('inbox');
  readonly trackBy = input<(row: T) => string>((row) => row.id);
  /** Texte additionnel indexé par la recherche (en plus des colonnes). */
  readonly searchText = input<(row: T) => string>();
  readonly rowClick = output<T>();

  protected readonly cells = contentChildren(NxCell);
  protected readonly query = signal('');
  protected readonly sortKey = signal<string | null>(null);
  protected readonly sortDir = signal<'asc' | 'desc'>('asc');
  protected readonly page = signal(0);
  protected readonly size = signal(10);

  constructor() {
    effect(() => { const n = this.pageSize(); untracked(() => this.size.set(n)); });
    effect(() => { this.query(); this.rows(); untracked(() => this.page.set(0)); });
  }

  protected readonly processed = computed(() => {
    const q = this.query().trim().toLowerCase();
    const cols = this.columns();
    let list = this.rows();
    if (q) {
      const extra = this.searchText();
      list = list.filter((r) => (cols.map((c) => String(c.value?.(r) ?? '')).join(' ') + ' ' + (extra?.(r) ?? '')).toLowerCase().includes(q));
    }
    const key = this.sortKey();
    if (key) {
      const col = cols.find((c) => c.key === key);
      const dir = this.sortDir() === 'asc' ? 1 : -1;
      if (col?.value) {
        list = [...list].sort((a, b) => {
          const va = col.value!(a) ?? '';
          const vb = col.value!(b) ?? '';
          return (typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'fr', { numeric: true })) * dir;
        });
      }
    }
    const total = list.length;
    const size = this.size();
    const pages = Math.max(1, Math.ceil(total / size));
    const page = Math.min(this.page(), pages - 1);
    return { rows: list.slice(page * size, page * size + size), total, pages, from: total ? page * size + 1 : 0, to: Math.min(total, page * size + size) };
  });

  protected cellTemplate(key: string): TemplateRef<{ $implicit: unknown }> | null {
    return this.cells().find((c) => c.name() === key)?.template ?? null;
  }
  protected hideClass(c: Column<T>): string { return c.hideBelow ? HIDE[c.hideBelow] : ''; }
  protected display(c: Column<T>, row: T): string | number { return c.value?.(row) ?? '—'; }
  protected toggleSort(key: string): void {
    if (this.sortKey() === key) { if (this.sortDir() === 'asc') this.sortDir.set('desc'); else { this.sortKey.set(null); this.sortDir.set('asc'); } }
    else { this.sortKey.set(key); this.sortDir.set('asc'); }
  }
}
