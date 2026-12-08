import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { NX_UI } from '../../shared/ui';
import { InsightsService } from './insights/insights.service';

/** Coque commune du module Nexus Intelligence : titre, sous-navigation et bandeau de transparence sur la simulation. */
@Component({
  selector: 'nx-intelligence-layout',
  imports: [...NX_UI, RouterLink, RouterLinkActive, RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header eyebrow="Nexus Intelligence" title="Intelligence artificielle" subtitle="Assistant conversationnel, lecture de documents, agents et insights calculés sur les données de votre entreprise." />

      <div class="mb-4 flex items-center gap-2.5 rounded-xl border border-line bg-surface-2 px-3.5 py-2 text-[12.5px] text-muted" role="note">
        <nx-icon name="info" [size]="15" class="shrink-0 text-brand" />
        <span>Réponses simulées à partir des données de démonstration — aucun modèle ni OCR réel connecté.</span>
      </div>

      <nav class="tab-bar mb-5" aria-label="Sous-navigation Intelligence">
        @for (t of tabs; track t.link) {
          <a [routerLink]="t.link" routerLinkActive="active" class="tab inline-flex items-center gap-2">
            <nx-icon [name]="t.icon" [size]="15" />{{ t.label }}
            @if (t.link === 'insights' && pending() > 0) { <span class="rounded-full bg-danger/10 px-1.5 text-[11px] font-semibold text-danger">{{ pending() }}</span> }
          </a>
        }
      </nav>

      @if (allowed()) {
        <router-outlet />
      } @else {
        <div class="card"><nx-empty icon="lock" title="Accès non autorisé" text="Votre rôle ne donne pas accès aux fonctionnalités Intelligence (simulation côté interface uniquement)." /></div>
      }
    </div>
  `,
})
export class IntelligenceLayout {
  private readonly auth = inject(AuthService);
  private readonly insights = inject(InsightsService);

  protected readonly tabs = [
    { link: 'assistant', label: 'AI Assistant', icon: 'message-circle' },
    { link: 'documents', label: 'Document Intelligence', icon: 'scan-text' },
    { link: 'agents', label: 'AI Agents', icon: 'cpu' },
    { link: 'insights', label: 'AI Insights', icon: 'lightbulb' },
  ];
  protected readonly pending = () => this.insights.counts().total;
  protected readonly allowed = () => this.auth.can('intelligence:use');
}
