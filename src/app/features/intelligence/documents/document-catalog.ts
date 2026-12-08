import { DocumentKind, Place, Priority, TransportMode, OperationType } from '../../../core/models/operations.model';

/** Les 5 types de documents que « Document Intelligence » sait reconnaître. */
export type IntelDocKind = Extract<DocumentKind, 'commercial_invoice' | 'bill_of_lading' | 'packing_list' | 'declaration' | 'delivery_note'>;

/** Attributs d'un dossier qu'une extraction peut mettre à jour. */
export type ShipmentMapKey = 'weightKg' | 'packages' | 'volumeM3' | 'containerNo' | 'hsCode' | 'valueXof' | 'incoterm' | 'declarationNo' | 'customsRegime' | 'transportRef' | 'goods';

/** « Vérité » métier simulée dont sont tirées les valeurs extraites (copie d'un dossier du tenant, éventuellement altérée). */
export interface Truth {
  docNo: string;
  date: string;
  client: string;
  supplier: string;
  goods: string;
  hsCode: string;
  packages: number;
  weightKg: number;
  netWeightKg: number;
  volumeM3: number;
  containerNo: string;
  incoterm: string;
  carrier: string;
  vessel: string;
  customsRegime: string;
  valueXof: number;
  origin: Place;
  destination: Place;
  declarationNo: string;
  eta: string;
  type: OperationType;
  mode: TransportMode;
  priority: Priority;
}

export type FieldFormat = 'text' | 'number' | 'date';

export interface FieldDef {
  key: string;
  label: string;
  format: FieldFormat;
  required: boolean;
  unit?: string;
  shipmentKey?: ShipmentMapKey;
  source: (t: Truth) => string;
}

export interface DocTypeDef {
  kind: IntelDocKind;
  label: string;
  icon: string;
  description: string;
  /** Mots-clés du nom de fichier qui évoquent ce type. */
  keywords: RegExp;
  sample: string;
  fields: FieldDef[];
}

const n = (v: number): string => String(Math.round(v));

const F = (key: string, label: string, format: FieldFormat, required: boolean, source: (t: Truth) => string, extra: Partial<FieldDef> = {}): FieldDef => ({ key, label, format, required, source, ...extra });

