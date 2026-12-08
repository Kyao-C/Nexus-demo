import {
  ActionPlan, AuditEvent, Control, Habilitation, NonConformity, Procedure, ValidationLevel, ValidationRequest,
} from '../models/compliance.model';
import { AgentRun } from '../models/ai.model';
import { RoleKey, User } from '../models/auth.model';
import {
  AppNotification, Claim, Client, Comment, Expense, ExpenseCategory, ExpenseStatus, Incident, Intervention, Invoice, InvoiceStatus,
  NexusDocument, DocumentKind, DocumentStatus, OperationType, Partner, Priority, PROGRESS_BY_STATUS, Quote, Shipment, ShipmentStatus,
  TimelineEvent, TimelineKind, TRACKING_STEPS, trackingStepsDone, TransportMode,
} from '../models/operations.model';
import { PlatformActivity, Tenant } from '../models/tenant.model';
import {
  BLUEPRINTS, EXPORT_GOODS, GoodsSeed, IMPORT_GOODS, PLACES, PLAN_BY_KEY, ROLE_BY_KEY, RouteSeed, TenantBlueprint, TRANSPORT_GOODS,
} from './seed-catalog';

export interface TenantDataset {
  users: User[];
  clients: Client[];
  partners: Partner[];
  shipments: Shipment[];
  timeline: TimelineEvent[];
  comments: Comment[];
  documents: NexusDocument[];
  expenses: Expense[];
  invoices: Invoice[];
  incidents: Incident[];
  quotes: Quote[];
  claims: Claim[];
  notifications: AppNotification[];
  interventions: Intervention[];
  procedures: Procedure[];
  validations: ValidationRequest[];
  nonConformities: NonConformity[];
  controls: Control[];
  actionPlans: ActionPlan[];
  habilitations: Habilitation[];
  audit: AuditEvent[];
  agentRuns: AgentRun[];
}

export type TenantCollectionKey = keyof TenantDataset;

export interface PlatformDataset {
  tenants: Tenant[];
  users: User[];
  activity: PlatformActivity[];
  audit: AuditEvent[];
}

export interface DemoSnapshot {
  version: number;
  generatedAt: string;
  platform: PlatformDataset;
  tenants: Record<string, TenantDataset>;
}

export const SNAPSHOT_VERSION = 3;

/* ---------------------------------------------------------------- helpers */

const DAY = 86_400_000;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Rand {
  private readonly next: () => number;
  constructor(seed: number) { this.next = mulberry32(seed); }
  float(): number { return this.next(); }
  int(min: number, max: number): number { return Math.floor(this.next() * (max - min + 1)) + min; }
  chance(p: number): boolean { return this.next() < p; }
  pick<T>(items: readonly T[]): T { return items[Math.floor(this.next() * items.length)]; }
  weighted<T>(items: readonly (readonly [T, number])[]): T {
    const total = items.reduce((s, [, w]) => s + w, 0);
    let r = this.next() * total;
    for (const [item, w] of items) { r -= w; if (r <= 0) return item; }
    return items[items.length - 1][0];
  }
  range(min: number, max: number, step = 1): number { return Math.round((min + this.next() * (max - min)) / step) * step; }
}

const dateOnly = (d: Date): string => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number): Date => new Date(d.getTime() + n * DAY);
const stamp = (d: Date, h = 9, m = 0): string => {
  const x = new Date(d); x.setUTCHours(h, m, 0, 0); return x.toISOString();
};
const clampToNow = (d: Date, now: Date): Date => (d.getTime() > now.getTime() ? now : d);
const normalize = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '');
const COLORS = ['#2563EB', '#0891B2', '#7C3AED', '#D97706', '#16A34A', '#DB2777', '#0F766E', '#4F46E5', '#B45309', '#475569'];

/* ---------------------------------------------------------------- builder */

export function buildDemoSnapshot(now: Date = new Date()): DemoSnapshot {
  const tenants: Tenant[] = [];
  const datasets: Record<string, TenantDataset> = {};
  const platformActivity: PlatformActivity[] = [];

  for (const bp of BLUEPRINTS) {
    const { tenant, data } = buildTenant(bp, now);
    tenants.push(tenant);
    datasets[bp.id] = data;
  }

  const admin: User = {
    id: 'usr-platform-admin', tenantId: null, roleKey: 'platform_admin', firstName: 'Sarah', lastName: 'Koffi',
    email: 'sarah.koffi@kyao-consulting.com', phone: '+225 07 00 00 00 01', avatarColor: '#122B45', status: 'active',
    lastLoginAt: new Date(now.getTime() - 3 * 3600_000).toISOString(), jobTitle: 'Super Administratrice Kyao',
  };

  const acts: Omit<PlatformActivity, 'id'>[] = [];
  for (const t of tenants) {
    acts.push({ at: stamp(addDays(now, -Math.floor((now.getTime() - new Date(t.createdAt).getTime()) / DAY)), 10), actor: 'Sarah Koffi', action: `a créé l’entreprise ${t.name}`, tenantId: t.id, tenantName: t.name, level: 'success' });
  }
  acts.push(
    { at: stamp(addDays(now, -2), 15, 20), actor: 'Sarah Koffi', action: 'a activé le module Nexus Compliance', tenantId: 'acc', tenantName: 'Atlantic Cargo CI', level: 'info' },
    { at: stamp(addDays(now, -4), 9, 5), actor: 'Système', action: 'a envoyé un rappel de fin d’essai', tenantId: 'sfs', tenantName: 'Sahel Freight Services', level: 'warning' },
    { at: stamp(addDays(now, -6), 11, 40), actor: 'Sarah Koffi', action: 'a augmenté la limite d’utilisateurs à 80', tenantId: 'itl', tenantName: 'Ivoire Transit Logistics', level: 'info' },
    { at: stamp(addDays(now, -9), 16, 2), actor: 'Système', action: 'a généré la facture mensuelle', tenantId: 'itl', tenantName: 'Ivoire Transit Logistics', level: 'success' },
    { at: stamp(addDays(now, -12), 8, 45), actor: 'Sarah Koffi', action: 'a mis à jour les paramètres de sécurité de la plateforme', level: 'info' },
    { at: stamp(addDays(now, -15), 13, 10), actor: 'Système', action: 'a détecté 3 tentatives de connexion échouées', tenantId: 'acc', tenantName: 'Atlantic Cargo CI', level: 'danger' },
    { at: stamp(addDays(now, -20), 10, 30), actor: 'Sarah Koffi', action: 'a modifié le plan en Business', tenantId: 'acc', tenantName: 'Atlantic Cargo CI', level: 'info' },
  );
  acts.sort((a, b) => b.at.localeCompare(a.at));
  acts.forEach((a, i) => platformActivity.push({ id: `pact-${i + 1}`, ...a }));

  return {
    version: SNAPSHOT_VERSION,
    generatedAt: now.toISOString(),
    platform: { tenants, users: [admin], activity: platformActivity, audit: [] },
    tenants: datasets,
  };
}

