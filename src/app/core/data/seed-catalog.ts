import { Agency, Plan, PlanKey } from '../models/tenant.model';
import { ModuleKey, Permission, RoleDefinition, RoleKey } from '../models/auth.model';
import { OperationType, Place, TransportMode } from '../models/operations.model';

/* ------------------------------------------------------------------ Rôles */

const ALL_TENANT_PERMS: Permission[] = [
  'tenant:admin', 'operations:read', 'operations:write', 'operations:close', 'finance:read', 'finance:write',
  'customers:read', 'customers:write', 'intelligence:use', 'compliance:read', 'compliance:validate', 'audit:read',
  'performance:read', 'mobility:use',
];

export const ROLES: RoleDefinition[] = [
  { key: 'platform_admin', label: 'Super Administrateur Kyao', scope: 'platform', level: 5, homeRoute: '/platform/dashboard',
    description: 'Pilote la plateforme, les entreprises clientes, les plans et les modules.',
    permissions: ['platform:manage', 'audit:read', ...ALL_TENANT_PERMS] },
  { key: 'tenant_admin', label: 'Administrateur entreprise', scope: 'tenant', level: 4, homeRoute: '/app/dashboard',
    description: "Administre l'entreprise : utilisateurs, rôles, agences, marque et modules.",
    permissions: [...ALL_TENANT_PERMS] },
  { key: 'general_manager', label: 'Directeur Général', scope: 'tenant', level: 4, homeRoute: '/app/dashboard',
    description: "Vision stratégique, validation des opérations et dépenses de niveau direction.",
    permissions: ['operations:read', 'finance:read', 'customers:read', 'intelligence:use', 'compliance:read', 'compliance:validate', 'audit:read', 'performance:read'] },
  { key: 'operations_director', label: 'Directeur des opérations', scope: 'tenant', level: 3, homeRoute: '/app/dashboard',
    description: "Supervise l'ensemble des dossiers, des agences et des validations opérationnelles.",
    permissions: ['operations:read', 'operations:write', 'operations:close', 'finance:read', 'customers:read', 'intelligence:use', 'compliance:read', 'compliance:validate', 'performance:read', 'mobility:use'] },
  { key: 'transit_manager', label: 'Responsable transit', scope: 'tenant', level: 2, homeRoute: '/app/operations/shipments',
    description: 'Pilote les dossiers de transit et valide les premières dépenses.',
    permissions: ['operations:read', 'operations:write', 'operations:close', 'customers:read', 'intelligence:use', 'compliance:read', 'compliance:validate', 'performance:read', 'mobility:use'] },
  { key: 'transit_agent', label: 'Agent de transit', scope: 'tenant', level: 1, homeRoute: '/app/operations/shipments',
    description: 'Traite les dossiers qui lui sont affectés : documents, douane, suivi.',
    permissions: ['operations:read', 'operations:write', 'customers:read', 'intelligence:use', 'mobility:use'] },
  { key: 'finance_manager', label: 'Responsable financier', scope: 'tenant', level: 2, homeRoute: '/app/finance',
    description: 'Dépenses, facturation, créances clients et validations financières.',
    permissions: ['operations:read', 'finance:read', 'finance:write', 'customers:read', 'intelligence:use', 'compliance:read', 'compliance:validate', 'performance:read'] },
  { key: 'sales_manager', label: 'Responsable commercial', scope: 'tenant', level: 2, homeRoute: '/app/customers',
    description: 'Portefeuille clients, devis, réclamations et développement commercial.',
    permissions: ['operations:read', 'finance:read', 'customers:read', 'customers:write', 'intelligence:use', 'performance:read'] },
  { key: 'compliance_officer', label: 'Responsable conformité', scope: 'tenant', level: 2, homeRoute: '/app/compliance',
    description: "Procédures, contrôles, non-conformités, validations et journal d'audit.",
    permissions: ['operations:read', 'finance:read', 'intelligence:use', 'compliance:read', 'compliance:validate', 'audit:read'] },
  { key: 'field_agent', label: 'Agent terrain', scope: 'tenant', level: 0, homeRoute: '/app/mobility',
    description: 'Interventions terrain : statuts, photos, incidents et preuve de livraison.',
    permissions: ['operations:read', 'mobility:use'] },
  { key: 'external_client', label: 'Client externe', scope: 'portal', level: 0, homeRoute: '/portal/dashboard',
    description: 'Accès au portail Nexus Customer : suivi, documents, factures, devis.',
    permissions: ['portal:access'] },
];

export const ROLE_BY_KEY: Record<RoleKey, RoleDefinition> = Object.fromEntries(ROLES.map((r) => [r.key, r])) as Record<RoleKey, RoleDefinition>;

