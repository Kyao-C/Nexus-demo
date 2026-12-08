import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { User } from '../../../core/models/auth.model';
import { AuthService } from '../../../core/services/auth.service';
import { OperationsService } from '../../../core/services/operations.service';
import { ConfirmService, ToastService } from '../../../core/services/ui.service';
import { Column, NX_UI } from '../../../shared/ui';
import { CustomerService } from '../customers.service';

/** Comptes du portail client : invitation fictive, suspension et bascule vers l'expérience client. */
@Component({
  selector: 'nx-portal-access',
  imports: [DatePipe, ReactiveFormsModule, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mb-5 grid gap-4 sm:grid-cols-3">
      <nx-stat label="Comptes clients" [value]="customers.clientUsers().length" icon="users" tone="info" [hint]="coveredClients() + ' client(s) avec un accès'" />
      <nx-stat label="Comptes actifs" [value]="countBy('active')" icon="user-check" tone="success" hint="Connexion possible" />
      <nx-stat label="Invitations en attente" [value]="countBy('invited')" icon="mail" tone="warning" hint="Pas encore activées" />
    </div>

    <nx-table [columns]="columns" [rows]="customers.clientUsers()" [loading]="customers.loading()" searchPlaceholder="Rechercher un contact, un client, un e-mail…"
      emptyIcon="users" emptyTitle="Aucun accès portail" emptyText="Invitez les contacts de vos clients pour leur donner accès au suivi de leurs dossiers.">
      @if (canWrite()) { <button toolbar type="button" class="btn btn-primary btn-sm ml-auto" (click)="inviteOpen.set(true)"><nx-icon name="user-plus" [size]="15" />Inviter un contact</button> }
      <ng-template nxCell="user" let-row>
        <div class="flex items-center gap-3"><nx-avatar [text]="initials($any(row))" [color]="$any(row).avatarColor" [size]="34" /><span class="min-w-0"><b class="block truncate text-[13.5px] text-ink">{{ $any(row).firstName }} {{ $any(row).lastName }}</b><span class="block truncate text-xs text-muted">{{ $any(row).email }}</span></span></div>
      </ng-template>
      <ng-template nxCell="status" let-row><nx-status kind="user" [value]="$any(row).status" /></ng-template>
      <ng-template nxCell="login" let-row><span class="text-muted">{{ $any(row).lastLoginAt | date: 'dd MMM y, HH:mm' }}</span></ng-template>
      <ng-template nxCell="actions" let-row>
        @if (canWrite()) {
          <div class="flex justify-end gap-1.5">
            @if ($any(row).status === 'active') { <button type="button" class="btn btn-secondary btn-sm" (click)="impersonate($any(row))"><nx-icon name="eye" [size]="15" />Ouvrir le portail</button> }
            @if ($any(row).status === 'invited') { <button type="button" class="btn btn-secondary btn-sm" (click)="resend($any(row))"><nx-icon name="send" [size]="15" />Relancer</button> }
            <button type="button" class="btn btn-ghost btn-icon btn-sm" [attr.aria-label]="$any(row).status === 'suspended' ? 'Réactiver l’accès' : 'Suspendre l’accès'" (click)="toggle($any(row))"><nx-icon [name]="$any(row).status === 'suspended' ? 'lock-open' : 'lock'" [size]="16" /></button>
          </div>
        }
      </ng-template>
    </nx-table>

    <nx-modal [open]="inviteOpen()" (openChange)="inviteOpen.set($event)" title="Inviter un contact client" subtitle="L'invitation est simulée : aucun e-mail n'est envoyé dans ce POC." [width]="520">
      <form id="invite-form" [formGroup]="form" (ngSubmit)="invite()" class="grid gap-4 sm:grid-cols-2">
        <div class="sm:col-span-2">
          <label class="label" for="iv-client">Client</label>
          <select id="iv-client" class="select" formControlName="clientId"><option value="">Sélectionner un client…</option>@for (c of ops.clients(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }</select>
          @if (invalid('clientId')) { <p class="error">Sélectionnez un client.</p> }
        </div>
        <div><label class="label" for="iv-first">Prénom</label><input id="iv-first" class="input" formControlName="firstName" />@if (invalid('firstName')) { <p class="error">Prénom requis.</p> }</div>
        <div><label class="label" for="iv-last">Nom</label><input id="iv-last" class="input" formControlName="lastName" />@if (invalid('lastName')) { <p class="error">Nom requis.</p> }</div>
        <div class="sm:col-span-2"><label class="label" for="iv-email">E-mail professionnel</label><input id="iv-email" type="email" class="input" formControlName="email" />@if (invalid('email')) { <p class="error">Adresse e-mail valide requise.</p> }</div>
      </form>
      <div footer>
        <button type="button" class="btn btn-secondary" (click)="inviteOpen.set(false)">Annuler</button>
        <button type="submit" form="invite-form" class="btn btn-primary"><nx-icon name="send" [size]="16" />Envoyer l'invitation</button>
      </div>
    </nx-modal>
  `,
})
export class PortalAccess {
  protected readonly customers = inject(CustomerService);
  protected readonly ops = inject(OperationsService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;

  readonly canWrite = input(false);

  protected readonly inviteOpen = signal(false);
  protected readonly form = this.fb.group({
    clientId: ['', Validators.required], firstName: ['', Validators.required], lastName: ['', Validators.required], email: ['', [Validators.required, Validators.email]],
  });

  protected readonly coveredClients = computed(() => new Set(this.customers.clientUsers().map((u) => u.clientId)).size);
  protected readonly columns: Column<User>[] = [
    { key: 'user', label: 'Contact', value: (u) => `${u.firstName} ${u.lastName} ${u.email}`, sortable: true },
    { key: 'client', label: 'Client', value: (u) => this.ops.clientName(u.clientId), sortable: true, hideBelow: 'md' },
    { key: 'status', label: 'Statut', value: (u) => u.status, sortable: true },
    { key: 'login', label: 'Dernière connexion', value: (u) => u.lastLoginAt, sortable: true, hideBelow: 'lg' },
    { key: 'actions', label: '', align: 'right', width: '260px' },
  ];

  constructor() {
    effect(() => { if (this.inviteOpen()) untracked(() => this.form.reset()); });
  }

  protected countBy(status: User['status']): number { return this.customers.clientUsers().filter((u) => u.status === status).length; }
  protected initials(u: User): string { return (u.firstName[0] + u.lastName[0]).toUpperCase(); }
  protected invalid(name: string): boolean { const c = this.form.get(name); return !!c && c.touched && c.invalid; }

  protected invite(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const user = this.customers.inviteClientUser(this.form.getRawValue());
    this.inviteOpen.set(false);
    this.toast.success('Invitation envoyée', `${user.firstName} ${user.lastName} — ${this.ops.clientName(user.clientId)}`);
  }

  protected resend(u: User): void {
    this.customers.resendInvitation(u.id);
    this.toast.success('Invitation relancée', u.email);
  }

  protected async toggle(u: User): Promise<void> {
    const suspend = u.status !== 'suspended';
    const ok = await this.confirm.ask({
      title: suspend ? `Suspendre l'accès de ${u.firstName} ${u.lastName} ?` : `Réactiver l'accès de ${u.firstName} ${u.lastName} ?`,
      message: suspend ? 'Le contact ne pourra plus consulter ses dossiers dans le portail.' : 'Le contact pourra de nouveau se connecter au portail.',
      confirmLabel: suspend ? 'Suspendre' : 'Réactiver',
      tone: suspend ? 'danger' : 'primary',
    });
    if (!ok) return;
    this.customers.setClientUserStatus(u.id, suspend ? 'suspended' : 'active');
    this.toast.success(suspend ? 'Accès suspendu' : 'Accès réactivé', u.email);
  }

  /** Quitte la session interne et renvoie vers l'écran de connexion pour se connecter avec le compte client. */
  protected async impersonate(u: User): Promise<void> {
    const ok = await this.confirm.ask({
      title: `Ouvrir le portail en tant que ${u.firstName} ${u.lastName} ?`,
      message: `Vous serez déconnecté de l'espace interne. Sur l'écran de connexion, choisissez le profil « Client externe » de ${this.ops.clientName(u.clientId)} pour voir exactement ce que voit ce client.`,
      confirmLabel: 'Se déconnecter et ouvrir',
    });
    if (!ok) return;
    await this.auth.signOut();
    this.toast.info('Connectez-vous en tant que client', `${u.firstName} ${u.lastName} · ${this.ops.clientName(u.clientId)}`);
    await this.router.navigate(['/auth/login']);
  }
}
