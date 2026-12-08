import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { TenantContextService } from './core/services/tenant-context.service';
import { ThemeService } from './core/services/ui.service';
import { NX_HOSTS } from './shared/ui';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ...NX_HOSTS],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<router-outlet /><nx-toast-host /><nx-confirm-host />`,
})
export class App {
  // Instanciés au démarrage : application du thème et de la marque du tenant.
  protected readonly theme = inject(ThemeService);
  protected readonly tenantContext = inject(TenantContextService);
}