export const PERMISSION_LABEL: Record<Permission, string> = {
  'platform:manage': 'Administrer la plateforme',
  'tenant:admin': "Administrer l'entreprise",
  'operations:read': 'Consulter les opérations',
  'operations:write': 'Créer / modifier les dossiers',
  'operations:close': 'Clôturer les dossiers',
  'finance:read': 'Consulter la finance',
  'finance:write': 'Gérer dépenses & factures',
  'customers:read': 'Consulter les clients',
  'customers:write': 'Gérer devis & réclamations',
  'intelligence:use': 'Utiliser Nexus Intelligence',
  'compliance:read': 'Consulter la conformité',
  'compliance:validate': 'Valider (workflows)',
  'audit:read': "Consulter le journal d'audit",
  'performance:read': 'Consulter la performance',
  'mobility:use': 'Utiliser Nexus Mobility',
  'portal:access': 'Accéder au portail client',
};

/** Permission minimale requise pour chaque module Nexus. */
export const MODULE_PERMISSION: Record<ModuleKey, Permission> = {
  operations: 'operations:read',
  customer: 'customers:read',
  intelligence: 'intelligence:use',
  compliance: 'compliance:read',
  performance: 'performance:read',
  mobility: 'mobility:use',
};

export const MODULE_LABEL: Record<ModuleKey, string> = {
  operations: 'Nexus Operations',
  customer: 'Nexus Customer',
  intelligence: 'Nexus Intelligence',
  compliance: 'Nexus Compliance',
  performance: 'Nexus Performance',
  mobility: 'Nexus Mobility',
};

/* ------------------------------------------------------------------ Plans */

export const PLANS: Plan[] = [
  { key: 'starter', name: 'Starter', priceMonthlyXof: 150000, usersLimit: 20, shipmentsLimit: 300,
    modules: ['operations', 'customer', 'mobility'],
    features: ['Jusqu’à 20 utilisateurs', '300 dossiers / an', 'Portail client', 'Support par email'] },
  { key: 'business', name: 'Business', priceMonthlyXof: 450000, usersLimit: 40, shipmentsLimit: 1500, highlighted: true,
    modules: ['operations', 'customer', 'compliance', 'performance', 'mobility'],
    features: ['Jusqu’à 40 utilisateurs', '1 500 dossiers / an', 'Conformité & audit', 'Pilotage de la performance', 'Support prioritaire'] },
  { key: 'enterprise', name: 'Enterprise', priceMonthlyXof: 950000, usersLimit: 80, shipmentsLimit: null,
    modules: ['operations', 'customer', 'intelligence', 'compliance', 'performance', 'mobility'],
    features: ['Jusqu’à 80 utilisateurs', 'Dossiers illimités', 'Nexus Intelligence (agents IA)', 'Marque personnalisée', 'Gestionnaire de compte dédié'] },
];

export const PLAN_BY_KEY: Record<PlanKey, Plan> = Object.fromEntries(PLANS.map((p) => [p.key, p])) as Record<PlanKey, Plan>;

/* ----------------------------------------------------------------- Lieux */

const P = (city: string, country: string, code: string, lat: number, lng: number): Place => ({ city, country, code, lat, lng });

export const PLACES: Record<string, Place> = {
  abidjan: P('Abidjan', "Côte d'Ivoire", 'ABJ', 5.2895, -4.0083),
  sanpedro: P('San-Pédro', "Côte d'Ivoire", 'SPY', 4.7485, -6.6363),
  bouake: P('Bouaké', "Côte d'Ivoire", 'BYK', 7.6906, -5.0303),
  yamoussoukro: P('Yamoussoukro', "Côte d'Ivoire", 'ASK', 6.8276, -5.2893),
  korhogo: P('Korhogo', "Côte d'Ivoire", 'HGO', 9.4580, -5.6297),
  ouagadougou: P('Ouagadougou', 'Burkina Faso', 'OUA', 12.3714, -1.5197),
  bobo: P('Bobo-Dioulasso', 'Burkina Faso', 'BOY', 11.1771, -4.2979),
  bamako: P('Bamako', 'Mali', 'BKO', 12.6392, -8.0029),
  niamey: P('Niamey', 'Niger', 'NIM', 13.5116, 2.1254),
  dakar: P('Dakar', 'Sénégal', 'DKR', 14.6928, -17.4467),
  tema: P('Tema', 'Ghana', 'TEM', 5.6698, -0.0166),
  lome: P('Lomé', 'Togo', 'LFW', 6.1375, 1.2123),
  cotonou: P('Cotonou', 'Bénin', 'COO', 6.3654, 2.4183),
  lagos: P('Lagos', 'Nigéria', 'LOS', 6.4541, 3.3947),
  shanghai: P('Shanghai', 'Chine', 'SHA', 31.2304, 121.4737),
  guangzhou: P('Guangzhou', 'Chine', 'CAN', 23.1291, 113.2644),
  rotterdam: P('Rotterdam', 'Pays-Bas', 'RTM', 51.9244, 4.4777),
  anvers: P('Anvers', 'Belgique', 'ANR', 51.2194, 4.4025),
  lehavre: P('Le Havre', 'France', 'LEH', 49.4944, 0.1079),
  marseille: P('Marseille', 'France', 'MRS', 43.2965, 5.3698),
  paris: P('Paris CDG', 'France', 'CDG', 49.0097, 2.5479),
  hambourg: P('Hambourg', 'Allemagne', 'HAM', 53.5511, 9.9937),
  istanbul: P('Istanbul', 'Turquie', 'IST', 41.0082, 28.9784),
  dubai: P('Jebel Ali', 'Émirats arabes unis', 'JEA', 25.0118, 55.0618),
  mumbai: P('Mumbai', 'Inde', 'BOM', 18.9388, 72.8354),
  casablanca: P('Casablanca', 'Maroc', 'CAS', 33.5731, -7.5898),
  santos: P('Santos', 'Brésil', 'SSZ', -23.9608, -46.3336),
  bruxelles: P('Bruxelles', 'Belgique', 'BRU', 50.9010, 4.4844),
};

