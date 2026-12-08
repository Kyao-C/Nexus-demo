import { ChangeDetectionStrategy, Component, ElementRef, HostListener, computed, inject, input, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { OperationsService } from '../../core/services/operations.service';
import { PlatformService } from '../../core/services/platform.service';
import { NX_UI } from '../ui';

interface Hit { icon: string; title: string; subtitle: string; url: string; group: string }

/** Recherche globale instantanée (dossiers, clients, partenaires, documents ou entreprises). */
@Component({
  selector: 'nx-global-search',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative" nxClickOutside (nxClickOutside)="open.set(false)">
      <label class="relative block">
        <nx-icon name="search" [size]="16" class="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-faint" />
        <input #field type="search" class="input !h-10 !rounded-xl !border-transparent !bg-surface-2 !pr-14 !pl-10 focus:!bg-surface" [placeholder]="'search.placeholder' | t" autocomplete="off"
               [value]="query()" (input)="query.set($any($event.target).value); open.set(true)" (focus)="open.set(true)" (keydown.enter)="go(hits()[0])" aria-label="Recherche globale" />
        <span class="kbd pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 lg:inline-flex">Ctrl K</span>
      </label>
      @if (open() && query().trim().length > 0) {
        <div class="absolute inset-x-0 z-50 mt-2 max-h-[420px] animate-rise overflow-y-auto rounded-2xl border border-line bg-surface p-1.5 shadow-pop">
          @for (g of grouped(); track g.group) {
            <p class="px-3 pt-2 pb-1 text-[10.5px] font-bold tracking-wider text-faint uppercase">{{ g.group }}</p>
            @for (h of g.hits; track h.url + h.title) {
              <button type="button" class="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-surface-2" (click)="go(h)">
                <span class="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand"><nx-icon [name]="h.icon" [size]="16" /></span>
                <span class="min-w-0"><b class="block truncate text-[13px]">{{ h.title }}</b><span class="block truncate text-xs text-muted">{{ h.subtitle }}</span></span>
              </button>
            }
          } @empty { <nx-empty icon="search" title="Aucun résultat" [text]="'Aucune correspondance pour « ' + query() + ' »'" /> }
        </div>
      }
    </div>
  `,
})
export class GlobalSearch {
  readonly space = input<'platform' | 'app'>('app');
  private readonly ops = inject(OperationsService);
  private readonly platform = inject(PlatformService);
  private readonly router = inject(Router);
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');

  protected readonly query = signal('');
  protected readonly open = signal(false);

  protected readonly hits = computed<Hit[]>(() => {
    const q = this.query().trim().toLowerCase();
    if (q.length < 1) return [];
    const out: Hit[] = [];
    if (this.space() === 'platform') {
      for (const t of this.platform.tenants()) if (`${t.name} ${t.city} ${t.country}`.toLowerCase().includes(q)) out.push({ group: 'Entreprises', icon: 'building2', title: t.name, subtitle: `${t.city}, ${t.country} · plan ${t.plan}`, url: `/platform/tenants/${t.id}` });
      return out.slice(0, 8);
    }
    for (const s of this.ops.shipments()) {
      if (`${s.reference} ${s.goods} ${this.ops.clientName(s.clientId)} ${s.origin.city} ${s.destination.city} ${s.transportRef} ${s.containerNo ?? ''}`.toLowerCase().includes(q)) {
        out.push({ group: 'Dossiers', icon: 'package', title: s.reference, subtitle: `${this.ops.clientName(s.clientId)} · ${s.goods}`, url: `/app/operations/shipments/${s.id}` });
        if (out.filter((h) => h.group === 'Dossiers').length >= 5) break;
      }
    }
    this.ops.clients().filter((c) => `${c.name} ${c.contactName}`.toLowerCase().includes(q)).slice(0, 3).forEach((c) => out.push({ group: 'Clients', icon: 'building2', title: c.name, subtitle: `${c.sector} · ${c.city}`, url: '/app/operations/clients' }));
    this.ops.partners().filter((p) => p.name.toLowerCase().includes(q)).slice(0, 2).forEach((p) => out.push({ group: 'Partenaires', icon: 'handshake', title: p.name, subtitle: p.category, url: '/app/operations/partners' }));
    this.ops.documents().filter((d) => d.name.toLowerCase().includes(q)).slice(0, 3).forEach((d) => out.push({ group: 'Documents', icon: 'file-text', title: d.name, subtitle: this.ops.shipmentById(d.shipmentId)?.reference ?? 'Document général', url: d.shipmentId ? `/app/operations/shipments/${d.shipmentId}` : '/app/operations/documents' }));
    return out;
  });

  protected readonly grouped = computed(() => {
    const map = new Map<string, Hit[]>();
    for (const h of this.hits()) map.set(h.group, [...(map.get(h.group) ?? []), h]);
    return [...map.entries()].map(([group, hits]) => ({ group, hits }));
  });

  @HostListener('document:keydown', ['$event'])
  onKey(e: KeyboardEvent): void {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); this.field()?.nativeElement.focus(); this.open.set(true); }
    if (e.key === 'Escape') this.open.set(false);
  }

  protected go(hit: Hit | undefined): void {
    if (!hit) return;
    this.open.set(false);
    this.query.set('');
    void this.router.navigateByUrl(hit.url);
  }
}