export const DOC_TYPES: DocTypeDef[] = [
  {
    kind: 'commercial_invoice', label: 'Facture commerciale', icon: 'receipt', description: 'Valeur, vendeur, acheteur, incoterm', keywords: /(facture|invoice|\binv\b|\bfac\b)/i, sample: 'Facture_commerciale_export.pdf',
    fields: [
      F('docNo', 'N° de facture', 'text', true, (t) => t.docNo),
      F('date', 'Date de facture', 'date', true, (t) => t.date),
      F('seller', 'Vendeur / expéditeur', 'text', true, (t) => t.supplier),
      F('buyer', 'Acheteur', 'text', true, (t) => t.client),
      F('goods', 'Désignation des marchandises', 'text', true, (t) => t.goods, { shipmentKey: 'goods' }),
      F('hsCode', 'Code SH', 'text', true, (t) => t.hsCode, { shipmentKey: 'hsCode' }),
      F('packages', 'Nombre de colis', 'number', false, (t) => n(t.packages), { shipmentKey: 'packages' }),
      F('incoterm', 'Incoterm', 'text', true, (t) => t.incoterm, { shipmentKey: 'incoterm' }),
      F('valueXof', 'Montant total', 'number', true, (t) => n(t.valueXof), { unit: 'FCFA', shipmentKey: 'valueXof' }),
    ],
  },
  {
    kind: 'bill_of_lading', label: 'Connaissement maritime', icon: 'ship', description: 'Navire, ports, conteneur, poids brut', keywords: /(connaissement|bill|\bbl\b|\bb-l\b|lading|\bbol\b)/i, sample: 'Connaissement_BL_maritime.pdf',
    fields: [
      F('docNo', 'N° de connaissement', 'text', true, (t) => t.docNo, { shipmentKey: 'transportRef' }),
      F('date', 'Date d’embarquement', 'date', true, (t) => t.date),
      F('vessel', 'Navire / voyage', 'text', false, (t) => t.vessel),
      F('pol', 'Port de chargement', 'text', true, (t) => t.origin.city),
      F('pod', 'Port de déchargement', 'text', true, (t) => t.destination.city),
      F('shipper', 'Chargeur', 'text', true, (t) => t.supplier),
      F('consignee', 'Destinataire', 'text', true, (t) => t.client),
      F('containerNo', 'N° de conteneur', 'text', false, (t) => t.containerNo, { shipmentKey: 'containerNo' }),
      F('packages', 'Nombre de colis', 'number', true, (t) => n(t.packages), { shipmentKey: 'packages' }),
      F('weightKg', 'Poids brut', 'number', true, (t) => n(t.weightKg), { unit: 'kg', shipmentKey: 'weightKg' }),
    ],
  },
  {
    kind: 'packing_list', label: 'Liste de colisage', icon: 'package', description: 'Colis, poids, volume, désignation', keywords: /(colisage|packing|\bpl\b|\bpkl\b)/i, sample: 'Liste_de_colisage.pdf',
    fields: [
      F('docNo', 'N° de liste de colisage', 'text', true, (t) => t.docNo),
      F('date', 'Date', 'date', true, (t) => t.date),
      F('goods', 'Désignation des marchandises', 'text', true, (t) => t.goods, { shipmentKey: 'goods' }),
      F('packages', 'Nombre de colis', 'number', true, (t) => n(t.packages), { shipmentKey: 'packages' }),
      F('weightKg', 'Poids brut', 'number', true, (t) => n(t.weightKg), { unit: 'kg', shipmentKey: 'weightKg' }),
      F('netWeightKg', 'Poids net', 'number', false, (t) => n(t.netWeightKg), { unit: 'kg' }),
      F('volumeM3', 'Volume', 'number', false, (t) => t.volumeM3.toFixed(1), { unit: 'm³', shipmentKey: 'volumeM3' }),
      F('containerNo', 'N° de conteneur', 'text', false, (t) => t.containerNo, { shipmentKey: 'containerNo' }),
    ],
  },
  {
    kind: 'declaration', label: 'Déclaration en douane', icon: 'landmark', description: 'Régime, code SH, valeur en douane, droits', keywords: /(declaration|déclaration|\bdum\b|douane|customs)/i, sample: 'Declaration_en_douane.pdf',
    fields: [
      F('docNo', 'N° de déclaration', 'text', true, (t) => t.declarationNo, { shipmentKey: 'declarationNo' }),
      F('date', 'Date de déclaration', 'date', true, (t) => t.date),
      F('importer', 'Importateur / déclarant', 'text', true, (t) => t.client),
      F('regime', 'Régime douanier', 'text', true, (t) => t.customsRegime, { shipmentKey: 'customsRegime' }),
      F('office', 'Bureau de douane', 'text', false, (t) => `Bureau de ${t.destination.city}`),
      F('hsCode', 'Code SH', 'text', true, (t) => t.hsCode, { shipmentKey: 'hsCode' }),
      F('valueXof', 'Valeur en douane', 'number', true, (t) => n(t.valueXof), { unit: 'FCFA', shipmentKey: 'valueXof' }),
      F('duties', 'Droits et taxes', 'number', false, (t) => n(t.valueXof * 0.22), { unit: 'FCFA' }),
      F('weightKg', 'Poids brut', 'number', false, (t) => n(t.weightKg), { unit: 'kg', shipmentKey: 'weightKg' }),
    ],
  },
  {
    kind: 'delivery_note', label: 'Bon de livraison', icon: 'truck', description: 'Livraison, réception, réserves', keywords: /(livraison|delivery|\bbon\b|\bpod\b)/i, sample: 'Bon_de_livraison_signe.pdf',
    fields: [
      F('docNo', 'N° de bon de livraison', 'text', true, (t) => t.docNo),
      F('date', 'Date de livraison', 'date', true, (t) => t.eta),
      F('receiver', 'Destinataire', 'text', true, (t) => t.client),
      F('place', 'Lieu de livraison', 'text', true, (t) => t.destination.city),
      F('packages', 'Colis livrés', 'number', true, (t) => n(t.packages), { shipmentKey: 'packages' }),
      F('containerNo', 'N° de conteneur', 'text', false, (t) => t.containerNo, { shipmentKey: 'containerNo' }),
      F('signedBy', 'Réceptionnaire', 'text', false, (t) => `Réception ${t.client}`),
      F('reserves', 'Réserves à la livraison', 'text', false, () => 'Aucune réserve'),
    ],
  },
];

export const DOC_TYPE_BY_KIND: Record<IntelDocKind, DocTypeDef> = Object.fromEntries(DOC_TYPES.map((d) => [d.kind, d])) as Record<IntelDocKind, DocTypeDef>;
