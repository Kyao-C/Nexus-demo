# PROMPT — KYAО NEXUS
## Conception et développement d'une plateforme SaaS B2B multi-tenant de gestion du transit et de la logistique

Tu es un Senior Product Designer, Senior UX/UI Designer et Senior Angular Engineer spécialisé dans la conception de plateformes SaaS B2B complexes, les ERP métiers, les applications de gestion d'entreprise et les interfaces modernes.

Ta mission consiste à concevoir et développer un POC professionnel, moderne, premium et entièrement interactif nommé **Kyao Nexus**, édité par Kyao Consulting.

L'application est destinée aux entreprises de transit, de commission en douane, de transport, de fret, d'import-export et de logistique opérant principalement en Afrique francophone.

Le POC doit permettre de démontrer à des dirigeants d'entreprise, directeurs des opérations, responsables financiers et décideurs métiers la valeur d'une plateforme numérique intégrée.

Il ne s'agit pas de créer une simple maquette graphique ou un dashboard statique.

Il faut construire une véritable expérience applicative avec navigation, interactions, formulaires, tableaux, filtres, détails, données fictives cohérentes, graphiques et scénarios métier fonctionnels.

---

# 1. IDENTITÉ DU PRODUIT

Nom : Kyao Nexus

Éditeur : Kyao Consulting

Baseline : The Intelligent Logistics Platform

Signature : Connect. Manage. Optimize. Grow.

Positionnement :
Une plateforme SaaS multi-tenant permettant aux entreprises de gérer, piloter, automatiser et optimiser leurs activités de transit et de logistique.

L'identité visuelle doit être professionnelle, élégante, sobre et premium.

Ne jamais utiliser le nom GTA dans l'application.

Utiliser exclusivement l'identité Kyao Nexus.

Prévoir un mécanisme de personnalisation de la marque par entreprise cliente :
- Nom de l'entreprise.
- Logo.
- Couleurs.
- Coordonnées.
- Informations administratives.

---

# 2. STACK TECHNIQUE IMPOSÉE

Frontend :
- Angular 22.
- TypeScript strict.
- Angular Standalone Components.
- Angular Signals.
- Angular Router.
- Lazy Loading.
- Reactive Forms.
- Tailwind CSS.
- SCSS pour les styles spécifiques.
- Architecture modulaire et maintenable.

Utiliser les composants Angular modernes et les bonnes pratiques du framework.

Préférer :
- Signals pour l'état local et les états partagés appropriés.
- Computed pour les données dérivées.
- Services injectables pour les accès aux données.
- Interfaces et types TypeScript explicites.
- Formulaires réactifs.
- Guards et interceptors lorsque pertinents.
- Composants réutilisables.
- Lazy loading des modules fonctionnels.

Ne pas développer toute l'application dans un seul composant.

Ne pas utiliser de données métier directement dans les composants.

Organiser les données de démonstration dans des services et repositories mockés.

L'architecture doit permettre de remplacer ultérieurement les repositories mockés par des appels API REST sans réécrire les composants.

---

# 3. DIRECTION ARTISTIQUE ET DESIGN SYSTEM

Créer un design system cohérent pour toute l'application.

Direction artistique :
- Enterprise SaaS.
- Premium.
- Minimaliste.
- Moderne.
- Professionnel.
- Orienté productivité.
- Haute lisibilité.
- Navigation intuitive.

Palette recommandée :
- Navy : #122B45.
- Primary Blue : #2563EB.
- Cyan : #0891B2.
- Background : #F5F7FA.
- Surface : #FFFFFF.
- Text Primary : #172B4D.
- Text Secondary : #64748B.
- Success : #16A34A.
- Warning : #D97706.
- Danger : #DC2626.

Prévoir également un thème sombre optionnel.

Utiliser :
- Des cartes élégantes.
- Des bordures discrètes.
- Des ombres très légères.
- Des espaces réguliers.
- Des tableaux modernes.
- Des badges de statut.
- Des graphiques professionnels.
- Des icônes cohérentes.
- Des animations discrètes.
- Des transitions fluides.

Éviter absolument :
- Les interfaces surchargées.
- Les dégradés excessifs.
- Les couleurs trop agressives.
- Les gros boutons inutiles.
- Les cartes répétitives sans hiérarchie.
- Les effets décoratifs qui nuisent à la productivité.

Le résultat doit évoquer un produit SaaS professionnel comparable aux meilleurs ERP et plateformes B2B modernes.

---

# 4. ARCHITECTURE MULTI-TENANT

L'application doit simuler une véritable plateforme multi-tenant.

Trois niveaux d'utilisation doivent exister.

## A. Platform Administration

Espace réservé à Kyao Consulting.