/* -------------------------------------------------------------- Catalogues */

export interface GoodsSeed { label: string; hs: string; weightKg: [number, number]; valueXof: [number, number]; sensitive?: boolean }

export const IMPORT_GOODS: GoodsSeed[] = [
  { label: 'Machines industrielles', hs: '8429', weightKg: [8000, 24000], valueXof: [18e6, 65e6] },
  { label: 'Équipements solaires', hs: '8541', weightKg: [4000, 16000], valueXof: [14e6, 48e6] },
  { label: 'Pièces automobiles', hs: '8708', weightKg: [3000, 12000], valueXof: [9e6, 32e6] },
  { label: 'Engrais NPK', hs: '3105', weightKg: [20000, 26000], valueXof: [12e6, 28e6] },
  { label: 'Riz brisé en conteneurs', hs: '1006', weightKg: [22000, 27000], valueXof: [11e6, 24e6] },
  { label: 'Matériel informatique', hs: '8471', weightKg: [900, 4200], valueXof: [8e6, 36e6] },
  { label: 'Produits pharmaceutiques', hs: '3004', weightKg: [500, 3800], valueXof: [15e6, 52e6], sensitive: true },
  { label: 'Carreaux céramiques', hs: '6908', weightKg: [18000, 26000], valueXof: [7e6, 17e6] },
  { label: 'Tissus wax', hs: '5208', weightKg: [4000, 11000], valueXof: [6e6, 19e6] },
  { label: 'Groupes électrogènes', hs: '8502', weightKg: [5000, 15000], valueXof: [16e6, 41e6] },
  { label: 'Pneumatiques', hs: '4011', weightKg: [9000, 19000], valueXof: [10e6, 27e6] },
  { label: 'Produits chimiques industriels', hs: '2918', weightKg: [10000, 22000], valueXof: [13e6, 30e6], sensitive: true },
];

export const EXPORT_GOODS: GoodsSeed[] = [
  { label: 'Fèves de cacao', hs: '1801', weightKg: [18000, 26000], valueXof: [38e6, 95e6] },
  { label: 'Noix de cajou (anacarde)', hs: '0801', weightKg: [18000, 25000], valueXof: [22e6, 54e6] },
  { label: 'Café vert', hs: '0901', weightKg: [14000, 22000], valueXof: [18e6, 40e6] },
  { label: 'Caoutchouc naturel', hs: '4001', weightKg: [20000, 25000], valueXof: [20e6, 44e6] },
  { label: 'Huile de palme raffinée', hs: '1511', weightKg: [20000, 24000], valueXof: [17e6, 36e6] },
  { label: 'Bois sciés', hs: '4407', weightKg: [18000, 26000], valueXof: [14e6, 33e6] },
  { label: 'Mangues fraîches', hs: '0804', weightKg: [1500, 9000], valueXof: [5e6, 14e6] },
  { label: 'Beurre de karité', hs: '1515', weightKg: [8000, 18000], valueXof: [9e6, 22e6] },
  { label: 'Fleurs coupées', hs: '0603', weightKg: [400, 2200], valueXof: [3e6, 9e6] },
  { label: 'Coton fibre', hs: '5201', weightKg: [18000, 24000], valueXof: [18e6, 39e6] },
];

export const TRANSPORT_GOODS: GoodsSeed[] = [
  { label: 'Produits alimentaires', hs: '2106', weightKg: [8000, 28000], valueXof: [5e6, 16e6] },
  { label: 'Matériaux de construction', hs: '6810', weightKg: [14000, 30000], valueXof: [4e6, 12e6] },
  { label: 'Ciment en sacs', hs: '2523', weightKg: [24000, 32000], valueXof: [3e6, 7e6] },
  { label: 'Marchandises diverses', hs: '9999', weightKg: [3000, 18000], valueXof: [4e6, 15e6] },
  { label: 'Boissons conditionnées', hs: '2202', weightKg: [10000, 26000], valueXof: [6e6, 15e6] },
];

export interface RouteSeed { type: OperationType; mode: TransportMode; from: string; to: string; weight: number }

export interface PersonSeed { role: RoleKey; first: string; last: string; title: string; phone: string }
export interface ClientSeed { name: string; sector: string; contact: string; city: string; country: string; terms: number; credit: number }
export interface PartnerSeed { name: string; category: import('../models/operations.model').PartnerCategory; contact: string; country: string }

