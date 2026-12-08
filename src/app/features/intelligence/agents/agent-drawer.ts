import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';
import { NX_UI } from '../../../shared/ui';
import { AgentControls } from './agent-card';
import { AgentDef } from './agents.catalog';
import { AgentsService } from './agents.service';

/** Tiroir de détail d'un agent : description, capacités, indicateurs, sources et historique complet des exécutions. */
@Component({
  selector: 'nx-agent-drawer',
  imports: [...NX_UI, AgentControls],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nx-drawer [(open)]="open" [title]="agent()?.name ?? ''" subtitle="Agent IA — exécutions simulées" [width]="560">
      @if (agent(); as a) {
        <div class="space-y-6">
          <div class="flex items-start gap-3.5">
            <nx-tone-icon [icon]="a.icon" [tone]="a.tone" [size]="52" />
            <div class="min-w-0 flex-1">
              <p class="text-[13.5px] leading-relaxed text-ink">{{ a.description }}</p>
              <div class="mt-3"><nx-agent-controls [agent]="a" /></div>
            </div>
          </div>

          <div class="grid grid-cols-3 gap-2.5">
            <div class="rounded-xl border border-line px-3 py-2.5"><p class="text-[11.5px] text-muted">Exécutions</p><p class="mono text-[18px] font-bold text-ink">{{ stats().runs }}</p></div>
            <div class="rounded-xl border border-line px-3 py-2.5"><p class="text-[11.5px] text-muted">Taux de succès</p><p class="mono text-[18px] font-bold text-ink">{{ stats().successRate === null ? '—' : stats().successRate + ' %' }}</p></div>
            <div class="rounded-xl border border-line px-3 py-2.5"><p class="text-[11.5px] text-muted">Durée moyenne</p><p class="mono text-[18px] font-bold text-ink">{{ stats().avgMs === null ? '—' : (stats().avgMs! / 1000).toFixed(1).replace('.', ',') + ' s' }}</p></div>
          </div>
          <div class="grid grid-cols-2 gap-2.5">
            @for (i of indicators(); track i.label) { <div class="rounded-xl bg-surface-2 px-3 py-2.5"><p class="text-[11.5px] text-muted">{{ i.label }}</p><p class="mono text-[16px] font-bold text-ink">{{ i.value }}</p></div> }
          </div>

          <section>
            <h4 class="eyebrow mb-2.5">Capacités</h4>
            <ul class="space-y-2">
              @for (c of a.capabilities; track c) { <li class="flex items-center gap-2.5 text-[13px] text-ink"><nx-icon name="circle-check" [size]="15" class="shrink-0 text-success" />{{ c }}</li> }
            </ul>
          </section>

          <section>
            <h4 class="eyebrow mb-2.5">Données consultées</h4>
            <div class="flex flex-wrap gap-1.5">@for (s of a.sources; track s) { <span class="rounded-md border border-line px-2 py-1 text-[12px] text-muted">{{ s }}</span> }</div>
            <p class="mt-3 flex gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-[12px] leading-relaxed text-muted"><nx-icon name="shield-check" [size]="14" class="mt-0.5 shrink-0 text-brand" />L’agent propose, l’utilisateur décide : aucune action sensible n’est appliquée sans validation humaine. Chaque exécution est inscrite au journal d’audit.</p>
          </section>

          <section>
            <h4 class="eyebrow mb-2.5">Dernières exécutions</h4>
            @if (runs().length) {
              <ul class="divide-y divide-line rounded-xl border border-line">
                @for (r of runs().slice(0, 10); track r.id) {
                  <li class="flex items-start gap-3 px-3.5 py-3">
                    <nx-icon [name]="r.status === 'success' ? 'circle-check' : r.status === 'warning' ? 'triangle-alert' : 'circle-x'" [size]="16" class="mt-0.5 shrink-0" [class]="r.status === 'success' ? 'text-success' : r.status === 'warning' ? 'text-warning' : 'text-danger'" />
                    <div class="min-w-0 flex-1">
                      <p class="text-[13px] font-semibold text-ink">{{ r.task }}</p>
                      <p class="text-[12.5px] text-muted">{{ r.outcome }}</p>
                      <p class="mt-0.5 text-[11.5px] text-faint">{{ r.at | ago }} · {{ (r.durationMs / 1000).toFixed(1).replace('.', ',') }} s</p>
                    </div>
                    <nx-status kind="run" [value]="r.status" />
                  </li>
                }
              </ul>
            } @else { <p class="rounded-lg bg-surface-2 px-3 py-3 text-[12.5px] text-muted">Aucune exécution : lancez-en une pour voir le résultat ici.</p> }
          </section>
        </div>
      }
    </nx-drawer>
  `,
})
export class AgentDrawer {
  private readonly svc = inject(AgentsService);
  readonly agent = input<AgentDef | null>(null);
  readonly open = model(false);

  protected readonly runs = computed(() => { const a = this.agent(); return a ? this.svc.runsFor(a.key) : []; });
  protected readonly stats = computed(() => { const a = this.agent(); return a ? this.svc.stats(a.key) : { runs: 0, successRate: null, avgMs: null, lastAt: null }; });
  protected readonly indicators = computed(() => { const a = this.agent(); return a ? this.svc.indicators(a.key) : []; });
}