Fonctionnalités :
- Dashboard global.
- Liste des entreprises clientes.
- Création d'une entreprise.
- Modification d'une entreprise.
- Activation et suspension d'un tenant.
- Gestion des modules souscrits.
- Gestion des plans d'abonnement.
- Suivi du nombre d'utilisateurs.
- Statistiques globales.
- Historique des activités.
- Paramètres de la plateforme.

## B. Tenant Administration

Chaque entreprise dispose de son propre espace indépendant.

Fonctionnalités :
- Dashboard de l'entreprise.
- Gestion des utilisateurs.
- Gestion des rôles et permissions.
- Gestion des agences et sites.
- Paramétrage de l'entreprise.
- Gestion des modules activés.
- Personnalisation du logo et de l'identité visuelle.
- Paramétrage des notifications.
- Historique des actions.

## C. Business Users

Les collaborateurs utilisent uniquement les modules et fonctionnalités autorisés.

Profils à simuler :
- Super Administrateur Kyao.
- Administrateur entreprise.
- Directeur Général.
- Directeur des opérations.
- Responsable transit.
- Agent de transit.
- Responsable financier.
- Responsable commercial.
- Responsable conformité.
- Agent terrain.
- Client externe.

Créer des utilisateurs de démonstration pour chaque rôle.

Simuler les droits d'accès et les restrictions de navigation selon le rôle.

IMPORTANT :
Le POC est une simulation frontend. Ne pas prétendre que les protections côté Angular assurent une isolation ou une sécurité réelle. Préparer les contrats et interfaces nécessaires à une future sécurité backend avec Keycloak et Spring Security.

---

# 5. STRUCTURE GÉNÉRALE DE L'INTERFACE

Créer un layout professionnel avec :

## Sidebar gauche

Navigation verticale avec :
- Logo Kyao Nexus.
- Sélecteur d'entreprise.
- Navigation par modules.
- Icônes.
- Menus déroulants.
- Indication du module actif.
- Possibilité de réduire la sidebar.

## Header supérieur

Contenu :
- Breadcrumb.
- Recherche globale.
- Notifications.
- Aide.
- Sélecteur de langue.
- Avatar utilisateur.
- Menu profil.
- Sélecteur d'entreprise si le contexte le permet.

## Zone principale

- Titre de page.
- Description.
- Actions principales.
- Filtres contextuels.
- Contenu métier.
- Pagination.
- États de chargement et états vides.

Prévoir une navigation responsive pour les tablettes et mobiles.

---

# 6. MODULE 1 — NEXUS OPERATIONS

Créer un véritable espace de gestion des opérations de transit et de logistique.

Navigation secondaire :

- Vue d'ensemble.
- Dossiers de transit.
- Importations.
- Exportations.
- Transport.
- Expéditions.
- Clients.
- Partenaires.
- Documents.
- Dépenses.
- Facturation.
- Incidents.

## Dashboard Operations

Afficher :
- Nombre de dossiers actifs.
- Dossiers en attente.
- Dossiers en retard.
- Dossiers clôturés.
- Expéditions en cours.
- Dépenses du mois.
- Chiffre d'affaires opérationnel.
- Répartition des opérations.

Créer des graphiques :
- Évolution des dossiers.
- Répartition import/export.
- Répartition par statut.
- Performance par agence.
- Évolution mensuelle du volume d'activité.

## Gestion des dossiers

Créer une liste professionnelle avec :
- Référence dossier.
- Client.
- Type d'opération.
- Origine.
- Destination.
- Marchandise.
- Responsable.
- Date d'ouverture.
- Échéance.
- Statut.

Fonctionnalités :
- Recherche multicritère.
- Filtres.
- Tri.
- Pagination.
- Création.
- Modification.
- Consultation détaillée.
- Archivage.
- Export fictif.

## Création d'un dossier

Formulaire structuré en étapes :

1. Informations générales.
2. Client et interlocuteurs.
3. Informations transport.
4. Informations marchandise.
5. Documents.
6. Affectation.
7. Récapitulatif.

## Détail d'un dossier

Créer une page complète avec :
- En-tête du dossier.
- Informations générales.
- Timeline opérationnelle.
- Informations client.
- Informations transport.
- Documents associés.
- Dépenses.
- Facturation.
- Commentaires.
- Historique des actions.

Prévoir des actions interactives pour faire évoluer les statuts et ajouter des événements à la timeline.

---

# 7. MODULE 2 — NEXUS CUSTOMER

Créer un portail client distinct de l'espace interne.

