import { Injectable, inject } from '@angular/core';
import { NexusDocument, Shipment } from '../../../core/models/operations.model';
import { PLACES } from '../../../core/data/seed-catalog';
import { OperationsService, todayIso } from '../../../core/services/operations.service';
import { DOC_TYPES, DOC_TYPE_BY_KIND, IntelDocKind, Truth } from './document-catalog';
import { DocAnalysis, DocIssue, ExtractedField } from './document-analysis.types';

const SUPPLIERS: Record<string, string[]> = {
  Chine: ['Shenzhen Hengda Trading Co. Ltd', 'Guangzhou Sunrise Export Co.', 'Ningbo Tianyi Import & Export'],
  Inde: ['Mumbai Agro Exports Pvt Ltd', 'Gujarat Industrial Supplies'],
  France: ['Lambert Industries SAS', 'Comptoir Européen de Négoce'],
  'Pays-Bas': ['Rotterdam Fresh BV', 'Holland Agri Trading BV'],
  Turquie: ['Istanbul Metal Sanayi A.Ş.', 'Anatolia Trading A.Ş.'],
};
const DEFAULT_SUPPLIERS = ['Global Sourcing International Ltd', 'Trans-Continental Trading SA'];
const VESSELS = ['MSC Aurora V.214E', 'CMA CGM Libreville V.087W', 'Maersk Sebarok V.302E', 'Hapag Lloyd Dakar V.119E'];

