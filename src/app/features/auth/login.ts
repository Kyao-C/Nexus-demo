import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ROLE_BY_KEY } from '../../core/data/seed-catalog';
import { User } from '../../core/models/auth.model';
import { homeFor } from '../../core/guards/guards';
import { AuthService } from '../../core/services/auth.service';
import { PlatformService } from '../../core/services/platform.service';
import { ToastService } from '../../core/services/ui.service';
import { NX_UI } from '../../shared/ui';

type Mode = 'staff' | 'client' | 'platform';

@Component({
  selector: 'nx-login',
  imports: [ReactiveFormsModule, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './login.html',
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly platform = inject(PlatformService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);

  protected readonly mode = signal<Mode>('staff');
  protected readonly tenantId = signal<string>('itl');
  protected readonly showPassword = signal(false);
  protected readonly busy = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['demo', [Validators.required, Validators.minLength(3)]],
  });

  protected readonly accounts = computed<User[]>(() => {
    const all = this.auth.demoUsers();
    const m = this.mode();
    if (m === 'platform') return all.filter((u) => u.roleKey === 'platform_admin');
    const inTenant = all.filter((u) => u.tenantId === this.tenantId());
    return m === 'client' ? inTenant.filter((u) => u.roleKey === 'external_client') : inTenant.filter((u) => u.roleKey !== 'external_client');
  });

  protected readonly tenantsOptions = computed(() => this.platform.tenants().map((t) => ({ id: t.id, name: t.name, status: t.status })));

  protected setMode(m: Mode): void { this.mode.set(m); this.error.set(null); this.form.controls.email.reset(''); }
  protected roleLabel(u: User): string { return ROLE_BY_KEY[u.roleKey].label; }
  protected companyOf(u: User): string { return u.clientId ? u.jobTitle.replace('Contact — ', '') : this.platform.byId(u.tenantId)?.name ?? 'Kyao Consulting'; }
  protected initials(u: User): string { return (u.firstName[0] + u.lastName[0]).toUpperCase(); }
  protected forgot(): void { this.toast.info('Réinitialisation simulée', 'En production, un email de réinitialisation Keycloak serait envoyé.'); }

  protected async submit(): Promise<void> {
    this.error.set(null);
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const email = this.form.controls.email.value.trim().toLowerCase();
    const user = this.auth.demoUsers().find((u) => u.email.toLowerCase() === email);
    if (!user) { this.error.set('Aucun compte de démonstration ne correspond à cet email. Choisissez un profil ci-dessous.'); return; }
    await this.enter(user);
  }

  protected async enter(user: User): Promise<void> {
    this.busy.set(user.id);
    try {
      await this.auth.signIn(user.id);
      const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
      const role = ROLE_BY_KEY[user.roleKey];
      this.toast.success(`Bienvenue, ${user.firstName}`, role.label);
      const target = returnUrl && this.allowed(returnUrl, role.scope) ? returnUrl : homeFor(this.auth);
      await this.router.navigateByUrl(target);
    } finally { this.busy.set(null); }
  }

  private allowed(url: string, scope: string): boolean {
    if (url.startsWith('/auth')) return false;
    return (scope === 'platform' && url.startsWith('/platform')) || (scope === 'tenant' && url.startsWith('/app')) || (scope === 'portal' && url.startsWith('/portal'));
  }
}