function buildTenant(bp: TenantBlueprint, now: Date): { tenant: Tenant; data: TenantDataset } {
  const r = new Rand(bp.rngSeed);
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const year = now.getUTCFullYear();
  const tid = bp.id;

  const plan = PLAN_BY_KEY[bp.plan];
  const agencies = bp.agencies.map((a, i) => ({ ...a, id: `${tid}-ag-${i + 1}` }));

  /* ---- utilisateurs */
  const roleCount: Partial<Record<RoleKey, number>> = {};
  const users: User[] = bp.people.map((p, i) => {
    const n = (roleCount[p.role] = (roleCount[p.role] ?? 0) + 1);
    return {
      id: `usr-${tid}-${p.role}${n > 1 ? '-' + n : ''}`, tenantId: tid, roleKey: p.role, firstName: p.first, lastName: p.last,
      email: `${normalize(p.first)}.${normalize(p.last)}@${bp.domain}`, phone: p.phone,
      agencyId: agencies[p.role === 'field_agent' ? Math.min(1, agencies.length - 1) : i % Math.min(2, agencies.length)].id,
      avatarColor: COLORS[i % COLORS.length], status: 'active',
      lastLoginAt: new Date(now.getTime() - r.int(10, 4000) * 60_000).toISOString(), jobTitle: p.title,
    };
  });
  const byRole = (role: RoleKey): User[] => users.filter((u) => u.roleKey === role);
  const manager = byRole('transit_manager')[0];
  const director = byRole('operations_director')[0];
  const gm = byRole('general_manager')[0];
  const finance = byRole('finance_manager')[0];
  const sales = byRole('sales_manager')[0];
  const compliance = byRole('compliance_officer')[0];
  const staffForShipments = [...byRole('transit_agent'), manager];
  const fieldAgents = byRole('field_agent');
  const admin = byRole('tenant_admin')[0];

  /* ---- clients & partenaires */
  const clients: Client[] = bp.clients.map((c, i) => ({
    id: `${tid}-cl-${i + 1}`, tenantId: tid, name: c.name, sector: c.sector, contactName: c.contact,
    email: `${normalize(c.contact)}@${normalize(c.name).split('.').slice(0, 2).join('')}.com`, phone: `+225 07 ${r.int(10, 99)} ${r.int(10, 99)} ${r.int(10, 99)} ${r.int(10, 99)}`,
    city: c.city, country: c.country, paymentTermsDays: c.terms, creditLimitXof: c.credit,
    accountManagerId: sales.id, status: i === clientsProspectIndex(bp.clients.length) ? 'prospect' : 'active',
    since: dateOnly(addDays(today, -r.int(120, 900))),
  }));
  const partners: Partner[] = bp.partners.map((p, i) => ({
    id: `${tid}-pt-${i + 1}`, tenantId: tid, name: p.name, category: p.category, contactName: p.contact,
    email: `contact@${normalize(p.name).split('.').slice(0, 2).join('')}.com`, phone: `+225 27 ${r.int(20, 34)} ${r.int(10, 99)} ${r.int(10, 99)} ${r.int(10, 99)}`,
    country: p.country, rating: Math.round((3.4 + r.float() * 1.6) * 10) / 10, status: 'active',
  }));

  // comptes du portail client (2 premiers clients)
  clients.slice(0, 2).forEach((c, i) => {
    users.push({
      id: `usr-${tid}-client-${i + 1}`, tenantId: tid, roleKey: 'external_client', clientId: c.id,
      firstName: c.contactName.split(' ')[0], lastName: c.contactName.split(' ').slice(1).join(' ') || c.name,
      email: c.email, phone: c.phone, avatarColor: COLORS[(i + 4) % COLORS.length], status: 'active',
      lastLoginAt: new Date(now.getTime() - r.int(100, 9000) * 60_000).toISOString(), jobTitle: `Contact — ${c.name}`,
    });
  });

  /* ---- dossiers */
  const shipments: Shipment[] = [];
  const timeline: TimelineEvent[] = [];
  const comments: Comment[] = [];
  const documents: NexusDocument[] = [];
  const expenses: Expense[] = [];
  const invoices: Invoice[] = [];
  const incidents: Incident[] = [];

  let ids = 0;
  const nid = (p: string): string => `${tid}-${p}-${++ids}`;

  const statusWeights: (readonly [ShipmentStatus, number])[] = [
    ['closed', 29], ['delivered', 7], ['unloading', 4], ['released', 4], ['customs', 10], ['arrived', 5],
    ['in_transit', 20], ['opened', 8], ['on_hold', 4], ['draft', 2], ['cancelled', 2],
  ];

  const drafts: Omit<Shipment, 'reference'>[] = [];
  for (let i = 0; i < bp.shipmentCount; i++) {
    const route: RouteSeed = r.weighted(bp.routes.map((x) => [x, x.weight] as const));
    const goods = pickGoods(r, route.type);
    const origin = PLACES[route.from];
    const destination = PLACES[route.to];
    const status = r.weighted(statusWeights);
    const lead = leadDays(route.mode, route.from, route.to);
    const frac = fractionFor(status, r);
    let elapsed = Math.max(0, Math.round(lead * frac));
    const delayed = ['in_transit', 'arrived', 'customs', 'on_hold'].includes(status) && r.chance(0.34);
    if (delayed) elapsed += r.int(Math.ceil(lead * 0.3), Math.ceil(lead * 0.7)) + 2;
    elapsed = Math.min(elapsed, 135);
    const opened = addDays(today, -elapsed);
    const dueAt = addDays(opened, Math.round(lead * 1.12) + 3);
    const eta = addDays(opened, lead);
    const client = r.pick(clients.filter((c) => c.status === 'active'));
    const agent = r.pick(staffForShipments);
    const value = r.range(goods.valueXof[0], goods.valueXof[1], 50_000);
    const sensitive = !!goods.sensitive || value > 60e6 || r.chance(0.05);
    const pkg = r.int(8, 640);
    drafts.push({
      id: '', tenantId: tid, clientId: client.id, type: route.type, mode: route.mode, origin, destination,
      goods: goods.label, hsCode: goods.hs, packages: pkg, weightKg: r.range(goods.weightKg[0], goods.weightKg[1], 10),
      volumeM3: Math.round(r.float() * 60 * 10) / 10 + 4, incoterm: incotermFor(route, r),
      containerNo: route.mode === 'sea' ? `MSKU${r.int(1000000, 9999999)}` : undefined,
      containerType: route.mode === 'sea' ? r.pick(['20DV', '40DV', '40HC']) : undefined,
      carrier: carrierFor(route.mode, partners, r), transportRef: transportRefFor(route.mode, r, year),
      customsRegime: regimeFor(route.type), declarationNo: ['customs', 'released', 'unloading', 'delivered', 'closed'].includes(status) ? `DC-${year}-${r.int(100000, 999999)}` : undefined,
      valueXof: value, managerId: manager.id, agentId: agent.id,
      agencyId: agencies[route.mode === 'sea' ? Math.min(1, agencies.length - 1) : r.int(0, agencies.length - 1)].id,
      openedAt: dateOnly(opened), dueAt: dateOnly(dueAt), eta: dateOnly(eta), status,
      priority: r.weighted<Priority>([['normal', 60], ['high', 25], ['urgent', 8], ['low', 7]]),
      archived: status === 'closed' && elapsed > 95 && r.chance(0.35), sensitive,
      tags: [route.type, route.mode], progress: PROGRESS_BY_STATUS[status],
    });
  }
  drafts.sort((a, b) => a.openedAt.localeCompare(b.openedAt));
  drafts.forEach((d, i) => {
    shipments.push({ ...d, id: `${tid}-sh-${i + 1}`, reference: `${bp.prefix}-${d.openedAt.slice(0, 4)}-${String(i + 1).padStart(3, '0')}` });
  });

  /* ---- données dérivées de chaque dossier */
  const lateOrOpen = (s: Shipment): boolean => !['closed', 'delivered', 'cancelled', 'draft'].includes(s.status);
  let invoiceSeq = 0;
  for (const s of shipments) {
    const opened = new Date(s.openedAt + 'T00:00:00Z');
    const lead = leadDays(s.mode, originKey(s.origin.code), originKey(s.destination.code));
    const author = users.find((u) => u.id === s.agentId) ?? manager;

    // timeline
    const done = trackingStepsDone(s.status);
    const offsets = [0, 0.08, 0.72, 0.8, 0.92, 1.0];
    const titles: Record<string, [string, string]> = {
      created: ['Dossier créé', `Ouverture du dossier ${s.reference} pour ${clientName(clients, s.clientId)}.`],
      shipped: ['Marchandise expédiée', `${s.goods} chargée au départ de ${s.origin.city}.`],
      arrived: ['Arrivée à destination', `Arrivée à ${s.destination.city} — avis d’arrivée reçu.`],
      customs: ['Formalités douanières', 'Déclaration déposée et en cours de vérification par la douane.'],
      unloading: ['Déchargement', `Déchargement de ${s.packages} colis effectué.`],
      delivery: ['Livraison', 'Marchandise livrée au client, bon de livraison signé.'],
    };
    const locations: Record<string, string> = {
      created: 'Bureau', shipped: s.origin.city, arrived: s.destination.city, customs: s.destination.city, unloading: s.destination.city, delivery: s.destination.city,
    };
    for (let i = 0; i < done; i++) {
      const step = TRACKING_STEPS[i];
      const at = clampToNow(addDays(opened, Math.round(lead * offsets[i])), now);
      timeline.push({
        id: nid('tl'), tenantId: tid, shipmentId: s.id, at: stamp(at, 8 + (i * 2) % 9, (i * 17) % 60), kind: step.key as TimelineKind,
        title: titles[step.key][0], description: titles[step.key][1], authorId: author.id, location: locations[step.key], clientVisible: true,
      });
    }
    if (done >= 1) {
      timeline.push({ id: nid('tl'), tenantId: tid, shipmentId: s.id, at: stamp(clampToNow(addDays(opened, 1), now), 14, 30), kind: 'document', title: 'Documents reçus', description: 'Facture commerciale et liste de colisage reçues du client.', authorId: author.id, clientVisible: false });
    }
    if (s.status === 'on_hold') {
      timeline.push({ id: nid('tl'), tenantId: tid, shipmentId: s.id, at: stamp(clampToNow(addDays(opened, 3), now), 11), kind: 'note', title: 'Dossier suspendu', description: 'En attente de documents complémentaires du client.', authorId: author.id, clientVisible: true });
    }
    if (s.status === 'closed') {
      const closedAt = clampToNow(addDays(opened, Math.round(lead * 1.0) + r.int(3, 9)), addDays(now, -1));
      s.closedAt = dateOnly(closedAt);
      timeline.push({ id: nid('tl'), tenantId: tid, shipmentId: s.id, at: stamp(closedAt, 17), kind: 'status', title: 'Dossier clôturé', description: 'Facturation soldée côté opérations, dossier clôturé.', authorId: manager.id, clientVisible: true });
    }
    if (s.status === 'cancelled') {
      timeline.push({ id: nid('tl'), tenantId: tid, shipmentId: s.id, at: stamp(clampToNow(addDays(opened, 1), now), 10), kind: 'status', title: 'Dossier annulé', description: 'Annulation à la demande du client.', authorId: manager.id, clientVisible: true });
    }

    // commentaires
    if (s.status !== 'draft' && r.chance(0.65)) {
      comments.push({ id: nid('cm'), tenantId: tid, shipmentId: s.id, authorId: author.id, at: stamp(clampToNow(addDays(opened, 2), now), 10, 15), text: r.pick(['Client relancé pour le complément documentaire.', 'Rendez-vous pris avec le transporteur pour l’enlèvement.', 'BAE obtenu, enlèvement prévu demain matin.', 'Vérification de la classification tarifaire en cours.', 'Contact douane effectué, dossier en vérification.']) });
    }
    if (r.chance(0.3)) {
      comments.push({ id: nid('cm'), tenantId: tid, shipmentId: s.id, authorId: manager.id, at: stamp(clampToNow(addDays(opened, 4), now), 16), text: r.pick(['Merci de prioriser ce dossier.', 'Validation de la facturation à faire avant clôture.', 'Penser à informer le client de l’ETA mis à jour.']) });
    }

    // documents
    const docKinds: [DocumentKind, string][] = [['commercial_invoice', `Facture commerciale ${s.reference}.pdf`], ['packing_list', `Liste de colisage ${s.reference}.pdf`]];
    if (s.mode === 'sea') docKinds.push(['bill_of_lading', `Connaissement ${s.transportRef}.pdf`]);
    if (s.type === 'export' || s.type === 'import') docKinds.push(['certificate_origin', `Certificat d’origine ${s.reference}.pdf`]);
    if (done >= 4 || s.declarationNo) docKinds.push(['declaration', `Déclaration ${s.declarationNo ?? s.reference}.pdf`]);
    if (done >= 6) docKinds.push(['delivery_note', `Bon de livraison ${s.reference}.pdf`]);
    if (s.sensitive) docKinds.push(['insurance', `Attestation d’assurance ${s.reference}.pdf`]);
    for (const [kind, name] of docKinds) {
      if (s.status === 'draft') break;
      let status: DocumentStatus = 'valid';
      if (lateOrOpen(s)) status = r.weighted<DocumentStatus>([['valid', 70], ['pending', 22], ['missing', 4], ['rejected', 4]]);
      const uploaded = clampToNow(addDays(opened, r.int(0, 3)), now);
      documents.push({
        id: nid('doc'), tenantId: tid, shipmentId: s.id, name, kind, status, sizeKb: r.int(80, 2400), uploadedBy: author.id,
        uploadedAt: stamp(uploaded, 10), expiresAt: kind === 'certificate_origin' ? dateOnly(addDays(uploaded, 90)) : undefined,
        clientVisible: kind !== 'insurance',
      });
    }

    // dépenses
    const expCount = s.status === 'draft' ? 0 : r.int(2, 5);
    const templates = expenseTemplates(s, r);
    let sumExpenses = 0;
    for (let k = 0; k < expCount; k++) {
      const t = templates[k % templates.length];
      const amount = t.amount;
      const date = clampToNow(addDays(opened, r.int(1, Math.max(2, Math.round(lead * 0.9)))), now);
      let status: ExpenseStatus = 'paid';
      if (lateOrOpen(s)) status = r.weighted<ExpenseStatus>([['approved', 38], ['paid', 12], ['pending_approval', 36], ['draft', 14]]);
      else if (s.status === 'delivered') status = r.weighted<ExpenseStatus>([['paid', 70], ['approved', 30]]);
      if (s.status === 'cancelled') status = 'rejected';
      sumExpenses += amount;
      expenses.push({
        id: nid('ex'), tenantId: tid, shipmentId: s.id, label: t.label, category: t.category, amountXof: amount, date: dateOnly(date),
        supplier: t.supplier, status, createdBy: author.id,
      });
    }

    // factures
    if (['closed', 'delivered', 'unloading', 'released', 'customs'].includes(s.status) && sumExpenses > 0 && !(s.status === 'customs' && r.chance(0.55))) {
      const client = clients.find((c) => c.id === s.clientId)!;
      const fee = Math.round(s.valueXof * r.range(0.025, 0.06, 0.001));
      const amount = Math.round((sumExpenses * 1.12 + fee) / 1000) * 1000;
      const issued = clampToNow(addDays(opened, Math.round(lead * 0.95)), now);
      const due = addDays(issued, client.paymentTermsDays);
      let status: InvoiceStatus;
      let paid = 0;
      if (s.status === 'closed') {
        const p = r.float();
        if (p < 0.68) { status = 'paid'; paid = amount; }
        else if (p < 0.8) { status = 'partial'; paid = Math.round(amount * 0.5 / 1000) * 1000; }
        else status = due < today ? 'overdue' : 'sent';
      } else if (s.status === 'customs') status = r.chance(0.5) ? 'draft' : 'sent';
      else status = due < today ? 'overdue' : 'sent';
      if (status === 'partial' && due < today) status = 'overdue';
      invoices.push({
        id: nid('inv'), tenantId: tid, number: `FA-${year}-${String(++invoiceSeq).padStart(4, '0')}`, shipmentId: s.id, clientId: s.clientId,
        issuedAt: dateOnly(issued), dueAt: dateOnly(due), amountXof: amount, paidXof: paid, status,
      });
    }
  }

  // incidents
  const incTemplates: [string, string, Incident['category'], Incident['severity'], Incident['source']][] = [
    ['Retard de prise en charge portuaire', 'Le terminal annonce un retard de 48h sur la mise à disposition du conteneur.', 'retard', 'medium', 'office'],
    ['Avarie constatée sur 3 palettes', 'Emballages endommagés constatés au déchargement, photos jointes.', 'avarie', 'high', 'field'],
    ['Document manquant : certificat d’origine', 'Le certificat d’origine n’a pas été fourni, la mainlevée est bloquée.', 'document', 'high', 'office'],
    ['Contrôle douanier approfondi', 'Le service des douanes demande une vérification physique de la marchandise.', 'douane', 'medium', 'office'],
    ['Litige sur les frais de surestaries', 'Le client conteste les frais de surestaries facturés.', 'litige', 'medium', 'client'],
    ['Camion immobilisé au poste frontière', 'Véhicule en attente de laissez-passer depuis 14h.', 'retard', 'critical', 'field'],
    ['Scellé endommagé à l’arrivée', 'Scellé du conteneur retrouvé endommagé, constat en cours.', 'sécurité', 'critical', 'field'],
    ['Erreur de poids sur la déclaration', 'Écart entre le poids déclaré et le poids pesé.', 'douane', 'low', 'office'],
  ];
  const active = shipments.filter((s) => s.status !== 'draft');
  incTemplates.forEach((t, i) => {
    const s = active[(i * 5 + 3) % active.length];
    const reported = clampToNow(addDays(new Date(s.openedAt + 'T00:00:00Z'), r.int(2, 12)), now);
    const status = r.weighted<Incident['status']>([['open', 30], ['investigating', 25], ['resolved', 30], ['closed', 15]]);
    incidents.push({
      id: nid('inc'), tenantId: tid, shipmentId: s.id, title: t[0], description: t[1], category: t[2], severity: t[3], source: t[4],
      status, reportedBy: (t[4] === 'field' && fieldAgents.length ? fieldAgents[i % fieldAgents.length] : manager).id,
      reportedAt: stamp(reported, 13, 20), resolvedAt: status === 'resolved' || status === 'closed' ? stamp(clampToNow(addDays(reported, 2), now), 16) : undefined,
    });
    timeline.push({ id: nid('tl'), tenantId: tid, shipmentId: s.id, at: stamp(reported, 13, 25), kind: 'incident', title: `Incident : ${t[0]}`, description: t[1], authorId: manager.id, clientVisible: false });
  });

  /* ---- devis & réclamations */
  const quotes: Quote[] = [];
  const quoteSubjects = ['Import conteneur 40HC', 'Transport routier vers hinterland', 'Export fret aérien urgent', 'Contrat annuel import', 'Groupage maritime', 'Transit international', 'Dédouanement groupe électrogène', 'Export cacao — 3 conteneurs'];
  for (let i = 0; i < 9; i++) {
    const route = r.pick(bp.routes);
    const status = r.weighted<Quote['status']>([['new', 25], ['in_progress', 25], ['sent', 25], ['accepted', 15], ['rejected', 10]]);
    const created = addDays(today, -r.int(0, 45));
    quotes.push({
      id: `${tid}-qt-${i + 1}`, tenantId: tid, reference: `DV-${year}-${String(i + 1).padStart(3, '0')}`, clientId: r.pick(clients).id,
      subject: quoteSubjects[i % quoteSubjects.length], originLabel: PLACES[route.from].city, destinationLabel: PLACES[route.to].city, mode: route.mode,
      status, amountXof: r.range(1.2e6, 14e6, 50_000), createdAt: stamp(created, 9), validUntil: dateOnly(addDays(created, 30)), assignedTo: sales.id,
    });
  }
  const claims: Claim[] = [
    ['Retard de livraison', 'La livraison a dépassé la date annoncée de 4 jours.'], ['Colis endommagé', 'Un carton est arrivé abîmé à la livraison.'],
    ['Erreur de facturation', 'Une ligne de manutention semble facturée deux fois.'], ['Document manquant', 'Le bon de livraison signé n’est pas disponible sur le portail.'],
  ].map(([subject, description], i) => {
    const s = shipments.filter((x) => x.status !== 'draft')[(i * 7 + 2) % shipments.length];
    return {
      id: `${tid}-cla-${i + 1}`, tenantId: tid, reference: `RC-${year}-${String(i + 1).padStart(3, '0')}`, clientId: s.clientId, shipmentId: s.id,
      subject, description, status: r.weighted<Claim['status']>([['open', 40], ['in_review', 30], ['resolved', 30]]), priority: r.pick<Priority>(['normal', 'high', 'normal']),
      createdAt: stamp(addDays(today, -r.int(1, 30)), 11),
    };
  });

  /* ---- interventions terrain */
  const interventions: Intervention[] = [];
  if (fieldAgents.length) {
    const fieldShipments = shipments.filter((s) => ['in_transit', 'arrived', 'customs', 'released', 'unloading', 'delivered'].includes(s.status) && (s.mode === 'road' || ['unloading', 'delivered'].includes(s.status))).slice(0, 14);
    fieldShipments.forEach((s, i) => {
      const agent = fieldAgents[i % fieldAgents.length];
      s.agentId = s.agentId ?? agent.id;
      const kind: Intervention['kind'] = s.status === 'delivered' ? 'delivery_proof' : i % 3 === 0 ? 'check' : 'status_update';
      interventions.push({
        id: nid('iv'), tenantId: tid, shipmentId: s.id, agentId: agent.id, at: stamp(addDays(today, -r.int(0, 5)), r.int(7, 17), r.int(0, 59)), kind,
        note: kind === 'delivery_proof' ? 'Livraison effectuée, réception signée par le magasinier.' : kind === 'check' ? 'Contrôle physique réalisé : nombre de colis conforme.' : 'Position confirmée, véhicule en route.',
        photos: [], signatureName: kind === 'delivery_proof' ? s.clientId && clientName(clients, s.clientId) : undefined,
      });
    });
  }
  // dossiers « affectés » aux agents terrain : on leur attribue l'agentId d'une partie des dossiers actifs
  shipments.filter((s) => lateOrOpen(s) && s.mode !== 'air').slice(0, 10).forEach((s, i) => { if (fieldAgents.length) s.agentId = fieldAgents[i % fieldAgents.length].id; });

  /* ---- validations (workflows) */
  const validations: ValidationRequest[] = [];
  const lvl = (level: number, role: RoleKey, label: string, status: ValidationLevel['status'] = 'waiting', user?: User, at?: string, comment?: string): ValidationLevel =>
    ({ level, roleKey: role, label, status, userId: user?.id, at, comment });
  const pendingExpenses = expenses.filter((e) => e.status === 'pending_approval');
  pendingExpenses.slice(0, 7).forEach((e, i) => {
    const s = shipments.find((x) => x.id === e.shipmentId)!;
    const levels: ValidationLevel[] = [lvl(1, 'transit_manager', 'Responsable transit'), lvl(2, 'finance_manager', 'Responsable financier')];
    if (e.amountXof > 2_500_000) levels.push(lvl(3, 'operations_director', 'Directeur des opérations'));
    if (e.amountXof > 9_000_000) levels.push(lvl(4, 'general_manager', 'Directeur Général'));
    let current = 1;
    if (i % 3 === 1) { levels[0] = lvl(1, 'transit_manager', 'Responsable transit', 'approved', manager, stamp(addDays(today, -1), 10), 'Conforme au devis fournisseur.'); current = 2; }
    levels.forEach((l) => { if (l.level === current) l.status = 'pending'; });
    const v: ValidationRequest = {
      id: `${tid}-val-${validations.length + 1}`, tenantId: tid, type: 'expense', title: `Validation dépense — ${e.label}`,
      description: `${e.label} (${e.supplier}) pour le dossier ${s.reference}.`, resourceType: 'expense', resourceId: e.id, resourceLabel: s.reference,
      amountXof: e.amountXof, requestedBy: e.createdBy, requestedAt: stamp(addDays(today, -r.int(0, 3)), 9), levels, currentLevel: current, status: 'pending',
    };
    e.validationId = v.id;
    validations.push(v);
  });
  shipments.filter((s) => s.sensitive && lateOrOpen(s)).slice(0, 2).forEach((s) => {
    validations.push({
      id: `${tid}-val-${validations.length + 1}`, tenantId: tid, type: 'sensitive_file', title: `Dossier sensible — ${s.reference}`,
      description: `${s.goods} (${(s.valueXof / 1e6).toFixed(1)} M FCFA) : contrôle conformité requis avant mainlevée.`, resourceType: 'shipment', resourceId: s.id, resourceLabel: s.reference,
      amountXof: s.valueXof, requestedBy: manager.id, requestedAt: stamp(addDays(today, -1), 15),
      levels: [lvl(1, 'compliance_officer', 'Responsable conformité', 'pending'), lvl(2, 'operations_director', 'Directeur des opérations')], currentLevel: 1, status: 'pending',
    });
  });
  documents.filter((d) => d.status === 'pending').slice(0, 2).forEach((d) => {
    validations.push({
      id: `${tid}-val-${validations.length + 1}`, tenantId: tid, type: 'document', title: `Validation document — ${d.name}`,
      description: 'Contrôle de conformité du document avant transmission à la douane.', resourceType: 'document', resourceId: d.id,
      resourceLabel: shipments.find((s) => s.id === d.shipmentId)?.reference ?? 'Document', requestedBy: d.uploadedBy, requestedAt: stamp(addDays(today, -1), 11),
      levels: [lvl(1, 'transit_manager', 'Responsable transit', 'pending'), lvl(2, 'compliance_officer', 'Responsable conformité')], currentLevel: 1, status: 'pending',
    });
  });
  shipments.filter((s) => lateOrOpen(s) && s.valueXof > 40e6).slice(0, 1).forEach((s) => {
    validations.push({
      id: `${tid}-val-${validations.length + 1}`, tenantId: tid, type: 'operation', title: `Approbation d’opération — ${s.reference}`,
      description: `Opération à forte valeur (${(s.valueXof / 1e6).toFixed(1)} M FCFA) nécessitant l’approbation de la direction.`, resourceType: 'shipment', resourceId: s.id, resourceLabel: s.reference,
      amountXof: s.valueXof, requestedBy: manager.id, requestedAt: stamp(addDays(today, -2), 9),
      levels: [lvl(1, 'transit_manager', 'Responsable transit', 'approved', manager, stamp(addDays(today, -2), 12), 'OK sur le plan opérationnel.'), lvl(2, 'operations_director', 'Directeur des opérations', 'pending'), lvl(3, 'general_manager', 'Directeur Général')],
      currentLevel: 2, status: 'pending',
    });
  });
  // historique de validations déjà traitées
  [['approved', 'Validation dépense — Frais de manutention', 'approved'], ['rejected', 'Validation dépense — Surestaries', 'rejected']].forEach(([st, title], i) => {
    const e = expenses.find((x) => x.status === 'paid' && !x.validationId);
    if (!e) return;
    e.validationId = `${tid}-val-${validations.length + 1}`;
    validations.push({
      id: e.validationId, tenantId: tid, type: 'expense', title, description: `${e.label} — ${e.supplier}`, resourceType: 'expense', resourceId: e.id,
      resourceLabel: shipments.find((s) => s.id === e.shipmentId)?.reference ?? '', amountXof: e.amountXof, requestedBy: e.createdBy,
      requestedAt: stamp(addDays(today, -(10 + i * 3)), 9),
      levels: [lvl(1, 'transit_manager', 'Responsable transit', 'approved', manager, stamp(addDays(today, -(9 + i * 3)), 10)), lvl(2, 'finance_manager', 'Responsable financier', st === 'approved' ? 'approved' : 'rejected', finance, stamp(addDays(today, -(8 + i * 3)), 14), st === 'rejected' ? 'Montant non justifié.' : undefined)],
      currentLevel: 2, status: st as 'approved' | 'rejected',
    });
  });

  /* ---- conformité */
  const procTitles: [string, Procedure['category'], string][] = [
    ['Contrôle documentaire import — checklist 12 points', 'douane', 'PRO-DOU-01'],
    ['Validation des dépenses supérieures à 1 500 000 FCFA', 'finance', 'PRO-FIN-02'],
    ['Déclaration en douane — double lecture', 'douane', 'PRO-DOU-03'],
    ['Gestion des marchandises dangereuses', 'sécurité', 'PRO-SEC-04'],
    ['Archivage et conservation des dossiers (10 ans)', 'qualité', 'PRO-QUA-05'],
    ['Traitement des réclamations clients', 'client', 'PRO-CLI-06'],
    ['Lutte contre la fraude et connaissance client (KYC)', 'finance', 'PRO-FIN-07'],
    ['Sécurité des opérations portuaires', 'sécurité', 'PRO-SEC-08'],
    ['Plan de continuité d’activité', 'qualité', 'PRO-QUA-09'],
  ];
  const procedures: Procedure[] = procTitles.map(([title, category, code], i) => ({
    id: `${tid}-pro-${i + 1}`, tenantId: tid, code, title, category, owner: i % 2 ? compliance.id : director.id, version: `${r.int(1, 3)}.${r.int(0, 4)}`,
    status: i === 6 ? 'review' : i === 8 ? 'draft' : 'active', reviewAt: dateOnly(addDays(today, r.int(-10, 160))), updatedAt: dateOnly(addDays(today, -r.int(5, 200))),
  }));
  const ncSeed: [string, NonConformity['severity'], NonConformity['source'], NonConformity['status']][] = [
    ['Déclaration déposée hors délai', 'high', 'douane', 'action'], ['Documents archivés incomplets', 'medium', 'audit interne', 'analysis'],
    ['Écart de facturation constaté par le client', 'medium', 'client', 'open'], ['Habilitation portuaire expirée pour un agent', 'high', 'contrôle', 'action'],
    ['Procédure de validation non respectée', 'low', 'audit interne', 'closed'], ['Incident de sécurité sur site de stockage', 'critical', 'incident', 'analysis'],
  ];
  const nonConformities: NonConformity[] = ncSeed.map(([title, severity, source, status], i) => ({
    id: `${tid}-nc-${i + 1}`, tenantId: tid, reference: `NC-${year}-${String(i + 1).padStart(3, '0')}`, title, description: `${title}. Analyse des causes et traitement en cours.`,
    severity, status, source, detectedAt: dateOnly(addDays(today, -r.int(4, 60))), dueAt: dateOnly(addDays(today, r.int(-5, 40))), ownerId: [compliance, manager, director, finance][i % 4].id,
    shipmentId: i % 2 === 0 ? shipments[(i * 4 + 5) % shipments.length].id : undefined,
  }));
  const controls: Control[] = [
    ['Rapprochement documents / déclarations', 'hebdomadaire', 'Douane'], ['Revue des dépenses > 1,5 M FCFA', 'hebdomadaire', 'Finance'], ['Contrôle des habilitations utilisateurs', 'mensuel', 'Accès'],
    ['Vérification des échéances documentaires', 'quotidien', 'Documents'], ['Audit des dossiers sensibles', 'mensuel', 'Opérations'], ['Contrôle des scellés et conteneurs', 'hebdomadaire', 'Terrain'], ['Revue des créances > 60 jours', 'mensuel', 'Finance'],
  ].map(([title, frequency, scope], i) => ({
    id: `${tid}-ctl-${i + 1}`, tenantId: tid, title, frequency: frequency as Control['frequency'], scope, ownerId: [compliance, finance, admin, compliance, director, manager, finance][i].id,
    lastRunAt: dateOnly(addDays(today, -r.int(1, 25))), nextRunAt: dateOnly(addDays(today, r.int(1, 20))), result: r.weighted<Control['result']>([['pass', 55], ['partial', 25], ['fail', 12], ['planned', 8]]),
  }));
  const actionPlans: ActionPlan[] = [
    ['Former les agents à la double lecture des déclarations', 1], ['Mettre à jour le registre d’archivage', 2], ['Renouveler les habilitations portuaires', 4], ['Revoir le circuit de validation des surestaries', 3], ['Sécuriser l’entrepôt (contrôle d’accès)', 6],
  ].map(([title, nc], i) => {
    const due = addDays(today, r.int(-8, 45));
    const progress = r.int(10, 95);
    return {
      id: `${tid}-ap-${i + 1}`, tenantId: tid, title: title as string, nonConformityId: `${tid}-nc-${nc}`, ownerId: [compliance, manager, director, finance, admin][i].id, dueAt: dateOnly(due), progress,
      status: due < today ? 'late' : progress > 50 ? 'in_progress' : 'planned',
    } as ActionPlan;
  });
  const hab: [string, User, number][] = [
    ['Agrément commissionnaire en douane', director, 220], ['Habilitation portuaire (accès zone sous douane)', manager, 25], ['Certification marchandises dangereuses (ADR)', fieldAgents[0] ?? manager, -12],
    ['Habilitation à signer les déclarations', manager, 140], ['Carte professionnelle de transitaire', byRole('transit_agent')[0] ?? manager, 48], ['Accès plateforme douane (guichet unique)', finance, 300],
  ];
  const habilitations: Habilitation[] = hab.map(([label, user, days], i) => ({
    id: `${tid}-hab-${i + 1}`, tenantId: tid, userId: user.id, label, issuedBy: 'Autorité compétente', issuedAt: dateOnly(addDays(today, days - 365)), expiresAt: dateOnly(addDays(today, days)),
    status: days < 0 ? 'expired' : days < 60 ? 'expiring' : 'valid',
  }));
  // documents de conformité (hors dossier) — certains arrivent à expiration
  [['Assurance responsabilité civile transitaire', 28], ['Agrément douane — attestation', 74], ['Certificat ISO 9001', 160], ['Contrat cadre transporteur', 12]].forEach(([name, days], i) => {
    documents.push({
      id: nid('doc'), tenantId: tid, name: `${name}.pdf`, kind: 'insurance', status: (days as number) < 30 ? 'valid' : 'valid', sizeKb: 400 + i * 80,
      uploadedBy: compliance.id, uploadedAt: stamp(addDays(today, -200), 9), expiresAt: dateOnly(addDays(today, days as number)), clientVisible: false,
    });
  });

  /* ---- audit initial */
  const audit: AuditEvent[] = [];
  const auditActions: [string, string, string, AuditEvent['result'], string][] = [
    ['Connexion', 'session', 'Session', 'success', 'Authentification réussie'], ['Création de dossier', 'dossier', '', 'success', 'Via assistant de création'], ['Changement de statut', 'dossier', '', 'success', 'Statut mis à jour'],
    ['Validation de dépense', 'dépense', '', 'success', 'Niveau 1 approuvé'], ['Export de liste', 'dossiers', 'Liste des dossiers', 'success', 'Export CSV'], ['Modification de document', 'document', '', 'success', 'Statut du document modifié'],
    ['Accès refusé', 'finance', 'Module Finance', 'denied', 'Permission finance:read manquante'], ['Consultation de facture', 'facture', '', 'success', 'Consultation'], ['Ajout de commentaire', 'dossier', '', 'success', 'Commentaire ajouté'],
  ];
  const actors = users.filter((u) => u.roleKey !== 'external_client');
  for (let i = 0; i < 46; i++) {
    const a = r.pick(auditActions);
    const u = r.pick(actors);
    const s = r.pick(shipments);
    audit.push({
      id: `${tid}-aud-${i + 1}`, tenantId: tid, at: new Date(now.getTime() - r.int(20, 22 * 24 * 60) * 60_000).toISOString(), userId: u.id, userName: `${u.firstName} ${u.lastName}`,
      roleLabel: ROLE_BY_KEY[u.roleKey].label, action: a[0], resourceType: a[1], resourceId: a[2] ? a[2] : s.id, resourceLabel: a[2] ? a[2] : s.reference, result: a[3], context: a[4],
      ip: `41.${r.int(66, 99)}.${r.int(1, 250)}.${r.int(1, 250)}`,
    });
  }
  audit.sort((a, b) => b.at.localeCompare(a.at));

  /* ---- notifications */
  const notifications: AppNotification[] = [];
  const lateShipments = shipments.filter((s) => lateOrOpen(s) && s.dueAt < dateOnly(today));
  lateShipments.slice(0, 3).forEach((s, i) => notifications.push({ id: nid('nt'), tenantId: tid, title: `Dossier en retard : ${s.reference}`, body: `L’échéance du ${s.dueAt} est dépassée.`, at: stamp(addDays(today, -i), 8, 30), read: i > 0, level: 'danger', link: `/app/operations/shipments/${s.id}` }));
  pendingExpenses.slice(0, 2).forEach((e, i) => notifications.push({ id: nid('nt'), tenantId: tid, title: 'Validation en attente', body: `${e.label} — ${(e.amountXof / 1e6).toFixed(2)} M FCFA`, at: stamp(addDays(today, -i), 9, 10), read: false, level: 'warning', link: '/app/compliance/validations' }));
  notifications.push({ id: nid('nt'), tenantId: tid, title: 'Bienvenue sur Kyao Nexus', body: 'Votre espace est prêt. Explorez les modules depuis le menu de gauche.', at: stamp(addDays(today, -5), 8), read: true, level: 'info' });
  clients.slice(0, 2).forEach((c) => {
    shipments.filter((s) => s.clientId === c.id && s.status !== 'draft').slice(-3).forEach((s, i) => notifications.push({
      id: nid('nt'), tenantId: tid, clientId: c.id, title: `Mise à jour — ${s.reference}`, body: `Statut : ${s.status === 'closed' ? 'dossier clôturé' : s.status === 'delivered' ? 'livré' : 'en cours de traitement'}.`,
      at: stamp(addDays(today, -i - 1), 10), read: i > 0, level: i === 0 ? 'success' : 'info', link: `/portal/shipments/${s.id}`,
    }));
  });

  /* ---- exécutions d'agents IA (simulées) */
  const agentRuns: AgentRun[] = [];
  const agentTasks: [AgentRun['agentKey'], string, string][] = [
    ['transit', 'Analyse des dossiers à risque de retard', '3 dossiers signalés à l’équipe transit'], ['transit', 'Relance automatique des pièces manquantes', '5 relances rédigées, en attente de validation'],
    ['document', 'Extraction de champs — facture commerciale', '14 champs extraits, 1 incohérence détectée'], ['document', 'Rapprochement connaissement / liste de colisage', 'Écart de poids détecté (180 kg)'],
    ['customer', 'Rédaction d’un message de suivi client', 'Message prêt à envoyer à 2 clients'], ['customer', 'Résumé des réclamations ouvertes', '4 réclamations, 1 prioritaire'],
    ['finance', 'Détection de dépenses inhabituelles', '2 dépenses supérieures à la médiane du fournisseur'], ['finance', 'Prévision de trésorerie à 30 jours', 'Encaissements attendus : 41,2 M FCFA'],
    ['commercial', 'Qualification des demandes de devis', '3 devis priorisés selon la probabilité de gain'], ['commercial', 'Suggestion de relance commerciale', '2 clients inactifs depuis 60 jours'],
    ['management', 'Synthèse hebdomadaire de direction', 'Rapport généré — marge brute stable'], ['management', 'Alertes de performance par agence', '1 agence sous l’objectif de délai'],
  ];
  agentTasks.forEach(([agentKey, task, outcome], i) => agentRuns.push({
    id: `${tid}-run-${i + 1}`, tenantId: tid, agentKey, at: new Date(now.getTime() - (i * 53 + 12) * 60_000).toISOString(), task, outcome, durationMs: r.int(900, 9000),
    status: i === 3 ? 'warning' : 'success',
  }));

  const tenant: Tenant = {
    id: bp.id, slug: bp.slug, name: bp.name, legalName: bp.legalName, shortName: bp.shortName, plan: bp.plan, status: bp.status, country: bp.country, city: bp.city,
    address: bp.address, phone: bp.phone, email: bp.email, website: bp.website, taxId: bp.taxId, rccm: bp.rccm, currency: 'XOF',
    branding: { monogram: bp.monogram, logoUrl: null, primaryColor: bp.primary, secondaryColor: bp.secondary }, modules: bp.modules, usersLimit: bp.usersLimit,
    notificationSettings: { emailOnDelay: true, emailOnInvoiceOverdue: true, pushOnStatusChange: true, dailyDigest: bp.plan !== 'starter', clientNotifications: true },
    agencies, createdAt: bp.createdAt, mrrXof: bp.mrr || plan.priceMonthlyXof,
  };

  return {
    tenant,
    data: {
      users, clients, partners, shipments, timeline, comments, documents, expenses, invoices, incidents, quotes, claims, notifications, interventions,
      procedures, validations, nonConformities, controls, actionPlans, habilitations, audit, agentRuns,
    },
  };
}

