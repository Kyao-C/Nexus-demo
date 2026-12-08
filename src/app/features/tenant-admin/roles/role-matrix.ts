import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { PERMISSION_LABEL, ROLES } from '../../../core/data/seed-catalog';
import { Permission, RoleKey } from '../../../core/models/auth.model';
import { AuditService } from '../../../core/services/audit-notification-identity.service';
import { ToastService } from '../../../core/services/ui.service';
import { NX_UI } from '../../../shared/ui';
import { RoleMatrixService } from './role-matrix.service';

const HIDDEN: Permission[] = ['platform:manage', 'portal:access'];

/** Matrice rôles × permissions, éditable en mémoire (simulation). */
@Component({
  selector: 'nx-role-matrix',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="card overflow-hidden">
      <div class="overflow-x-auto">
        <table class="table-x min-w-[900px]">
          <thead>
            <tr>
              <th class="sticky left-0 z-10 min-w-56 bg-surface">Permission</th>
              @for (r of roles; track r.key) {
                <th class="min-w-[92px] text-center" [class.bg-brand-soft]="highlight() === r.key"><span class="block whitespace-normal normal-case leading-tight">{{ r.label }}</span></th>
              }
            </tr>
          </thead>
          <tbody>
            @for (p of permissions; track p) {
              <tr>
                <td class="sticky left-0 z-10 bg-surface"><span class="block text-[13px] font-medium text-ink">{{ label[p] }}</span><span class="mono text-[11px] text-faint">{{ p }}</span></td>
                @for (r of roles; track r.key) {
                  <td class="text-center" [class.bg-brand-soft]="highlight() === r.key">
                    <button type="button" class="inline-grid size-7 place-items-center rounded-md border transition-colors disabled:cursor-not-allowed disabled:opacity-60"
                      [class]="cellClass(r.key, p)" [disabled]="locked(r.key, p)" [attr.aria-pressed]="matrix.has(r.key, p)"
                      [attr.aria-label]="r.label + ' — ' + label[p]" [title]="locked(r.key, p) ? 'Verrouillé : évite de perdre l’accès à l’administration' : 'Cliquer pour modifier (simulation)'" (click)="toggle(r.label, r.key, p)">
                      @if (matrix.has(r.key, p)) { <nx-icon name="check" [size]="15" [stroke]="2.6" /> }
                    </button>
                  </td>
                }
              </tr>
            }
          </tbody>
          <tfoot>
            <tr class="bg-surface-2">
              <td class="sticky left-0 bg-surface-2 text-[12px] font-semibold text-muted">Permissions accordées</td>
              @for (r of roles; track r.key) { <td class="mono text-center text-[12px] font-semibold text-ink">{{ matrix.count(r.key) }}</td> }
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  `,
})
export class NxRoleMatrix {
  readonly highlight = input<RoleKey | null>(null);

  protected readonly matrix = inject(RoleMatrixService);
  private readonly toast = inject(ToastService);
  private readonly audit = inject(AuditService);

  protected readonly roles = ROLES.filter((r) => r.scope === 'tenant');
  protected readonly label = PERMISSION_LABEL;
  protected readonly permissions = (Object.keys(PERMISSION_LABEL) as Permission[]).filter((p) => !HIDDEN.includes(p));

  protected locked(role: RoleKey, p: Permission): boolean { return role === 'tenant_admin' && p === 'tenant:admin'; }

  protected cellClass(role: RoleKey, p: Permission): string {
    const on = this.matrix.has(role, p);
    const modified = this.matrix.isModified(role, p);
    if (modified) return on ? 'border-warning bg-warning/15 text-warning' : 'border-warning border-dashed bg-warning/5';
    return on ? 'border-brand/40 bg-brand-soft text-brand' : 'border-line bg-surface hover:bg-surface-2';
  }

  protected toggle(roleLabel: string, role: RoleKey, p: Permission): void {
    const granted = this.matrix.toggle(role, p);
    this.audit.log({ action: granted ? 'Permission accordée (simulation)' : 'Permission retirée (simulation)', resourceType: 'role', resourceId: role, resourceLabel: roleLabel, context: `${PERMISSION_LABEL[p]} (${p}) — modification en mémoire, sans effet réel` });
    this.toast.info('Simulation : droits modifiés en mémoire', `${roleLabel} — ${PERMISSION_LABEL[p]} ${granted ? 'accordé' : 'retiré'}. Aucun effet sur les accès réels.`);
  }
}