const hash = (text: string): number => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
};
/** Générateur pseudo-aléatoire déterministe : un même fichier donne toujours la même analyse. */
const rng = (seed: number): (() => number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const norm = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export const toNumber = (v: string): number => Number(v.replace(/\s/g, '').replace(',', '.').replace(/[^\d.-]/g, ''));
const fmt = (v: number): string => v.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
const addDays = (iso: string, days: number): string => new Date(Date.parse(`${iso}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const clampToday = (iso: string): string => (iso > todayIso() ? todayIso() : iso);

/**
 * Moteur d'analyse documentaire — **simulation** : aucun OCR ni modèle réel. Le type est deviné à partir du nom du fichier
 * (ou du type indiqué), puis les champs sont dérivés des dossiers réels du tenant avec quelques écarts volontaires
 * (poids, colis, champ illisible) pour illustrer la détection d'incohérences et la validation humaine.
 */
@Injectable({ providedIn: 'root' })
export class DocumentEngineService {
  private readonly ops = inject(OperationsService);

  detectKind(fileName: string, declared: IntelDocKind | 'auto', rand: () => number): { kind: IntelDocKind; confidence: number; source: string; notes: string[] } {
    const name = norm(fileName);
    const byName = DOC_TYPES.find((d) => d.keywords.test(name));
    if (declared !== 'auto') {
      const notes = byName && byName.kind !== declared ? [`Le nom du fichier évoque plutôt : ${byName.label.toLowerCase()}. Le type indiqué a été retenu.`] : [];
      return { kind: declared, confidence: byName && byName.kind !== declared ? 0.81 : 0.97, source: 'Type indiqué par l’utilisateur', notes };
    }
    if (byName) return { kind: byName.kind, confidence: 0.93 + rand() * 0.05, source: 'Nom du fichier et structure du document', notes: [] };
    const guess = DOC_TYPES[Math.floor(rand() * DOC_TYPES.length)];
    return { kind: guess.kind, confidence: 0.62 + rand() * 0.1, source: 'Analyse de la mise en page (confiance limitée)', notes: ['Le nom du fichier n’indique pas le type : vérifiez la classification avant validation.'] };
  }

  analyse(input: { name: string; sizeKb: number; declared: IntelDocKind | 'auto' }): DocAnalysis {
    const rand = rng(hash(`${input.name}|${input.sizeKb}|${this.ops.shipments().length}`));
    const det = this.detectKind(input.name, input.declared, rand);
    const def = DOC_TYPE_BY_KIND[det.kind];

    const refMatch = /([a-z]{2,4})[-_\s]?(\d{4})[-_\s]?(\d{1,4})/i.exec(input.name);
    const byRef = refMatch ? this.ops.shipmentByRef(`${refMatch[1].toUpperCase()}-${refMatch[2]}-${refMatch[3].padStart(3, '0')}`) : undefined;
    const open = this.ops.liveShipments().filter((s) => !['draft', 'closed', 'cancelled'].includes(s.status));
    const lacking = open.filter((s) => !this.ops.documentsFor(s.id).some((d) => d.kind === det.kind && d.status === 'valid'));
    const pool = lacking.length ? lacking : open.length ? open : this.ops.liveShipments();
    const template = byRef ?? (pool.length ? pool[Math.floor(rand() * pool.length)] : undefined);
    const wantsCreate = !byRef && (rand() < 0.3 || !template);
    const mode = wantsCreate ? 'create' : 'update';

    const truth = this.buildTruth(det.kind, template, rand, mode === 'create');
    const fields = def.fields.map<ExtractedField>((f) => ({
      key: f.key, label: f.label, format: f.format, required: f.required, unit: f.unit, shipmentKey: f.shipmentKey, value: f.source(truth), confidence: 0.88 + rand() * 0.11,
    }));
    this.degrade(fields, mode === 'update', rand);

    return {
      id: `ana-${Date.now()}-${Math.floor(rand() * 1e4)}`, fileName: input.name, sizeKb: input.sizeKb, at: new Date().toISOString(), kind: det.kind, kindConfidence: Math.min(0.99, det.confidence),
      kindSource: det.source, fields, notes: det.notes, suggestedMode: mode, matchedShipmentId: mode === 'update' ? template?.id : undefined,
      matchScore: mode === 'update' ? (byRef ? 0.98 : 0.84 + rand() * 0.1) : 0.31 + rand() * 0.12, suggestedClientId: template?.clientId, truth, status: 'review',
    };
  }

  /** Champs obligatoires restés vides (recalculé à chaque correction de l'utilisateur). */
  missing(fields: ExtractedField[], values: Record<string, string>): ExtractedField[] {
    return fields.filter((f) => f.required && !(values[f.key] ?? '').trim());
  }

  /** Contrôles de cohérence entre les valeurs (éventuellement corrigées) et le dossier ciblé. */
  check(a: DocAnalysis, values: Record<string, string>, shipment: Shipment | undefined, docs: NexusDocument[]): DocIssue[] {
    const out: DocIssue[] = [];
    const push = (i: Omit<DocIssue, 'id'>): void => { out.push({ ...i, id: `${i.fieldKey ?? 'doc'}-${out.length}` }); };
    const today = todayIso();

    for (const f of a.fields) {
      const v = (values[f.key] ?? '').trim();
      if (!v) continue;
      if (f.format === 'number' && Number.isNaN(toNumber(v))) push({ severity: 'danger', title: `${f.label} : valeur non numérique`, detail: `« ${v} » ne peut pas être interprété comme un nombre.`, fieldKey: f.key });
      if (f.format === 'date' && v > today && a.kind !== 'delivery_note') push({ severity: 'warning', title: `${f.label} dans le futur`, detail: `La date ${v} est postérieure à aujourd’hui.`, fieldKey: f.key });
    }
    const gross = toNumber(values['weightKg'] ?? ''); const net = toNumber(values['netWeightKg'] ?? '');
    if (net > 0 && gross > 0 && net > gross) push({ severity: 'danger', title: 'Poids net supérieur au poids brut', detail: `${fmt(net)} kg net pour ${fmt(gross)} kg brut.`, fieldKey: 'netWeightKg' });

    if (!shipment) return out;
    for (const f of a.fields) {
      const raw = (values[f.key] ?? '').trim();
      if (!raw || !f.shipmentKey) continue;
      const ref = shipment[f.shipmentKey];
      if (ref === undefined || ref === '' || ref === null) continue;
      if (typeof ref === 'number') {
        const ext = toNumber(raw);
        if (Number.isNaN(ext) || !ref) continue;
        const gap = Math.abs(ext - ref) / ref;
        if (gap > 0.01) push({ severity: gap > 0.05 ? 'danger' : 'warning', title: `${f.label} différent du dossier`, detail: `Document : ${fmt(ext)} ${f.unit ?? ''} · ${shipment.reference} : ${fmt(ref)} ${f.unit ?? ''} (${ext > ref ? '+' : ''}${(((ext - ref) / ref) * 100).toFixed(1).replace('.', ',')} %).`, fieldKey: f.key });
      } else {
        const a1 = norm(raw); const b1 = norm(String(ref));
        const same = f.key === 'goods' ? a1.includes(b1) || b1.includes(a1) : a1 === b1;
        if (!same) push({ severity: f.key === 'containerNo' ? 'danger' : 'warning', title: `${f.label} différent du dossier`, detail: `Document : « ${raw} » · ${shipment.reference} : « ${ref} ».`, fieldKey: f.key });
      }
    }
    const client = norm(this.ops.clientName(shipment.clientId));
    for (const key of ['buyer', 'consignee', 'importer', 'receiver']) {
      const v = (values[key] ?? '').trim();
      if (v && client !== '—' && !norm(v).includes(client) && !client.includes(norm(v))) push({ severity: 'warning', title: 'Destinataire différent du client du dossier', detail: `Document : « ${v} » · dossier : « ${this.ops.clientName(shipment.clientId)} ».`, fieldKey: key });
    }
    if (a.kind === 'delivery_note' && (values['date'] ?? '') && values['date'] < shipment.openedAt) push({ severity: 'warning', title: 'Livraison antérieure à l’ouverture du dossier', detail: `Livraison le ${values['date']}, dossier ouvert le ${shipment.openedAt}.`, fieldKey: 'date' });
    const dup = docs.find((d) => d.kind === a.kind && d.status === 'valid');
    if (dup) push({ severity: 'info', title: 'Document déjà présent sur le dossier', detail: `« ${dup.name} » est déjà valide : le nouveau fichier le remplacera.` });
    return out;
  }

  /* ---------------------------------------------------------------- génération */

  private buildTruth(kind: IntelDocKind, s: Shipment | undefined, rand: () => number, jitter: boolean): Truth {
    const year = new Date().getFullYear();
    const origin = s?.origin ?? PLACES['shanghai'];
    const destination = s?.destination ?? PLACES['abidjan'];
    const suppliers = SUPPLIERS[origin.country] ?? DEFAULT_SUPPLIERS;
    const j = (v: number): number => (jitter ? Math.round(v * (0.85 + rand() * 0.3)) : v);
    const opened = s?.openedAt ?? addDays(todayIso(), -6);
    const weight = j(s?.weightKg ?? 12_400);
    const date = clampToday({
      commercial_invoice: addDays(opened, -8), bill_of_lading: addDays(opened, -3), packing_list: addDays(opened, -9), declaration: addDays(opened, 3), delivery_note: s?.eta ?? todayIso(),
    }[kind]);
    const carrierCode = (s?.carrier ?? 'MSC').replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase().padEnd(3, 'X');
    const docNo = {
      commercial_invoice: `FAC-${year}-${100 + Math.floor(rand() * 899)}`, bill_of_lading: s?.transportRef || `${carrierCode}U${1_000_000 + Math.floor(rand() * 8_999_999)}`, packing_list: `PL-${year}-${100 + Math.floor(rand() * 899)}`,
      declaration: s?.declarationNo ?? `C ${year} ${10_000 + Math.floor(rand() * 89_999)}`, delivery_note: `BL-${year}-${100 + Math.floor(rand() * 899)}`,
    }[kind];
    return {
      docNo, date, client: s ? this.ops.clientName(s.clientId) : 'Client à identifier', supplier: suppliers[Math.floor(rand() * suppliers.length)], goods: s?.goods ?? 'Marchandises diverses',
      hsCode: s?.hsCode || '8479.89', packages: j(s?.packages ?? 120), weightKg: weight, netWeightKg: Math.round(weight * 0.93), volumeM3: Math.round((jitter ? (s?.volumeM3 ?? 40) * (0.85 + rand() * 0.3) : s?.volumeM3 ?? 40) * 10) / 10,
      containerNo: s?.containerNo ?? '', incoterm: s?.incoterm ?? 'CIF', carrier: s?.carrier ?? 'MSC', vessel: VESSELS[Math.floor(rand() * VESSELS.length)], customsRegime: s?.customsRegime ?? 'IM4 — Mise à la consommation',
      valueXof: j(s?.valueXof ?? 18_000_000), origin, destination, declarationNo: s?.declarationNo ?? docNo, eta: s?.eta ?? addDays(todayIso(), 10), type: s?.type ?? 'import', mode: s?.mode ?? 'sea', priority: s?.priority ?? 'normal',
    };
  }

  /** Introduit des défauts réalistes : écart de poids/colis/conteneur, champ illisible, champ à faible confiance. */
  private degrade(fields: ExtractedField[], isUpdate: boolean, rand: () => number): void {
    const by = (key: string): ExtractedField | undefined => fields.find((f) => f.key === key);
    const roll = rand();
    if (isUpdate) {
      const weight = by('weightKg'); const packages = by('packages'); const container = by('containerNo');
      if (roll < 0.35 && weight) { weight.value = String(Math.round(toNumber(weight.value) * (1.03 + rand() * 0.05))); weight.confidence = 0.8 + rand() * 0.08; }
      else if (roll < 0.55 && packages) { packages.value = String(toNumber(packages.value) + 2 + Math.floor(rand() * 7)); packages.confidence = 0.78 + rand() * 0.08; }
      else if (roll < 0.7 && container?.value) { container.value = container.value.slice(0, -1) + String((Number(container.value.slice(-1)) + 3) % 10); container.confidence = 0.74 + rand() * 0.06; }
    }
    const candidates = fields.filter((f) => f.required && f.key !== 'docNo' && f.value);
    if (rand() < 0.45 && candidates.length > 2) {
      const f = candidates[Math.floor(rand() * candidates.length)];
      f.value = ''; f.confidence = 0.22 + rand() * 0.1;
    }
    const weak = fields.filter((f) => f.value && f.confidence > 0.85);
    if (weak.length) weak[Math.floor(rand() * weak.length)].confidence = 0.58 + rand() * 0.14;
  }
}
