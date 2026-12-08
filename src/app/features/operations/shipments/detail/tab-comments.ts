import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Shipment } from '../../../../core/models/operations.model';
import { IdentityService } from '../../../../core/services/audit-notification-identity.service';
import { AuthService } from '../../../../core/services/auth.service';
import { OperationsService } from '../../../../core/services/operations.service';
import { ToastService } from '../../../../core/services/ui.service';
import { NX_UI } from '../../../../shared/ui';

/** Onglet « Commentaires » : fil de discussion interne du dossier. */
@Component({
  selector: 'nx-tab-comments',
  imports: [...NX_UI, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto max-w-3xl space-y-4">
      @if (canWrite()) {
        <form class="card card-pad flex gap-3" [formGroup]="form" (ngSubmit)="submit()">
          <nx-avatar [text]="identity.initials(me()?.id)" [color]="me()?.avatarColor ?? '#2563EB'" [size]="36" />
          <div class="min-w-0 flex-1">
            <label class="sr-only" for="cm-text">Commentaire</label>
            <textarea id="cm-text" class="textarea" rows="3" formControlName="text" placeholder="Partagez une information avec l’équipe… (⌘/Ctrl + Entrée pour publier)" (keydown.control.enter)="submit()" (keydown.meta.enter)="submit()"></textarea>
            @if (form.controls.text.invalid && form.controls.text.touched) { <p class="error">Saisissez un commentaire avant de publier.</p> }
            <div class="mt-2.5 flex items-center justify-between"><p class="text-xs text-muted">Visible uniquement par les collaborateurs de l’entreprise.</p><button type="submit" class="btn btn-primary btn-sm"><nx-icon name="send" [size]="14" />Publier</button></div>
          </div>
        </form>
      }

      @if (comments().length) {
        <ul class="space-y-3">
          @for (c of comments(); track c.id) {
            <li class="card card-pad flex gap-3">
              <nx-avatar [text]="identity.initials(c.authorId)" [color]="identity.byId(c.authorId)?.avatarColor ?? '#64748B'" [size]="36" />
              <div class="min-w-0 flex-1">
                <p class="flex flex-wrap items-baseline gap-x-2 text-[13px]"><span class="font-semibold text-ink">{{ identity.fullName(c.authorId) }}</span><span class="text-xs text-muted">{{ c.at | ago }}</span></p>
                <p class="mt-1 text-[13.5px] leading-relaxed whitespace-pre-line text-ink">{{ c.text }}</p>
              </div>
            </li>
          }
        </ul>
      } @else { <div class="card"><nx-empty icon="message-square" title="Aucun commentaire" text="Démarrez la discussion : consignes, relances, points d’attention." /></div> }
    </div>
  `,
})
export class TabComments {
  private readonly ops = inject(OperationsService);
  protected readonly identity = inject(IdentityService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;

  readonly shipment = input.required<Shipment>();

  protected readonly me = this.auth.user;
  protected readonly canWrite = computed(() => this.auth.can('operations:write'));
  protected readonly comments = computed(() => this.ops.commentsFor(this.shipment().id));
  protected readonly form = this.fb.group({ text: this.fb.control('', [Validators.required, Validators.pattern(/\S/)]) });

  protected submit(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.ops.addComment(this.shipment().id, this.form.controls.text.value.trim());
    this.form.reset({ text: '' });
    this.toast.success('Commentaire publié');
  }
}
