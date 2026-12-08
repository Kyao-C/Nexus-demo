import { ChangeDetectionStrategy, Component, computed, effect, inject, input, model, untracked } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ROLES, ROLE_BY_KEY } from '../../../core/data/seed-catalog';
import { RoleKey, User } from '../../../core/models/auth.model';
import { AuditService, IdentityService } from '../../../core/services/audit-notification-identity.service';
import { AuthService } from '../../../core/services/auth.service';
import { TenantContextService } from '../../../core/services/tenant-context.service';
import { ToastService } from '../../../core/services/ui.service';
import { NX_UI } from '../../../shared/ui';

const AVATAR_COLORS = ['#2563EB', '#0891B2', '#7C3AED', '#16A34A', '#D97706', '#BE185D', '#0F766E', '#EA580C'];

/** Modale de création (invitation) ou de modification d'un utilisateur du tenant. */
@Component({
  selector: 'nx-user-form-modal',
  imports: [ReactiveFormsModule, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nx-modal [(open)]="open" [title]="user() ? 'Modifier l’utilisateur' : 'Inviter un collaborateur'" [subtitle]="user() ? user()!.email : 'Un e-mail d’invitation sera simulé ; le compte est créé avec le statut « Invité ».'" [width]="620">
      <form id="user-form" [formGroup]="form" (ngSubmit)="submit()" class="grid gap-4 sm:grid-cols-2" novalidate>
        <div><label class="label" for="uf-first">Prénom *</label><input id="uf-first" class="input" formControlName="firstName" autocomplete="off" />
          @if (invalid('firstName')) { <p class="error">Le prénom est requis.</p> }</div>
        <div><label class="label" for="uf-last">Nom *</label><input id="uf-last" class="input" formControlName="lastName" autocomplete="off" />
          @if (invalid('lastName')) { <p class="error">Le nom est requis.</p> }</div>
        <div class="sm:col-span-2"><label class="label" for="uf-email">Adresse e-mail *</label><input id="uf-email" type="email" class="input" formControlName="email" autocomplete="off" />
          @if (invalid('email')) { <p class="error">{{ form.controls.email.hasError('duplicate') ? 'Cette adresse est déjà utilisée dans l’entreprise.' : 'Adresse e-mail invalide.' }}</p> }</div>
        <div><label class="label" for="uf-role">Rôle *</label>
          <select id="uf-role" class="select" formControlName="roleKey">
            @for (r of roles; track r.key) { <option [value]="r.key">{{ r.label }}</option> }
          </select>
          <p class="hint">{{ roleDescription() }}</p></div>
        <div><label class="label" for="uf-agency">Agence / site</label>
          <select id="uf-agency" class="select" formControlName="agencyId">
            <option value="">Toutes les agences</option>
            @for (a of agencies(); track a.id) { <option [value]="a.id">{{ a.name }} — {{ a.city }}</option> }
          </select></div>
        <div><label class="label" for="uf-phone">Téléphone</label><input id="uf-phone" class="input" formControlName="phone" placeholder="+225 07 00 00 00 00" />
          @if (invalid('phone')) { <p class="error">Numéro invalide.</p> }</div>
        <div><label class="label" for="uf-title">Fonction</label><input id="uf-title" class="input" formControlName="jobTitle" placeholder="Intitulé du poste" /></div>
        @if (selfRoleLocked()) { <p class="hint sm:col-span-2">Vous ne pouvez pas modifier votre propre rôle (protection contre le verrouillage de l’administration).</p> }
      </form>
      <div footer class="contents">
        <button type="button" class="btn btn-secondary" (click)="open.set(false)">Annuler</button>
        <button type="submit" form="user-form" class="btn btn-primary"><nx-icon [name]="user() ? 'save' : 'send'" [size]="15" />{{ user() ? 'Enregistrer' : 'Envoyer l’invitation' }}</button>
      </div>
    </nx-modal>
  `,
})
export class NxUserFormModal {
  readonly open = model(false);
  readonly user = input<User | null>(null);

  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly identity = inject(IdentityService);
  private readonly audit = inject(AuditService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly ctx = inject(TenantContextService);

  protected readonly roles = ROLES.filter((r) => r.scope === 'tenant');
  protected readonly agencies = computed(() => this.ctx.tenant()?.agencies ?? []);

  protected readonly form = this.fb.group({
    firstName: ['', Validators.required],
    lastName: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    roleKey: ['transit_agent' as RoleKey, Validators.required],
    agencyId: [''],
    phone: ['', Validators.pattern(/^[+0-9 ().-]{6,}$|^$/)],
    jobTitle: [''],
  });

  protected readonly selfRoleLocked = computed(() => !!this.user() && this.user()!.id === this.auth.user()?.id);
  protected readonly roleDescription = () => ROLE_BY_KEY[this.form.controls.roleKey.value]?.description ?? '';

  constructor() {
    effect(() => {
      if (!this.open()) return;
      const u = this.user();
      untracked(() => {
        this.form.reset({
          firstName: u?.firstName ?? '', lastName: u?.lastName ?? '', email: u?.email ?? '', roleKey: u?.roleKey ?? 'transit_agent',
          agencyId: u?.agencyId ?? '', phone: u?.phone ?? '', jobTitle: u?.jobTitle ?? '',
        });
        if (u && u.id === this.auth.user()?.id) this.form.controls.roleKey.disable(); else this.form.controls.roleKey.enable();
      });
    });
  }

  protected invalid(name: 'firstName' | 'lastName' | 'email' | 'phone'): boolean {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || c.dirty);
  }

  protected submit(): void {
    const current = this.user();
    const email = this.form.controls.email.value.trim().toLowerCase();
    if (this.identity.users().some((u) => u.email.toLowerCase() === email && u.id !== current?.id)) this.form.controls.email.setErrors({ duplicate: true });
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const tenantId = this.ctx.tenantId();
    if (!tenantId) return;
    const v = this.form.getRawValue();
    const role = ROLE_BY_KEY[v.roleKey];
    const base: User = current ?? {
      id: `usr-${tenantId}-${Date.now().toString(36)}`, tenantId, roleKey: v.roleKey, firstName: '', lastName: '', email: '', phone: '',
      avatarColor: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)], status: 'invited', lastLoginAt: new Date().toISOString(), jobTitle: '',
    };
    const next: User = {
      ...base, roleKey: v.roleKey, firstName: v.firstName.trim(), lastName: v.lastName.trim(), email, phone: v.phone.trim(),
      agencyId: v.agencyId || undefined, jobTitle: v.jobTitle.trim() || role.label,
    };
    this.identity.upsert(next);
    if (current?.id === this.auth.user()?.id) this.auth.refreshUser();
    const label = `${next.firstName} ${next.lastName}`;
    this.audit.log({
      action: current ? 'Utilisateur modifié' : 'Utilisateur invité', resourceType: 'user', resourceId: next.id, resourceLabel: label,
      context: `Rôle : ${role.label}${current && current.roleKey !== next.roleKey ? ` (précédemment ${ROLE_BY_KEY[current.roleKey].label})` : ''}`,
    });
    this.toast.success(current ? 'Utilisateur mis à jour' : 'Invitation envoyée (simulation)', label);
    this.open.set(false);
  }
}
