import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Shipment, TRACKING_STEPS, TimelineEvent, TimelineKind, trackingStepsDone } from '../../../../core/models/operations.model';
import { IdentityService } from '../../../../core/services/audit-notification-identity.service';
import { AuthService } from '../../../../core/services/auth.service';
import { OperationsService } from '../../../../core/services/operations.service';
import { ToastService } from '../../../../core/services/ui.service';
import { NX_UI } from '../../../../shared/ui';

const KIND_META: Record<TimelineKind, { icon: string; label: string; color: string }> = {
  created: { icon: 'folder-open', label: 'Ouverture', color: 'var(--brand)' },
  shipped: { icon: 'send', label: 'Expédition', color: 'var(--cyan)' },
  arrived: { icon: 'map-pin', label: 'Arrivée', color: 'var(--violet)' },
  customs: { icon: 'landmark', label: 'Douane', color: 'var(--warning)' },
  unloading: { icon: 'package-search', label: 'Déchargement', color: 'var(--violet)' },
  delivery: { icon: 'package-check', label: 'Livraison', color: 'var(--success)' },
  status: { icon: 'flag', label: 'Statut', color: 'var(--muted)' },
  note: { icon: 'message-square', label: 'Note', color: 'var(--brand)' },
  incident: { icon: 'triangle-alert', label: 'Incident', color: 'var(--danger)' },
  document: { icon: 'file-text', label: 'Document', color: 'var(--cyan)' },
};

const MANUAL_KINDS: TimelineKind[] = ['note', 'customs', 'document', 'incident'];

/** Onglet « Timeline opérationnelle » : étapes du suivi client, événements et ajout d'un événement. */
@Component({
  selector: 'nx-tab-timeline',
  imports: [...NX_UI, ReactiveFormsModule, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-4">
      <article class="card card-pad">
        <h3 class="mb-4 text-sm font-semibold text-ink">Étapes du suivi client</h3>
        <ol class="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
          @for (st of steps(); track st.key) {
            <li class="relative flex items-start gap-3 lg:flex-col lg:gap-2">
              <span class="grid size-9 shrink-0 place-items-center rounded-full border-2 text-xs font-bold" [class]="st.done ? 'border-success bg-success text-white' : st.current ? 'border-brand bg-brand-soft text-brand ring-4 ring-brand/10' : 'border-line bg-surface text-faint'">
                @if (st.done) { <nx-icon name="check" [size]="16" [stroke]="2.6" /> } @else { {{ st.index + 1 }} }
              </span>
              <div class="min-w-0"><p class="text-[13px] font-semibold" [class]="st.done || st.current ? 'text-ink' : 'text-muted'">{{ st.label }}</p><p class="text-xs text-muted">{{ st.at ? (st.at | date: 'dd MMM y') : st.current ? 'En cours' : 'À venir' }}</p></div>
            </li>
          }
        </ol>
      </article>

      <div class="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <article class="card card-pad">
          <h3 class="mb-4 text-sm font-semibold text-ink">Événements <span class="font-normal text-muted">({{ events().length }})</span></h3>
          @if (events().length) {
            <ol class="relative space-y-5 before:absolute before:top-2 before:bottom-2 before:left-[17px] before:w-px before:bg-line">
              @for (e of events(); track e.id) {
                <li class="relative flex gap-3.5">
                  <span class="relative z-10 grid size-9 shrink-0 place-items-center rounded-full border border-line bg-surface" [style.color]="meta[e.kind].color"><nx-icon [name]="meta[e.kind].icon" [size]="16" /></span>
                  <div class="min-w-0 flex-1 pt-0.5">
                    <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <p class="text-[13.5px] font-semibold text-ink">{{ e.title }}</p>
                      @if (e.clientVisible) { <span class="badge badge-cyan badge-plain"><nx-icon name="eye" [size]="11" />Visible client</span> } @else { <span class="badge badge-plain"><nx-icon name="eye-off" [size]="11" />Interne</span> }
                    </div>
                    @if (e.description) { <p class="mt-0.5 text-[13px] text-muted">{{ e.description }}</p> }
                    <p class="mt-1 text-xs text-faint">{{ e.at | date: 'dd MMM y, HH:mm' }} · {{ identity.fullName(e.authorId) }}@if (e.location) { · {{ e.location }} }</p>
                  </div>
                </li>
              }
            </ol>
          } @else { <nx-empty icon="history" title="Aucun événement" text="Les changements de statut et les événements ajoutés apparaîtront ici." /> }
        </article>

        @if (canWrite()) {
          <form class="card card-pad h-fit space-y-3.5" [formGroup]="form" (ngSubmit)="submit()">
            <h3 class="text-sm font-semibold text-ink">Ajouter un événement</h3>
            <div><label class="label" for="tl-title">Titre *</label><input id="tl-title" class="input" formControlName="title" placeholder="Ex. Scanner terminé au port" />@if (form.controls.title.invalid && form.controls.title.touched) { <p class="error">Le titre est obligatoire.</p> }</div>
            <div><label class="label" for="tl-desc">Description</label><textarea id="tl-desc" class="textarea" rows="3" formControlName="description"></textarea></div>
            <div class="grid grid-cols-2 gap-3">
              <div><label class="label" for="tl-kind">Type</label><select id="tl-kind" class="select" formControlName="kind">@for (k of manualKinds; track k) { <option [value]="k">{{ meta[k].label }}</option> }</select></div>
              <div><label class="label" for="tl-loc">Lieu</label><input id="tl-loc" class="input" formControlName="location" placeholder="Port d’Abidjan" /></div>
            </div>
            <label class="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3 hover:bg-surface-2">
              <input type="checkbox" class="mt-0.5 size-4 accent-[var(--brand)]" formControlName="clientVisible" />
              <span><span class="block text-[13px] font-semibold text-ink">Visible par le client</span><span class="block text-xs text-muted">Publié dans le suivi du portail client et notifié.</span></span>
            </label>
            <button type="submit" class="btn btn-primary w-full"><nx-icon name="plus" [size]="16" />Ajouter à la timeline</button>
          </form>
        }
      </div>
    </div>
  `,
})
export class TabTimeline {
  private readonly ops = inject(OperationsService);
  protected readonly identity = inject(IdentityService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;

  readonly shipment = input.required<Shipment>();

  protected readonly meta = KIND_META;
  protected readonly manualKinds = MANUAL_KINDS;
  protected readonly canWrite = computed(() => this.auth.can('operations:write'));
  protected readonly events = computed<TimelineEvent[]>(() => this.ops.timelineFor(this.shipment().id));

  protected readonly steps = computed(() => {
    const done = trackingStepsDone(this.shipment().status);
    const events = this.events();
    return TRACKING_STEPS.map((st, index) => ({
      ...st, index, done: index < done, current: index === done && this.shipment().status !== 'cancelled',
      at: events.find((e) => e.kind === st.key)?.at,
    }));
  });

  protected readonly form = this.fb.group({
    title: this.fb.control('', Validators.required),
    description: this.fb.control(''),
    kind: this.fb.control<TimelineKind>('note'),
    location: this.fb.control(''),
    clientVisible: this.fb.control(false),
  });

  protected submit(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    this.ops.addTimelineEvent(this.shipment().id, { title: v.title.trim(), description: v.description.trim() || undefined, kind: v.kind, location: v.location.trim() || undefined, clientVisible: v.clientVisible });
    this.toast.success('Événement ajouté', v.clientVisible ? 'Le client en est informé dans son suivi.' : 'Visible uniquement en interne.');
    this.form.reset({ title: '', description: '', kind: 'note', location: '', clientVisible: false });
  }
}