/* ------------------------------------------------------- helpers métier */

function clientsProspectIndex(n: number): number { return n - 1; }
function clientName(clients: Client[], id: string): string { return clients.find((c) => c.id === id)?.name ?? ''; }
function originKey(code: string): string {
  return Object.keys(PLACES).find((k) => PLACES[k].code === code) ?? 'abidjan';
}

function pickGoods(r: Rand, type: OperationType): GoodsSeed {
  if (type === 'import') return r.pick(IMPORT_GOODS);
  if (type === 'export') return r.pick(EXPORT_GOODS);
  if (type === 'transit') return r.pick([...IMPORT_GOODS.slice(0, 6), ...TRANSPORT_GOODS]);
  return r.pick(TRANSPORT_GOODS);
}

function leadDays(mode: TransportMode, from: string, to: string): number {
  if (mode === 'air') return 5;
  if (mode === 'sea') {
    const far = ['shanghai', 'guangzhou', 'mumbai', 'santos', 'dubai'].some((k) => k === from || k === to);
    return far ? 34 : 19;
  }
  const near = ['abidjan', 'sanpedro', 'bouake', 'yamoussoukro'].includes(from) && ['abidjan', 'sanpedro', 'bouake', 'yamoussoukro'].includes(to);
  if (near) return 3;
  return ['bamako', 'niamey', 'ouagadougou', 'bobo'].includes(to) ? 7 : 5;
}