Le portail doit permettre à un client externe de :
- Consulter ses dossiers.
- Suivre ses expéditions.
- Visualiser les étapes opérationnelles.
- Consulter les documents.
- Télécharger les factures.
- Demander un devis.
- Créer une réclamation.
- Consulter ses notifications.
- Contacter son gestionnaire.

Créer une page de suivi visuellement attractive avec une timeline :
- Dossier créé.
- Marchandise expédiée.
- Arrivée à destination.
- Formalités douanières.
- Déchargement.
- Livraison.

Prévoir des données de démonstration réalistes.

Le portail client doit avoir une identité visuelle cohérente avec Kyao Nexus tout en étant plus simple que l'espace interne.

Prévoir un scénario de connexion client distinct.

---

# 8. MODULE 3 — NEXUS INTELLIGENCE

Créer un espace dédié à l'intelligence artificielle.

L'objectif est de démontrer comment les agents IA peuvent aider les entreprises de transit.

Créer les fonctionnalités suivantes :

## AI Assistant

Interface conversationnelle professionnelle.

L'utilisateur doit pouvoir poser des questions telles que :
- Quels dossiers sont en retard ?
- Quels dossiers nécessitent une action aujourd'hui ?
- Quel est le montant total des dépenses de ce mois ?
- Résume-moi le dossier TR-2026-001.
- Quels clients ont des factures impayées ?

Simuler des réponses pertinentes à partir des données fictives.

Ne pas utiliser un simple chatbot générique.

Les réponses doivent être contextuelles, structurées et visuellement présentées.

## Document Intelligence

Créer une interface de dépôt de documents.

Types :
- Facture commerciale.
- Connaissement maritime.
- Liste de colisage.
- Déclaration.
- Bon de livraison.

Simuler :
- Reconnaissance du document.
- Extraction des champs.
- Identification des informations manquantes.
- Détection des incohérences.
- Proposition de création ou mise à jour d'un dossier.

Afficher les résultats dans un panneau structuré avec possibilité de validation humaine.

## AI Agents

Créer un catalogue d'agents :
- Transit Assistant.
- Document AI.
- Customer Assistant.
- Finance Assistant.
- Commercial Assistant.
- Management Assistant.

Afficher leur statut, leur description, leurs capacités et leurs dernières exécutions fictives.

## AI Insights

Afficher :
- Risques de retard.
- Anomalies documentaires.
- Dépenses inhabituelles.
- Opportunités d'optimisation.
- Alertes intelligentes.

IMPORTANT :
Les fonctionnalités IA du POC doivent être simulées de façon crédible. Ne pas prétendre qu'un véritable modèle IA ou service OCR est connecté si ce n'est pas le cas.

---

# 9. MODULE 4 — NEXUS COMPLIANCE

Créer un module de gestion de la conformité et du contrôle interne.

Fonctionnalités :

- Gestion des procédures.
- Gestion documentaire.
- Gestion des validations.
- Gestion des incidents.
- Gestion des non-conformités.
- Journal d'audit.
- Gestion des habilitations.
- Suivi des contrôles.
- Plans d'action.

## Dashboard Compliance

Indicateurs :
- Procédures actives.
- Documents expirant prochainement.
- Validations en attente.
- Incidents ouverts.
- Non-conformités.
- Actions correctives en cours.

## Workflows de validation

Créer des scénarios de validation :
- Validation d'une dépense.
- Validation d'un dossier sensible.
- Validation d'un document.
- Approbation d'une opération.

Prévoir plusieurs niveaux de validation.

## Audit Trail

Afficher un historique détaillé :
- Utilisateur.
- Action.
- Ressource.
- Date.
- Résultat.
- Contexte.

Les événements d'audit doivent être générés par les interactions simulées dans le POC.

---

# 10. MODULE 5 — NEXUS PERFORMANCE

Créer un espace de pilotage stratégique destiné aux dirigeants.

Indicateurs :
- Chiffre d'affaires.
- Marge brute.
- Nombre de dossiers.
- Coût moyen par dossier.
- Délai moyen de traitement.
- Productivité des agents.
- Créances clients.
- Performance des agences.

Prévoir :
- Graphiques temporels.
- Comparaisons entre agences.
- Comparaisons entre périodes.
- Filtres.
- Export fictif.
- Vue synthétique pour la direction.

Les indicateurs doivent être cohérents avec les données des autres modules.

---

# 11. MODULE 6 — NEXUS MOBILITY

Préparer une interface mobile responsive de démonstration.

Fonctionnalités :
- Liste des dossiers affectés.
- Consultation des opérations.
- Mise à jour du statut.
- Ajout de photos.
- Signalement d'incidents.
- Preuve de livraison.
- Historique des interventions.

Il s'agit d'une simulation web responsive, pas du développement de l'application mobile native.

---

