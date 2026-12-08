import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { ThemeService } from '../../core/services/ui.service';
import { NX_UI } from '../../shared/ui';
import { MobilityService } from './mobility.service';
import { MobHeader } from './mob-header';

/** Profil de l'agent : identité, indicateurs du jour, hors-ligne simulé et préférences. */
@Component({
  selector: 'mob-profile-tab',
  imports: [...NX_UI, RouterLink, MobHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mob-screen">
      <mob-header title="Profil" />
      <div class="space-y-3 px-4 pb-6">
        <div class="mob-card flex items-center gap-4 p-4">
          <nx-avatar [text]="auth.initials()" [size]="56" [color]="auth.user()?.avatarColor ?? '#2563EB'" />
          <div class="min-w-0">
            <p class="truncate text-[17px] font-bold text-ink">{{ auth.fullName() }}</p>
            <p class="truncate text-[13px] text-muted">{{ auth.user()?.jobTitle }}</p>
            <p class="truncate text-[12px] text-faint">{{ tenant.tenant()?.name }} · {{ auth.role()?.label }}</p>
          </div>
        </div>

        <div class="grid grid-cols-3 gap-3">
          @for (k of kpis(); track k.label) {
            <div class="mob-card p-3 text-center"><p class="text-[22px] font-bold text-ink">{{ k.value }}</p><p class="text-[11.5px] leading-tight text-muted">{{ k.label }}</p></div>
          }
        </div>

        <div class="mob-card divide-y divide-line">
          <button type="button" class="flex min-h-16 w-full items-center gap-3 p-4 text-left" role="switch" [attr.aria-checked]="mob.offline()" (click)="mob.setOffline(!mob.offline())">
            <span class="grid size-10 flex-none place-items-center rounded-2xl bg-surface-2 text-brand"><nx-icon [name]="mob.offline() ? 'unlink2' : 'plug'" [size]="20" /></span>
            <span class="min-w-0 flex-1"><span class="block text-[14.5px] font-semibold text-ink">Mode hors-ligne</span><span class="block text-[12.5px] text-muted">Simule une zone sans réseau</span></span>
            <span class="relative h-7 w-12 flex-none rounded-full transition-colors" [class]="mob.offline() ? 'bg-warning' : 'bg-line'"><span class="absolute top-0.5 size-6 rounded-full bg-white shadow transition-all" [style.left.px]="mob.offline() ? 22 : 2"></span></span>
          </button>
          <button type="button" class="flex min-h-16 w-full items-center gap-3 p-4 text-left disabled:opacity-50" [disabled]="mob.offline() || !mob.pending().length" (click)="mob.sync()">
            <span class="grid size-10 flex-none place-items-center rounded-2xl bg-surface-2 text-brand"><nx-icon name="refresh-cw" [size]="20" /></span>
            <span class="min-w-0 flex-1"><span class="block text-[14.5px] font-semibold text-ink">Synchroniser</span><span class="block text-[12.5px] text-muted">{{ mob.pending().length }} action(s) en attente</span></span>
          </button>
          <button type="button" class="flex min-h-16 w-full items-center gap-3 p-4 text-left" (click)="theme.toggle()">
            <span class="grid size-10 flex-none place-items-center rounded-2xl bg-surface-2 text-brand"><nx-icon [name]="theme.theme() === 'dark' ? 'sun' : 'moon'" [size]="20" /></span>
            <span class="min-w-0 flex-1"><span class="block text-[14.5px] font-semibold text-ink">Thème {{ theme.theme() === 'dark' ? 'clair' : 'sombre' }}</span><span class="block text-[12.5px] text-muted">Basculer l’apparence</span></span>
          </button>
        </div>

        <a routerLink="/app/dashboard" class="mob-btn"><nx-icon name="layout-dashboard" [size]="18" />Retour à l’espace bureau</a>
        <p class="px-2 text-center text-[11.5px] text-faint">Simulation web de l’application mobile Nexus Mobility — les données sont celles de votre entreprise, sans sécurité réelle côté navigateur.</p>
      </div>
    </div>
  `,
})
export class MobProfileTab {
  protected readonly auth = inject(AuthService);
  protected readonly tenant = inject(TenantContextService);
  protected readonly theme = inject(ThemeService);
  protected readonly mob = inject(MobilityService);

  protected readonly kpis = computed(() => {
    const today = new Date().toISOString().slice(0, 10);
    return [
      { label: 'Missions', value: this.mob.counts().all },
      { label: 'Interventions du jour', value: this.mob.history().filter((i) => i.at.startsWith(today)).length },
      { label: 'Incidents', value: this.mob.myIncidents().length },
    ];
  });
}
