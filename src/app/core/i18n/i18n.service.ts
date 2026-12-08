import { Injectable, Pipe, PipeTransform, inject, signal } from '@angular/core';

export type Lang = 'fr' | 'en';

const DICT: Record<string, { fr: string; en: string }> = {
  'nav.dashboard': { fr: 'Tableau de bord', en: 'Dashboard' },
  'nav.operations': { fr: 'Operations', en: 'Operations' },
  'nav.customers': { fr: 'Clients & devis', en: 'Customers & quotes' },
  'nav.finance': { fr: 'Finance', en: 'Finance' },
  'nav.intelligence': { fr: 'Intelligence', en: 'Intelligence' },
  'nav.compliance': { fr: 'Compliance', en: 'Compliance' },
  'nav.performance': { fr: 'Performance', en: 'Performance' },
  'nav.mobility': { fr: 'Mobility', en: 'Mobility' },
  'nav.admin': { fr: 'Administration', en: 'Administration' },
  'nav.workspace': { fr: 'Espace de travail', en: 'Workspace' },
  'nav.modules': { fr: 'Modules', en: 'Modules' },
  'nav.system': { fr: 'Système', en: 'System' },
  'nav.overview': { fr: 'Vue d’ensemble', en: 'Overview' },
  'nav.shipments': { fr: 'Dossiers de transit', en: 'Transit files' },
  'nav.imports': { fr: 'Importations', en: 'Imports' },
  'nav.exports': { fr: 'Exportations', en: 'Exports' },
  'nav.transport': { fr: 'Transport', en: 'Transport' },
  'nav.expeditions': { fr: 'Expéditions', en: 'Shipments tracking' },
  'nav.clients': { fr: 'Clients', en: 'Clients' },
  'nav.partners': { fr: 'Partenaires', en: 'Partners' },
  'nav.documents': { fr: 'Documents', en: 'Documents' },
  'nav.expenses': { fr: 'Dépenses', en: 'Expenses' },
  'nav.invoicing': { fr: 'Facturation', en: 'Invoicing' },
  'nav.incidents': { fr: 'Incidents', en: 'Incidents' },
  'search.placeholder': { fr: 'Rechercher un dossier, client, document…', en: 'Search a file, client, document…' },
  'header.help': { fr: 'Aide', en: 'Help' },
  'header.notifications': { fr: 'Notifications', en: 'Notifications' },
  'header.profile': { fr: 'Mon profil', en: 'My profile' },
  'header.logout': { fr: 'Se déconnecter', en: 'Sign out' },
  'header.dark': { fr: 'Thème sombre', en: 'Dark theme' },
  'header.light': { fr: 'Thème clair', en: 'Light theme' },
  'header.switchUser': { fr: 'Changer de profil démo', en: 'Switch demo profile' },
  'common.all': { fr: 'Tous', en: 'All' },
};

@Injectable({ providedIn: 'root' })
export class I18nService {
  readonly lang = signal<Lang>((localStorage.getItem('nexus.lang') as Lang) ?? 'fr');

  set(lang: Lang): void {
    this.lang.set(lang);
    localStorage.setItem('nexus.lang', lang);
    document.documentElement.lang = lang;
  }

  t(key: string): string { return DICT[key]?.[this.lang()] ?? key; }
}

@Pipe({ name: 't', pure: false })
export class TranslatePipe implements PipeTransform {
  private readonly i18n = inject(I18nService);
  transform(key: string): string { return this.i18n.t(key); }
}