# 12. DONNÉES DE DÉMONSTRATION

Créer au minimum trois entreprises fictives.

1. Ivoire Transit Logistics.
2. Atlantic Cargo CI.
3. Sahel Freight Services.

Chaque entreprise doit posséder des données métier distinctes.

Créer des données fictives réalistes :
- 30 à 50 dossiers par entreprise.
- Clients.
- Partenaires.
- Documents.
- Dépenses.
- Factures.
- Utilisateurs.
- Incidents.
- Événements de timeline.

Les données doivent être cohérentes entre les modules.

Exemple :
Lorsqu'un dossier est clôturé dans Operations, son statut doit être mis à jour dans le suivi client.

Les données ne doivent jamais être partagées entre les tenants dans l'expérience simulée.

Prévoir un mécanisme de réinitialisation des données de démonstration.

---

# 13. EXPÉRIENCE UTILISATEUR ET FLUIDITÉ

La fluidité est une exigence majeure.

Prévoir :
- Transitions rapides.
- Skeleton loaders.
- Feedback immédiat après les actions.
- Toast notifications.
- Modales élégantes.
- Drawers pour les détails.
- Formulaires avec validation.
- Empty states explicites.
- Confirmation avant les actions sensibles.
- Recherche instantanée.
- Filtres dynamiques.
- Pagination.
- Navigation sans rechargement complet.

Chaque bouton visible doit avoir un comportement cohérent.

Ne jamais afficher un bouton décoratif sans action.

Éviter les temps de chargement artificiels excessifs.

Optimiser les composants et le chargement des routes.

---

# 14. ROUTING ET ORGANISATION

Prévoir une architecture de routes claire.

Exemples :

/platform/dashboard
/platform/tenants
/platform/tenants/:tenantId

/app/dashboard
/app/operations
/app/operations/shipments
/app/operations/shipments/:id
/app/customers
/app/finance
/app/intelligence
/app/compliance
/app/performance
/app/mobility

/portal/dashboard
/portal/shipments
/portal/shipments/:id
/portal/documents
/portal/invoices

/auth/login
/auth/select-tenant

Séparer clairement les espaces plateforme, entreprise et portail client.

---

# 15. EXIGENCES DE QUALITÉ

Le POC doit respecter les exigences suivantes :

1. Architecture Angular propre et modulaire.
2. TypeScript strict.
3. Composants réutilisables.
4. Aucun composant monolithique.
5. Données centralisées dans des services.
6. Navigation fonctionnelle.
7. Responsive design.
8. Gestion des états.
9. Formulaires fonctionnels.
10. Données de démonstration cohérentes.
11. Isolation simulée entre tenants.
12. Design system homogène.
13. Aucun lien ou bouton sans action.
14. Aucune erreur TypeScript ou Angular.
15. Code maintenable et documenté.

---

# 16. MÉTHODOLOGIE DE DÉVELOPPEMENT

Ne pas essayer de construire toute l'application en une seule étape.

Procéder progressivement :

Étape 1 : analyser le projet existant et définir l'architecture frontend.

Étape 2 : mettre en place le design system et le layout principal.

Étape 3 : construire l'espace Platform Administration.

Étape 4 : construire la gestion des tenants et la simulation de sélection d'entreprise.

Étape 5 : développer Nexus Operations.

Étape 6 : développer Nexus Customer.

Étape 7 : développer Nexus Intelligence.

Étape 8 : développer Nexus Compliance.

Étape 9 : développer Nexus Performance.

Étape 10 : développer Nexus Mobility.

Étape 11 : connecter les interactions et les données simulées entre les modules.

Étape 12 : tester les parcours complets et corriger les défauts UX.

À chaque étape :
- Vérifier la compilation.
- Tester les interactions.
- Vérifier le responsive.
- Vérifier les droits simulés.
- Vérifier la cohérence des données.

Avant de commencer le développement, présente l'architecture proposée, l'arborescence des dossiers, les routes et les composants partagés.

Ne pas modifier ou remplacer des éléments existants du projet sans les avoir préalablement analysés.

---

# OBJECTIF FINAL

Livrer un POC SaaS B2B multi-tenant de qualité professionnelle, suffisamment abouti pour une démonstration commerciale auprès de plusieurs entreprises de transit et de logistique.

L'application doit donner l'impression d'un véritable produit commercialisable, et non d'un projet étudiant ou d'une simple maquette.

La priorité est donnée à :
- La qualité visuelle.
- La cohérence métier.
- La fluidité de navigation.
- La richesse des interactions.
- La cohérence multi-tenant.
- La crédibilité des scénarios de démonstration.

Le résultat doit refléter le positionnement premium de Kyao Consulting.