export interface TenantBlueprint {
  id: string;
  slug: string;
  prefix: string;
  name: string;
  legalName: string;
  shortName: string;
  plan: PlanKey;
  status: 'active' | 'trial' | 'suspended';
  city: string;
  country: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  taxId: string;
  rccm: string;
  primary: string;
  secondary: string;
  monogram: string;
  modules: ModuleKey[];
  usersLimit: number;
  mrr: number;
  createdAt: string;
  domain: string;
  agencies: Omit<Agency, 'id'>[];
  people: PersonSeed[];
  clients: ClientSeed[];
  partners: PartnerSeed[];
  routes: RouteSeed[];
  shipmentCount: number;
  rngSeed: number;
}

export const BLUEPRINTS: TenantBlueprint[] = [
  {
    id: 'itl', slug: 'ivoire-transit', prefix: 'TR', name: 'Ivoire Transit Logistics', legalName: 'Ivoire Transit Logistics SA', shortName: 'ITL',
    plan: 'enterprise', status: 'active', city: 'Abidjan', country: "Côte d'Ivoire", address: 'Boulevard de la République, Plateau, Abidjan',
    phone: '+225 27 20 21 45 00', email: 'contact@ivoire-transit.ci', website: 'www.ivoire-transit.ci', taxId: 'CI-1904567 K', rccm: 'CI-ABJ-2011-B-18456',
    primary: '#2563EB', secondary: '#0891B2', monogram: 'IT', modules: ['operations', 'customer', 'intelligence', 'compliance', 'performance', 'mobility'],
    usersLimit: 80, mrr: 950000, createdAt: '2025-01-14', domain: 'ivoire-transit.ci', shipmentCount: 46, rngSeed: 1901,
    agencies: [
      { name: 'Siège — Plateau', type: 'siège', city: 'Abidjan', address: 'Boulevard de la République, Plateau', phone: '+225 27 20 21 45 00' },
      { name: 'Agence Port d’Abidjan', type: 'site portuaire', city: 'Abidjan', address: 'Zone portuaire de Vridi', phone: '+225 27 21 27 18 10' },
      { name: 'Agence San-Pédro', type: 'agence', city: 'San-Pédro', address: 'Quartier Bardot, San-Pédro', phone: '+225 27 34 71 20 30' },
      { name: 'Agence Bouaké', type: 'agence', city: 'Bouaké', address: 'Avenue Houphouët-Boigny, Bouaké', phone: '+225 27 31 63 11 40' },
      { name: 'Entrepôt Yopougon', type: 'entrepôt', city: 'Abidjan', address: 'Zone industrielle de Yopougon', phone: '+225 27 23 45 67 80' },
    ],
    people: [
      { role: 'tenant_admin', first: 'Mariam', last: 'Ouattara', title: 'Administratrice système', phone: '+225 07 07 11 22 01' },
      { role: 'general_manager', first: 'Jean-Marc', last: 'Kouassi', title: 'Directeur Général', phone: '+225 07 07 11 22 02' },
      { role: 'operations_director', first: 'Amadou', last: 'Koné', title: 'Directeur des opérations', phone: '+225 07 07 11 22 03' },
      { role: 'transit_manager', first: 'Yacouba', last: 'Bamba', title: 'Responsable transit', phone: '+225 07 07 11 22 04' },
      { role: 'transit_agent', first: 'Fatou', last: 'Konaté', title: 'Agent de transit', phone: '+225 05 05 11 22 05' },
      { role: 'transit_agent', first: 'Serge', last: 'Aka', title: 'Agent de transit', phone: '+225 05 05 11 22 06' },
      { role: 'finance_manager', first: 'Aïcha', last: 'Diallo', title: 'Responsable financier', phone: '+225 07 07 11 22 07' },
      { role: 'sales_manager', first: 'Patrick', last: 'Yao', title: 'Responsable commercial', phone: '+225 07 07 11 22 08' },
      { role: 'compliance_officer', first: 'Nadège', last: 'Tano', title: 'Responsable conformité', phone: '+225 07 07 11 22 09' },
      { role: 'field_agent', first: 'Ibrahim', last: 'Coulibaly', title: 'Agent terrain', phone: '+225 01 01 11 22 10' },
      { role: 'field_agent', first: 'Désiré', last: 'Gnagne', title: 'Agent terrain', phone: '+225 01 01 11 22 11' },
    ],
    clients: [
      { name: 'ATLANTA Commodities', sector: 'Négoce de matières premières', contact: 'Rose Kouadio', city: 'Abidjan', country: "Côte d'Ivoire", terms: 30, credit: 150e6 },
      { name: 'Société Bintou Distribution', sector: 'Distribution alimentaire', contact: 'Bintou Sylla', city: 'Abidjan', country: "Côte d'Ivoire", terms: 30, credit: 60e6 },
      { name: 'Agri Côte d’Ivoire SA', sector: 'Agro-industrie', contact: 'Landry Gbané', city: 'San-Pédro', country: "Côte d'Ivoire", terms: 45, credit: 120e6 },
      { name: 'Solutech Énergies', sector: 'Énergies renouvelables', contact: 'Hervé Dosso', city: 'Abidjan', country: "Côte d'Ivoire", terms: 30, credit: 80e6 },
      { name: 'Groupe Kassa BTP', sector: 'Bâtiment & travaux publics', contact: 'Elvis Kassa', city: 'Yamoussoukro', country: "Côte d'Ivoire", terms: 60, credit: 90e6 },
      { name: 'Fleur Africaine', sector: 'Horticulture export', contact: 'Chantal Ehui', city: 'Abidjan', country: "Côte d'Ivoire", terms: 15, credit: 25e6 },
      { name: 'SIPRAL Plastiques', sector: 'Industrie plastique', contact: 'Moussa Traoré', city: 'Abidjan', country: "Côte d'Ivoire", terms: 30, credit: 55e6 },
      { name: 'Brasserie du Plateau', sector: 'Boissons', contact: 'Jacques Amani', city: 'Abidjan', country: "Côte d'Ivoire", terms: 30, credit: 70e6 },
      { name: 'CIE Pièces Auto', sector: 'Automobile', contact: 'Salimata Cissé', city: 'Abidjan', country: "Côte d'Ivoire", terms: 30, credit: 45e6 },
      { name: 'Ivoire Pharma Distribution', sector: 'Santé', contact: 'Dr Awa Bakayoko', city: 'Abidjan', country: "Côte d'Ivoire", terms: 30, credit: 100e6 },
      { name: 'Textiles Cotivoire', sector: 'Textile', contact: 'Prisca N’Dri', city: 'Bouaké', country: "Côte d'Ivoire", terms: 45, credit: 40e6 },
      { name: 'NOVA Électronique', sector: 'Électronique', contact: 'Cédric Zadi', city: 'Abidjan', country: "Côte d'Ivoire", terms: 30, credit: 50e6 },
      { name: 'Cacao Premium Export', sector: 'Cacao & chocolat', contact: 'Boris Atta', city: 'San-Pédro', country: "Côte d'Ivoire", terms: 30, credit: 110e6 },
      { name: 'Anacarde & Co', sector: 'Noix de cajou', contact: 'Dramane Soro', city: 'Korhogo', country: "Côte d'Ivoire", terms: 30, credit: 65e6 },
    ],
    partners: [
      { name: 'Océan Lines CI', category: 'compagnie maritime', contact: 'Hugo Bernard', country: 'France' },
      { name: 'Gulf Star Shipping', category: 'compagnie maritime', contact: 'Rami Haddad', country: 'Émirats arabes unis' },
      { name: 'EuroAfrica Air Cargo', category: 'compagnie aérienne', contact: 'Claire Dumont', country: 'France' },
      { name: 'Sahel Express Transport', category: 'transporteur', contact: 'Ousmane Sawadogo', country: 'Burkina Faso' },
      { name: 'Transports Konaté & Fils', category: 'transporteur', contact: 'Lassina Konaté', country: "Côte d'Ivoire" },
      { name: 'Direction Générale des Douanes', category: 'douane', contact: 'Bureau Port d’Abidjan', country: "Côte d'Ivoire" },
      { name: 'Port Autonome d’Abidjan', category: 'entrepôt', contact: 'Guichet unique', country: "Côte d'Ivoire" },
      { name: 'NSIA Assurances Transport', category: 'assureur', contact: 'Léa Brou', country: "Côte d'Ivoire" },
      { name: 'Banque Atlantique CI', category: 'banque', contact: 'Service documentaire', country: "Côte d'Ivoire" },
      { name: 'Rhodes Agency Rotterdam', category: 'agent', contact: 'Jeroen de Vries', country: 'Pays-Bas' },
    ],
    routes: [
      { type: 'import', mode: 'sea', from: 'shanghai', to: 'abidjan', weight: 6 },
      { type: 'import', mode: 'sea', from: 'rotterdam', to: 'abidjan', weight: 4 },
      { type: 'import', mode: 'sea', from: 'dubai', to: 'abidjan', weight: 3 },
      { type: 'import', mode: 'sea', from: 'istanbul', to: 'abidjan', weight: 2 },
      { type: 'import', mode: 'air', from: 'paris', to: 'abidjan', weight: 3 },
      { type: 'export', mode: 'sea', from: 'abidjan', to: 'rotterdam', weight: 5 },
      { type: 'export', mode: 'sea', from: 'sanpedro', to: 'anvers', weight: 3 },
      { type: 'export', mode: 'air', from: 'abidjan', to: 'bruxelles', weight: 3 },
      { type: 'export', mode: 'sea', from: 'abidjan', to: 'lehavre', weight: 3 },
      { type: 'transport', mode: 'road', from: 'abidjan', to: 'ouagadougou', weight: 4 },
      { type: 'transport', mode: 'road', from: 'abidjan', to: 'bouake', weight: 2 },
      { type: 'transit', mode: 'road', from: 'abidjan', to: 'bamako', weight: 3 },
    ],
  },
  {
    id: 'acc', slug: 'atlantic-cargo', prefix: 'AC', name: 'Atlantic Cargo CI', legalName: 'Atlantic Cargo Côte d’Ivoire SARL', shortName: 'ACC',
    plan: 'business', status: 'active', city: 'San-Pédro', country: "Côte d'Ivoire", address: 'Zone portuaire, BP 410, San-Pédro',
    phone: '+225 27 34 71 55 00', email: 'info@atlanticcargo.ci', website: 'www.atlanticcargo.ci', taxId: 'CI-2208891 B', rccm: 'CI-SPY-2015-B-2209',
    primary: '#0E7490', secondary: '#2563EB', monogram: 'AC', modules: ['operations', 'customer', 'intelligence', 'compliance', 'performance'],
    usersLimit: 40, mrr: 450000, createdAt: '2025-05-08', domain: 'atlanticcargo.ci', shipmentCount: 38, rngSeed: 2208,
    agencies: [
      { name: 'Siège — San-Pédro', type: 'siège', city: 'San-Pédro', address: 'Zone portuaire, BP 410', phone: '+225 27 34 71 55 00' },
      { name: 'Agence Abidjan-Treichville', type: 'agence', city: 'Abidjan', address: 'Rue 12, Treichville', phone: '+225 27 21 24 66 12' },
      { name: 'Site Soubré', type: 'site portuaire', city: 'Soubré', address: 'Route de Gagnoa, Soubré', phone: '+225 27 34 72 10 05' },
      { name: 'Entrepôt Port de San-Pédro', type: 'entrepôt', city: 'San-Pédro', address: 'Port autonome de San-Pédro', phone: '+225 27 34 71 55 20' },
    ],
    people: [
      { role: 'tenant_admin', first: 'Koffi', last: 'Aka', title: 'Administrateur système', phone: '+225 07 11 20 30 01' },
      { role: 'general_manager', first: 'Cécile', last: 'Boni', title: 'Directrice Générale', phone: '+225 07 11 20 30 02' },
      { role: 'operations_director', first: 'Alassane', last: 'Traoré', title: 'Directeur des opérations', phone: '+225 07 11 20 30 03' },
      { role: 'transit_manager', first: 'Rachelle', last: 'Gnahoré', title: 'Responsable transit', phone: '+225 07 11 20 30 04' },
      { role: 'transit_agent', first: 'Franck', last: 'Zézé', title: 'Agent de transit', phone: '+225 05 11 20 30 05' },
      { role: 'transit_agent', first: 'Estelle', last: 'Bley', title: 'Agent de transit', phone: '+225 05 11 20 30 06' },
      { role: 'finance_manager', first: 'Hamed', last: 'Cissé', title: 'Responsable financier', phone: '+225 07 11 20 30 07' },
      { role: 'sales_manager', first: 'Mireille', last: 'Dago', title: 'Responsable commerciale', phone: '+225 07 11 20 30 08' },
      { role: 'compliance_officer', first: 'Bakary', last: 'Fofana', title: 'Responsable conformité', phone: '+225 07 11 20 30 09' },
      { role: 'field_agent', first: 'Théodore', last: 'Kipré', title: 'Agent terrain', phone: '+225 01 11 20 30 10' },
    ],
    clients: [
      { name: 'San Cargo Hub', sector: 'Logistique portuaire', contact: 'Éric Mel', city: 'San-Pédro', country: "Côte d'Ivoire", terms: 30, credit: 90e6 },
      { name: 'Palm Côte Industries', sector: 'Huile de palme', contact: 'Nathalie Kouamé', city: 'San-Pédro', country: "Côte d'Ivoire", terms: 45, credit: 110e6 },
      { name: 'Hévéa du Sud', sector: 'Caoutchouc', contact: 'Joël Tapé', city: 'Soubré', country: "Côte d'Ivoire", terms: 45, credit: 95e6 },
      { name: 'Coopérative Cacao Gbôklé', sector: 'Cacao', contact: 'Mariam Sery', city: 'Sassandra', country: "Côte d'Ivoire", terms: 30, credit: 70e6 },
      { name: 'Bois Tropicaux CI', sector: 'Exploitation forestière', contact: 'Gaston Lago', city: 'Tabou', country: "Côte d'Ivoire", terms: 30, credit: 60e6 },
      { name: 'Fertipro CI', sector: 'Engrais & intrants', contact: 'Danielle Goli', city: 'Abidjan', country: "Côte d'Ivoire", terms: 45, credit: 85e6 },
      { name: 'Motors West Africa', sector: 'Automobile', contact: 'Kader Diabaté', city: 'Abidjan', country: "Côte d'Ivoire", terms: 30, credit: 75e6 },
      { name: 'BTP Sassandra', sector: 'BTP', contact: 'Roméo Yapi', city: 'Sassandra', country: "Côte d'Ivoire", terms: 60, credit: 50e6 },
      { name: 'Pêcherie Atlantique', sector: 'Pêche & agroalimentaire', contact: 'Sylvie Gohi', city: 'San-Pédro', country: "Côte d'Ivoire", terms: 15, credit: 30e6 },
      { name: 'Agro Sud Export', sector: 'Fruits & légumes', contact: 'Isidore Kobenan', city: 'Divo', country: "Côte d'Ivoire", terms: 30, credit: 40e6 },
      { name: 'Unipalm Distribution', sector: 'Distribution', contact: 'Sandrine Oulaï', city: 'Abidjan', country: "Côte d'Ivoire", terms: 30, credit: 55e6 },
    ],
    partners: [
      { name: 'Atlantic Blue Line', category: 'compagnie maritime', contact: 'Marc Lefèvre', country: 'France' },
      { name: 'Nordic Feeder Services', category: 'compagnie maritime', contact: 'Lars Nielsen', country: 'Danemark' },
      { name: 'Transports Gnahoré', category: 'transporteur', contact: 'Paul Gnahoré', country: "Côte d'Ivoire" },
      { name: 'Direction Générale des Douanes — San-Pédro', category: 'douane', contact: 'Bureau principal', country: "Côte d'Ivoire" },
      { name: 'Port Autonome de San-Pédro', category: 'entrepôt', contact: 'Guichet unique', country: "Côte d'Ivoire" },
      { name: 'SAHAM Assurance Transport', category: 'assureur', contact: 'Annie Kacou', country: "Côte d'Ivoire" },
      { name: 'Ecobank CI — Trade Finance', category: 'banque', contact: 'Service documentaire', country: "Côte d'Ivoire" },
      { name: 'Hamburg Port Agents', category: 'agent', contact: 'Jonas Becker', country: 'Allemagne' },
    ],
    routes: [
      { type: 'export', mode: 'sea', from: 'sanpedro', to: 'rotterdam', weight: 7 },
      { type: 'export', mode: 'sea', from: 'sanpedro', to: 'hambourg', weight: 4 },
      { type: 'export', mode: 'sea', from: 'sanpedro', to: 'anvers', weight: 3 },
      { type: 'export', mode: 'sea', from: 'sanpedro', to: 'casablanca', weight: 2 },
      { type: 'import', mode: 'sea', from: 'lehavre', to: 'sanpedro', weight: 4 },
      { type: 'import', mode: 'sea', from: 'santos', to: 'sanpedro', weight: 2 },
      { type: 'import', mode: 'sea', from: 'guangzhou', to: 'sanpedro', weight: 3 },
      { type: 'import', mode: 'sea', from: 'mumbai', to: 'abidjan', weight: 2 },
      { type: 'transport', mode: 'road', from: 'sanpedro', to: 'abidjan', weight: 5 },
      { type: 'transport', mode: 'road', from: 'sanpedro', to: 'yamoussoukro', weight: 2 },
      { type: 'transport', mode: 'road', from: 'abidjan', to: 'sanpedro', weight: 2 },
    ],
  },
  {
    id: 'sfs', slug: 'sahel-freight', prefix: 'SF', name: 'Sahel Freight Services', legalName: 'Sahel Freight Services SARL', shortName: 'SFS',
    plan: 'starter', status: 'trial', city: 'Ouagadougou', country: 'Burkina Faso', address: 'Avenue Kwame N’Krumah, Ouaga 2000',
    phone: '+226 25 36 40 10', email: 'contact@sahelfreight.bf', website: 'www.sahelfreight.bf', taxId: 'BF-00378124 Z', rccm: 'BF-OUA-2019-B-0897',
    primary: '#7C3AED', secondary: '#2563EB', monogram: 'SF', modules: ['operations', 'customer', 'mobility'],
    usersLimit: 20, mrr: 150000, createdAt: '2026-11-03', domain: 'sahelfreight.bf', shipmentCount: 32, rngSeed: 3317,
    agencies: [
      { name: 'Siège — Ouaga 2000', type: 'siège', city: 'Ouagadougou', address: 'Avenue Kwame N’Krumah, Ouaga 2000', phone: '+226 25 36 40 10' },
      { name: 'Agence Bobo-Dioulasso', type: 'agence', city: 'Bobo-Dioulasso', address: 'Secteur 22, Bobo-Dioulasso', phone: '+226 20 97 12 44' },
      { name: 'Poste frontière Niangoloko', type: 'site portuaire', city: 'Niangoloko', address: 'Frontière Côte d’Ivoire', phone: '+226 20 90 11 03' },
      { name: 'Entrepôt Kossodo', type: 'entrepôt', city: 'Ouagadougou', address: 'Zone industrielle de Kossodo', phone: '+226 25 43 22 60' },
    ],
    people: [
      { role: 'tenant_admin', first: 'Salif', last: 'Ouédraogo', title: 'Administrateur', phone: '+226 70 11 22 01' },
      { role: 'general_manager', first: 'Awa', last: 'Compaoré', title: 'Directrice Générale', phone: '+226 70 11 22 02' },
      { role: 'operations_director', first: 'Rasmané', last: 'Sawadogo', title: 'Directeur des opérations', phone: '+226 70 11 22 03' },
      { role: 'transit_manager', first: 'Pauline', last: 'Zongo', title: 'Responsable transit', phone: '+226 70 11 22 04' },
      { role: 'transit_agent', first: 'Boukary', last: 'Kaboré', title: 'Agent de transit', phone: '+226 76 11 22 05' },
      { role: 'finance_manager', first: 'Jacqueline', last: 'Tiendrébéogo', title: 'Responsable financière', phone: '+226 70 11 22 07' },
      { role: 'sales_manager', first: 'Issa', last: 'Nikiéma', title: 'Responsable commercial', phone: '+226 70 11 22 08' },
      { role: 'compliance_officer', first: 'Salamata', last: 'Barro', title: 'Responsable conformité', phone: '+226 70 11 22 09' },
      { role: 'field_agent', first: 'Adama', last: 'Ilboudo', title: 'Agent terrain', phone: '+226 76 11 22 10' },
    ],
    clients: [
      { name: 'Sahel Agro', sector: 'Agro-industrie', contact: 'Mariétou Sanou', city: 'Ouagadougou', country: 'Burkina Faso', terms: 30, credit: 60e6 },
      { name: 'Faso Cotton Group', sector: 'Coton', contact: 'Hamado Ouattara', city: 'Bobo-Dioulasso', country: 'Burkina Faso', terms: 45, credit: 90e6 },
      { name: 'Burkina Mines Supply', sector: 'Équipements miniers', contact: 'Éloi Bationo', city: 'Ouagadougou', country: 'Burkina Faso', terms: 45, credit: 120e6 },
      { name: 'Sahel Pharma', sector: 'Santé', contact: 'Dr Fanta Kaboré', city: 'Ouagadougou', country: 'Burkina Faso', terms: 30, credit: 50e6 },
      { name: 'Wend-Panga Distribution', sector: 'Distribution', contact: 'Rodrigue Yaméogo', city: 'Ouagadougou', country: 'Burkina Faso', terms: 30, credit: 35e6 },
      { name: 'Or du Sahel SA', sector: 'Mines', contact: 'Jean Ilboudo', city: 'Ouagadougou', country: 'Burkina Faso', terms: 30, credit: 100e6 },
      { name: 'Ouaga Matériaux', sector: 'BTP', contact: 'Zénabou Traoré', city: 'Ouagadougou', country: 'Burkina Faso', terms: 60, credit: 45e6 },
      { name: 'Niger Équipements', sector: 'Équipement industriel', contact: 'Moussa Hassane', city: 'Niamey', country: 'Niger', terms: 45, credit: 55e6 },
      { name: 'Bamako Trade Corp', sector: 'Négoce', contact: 'Seydou Keïta', city: 'Bamako', country: 'Mali', terms: 30, credit: 60e6 },
      { name: 'Faso Énergie Solaire', sector: 'Énergies renouvelables', contact: 'Clarisse Compaoré', city: 'Ouagadougou', country: 'Burkina Faso', terms: 30, credit: 40e6 },
    ],
    partners: [
      { name: 'Faso Trans Logistique', category: 'transporteur', contact: 'Oumarou Dicko', country: 'Burkina Faso' },
      { name: 'Sahel Express Transport', category: 'transporteur', contact: 'Ousmane Sawadogo', country: 'Burkina Faso' },
      { name: 'Transafrica Lomé', category: 'transporteur', contact: 'Kokou Mensah', country: 'Togo' },
      { name: 'Douanes du Burkina — Kossodo', category: 'douane', contact: 'Bureau de Kossodo', country: 'Burkina Faso' },
      { name: 'Conseil Burkinabè des Chargeurs', category: 'agent', contact: 'Guichet', country: 'Burkina Faso' },
      { name: 'Coris Assurances', category: 'assureur', contact: 'Aminata Zida', country: 'Burkina Faso' },
      { name: 'Entrepôts du Sahel', category: 'entrepôt', contact: 'Responsable site', country: 'Burkina Faso' },
    ],
    routes: [
      { type: 'import', mode: 'road', from: 'abidjan', to: 'ouagadougou', weight: 8 },
      { type: 'import', mode: 'road', from: 'lome', to: 'ouagadougou', weight: 5 },
      { type: 'import', mode: 'road', from: 'tema', to: 'ouagadougou', weight: 4 },
      { type: 'import', mode: 'road', from: 'dakar', to: 'bamako', weight: 2 },
      { type: 'export', mode: 'road', from: 'ouagadougou', to: 'abidjan', weight: 4 },
      { type: 'export', mode: 'road', from: 'bobo', to: 'lome', weight: 2 },
      { type: 'transit', mode: 'road', from: 'abidjan', to: 'bamako', weight: 3 },
      { type: 'transit', mode: 'road', from: 'lome', to: 'niamey', weight: 3 },
      { type: 'transport', mode: 'road', from: 'ouagadougou', to: 'bobo', weight: 4 },
      { type: 'transport', mode: 'road', from: 'ouagadougou', to: 'niamey', weight: 2 },
    ],
  },
];
