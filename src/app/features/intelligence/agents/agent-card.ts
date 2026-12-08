import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { NX_UI } from '../../../shared/ui';
import { AgentDef } from './agents.catalog';
import { AgentsService } from './agents.service';

/** Interrupteur de statut + bouton d'exécution partagés par la carte et le tiroir de détail. */
@Component({
  selector: 'nx-agent-controls',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-wrap items-center gap-2">
      <button type="button" role="switch" class="inline-flex h-8 items-center gap-2 rounded-full border border-line px-2.5 text-[12px] font-semibold transition-colors hover:bg-surface-2" [attr.aria-checked]="enabled()" [attr.aria-label]="'Statut de ' + agent().name" (click)="svc.toggle(agent().key)">
        <span class="relative h-4 w-7 rounded-full transition-colors" [class]="enabled() ? 'bg-success' : 'bg-line'"><span class="absolute top-0.5 size-3 rounded-full bg-white shadow transition-all" [class]="enabled() ? 'left-[14px]' : 'left-0.5'"></span></span>
        <span [class]="enabled() ? 'text-success' : 'text-muted'">{{ enabled() ? 'Actif' : 'En pause' }}</span>
      </button>
      <button type="button" class="btn btn-soft btn-sm" [disabled]="!enabled() || running()" (click)="svc.launch(agent().key)">
        @if (running()) { <nx-icon name="loader" [size]="14" class="animate-spin" />Exécution… } @else { <nx-icon name="play" [size]="14" />Lancer une exécution }
      </button>
    </div>
  `,
})
export class AgentControls {
  protected readonly svc = inject(AgentsService);
  readonly agent = input.required<AgentDef>();
  protected readonly enabled = computed(() => this.svc.enabled()[this.agent().key]);
  protected readonly running = computed(() => this.svc.running().has(this.agent().key));
}

/** Carte du catalogue : statut, description, capacités, indicateurs et dernière exécution. */
@Component({
  selector: 'nx-agent-card',
  imports: [...NX_UI, AgentControls],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="card flex h-full flex-col gap-4 p-5 transition-shadow hover:shadow-pop" [class.opacity-75]="!enabled()">
      <header class="flex items-start gap-3">
        <nx-tone-icon [icon]="agent().icon" [tone]="agent().tone" [size]="44" />
        <div class="min-w-0 flex-1">
          <h3 class="truncate text-[15px] font-semibold text-ink">{{ agent().name }}</h3>
          <p class="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-muted">{{ agent().description }}</p>
        </div>
        <button type="button" class="btn btn-ghost btn-icon btn-sm -mr-1.5 -mt-1" aria-label="Voir le détail" (click)="open.emit()"><nx-icon name="arrow-up-right" [size]="16" /></button>
      </header>

      <div class="flex flex-wrap gap-1.5">
        @for (c of agent().capabilities.slice(0, 3); track c) { <span class="rounded-md bg-surface-2 px-2 py-1 text-[11.5px] font-medium text-muted">{{ c }}</span> }
        @if (agent().capabilities.length > 3) { <span class="rounded-md px-1 py-1 text-[11.5px] font-medium text-faint">+{{ agent().capabilities.length - 3 }}</span> }
      </div>

      <div class="grid grid-cols-2 gap-2.5">
        @for (i of indicators(); track i.label) {
          <div class="rounded-xl border border-line px-3 py-2.5"><p class="truncate text-[11.5px] text-muted">{{ i.label }}</p><p class="mono text-[17px] font-bold" [class]="toneText(i.tone)">{{ i.value }}</p></div>
        }
      </div>

      <p class="flex items-center gap-1.5 text-[12px] text-muted">
        <nx-icon name="history" [size]="13" />
        @if (stats().runs) { {{ stats().runs }} exécution{{ stats().runs > 1 ? 's' : '' }} · {{ stats().successRate }} % de succès · dernière {{ stats().lastAt | ago }} } @else { Aucune exécution pour le moment }
      </p>

      <footer class="mt-auto border-t border-line pt-3.5"><nx-agent-controls [agent]="agent()" /></footer>
    </article>
  `,
})
export class AgentCard {
  private readonly svc = inject(AgentsService);
  readonly agent = input.required<AgentDef>();
  readonly open = output<void>();
  protected readonly enabled = computed(() => this.svc.enabled()[this.agent().key]);
  protected readonly indicators = computed(() => this.svc.indicators(this.agent().key));
  protected readonly stats = computed(() => this.svc.stats(this.agent().key));

  protected toneText(t?: string): string {
    return ({ success: 'text-success', warning: 'text-warning', danger: 'text-danger', info: 'text-brand' } as Record<string, string>)[t ?? ''] ?? 'text-ink';
  }
}
