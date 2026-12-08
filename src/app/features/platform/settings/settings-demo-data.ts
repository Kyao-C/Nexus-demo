import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { PlatformService } from '../../../core/services/platform.service';
import { ConfirmService, ToastService } from '../../../core/services/ui.service';
import { NX_UI } from '../../../shared/ui';
import { downloadFile } from '../shared/file-download';
import { PlatformAnalyticsService } from '../shared/platform-analytics.service';

/** Données de démonstration : export JSON du jeu de données et réinitialisation complète. */
@Component({
  selector: 'nx-settings-demo-data',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card card-pad space-y-5">
      <div><h2 class="card-title">Données de démonstration</h2><p class="card-sub">Jeu de données fictif, stocké dans ce navigateur et isolé par entreprise.</p></div>
      <dl class="grid gap-3 sm:grid-cols-3">
        <div class="rounded-xl bg-surface-2 p-3.5"><dt class="text-xs text-muted">Entreprises</dt><dd class="mono text-lg font-semibold text-ink">{{ totals().tenants }}</dd></div>
        <div class="rounded-xl bg-surface-2 p-3.5"><dt class="text-xs text-muted">Dossiers</dt><dd class="mono text-lg font-semibold text-ink">{{ totals().shipments }}</dd></div>
        <div class="rounded-xl bg-surface-2 p-3.5"><dt class="text-xs text-muted">Utilisateurs</dt><dd class="mono text-lg font-semibold text-ink">{{ totals().users }}</dd></div>
      </dl>
      <div class="flex flex-wrap items-center gap-4 rounded-xl border border-line p-4">
        <nx-tone-icon icon="download" tone="info" [size]="40" />
        <div class="min-w-0 flex-1"><p class="font-semibold text-ink">Exporter le jeu de données</p><p class="text-xs text-muted">Fichier JSON complet : plateforme, entreprises, dossiers, factures, audit, etc.</p></div>
        <button type="button" class="btn btn-secondary" [disabled]="exporting()" (click)="exportJson()"><nx-icon name="file-text" [size]="16" />{{ exporting() ? 'Préparation…' : 'Exporter en JSON' }}</button>
      </div>
      <div class="flex flex-wrap items-center gap-4 rounded-xl border border-danger/30 bg-danger/5 p-4">
        <nx-tone-icon icon="rotate-ccw" tone="danger" [size]="40" />
        <div class="min-w-0 flex-1"><p class="font-semibold text-ink">Réinitialiser les données de démonstration</p>
          <p class="text-xs text-muted">Restaure les entreprises, dossiers et utilisateurs d’origine. Toutes vos modifications sont perdues et vous serez déconnecté.</p></div>
        <button type="button" class="btn btn-danger" [disabled]="resetting()" (click)="reset()"><nx-icon name="rotate-ccw" [size]="16" />Réinitialiser</button>
      </div>
    </section>
  `,
})
export class NxSettingsDemoData {
  private readonly platform = inject(PlatformService);
  private readonly analytics = inject(PlatformAnalyticsService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  protected readonly totals = this.platform.totals;
  protected readonly exporting = signal(false);
  protected readonly resetting = signal(false);

  protected async exportJson(): Promise<void> {
    this.exporting.set(true);
    try {
      const dataset = await this.analytics.exportDataset();
      downloadFile(`kyao-nexus-demo-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(dataset, null, 2), 'application/json');
      this.platform.logPlatformAction('a exporté le jeu de données de démonstration (JSON)');
      this.toast.success('Export JSON généré', 'Le jeu de données complet a été téléchargé.');
    } finally { this.exporting.set(false); }
  }

  protected async reset(): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Réinitialiser les données de démonstration ?',
      message: 'Toutes les modifications (entreprises créées, dossiers, factures, utilisateurs, paramètres) seront supprimées et le jeu de données d’origine restauré. Vous serez déconnecté.',
      confirmLabel: 'Réinitialiser et se déconnecter', tone: 'danger',
    });
    if (!ok) return;
    this.resetting.set(true);
    this.platform.resetDemo();
    await this.auth.signOut();
    this.toast.success('Données réinitialisées', 'Reconnectez-vous pour repartir du jeu de démonstration d’origine.');
    await this.router.navigateByUrl('/auth/login');
    this.resetting.set(false);
  }
}
