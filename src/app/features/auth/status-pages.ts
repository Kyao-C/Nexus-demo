import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MODULE_LABEL, PERMISSION_LABEL } from '../../core/data/seed-catalog';
import { ModuleKey, Permission } from '../../core/models/auth.model';
import { homeFor } from '../../core/guards/guards';
import { AuthService } from '../../core/services/auth.service';
import { PlatformService } from '../../core/services/platform.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { NX_UI } from '../../shared/ui';

@Component({
  selector: 'nx-select-tenant',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="grid min-h-dvh place-items-center bg-bg p-6">
      <div class="w-full max-w-3xl">
        <div class="mb-8 flex items-center justify-between"><nx-logo [size]="38" /><button type="button" class="btn btn-ghost btn-sm" (click)="logout()"><nx-icon name="log-out" [size]="15" />Se déconnecter</button></div>
        <h1 class="text-[28px] font-bold tracking-tight">Choisissez une entreprise</h1>
        <p class="mt-1 text-[14px] text-muted">En tant que super-administrateur Kyao, vous pouvez agir au nom d’une entreprise cliente ou rester sur la plateforme.</p>
        <div class="mt-7 grid gap-3 sm:grid-cols-2">
          @for (t of platform.tenants(); track t.id) {
            <button type="button" class="card card-pad group flex items-center gap-4 text-left transition-all hover:-translate-y-0.5 hover:border-brand/50 hover:shadow-pop" (click)="enter(t.id)">
              <nx-tenant-logo [monogram]="t.branding.monogram" [color]="t.branding.primaryColor" [logoUrl]="t.branding.logoUrl" [size]="48" />
              <span class="min-w-0 flex-1"><b class="block truncate text-[15px]">{{ t.name }}</b><span class="block truncate text-xs text-muted">{{ t.city }}, {{ t.country }}</span><span class="mt-2 block"><nx-status kind="tenant" [value]="t.status" /></span></span>
              <nx-icon name="arrow-right" [size]="18" class="text-faint transition-transform group-hover:translate-x-1 group-hover:text-brand" />
            </button>
          }
        </div>
        <button type="button" class="btn btn-secondary mt-6" (click)="toPlatform()"><nx-icon name="shield-check" [size]="16" />Aller à l’administration de la plateforme</button>
      </div>
    </main>
  `,
})
export class SelectTenant {
  protected readonly platform = inject(PlatformService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected enter(id: string): void { this.auth.actAsTenant(id); void this.router.navigateByUrl('/app/dashboard'); }
  protected toPlatform(): void { this.auth.actAsTenant(null); void this.router.navigateByUrl('/platform/dashboard'); }
  protected async logout(): Promise<void> { await this.auth.signOut(); await this.router.navigateByUrl('/auth/login'); }
}

@Component({
  selector: 'nx-status-page',
  imports: [RouterLink, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid min-h-[70dvh] place-items-center p-6">
      <div class="max-w-md text-center">
        <span class="mx-auto mb-5 grid size-16 place-items-center rounded-2xl" [class]="kind() === 'module' ? 'bg-brand-soft text-brand' : kind() === 'suspended' ? 'bg-danger/10 text-danger' : 'bg-warning/10 text-warning'"><nx-icon [name]="icon()" [size]="30" /></span>
        <h1 class="text-2xl font-bold tracking-tight">{{ title() }}</h1>
        <p class="mt-2 text-[14px] leading-relaxed text-muted">{{ text() }}</p>
        <div class="mt-6 flex justify-center gap-2"><a class="btn btn-primary" [routerLink]="home()">Retour à l’accueil</a>@if (kind() === 'suspended' || kind() === 'notfound') { <button type="button" class="btn btn-secondary" (click)="logout()">Se déconnecter</button> }</div>
      </div>
    </div>
  `,
})
export class StatusPage {
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly ctx = inject(TenantContextService);
  protected readonly kind = computed<'forbidden' | 'module' | 'suspended' | 'notfound'>(() => this.route.snapshot.data['kind'] ?? 'notfound');
  private readonly module = this.route.snapshot.queryParamMap.get('module') as ModuleKey | null;
  private readonly need = this.route.snapshot.queryParamMap.get('need');

  protected readonly icon = computed(() => ({ forbidden: 'lock', module: 'layers', suspended: 'ban', notfound: 'compass' })[this.kind()]);
  protected readonly title = computed(() => ({
    forbidden: 'Accès restreint', module: this.module ? `${MODULE_LABEL[this.module] ?? 'Ce module'} n’est pas activé` : 'Module non activé',
    suspended: 'Entreprise suspendue', notfound: 'Page introuvable',
  })[this.kind()]);
  protected readonly text = computed(() => {
    switch (this.kind()) {
      case 'forbidden': return `Votre rôle (${this.auth.role()?.label}) ne dispose pas de la permission requise${this.need ? ' : « ' + (PERMISSION_LABEL[this.need as Permission] ?? this.need) + ' »' : ''}. (Restriction simulée côté navigateur.)`;
      case 'module': return `${this.ctx.tenant()?.name ?? 'Votre entreprise'} n’a pas souscrit à ce module. Contactez votre gestionnaire Kyao Consulting pour l’activer.`;
      case 'suspended': return 'L’accès à cet espace est temporairement suspendu. Contactez Kyao Consulting pour le rétablir.';
      default: return 'La page demandée n’existe pas ou a été déplacée.';
    }
  });
  protected home(): string { return homeFor(this.auth); }
  protected async logout(): Promise<void> { await this.auth.signOut(); await this.router.navigateByUrl('/auth/login'); }
}

/** Page provisoire utilisée tant qu'un écran n'est pas implémenté. */
@Component({
  selector: 'nx-stub-page',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="page"><nx-page-header [title]="title()" subtitle="Cet écran est en cours de construction." /><div class="card"><nx-empty icon="wrench" title="Bientôt disponible" text="Cette section sera livrée dans une prochaine étape du POC." /></div></div>`,
})
export class StubPage {
  private readonly route = inject(ActivatedRoute);
  protected readonly title = computed(() => String(this.route.snapshot.data['title'] ?? this.route.snapshot.data['breadcrumb'] ?? 'Section'));
}
