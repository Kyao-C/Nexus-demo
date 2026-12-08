import { ChangeDetectionStrategy, Component, computed, effect, input, model, output, untracked } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ValidationRequest } from '../../../core/models/compliance.model';
import { NX_UI } from '../../../shared/ui';

/** Confirmation d'une décision de validation ; le commentaire est obligatoire en cas de rejet. */
@Component({
  selector: 'cp-decision-modal',
  imports: [...NX_UI, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nx-modal [(open)]="open" [title]="approving() ? 'Approuver la demande' : 'Rejeter la demande'" [subtitle]="request()?.title" [width]="520">
      @if (request(); as v) {
        <div class="mb-4 flex items-start gap-3 rounded-xl border p-3 text-[13px]" [class]="approving() ? 'border-success/30 bg-success/5' : 'border-danger/30 bg-danger/5'">
          <nx-icon [name]="approving() ? 'shield-check' : 'triangle-alert'" [size]="18" [class]="approving() ? 'text-success' : 'text-danger'" />
          <p class="text-muted">
            @if (approving()) {
              @if (v.currentLevel >= v.levels.length) { Vous êtes le <b class="text-ink">dernier niveau</b> : la demande sera <b class="text-ink">définitivement approuvée</b> et appliquée à la ressource liée. }
              @else { Le niveau {{ v.currentLevel }} sera validé et la demande transmise au niveau {{ v.currentLevel + 1 }} ({{ v.levels[v.currentLevel].label }}). }
            } @else { Le rejet <b class="text-ink">clôture immédiatement</b> la demande et notifie le demandeur. Cette décision est tracée dans le journal d’audit. }
          </p>
        </div>
      }
      <label class="label" for="decision-comment">Commentaire @if (approving()) { <span class="font-normal text-faint">(facultatif)</span> } @else { <span class="text-danger">*</span> }</label>
      <textarea id="decision-comment" class="textarea" rows="4" [formControl]="comment" [placeholder]="approving() ? 'Précisions sur votre validation…' : 'Motif du rejet (obligatoire)…'"></textarea>
      @if (comment.invalid && comment.touched) { <p class="error mt-1">Un motif d’au moins 5 caractères est obligatoire pour rejeter.</p> }
      <div footer>
        <button type="button" class="btn btn-secondary" (click)="open.set(false)">Annuler</button>
        <button type="button" class="btn" [class]="approving() ? 'btn-primary' : 'btn-danger'" (click)="submit()">{{ approving() ? 'Confirmer l’approbation' : 'Confirmer le rejet' }}</button>
      </div>
    </nx-modal>
  `,
})
export class DecisionModal {
  readonly open = model(false);
  readonly request = input<ValidationRequest | null>(null);
  readonly mode = input<'approve' | 'reject'>('approve');
  readonly decided = output<{ id: string; approved: boolean; comment: string }>();

  protected readonly approving = computed(() => this.mode() === 'approve');
  protected readonly comment = new FormControl('', { nonNullable: true });

  constructor() {
    effect(() => {
      const approve = this.approving();
      this.open();
      untracked(() => {
        this.comment.setValidators(approve ? [] : [Validators.required, Validators.minLength(5)]);
        this.comment.reset('');
      });
    });
  }

  protected submit(): void {
    this.comment.markAsTouched();
    const v = this.request();
    if (!v || this.comment.invalid) return;
    this.decided.emit({ id: v.id, approved: this.approving(), comment: this.comment.value.trim() });
    this.open.set(false);
  }
}
