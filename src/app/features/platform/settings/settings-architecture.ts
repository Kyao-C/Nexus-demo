import { ChangeDetectionStrategy, Component } from '@angular/core';
import { NX_UI } from '../../../shared/ui';

const CLAIMS_SAMPLE = `{
  "sub": "usr-itl-ops_director",
  "iss": "https://sso.kyao-nexus.example/realms/nexus",
  "tenant_id": "itl",
  "realm_access": { "roles": ["ops_director"] },
  "scope": "openid profile nexus:operations nexus:compliance",
  "exp": 1790000000
}`;

const CONTRACTS = [
  { icon: 'key', title: 'Identité : Keycloak', text: 'Le contrat AuthProvider isole la connexion. Une implémentation OpenID Connect (code + PKCE) remplacera le fournisseur simulé sans toucher aux écrans.' },
  { icon: 'shield-check', title: 'Autorisation : Spring Security', text: 'Les permissions (ex. shipment:write) deviennent des autorités vérifiées par l’API ; les guards Angular ne servent qu’à l’ergonomie.' },
  { icon: 'database', title: 'Isolation : claim tenant_id', text: 'Chaque requête REST porte le tenant du jeton ; le serveur filtre les données (schéma ou colonne) — jamais le navigateur.' },
  { icon: 'plug', title: 'Données : repositories REST', text: 'Les repositories mockés partagent le même contrat que les futurs clients HTTP : l’injection se change dans app.config.ts.' },
];

/** Encart d'architecture : contrats prêts pour la sécurité backend (aucune sécurité réelle dans ce POC). */
@Component({
  selector: 'nx-settings-architecture',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card card-pad space-y-5">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div><h2 class="card-title">Architecture & sécurité cible</h2><p class="card-sub">Contrats prêts pour Keycloak et Spring Security.</p></div>
        <nx-badge tone="info">Frontend de démonstration</nx-badge>
      </div>
      <div class="flex items-start gap-3 rounded-xl bg-surface-2 p-3.5 text-[13px] text-muted">
        <nx-icon name="triangle-alert" [size]="17" class="mt-0.5 shrink-0 text-warning" />
        <p>Les protections Angular (guards, masquage des menus, sélecteur d’entreprise) <b class="text-ink">ne constituent pas une sécurité</b> : elles simulent l’expérience. L’isolation des tenants et le contrôle d’accès devront être appliqués par le backend.</p>
      </div>
      <ul class="grid gap-3 md:grid-cols-2">
        @for (c of contracts; track c.title) {
          <li class="flex items-start gap-3 rounded-xl border border-line p-4"><nx-tone-icon [icon]="c.icon" tone="info" [size]="38" />
            <div><p class="text-[14px] font-semibold text-ink">{{ c.title }}</p><p class="mt-0.5 text-xs text-muted">{{ c.text }}</p></div></li>
        }
      </ul>
      <div>
        <p class="mb-2 text-[13px] font-semibold text-ink">Exemple de jeton d’accès attendu (claims)</p>
        <pre class="mono overflow-x-auto rounded-xl bg-navy p-4 text-[12px] leading-relaxed text-white/90">{{ sample }}</pre>
      </div>
    </section>
  `,
})
export class NxSettingsArchitecture {
  protected readonly contracts = CONTRACTS;
  protected readonly sample = CLAIMS_SAMPLE;
}
