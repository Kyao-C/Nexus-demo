import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NX_UI } from '../../../shared/ui';
import { AgentCard } from './agent-card';
import { AgentDrawer } from './agent-drawer';
import { AGENTS, AGENT_BY_KEY } from './agents.catalog';
import { AgentsService } from './agents.service';
import { AgentKey } from '../../../core/models/ai.model';

/** Écran « AI Agents » : catalogue des six agents, activité récente et détail en tiroir. */
@Component({
  selector: 'nx-agents-page',
  imports: [...NX_UI, AgentCard, AgentDrawer],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mb-5 grid gap-3.5 sm:grid-cols-3">
      <div class="card card-pad"><p class="text-[12.5px] text-muted">Agents actifs</p><p class="mono mt-0.5 text-[26px] font-bold text-ink">{{ svc.activeCount() }}<span class="text-[15px] font-semibold text-muted"> / {{ agents.length }}</span></p></div>
      <div class="card card-pad"><p class="text-[12.5px] text-muted">Exécutions enregistrées</p><p class="mono mt-0.5 text-[26px] font-bold text-ink">{{ svc.runs().length }}</p></div>
      <div class="card card-pad"><p class="text-[12.5px] text-muted">Exécutions à vérifier</p><p class="mono mt-0.5 text-[26px] font-bold" [class]="warnings() ? 'text-warning' : 'text-success'">{{ warnings() }}</p></div>
    </div>

    @if (svc.loading()) {
      <nx-skeleton variant="cards" [count]="3" />
    } @else {
      <div class="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        @for (a of agents; track a.key) { <nx-agent-card [agent]="a" (open)="show(a.key)" /> }
      </div>

      <section class="card mt-5">
        <header class="border-b border-line px-5 py-3.5"><h2 class="card-title">Dernières exécutions</h2><p class="card-sub">Tous agents confondus — les nouvelles exécutions apparaissent ici immédiatement</p></header>
        @if (svc.runs().length) {
          <div class="overflow-x-auto">
            <table class="table-x">
              <thead><tr><th>Agent</th><th>Tâche</th><th>Résultat</th><th>Statut</th><th class="text-right">Durée</th><th class="text-right">Date</th></tr></thead>
              <tbody>
                @for (r of svc.runs().slice(0, 8); track r.id) {
                  <tr class="cursor-pointer" (click)="show(r.agentKey)">
                    <td><span class="inline-flex items-center gap-2 font-semibold text-ink"><nx-tone-icon [icon]="def(r.agentKey).icon" [tone]="def(r.agentKey).tone" [size]="28" />{{ def(r.agentKey).name }}</span></td>
                    <td>{{ r.task }}</td>
                    <td class="max-w-[360px] text-muted">{{ r.outcome }}</td>
                    <td><nx-status kind="run" [value]="r.status" /></td>
                    <td class="mono text-right">{{ (r.durationMs / 1000).toFixed(1).replace('.', ',') }} s</td>
                    <td class="text-right text-muted">{{ r.at | ago }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else { <nx-empty icon="cpu" title="Aucune exécution" text="Lancez une exécution depuis la carte d’un agent." /> }
      </section>
    }

    <nx-agent-drawer [agent]="selected()" [(open)]="drawerOpen" />
  `,
})
export class AgentsPage {
  protected readonly svc = inject(AgentsService);
  protected readonly agents = AGENTS;
  protected readonly drawerOpen = signal(false);
  private readonly selectedKey = signal<AgentKey | null>(null);
  protected readonly selected = computed(() => (this.selectedKey() ? AGENT_BY_KEY[this.selectedKey()!] : null));
  protected readonly warnings = computed(() => this.svc.runs().filter((r) => r.status !== 'success').length);

  protected def(key: AgentKey) { return AGENT_BY_KEY[key]; }

  protected show(key: AgentKey): void {
    this.selectedKey.set(key);
    this.drawerOpen.set(true);
  }
}
