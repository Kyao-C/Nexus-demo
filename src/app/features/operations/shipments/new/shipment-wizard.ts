import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageMetaService } from '../../../../core/services/nav.service';
import { NX_UI } from '../../../../shared/ui';
import { StepAssignment } from './step-assignment';
import { StepClient } from './step-client';
import { StepDocuments } from './step-documents';
import { StepGeneral } from './step-general';
import { StepGoods } from './step-goods';
import { StepSummary } from './step-summary';
import { StepTransport } from './step-transport';
import { WizardState } from './wizard-state';

const STEP_SUBTITLE = [
  'Qualifiez l’opération : type, priorité, conditions de vente et régime douanier.',
  'Identifiez le client et la personne à contacter pour ce dossier.',
  'Renseignez le mode de transport, l’itinéraire et le transporteur.',
  'Décrivez la marchandise : désignation, classification, poids, volume et valeur.',
  'Déposez les documents disponibles ; les documents attendus sont proposés selon l’opération.',
  'Désignez le responsable, l’agent et l’agence en charge.',
  'Vérifiez l’ensemble des informations avant de créer le dossier.',
];

/** Assistant de création d'un dossier de transit en 7 étapes (un composant par étape). */
@Component({
  selector: 'nx-shipment-wizard',
  imports: [...NX_UI, RouterLink, StepGeneral, StepClient, StepTransport, StepGoods, StepDocuments, StepAssignment, StepSummary],
  providers: [WizardState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header eyebrow="Nexus Operations" title="Nouveau dossier" subtitle="Ouvrez un dossier de transit en quelques étapes guidées.">
        @if (canWrite()) {
          <button type="button" class="btn btn-secondary" [disabled]="w.submitting()" (click)="w.submit(true)"><nx-icon name="save" [size]="16" />Enregistrer le brouillon</button>
        }
        <button type="button" class="btn btn-ghost" (click)="w.cancel()"><nx-icon name="x" [size]="16" />Annuler</button>
      </nx-page-header>

      @if (!canWrite()) {
        <div class="card">
          <nx-empty icon="lock" title="Création non autorisée" text="Votre rôle ne permet pas d’ouvrir un dossier (simulation des droits côté interface uniquement).">
            <a class="btn btn-primary" routerLink="/app/operations/shipments"><nx-icon name="arrow-left" [size]="16" />Retour aux dossiers</a>
          </nx-empty>
        </div>
      } @else {
        <section class="card">
          <div class="border-b border-line px-5 py-4"><nx-stepper [steps]="w.steps" [current]="w.current()" (stepClick)="w.go($event)" /></div>
          <div class="px-5 pt-5 pb-2">
            <p class="eyebrow">Étape {{ w.current() + 1 }} sur {{ w.steps.length }}</p>
            <h2 class="text-lg font-semibold text-ink">{{ w.steps[w.current()].label }}</h2>
            <p class="mt-0.5 text-[13px] text-muted">{{ subtitle() }}</p>
          </div>
          <div class="animate-fade-in px-5 py-5">
            @switch (w.current()) {
              @case (0) { <nx-step-general /> }
              @case (1) { <nx-step-client /> }
              @case (2) { <nx-step-transport /> }
              @case (3) { <nx-step-goods /> }
              @case (4) { <nx-step-documents /> }
              @case (5) { <nx-step-assignment /> }
              @default { <nx-step-summary /> }
            }
          </div>
          <footer class="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-4">
            <button type="button" class="btn btn-secondary" [disabled]="w.current() === 0" (click)="w.prev()"><nx-icon name="arrow-left" [size]="16" />Précédent</button>
            @if (isLast()) {
              <div class="flex flex-wrap gap-2">
                <button type="button" class="btn btn-secondary" [disabled]="w.submitting()" (click)="w.submit(true)"><nx-icon name="save" [size]="16" />Enregistrer le brouillon</button>
                <button type="button" class="btn btn-primary" [disabled]="w.submitting()" (click)="w.submit(false)"><nx-icon name="package-plus" [size]="16" />Créer le dossier</button>
              </div>
            } @else {
              <button type="button" class="btn btn-primary" (click)="w.next()">Suivant<nx-icon name="arrow-right" [size]="16" /></button>
            }
          </footer>
        </section>
      }
    </div>
  `,
})
export class ShipmentWizard {
  protected readonly w = inject(WizardState);
  protected readonly canWrite = computed(() => this.w.auth.can('operations:write'));
  protected readonly isLast = computed(() => this.w.current() === this.w.steps.length - 1);
  protected readonly subtitle = computed(() => STEP_SUBTITLE[this.w.current()]);

  constructor() { inject(PageMetaService).set(null); }
}