function fractionFor(status: ShipmentStatus, r: Rand): number {
  switch (status) {
    case 'draft': return 0;
    case 'opened': return 0.02 + r.float() * 0.08;
    case 'on_hold': return 0.1 + r.float() * 0.3;
    case 'in_transit': return 0.2 + r.float() * 0.55;
    case 'arrived': return 0.8 + r.float() * 0.12;
    case 'customs': return 0.88 + r.float() * 0.12;
    case 'released': return 1.0 + r.float() * 0.08;
    case 'unloading': return 1.04 + r.float() * 0.08;
    case 'delivered': return 1.1 + r.float() * 0.15;
    case 'closed': return 1.5 + r.float() * 3.2;
    case 'cancelled': return 0.05;
  }
}

function incotermFor(route: RouteSeed, r: Rand): string {
  if (route.mode === 'road') return r.pick(['DAP', 'EXW', 'DAP']);
  return route.type === 'export' ? r.pick(['FOB', 'CIF', 'FOB']) : r.pick(['CIF', 'FOB', 'CFR']);
}

function carrierFor(mode: TransportMode, partners: Partner[], r: Rand): string {
  if (mode === 'sea') return r.pick(['MV Ebrié Star', 'MV Gulf of Guinea', 'MV Nordic Falcon', 'MV Bandama', 'MV Sassandra Spirit', 'MV Atlantic Pearl']);
  if (mode === 'air') return r.pick(['EuroAfrica Air Cargo', 'Sahel Air Fret']);
  const hauliers = partners.filter((p) => p.category === 'transporteur');
  return hauliers.length ? r.pick(hauliers).name : 'Transporteur partenaire';
}

