import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NX_UI } from '../../../shared/ui';
import { PortalService } from '../portal.service';
import { ClaimModal } from '../ui/claim-modal';

@Component({
  selector: 'nx-portal-claims',
  imports: [DatePipe, RouterLink, ClaimModal, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header title="Réclamations" subtitle="Signalez un problème et suivez son traitement par votre équipe.">
        <button type="button" class="btn btn-primary" (click)="openForm()"><nx-icon name="plus" [size]="16" />Nouvelle réclamation</button>
      </nx-page-header>

      @if (portal.loading()) {
        <nx-skeleton variant="cards" [count]="3" [height]="110" />
      } @else {
        <div class="space-y-4">
          @for (c of portal.claims(); track c.id) {
            <article class="card card-pad">
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="flex min-w-0 items-start gap-3">
                  <nx-tone-icon [icon]="c.status === 'resolved' ? 'circle-check' : 'triangle-alert'" [tone]="c.status === 'resolved' ? 'success' : c.status === 'rejected' ? 'neutral' : 'warning'" [size]="40" />
                  <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-2"><b class="mono text-[14px] text-ink">{{ c.reference }}</b><nx-status kind="claim" [value]="c.status" /><nx-status kind="priority" [value]="c.priority" /></div>
                    <h2 class="mt-0.5 text-[14px] font-semibold text-ink">{{ c.subject }}</h2>
                    <p class="text-xs text-muted">Ouverte le {{ c.createdAt | date: 'dd MMM y' }}
                      @if (c.shipmentId) { · Dossier <a [routerLink]="['/portal/shipments', c.shipmentId]" class="mono font-semibold text-brand hover:underline">{{ portal.shipmentRef(c.shipmentId) }}</a> }
                    </p>
                  </div>
                </div>
              </div>
              <p class="mt-3 text-[13px] text-muted">{{ c.description }}</p>
              <div class="mt-4 rounded-xl bg-surface-2 p-3.5 text-[13px]">
                @if (c.response) {
                  <p class="mb-1 text-xs font-semibold text-ink"><nx-icon name="message-circle" [size]="13" class="mr-1 text-brand" />Réponse de votre transitaire @if (c.resolvedAt) { <span class="font-normal text-muted">· {{ c.resolvedAt | date: 'dd MMM y' }}</span> }</p>
                  <p class="text-muted">{{ c.response }}</p>
                } @else { <p class="text-muted"><nx-icon name="clock" [size]="13" class="mr-1" />Votre demande est en cours de traitement. Vous serez notifié dès qu'une réponse sera apportée.</p> }
              </div>
            </article>
          } @empty {
            <div class="card"><nx-empty icon="headset" title="Aucune réclamation" text="Tout se passe bien ! En cas de souci, signalez-le ici."><button type="button" class="btn btn-primary btn-sm" (click)="openForm()">Créer une réclamation</button></nx-empty></div>
          }
        </div>
      }
    </div>
    <nx-claim-modal [(open)]="formOpen" [shipmentId]="presetShipment()" />
  `,
})
export class PortalClaims {
  protected readonly portal = inject(PortalService);
  private readonly params = inject(ActivatedRoute).snapshot.queryParamMap;

  protected readonly formOpen = signal(this.params.has('new'));
  protected readonly presetShipment = signal<string | null>(this.params.get('shipmentId'));

  protected openForm(): void {
    this.presetShipment.set(null);
    this.formOpen.set(true);
  }
}
