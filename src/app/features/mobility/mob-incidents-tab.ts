import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Incident } from '../../core/models/operations.model';
import { NX_UI } from '../../shared/ui';
import { MobilityService } from './mobility.service';
import { MobHeader } from './mob-header';
import { MobPhotoPicker } from './mob-photo-picker';

type Severity = Incident['severity'];

/** Onglet Incidents : signalement rapide (source « terrain ») et liste des incidents de l'agent. */
@Component({
  selector: 'mob-incidents-tab',
  imports: [...NX_UI, DatePipe, ReactiveFormsModule, MobHeader, MobPhotoPicker],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mob-screen">
      <mob-header title="Incidents" [subtitle]="mob.myIncidents().length + ' signalement(s)'">
        <button type="button" class="flex h-11 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold active:scale-95"
          [class]="formOpen() ? 'border border-line bg-surface text-muted' : 'bg-danger text-white'" (click)="formOpen.set(!formOpen())">
          <nx-icon [name]="formOpen() ? 'x' : 'plus'" [size]="16" />{{ formOpen() ? 'Fermer' : 'Signaler' }}
        </button>
      </mob-header>

      @if (formOpen()) {
        <form class="mob-card mx-4 mb-4 space-y-4 p-4" [formGroup]="form" (ngSubmit)="submit()">
          <div>
            <label class="mob-label" for="mob-inc-ship">Dossier concerné *</label>
            <select id="mob-inc-ship" class="mob-field" formControlName="shipmentId">
              <option value="">Choisir un dossier…</option>
              @for (s of mob.missions(); track s.id) { <option [value]="s.id">{{ s.reference }} — {{ s.destination.city }}</option> }
            </select>
            @if (form.controls.shipmentId.touched && form.controls.shipmentId.invalid) { <p class="mob-error">Sélectionnez le dossier concerné.</p> }
          </div>
          <div>
            <label class="mob-label" for="mob-inc-cat">Type d’incident</label>
            <select id="mob-inc-cat" class="mob-field" formControlName="category">
              @for (c of categories; track c.value) { <option [value]="c.value">{{ c.label }}</option> }
            </select>
          </div>
          <div>
            <span class="mob-label">Gravité</span>
            <div class="grid grid-cols-4 gap-2">
              @for (sv of severities; track sv.value) {
                <button type="button" class="min-h-12 rounded-2xl border px-1 text-[12.5px] font-semibold active:scale-95"
                  [class]="form.controls.severity.value === sv.value ? sv.active : 'border-line bg-surface text-muted'" (click)="form.controls.severity.setValue(sv.value)">{{ sv.label }}</button>
              }
            </div>
          </div>
          <div>
            <label class="mob-label" for="mob-inc-title">Titre *</label>
            <input id="mob-inc-title" class="mob-field" formControlName="title" placeholder="Ex. : Colis endommagés" autocomplete="off" />
            @if (form.controls.title.touched && form.controls.title.invalid) { <p class="mob-error">Un titre de 3 caractères minimum est requis.</p> }
          </div>
          <div>
            <label class="mob-label" for="mob-inc-desc">Description *</label>
            <textarea id="mob-inc-desc" class="mob-field" formControlName="description" placeholder="Décrivez ce qui s’est passé"></textarea>
            @if (form.controls.description.touched && form.controls.description.invalid) { <p class="mob-error">Décrivez brièvement l’incident (10 caractères min.).</p> }
          </div>
          <div><span class="mob-label">Photos (facultatif)</span><mob-photo-picker [(photos)]="photos" [max]="4" /></div>
          <button type="submit" class="mob-btn mob-btn-danger"><nx-icon name="send" [size]="18" />Envoyer le signalement</button>
        </form>
      }

      <div class="space-y-3 px-4 pb-6">
        @for (i of mob.myIncidents(); track i.id) {
          <article class="mob-card p-4">
            <div class="flex items-center justify-between gap-2">
              <nx-status kind="severity" [value]="i.severity" />
              <nx-status kind="incident" [value]="i.status" />
            </div>
            <h3 class="mt-2 text-[14.5px] font-semibold text-ink">{{ i.title }}</h3>
            <p class="mt-0.5 line-clamp-2 text-[12.5px] text-muted">{{ i.description }}</p>
            <p class="mt-2 text-[12px] text-faint">{{ i.shipmentId ? mob.reference(i.shipmentId) + ' · ' : '' }}{{ i.reportedAt | date: 'dd MMM, HH:mm' }}</p>
          </article>
        } @empty {
          <nx-empty icon="shield-check" title="Aucun incident" text="Rien à signaler. Utilisez « Signaler » en cas d’avarie, de retard ou de problème documentaire." />
        }
      </div>
    </div>
  `,
})
export class MobIncidentsTab {
  protected readonly mob = inject(MobilityService);
  protected readonly formOpen = signal(false);
  protected readonly photos = signal<string[]>([]);

  protected readonly categories: { value: Incident['category']; label: string }[] = [
    { value: 'avarie', label: 'Avarie / casse' }, { value: 'retard', label: 'Retard' }, { value: 'document', label: 'Document manquant' },
    { value: 'douane', label: 'Blocage douane' }, { value: 'sécurité', label: 'Sécurité' }, { value: 'litige', label: 'Litige' },
  ];
  protected readonly severities: { value: Severity; label: string; active: string }[] = [
    { value: 'low', label: 'Faible', active: 'border-brand bg-brand-soft text-brand' },
    { value: 'medium', label: 'Moyenne', active: 'border-warning bg-warning/10 text-warning' },
    { value: 'high', label: 'Élevée', active: 'border-danger bg-danger/10 text-danger' },
    { value: 'critical', label: 'Critique', active: 'border-danger bg-danger text-white' },
  ];

  protected readonly form = inject(FormBuilder).nonNullable.group({
    shipmentId: [this.mob.selectedId() ?? '', Validators.required],
    category: ['avarie' as Incident['category']],
    severity: ['medium' as Severity],
    title: ['', [Validators.required, Validators.minLength(3)]],
    description: ['', [Validators.required, Validators.minLength(10)]],
  });

  constructor() {
    // depuis la fiche d'un dossier, le formulaire s'ouvre directement
    this.formOpen.set(!!this.mob.selectedId());
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    this.mob.reportIncident({ shipmentId: v.shipmentId, category: v.category, severity: v.severity, title: v.title.trim(), description: v.description.trim() }, this.photos());
    this.photos.set([]);
    this.form.reset({ shipmentId: v.shipmentId, category: 'avarie', severity: 'medium', title: '', description: '' });
    this.formOpen.set(false);
  }
}