function transportRefFor(mode: TransportMode, r: Rand, year: number): string {
  if (mode === 'sea') return `OLCI${r.int(10000000, 99999999)}`;
  if (mode === 'air') return `057-${r.int(10000000, 99999999)}`;
  return `CMR-${year}-${r.int(1000, 9999)}`;
}

function regimeFor(type: OperationType): string {
  return { import: 'IM4 — Mise à la consommation', export: 'EX1 — Exportation définitive', transit: 'T1 — Transit international', transport: 'Transport national' }[type];
}

interface ExpenseTemplate { label: string; category: ExpenseCategory; amount: number; supplier: string }

function expenseTemplates(s: Shipment, r: Rand): ExpenseTemplate[] {
  const out: ExpenseTemplate[] = [];
  const v = s.valueXof;
  if (s.type === 'import' || s.type === 'transit') {
    out.push({ label: 'Droits et taxes de douane', category: 'douane', amount: Math.round((v * r.range(0.08, 0.22, 0.01)) / 1000) * 1000, supplier: 'Direction Générale des Douanes' });
  } else if (s.type === 'export') {
    out.push({ label: 'Taxes et redevances à l’export', category: 'douane', amount: r.range(250_000, 1_300_000, 5000), supplier: 'Direction Générale des Douanes' });
  }
  if (s.mode === 'sea') {
    out.push({ label: 'Frais de manutention portuaire (THC)', category: 'port', amount: r.range(380_000, 1_450_000, 5000), supplier: 'Terminal à conteneurs' });
    out.push({ label: 'Surestaries / détention conteneur', category: 'port', amount: r.range(150_000, 2_800_000, 5000), supplier: 'Compagnie maritime' });
  }
  if (s.mode === 'air') out.push({ label: 'Frais d’escale aéroportuaire', category: 'manutention', amount: r.range(180_000, 640_000, 5000), supplier: 'Handling aéroport' });
  out.push({ label: 'Transport et acheminement', category: 'transport', amount: r.range(250_000, s.mode === 'road' ? 4_200_000 : 2_300_000, 5000), supplier: 'Transporteur partenaire' });
  out.push({ label: 'Manutention et déchargement', category: 'manutention', amount: r.range(80_000, 460_000, 5000), supplier: 'Manutentionnaire' });
  out.push({ label: 'Assurance marchandise', category: 'assurance', amount: Math.round((v * 0.0025) / 1000) * 1000, supplier: 'Assurance transport' });
  out.push({ label: 'Stockage temporaire', category: 'stockage', amount: r.range(100_000, 900_000, 5000), supplier: 'Entrepôt sous douane' });
  out.push({ label: 'Frais bancaires et documentaires', category: 'frais bancaires', amount: r.range(40_000, 130_000, 5000), supplier: 'Banque' });
  return out;
}
