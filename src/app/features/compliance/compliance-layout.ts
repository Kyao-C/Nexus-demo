import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ComplianceService } from '../../core/services/compliance.service';
import { NX_UI } from '../../shared/ui';

interface ComplianceTab { label: string; path: string; icon: string; count?: number; exact?: boolean }

/** Coque du module : navigation secondaire par onglets, puis écran enfant. */
@Component({
  selector: 'cp-layout',
  imports: [...NX_UI, RouterLink, RouterLinkActive, RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="border-b border-line bg-surface">
      <nav class="tab-bar mx-auto max-w-[1680px] border-b-0 px-3 sm:px-6" aria-label="Navigation Nexus Compliance">
        @for (t of tabs(); track t.path) {
          <a class="tab inline-flex items-center gap-2" [routerLink]="t.path" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: !!t.exact }">
            <nx-icon [name]="t.icon" [size]="15" />{{ t.label }}
            @if (t.count) { <span class="mono rounded-full bg-line px-1.5 text-[11px] font-semibold text-muted">{{ t.count }}</span> }
          </a>
        }
      </nav>
    </div>
    <router-outlet />
  `,
})
export class ComplianceLayout {
  private readonly auth = inject(AuthService);
  private readonly core = inject(ComplianceService);

  protected readonly tabs = computed<ComplianceTab[]>(() => {
    const k = this.core.kpis();
    const list: ComplianceTab[] = [
      { label: 'Vue d’ensemble', path: '/app/compliance', icon: 'layout-grid', exact: true },
      { label: 'Validations', path: '/app/compliance/validations', icon: 'check-check', count: k.pendingValidations },
      { label: 'Procédures', path: '/app/compliance/procedures', icon: 'clipboard-list' },
      { label: 'Documents', path: '/app/compliance/documents', icon: 'folder-open', count: k.expiringDocuments },
      { label: 'Incidents', path: '/app/compliance/incidents', icon: 'siren', count: k.openIncidents },
      { label: 'Non-conformités', path: '/app/compliance/non-conformities', icon: 'file-warning', count: k.nonConformities },
      { label: 'Contrôles', path: '/app/compliance/controls', icon: 'list-checks' },
      { label: 'Plans d’action', path: '/app/compliance/actions', icon: 'target', count: k.correctiveActions },
      { label: 'Habilitations', path: '/app/compliance/habilitations', icon: 'key' },
    ];
    if (this.auth.can('audit:read')) list.push({ label: 'Journal d’audit', path: '/app/compliance/audit', icon: 'history' });
    return list;
  });
}
