import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { PLACES } from '../../../core/data/seed-catalog';
import { Place, Shipment } from '../../../core/models/operations.model';
import { AuditService } from '../../../core/services/audit-notification-identity.service';
import { AuthService } from '../../../core/services/auth.service';
import { NewShipmentInput, OperationsService, todayIso } from '../../../core/services/operations.service';
import { TenantContextService } from '../../../core/services/tenant-context.service';
import { TenantStoreFactory } from '../../../core/services/tenant-store';
import { ToastService } from '../../../core/services/ui.service';
import { DOC_TYPE_BY_KIND, IntelDocKind } from './document-catalog';
import { DocumentEngineService, toNumber } from './document-engine.service';
import { ANALYSIS_STEPS, AnalysisProgress, DocAnalysis, ValidationPayload } from './document-analysis.types';

const STEP_MS = 320;
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const addDays = (iso: string, days: number): string => new Date(Date.parse(`${iso}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const norm = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** État de la session « Document Intelligence » : analyses en cours, historique, validation humaine. */
@Injectable({ providedIn: 'root' })
export class DocumentAnalysisService {
  private readonly engine = inject(DocumentEngineService);
  private readonly ops = inject(OperationsService);
  private readonly audit = inject(AuditService);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly tenant = inject(TenantContextService);
  private readonly tenantId = inject(TenantStoreFactory).tenantId;

  readonly analyses = signal<DocAnalysis[]>([]);
  readonly selectedId = signal<string | null>(null);
  readonly progress = signal<AnalysisProgress | null>(null);
  readonly selected = computed(() => this.analyses().find((a) => a.id === this.selectedId()) ?? null);
  readonly busy = computed(() => this.progress() !== null);
  readonly toReview = computed(() => this.analyses().filter((a) => a.status === 'review').length);

  private seq = 0;

  constructor() {
    effect(() => {
      this.tenantId();
      untracked(() => { this.seq++; this.analyses.set([]); this.selectedId.set(null); this.progress.set(null); });
    });
  }

  select(id: string): void { this.selectedId.set(id); }

  /** Analyse séquentiellement chaque fichier (étapes animées), puis ouvre le premier résultat. */
  async analyseFiles(files: { name: string; sizeKb: number }[], declared: IntelDocKind | 'auto'): Promise<void> {
    if (this.busy() || !files.length) return;
    const run = ++this.seq;
    let first: string | null = null;
    for (const file of files) {
      for (let i = 0; i < ANALYSIS_STEPS.length; i++) {
        if (run !== this.seq) return;
        this.progress.set({ fileName: file.name, step: i, total: ANALYSIS_STEPS.length, label: ANALYSIS_STEPS[i] });
        await sleep(STEP_MS);
      }
      if (run !== this.seq) return;
      const analysis = this.engine.analyse({ ...file, declared });
      this.analyses.update((l) => [analysis, ...l]);
      first ??= analysis.id;
      this.audit.log({ action: 'Analyse documentaire IA (simulée)', resourceType: 'document', resourceId: analysis.id, resourceLabel: file.name, context: `${DOC_TYPE_BY_KIND[analysis.kind].label} — confiance ${Math.round(analysis.kindConfidence * 100)} %` });
    }
    this.progress.set(null);
    if (first) this.selectedId.set(first);
    this.toast.success(files.length > 1 ? `${files.length} documents analysés` : 'Analyse terminée', 'Vérifiez les champs extraits avant de valider.');
  }

  /** Validation humaine : applique la proposition sur le dossier via le cœur Operations. */
  validate(id: string, payload: ValidationPayload): boolean {
    const a = this.analyses().find((x) => x.id === id);
    if (!a || a.status !== 'review') return false;
    if (!this.auth.can('operations:write')) {
      this.audit.log({ action: 'Validation documentaire refusée', resourceType: 'document', resourceId: a.id, resourceLabel: a.fileName, result: 'denied', context: 'Droit operations:write manquant' });
      this.toast.error('Action non autorisée', 'Votre rôle ne permet pas de modifier les dossiers.');
      return false;
    }
    const label = DOC_TYPE_BY_KIND[a.kind].label;
    let shipmentId: string | undefined;
    let outcome: string;

    if (payload.mode === 'create') {
      const created = this.ops.createShipment(this.newShipmentInput(a, payload));
      shipmentId = created.id;
      this.ops.addDocument({ shipmentId, kind: a.kind, name: a.fileName, status: 'valid', sizeKb: a.sizeKb });
      this.ops.addTimelineEvent(shipmentId, { title: `${label} analysé et validé`, description: `Dossier créé depuis « ${a.fileName} » après validation humaine.`, kind: 'document' });
      outcome = `Dossier ${created.reference} créé`;
      this.toast.success(`Dossier ${created.reference} créé`, `${label} validé et rattaché au dossier.`);
    } else {
      const s = this.ops.shipmentById(payload.shipmentId);
      if (!s) { this.toast.error('Dossier introuvable', 'Sélectionnez le dossier à mettre à jour.'); return false; }
      shipmentId = s.id;
      const changes = this.shipmentChanges(a, payload);
      if (Object.keys(changes).length) this.ops.updateShipment(s.id, changes, `Mise à jour depuis « ${a.fileName} » (analyse IA validée)`);
      const existing = this.ops.documentsFor(s.id).find((d) => d.kind === a.kind);
      if (existing) {
        this.ops.documentStore.upsert({ ...existing, name: a.fileName, status: 'valid', sizeKb: a.sizeKb, uploadedBy: this.auth.user()?.id ?? existing.uploadedBy, uploadedAt: new Date().toISOString() });
        this.audit.log({ action: 'Remplacement de document (analyse IA)', resourceType: 'document', resourceId: existing.id, resourceLabel: a.fileName, context: s.reference });
      } else {
        this.ops.addDocument({ shipmentId: s.id, kind: a.kind, name: a.fileName, status: 'valid', sizeKb: a.sizeKb });
      }
      this.ops.addTimelineEvent(s.id, { title: `${label} ajouté`, description: `« ${a.fileName} » validé après extraction assistée.`, kind: 'document' });
      const n = Object.keys(changes).length;
      outcome = `${s.reference} mis à jour${n ? ` (${n} champ${n > 1 ? 's' : ''})` : ''}`;
      this.toast.success(`${s.reference} mis à jour`, n ? `${label} rattaché, ${n} champ${n > 1 ? 's' : ''} modifié${n > 1 ? 's' : ''}.` : `${label} rattaché au dossier.`);
    }

    this.audit.log({ action: 'Validation humaine d’une extraction IA', resourceType: 'document', resourceId: a.id, resourceLabel: a.fileName, context: outcome });
    this.analyses.update((l) => l.map((x) => (x.id === id ? { ...x, status: 'validated', outcome: { label: outcome, shipmentId, at: new Date().toISOString() } } : x)));
    return true;
  }

  reject(id: string): void {
    const a = this.analyses().find((x) => x.id === id);
    if (!a || a.status !== 'review') return;
    this.audit.log({ action: 'Rejet d’une extraction IA', resourceType: 'document', resourceId: a.id, resourceLabel: a.fileName, context: 'Extraction rejetée par l’utilisateur — aucune donnée enregistrée' });
    this.analyses.update((l) => l.map((x) => (x.id === id ? { ...x, status: 'rejected', outcome: { label: 'Extraction rejetée — aucune donnée enregistrée', at: new Date().toISOString() } } : x)));
    this.toast.info('Extraction rejetée', 'Aucune modification n’a été appliquée aux dossiers.');
  }

  /* ---------------------------------------------------------------- conversion extraction → dossier */

  private placeFrom(text: string | undefined, fallback: Place): Place {
    const t = norm(text ?? '');
    return (t && Object.values(PLACES).find((p) => norm(p.city) === t || t.includes(norm(p.city)))) || fallback;
  }

  private newShipmentInput(a: DocAnalysis, p: ValidationPayload): NewShipmentInput {
    const v = (k: string): string => (p.values[k] ?? '').trim();
    const t = a.truth;
    const client = this.ops.clientById(p.clientId);
    const today = todayIso();
    return {
      clientId: client?.id ?? p.clientId ?? '', type: t.type, mode: t.mode, origin: this.placeFrom(v('pol'), t.origin), destination: this.placeFrom(v('pod') || v('place'), t.destination),
      goods: v('goods') || t.goods, hsCode: v('hsCode') || t.hsCode, packages: toNumber(v('packages')) || t.packages, weightKg: toNumber(v('weightKg')) || t.weightKg, volumeM3: toNumber(v('volumeM3')) || t.volumeM3,
      containerNo: v('containerNo') || undefined, incoterm: v('incoterm') || t.incoterm, carrier: t.carrier, transportRef: a.kind === 'bill_of_lading' ? v('docNo') : '',
      customsRegime: v('regime') || t.customsRegime, valueXof: toNumber(v('valueXof')) || t.valueXof, managerId: client?.accountManagerId ?? this.auth.user()?.id ?? '',
      agencyId: this.tenant.tenant()?.agencies[0]?.id ?? '', dueAt: addDays(today, 14), eta: addDays(today, 10), priority: t.priority, sensitive: false, documents: [],
      notes: `Dossier créé depuis « ${a.fileName} » (${DOC_TYPE_BY_KIND[a.kind].label}) — extraction assistée validée par ${this.auth.fullName()}.`,
    };
  }

  private shipmentChanges(a: DocAnalysis, p: ValidationPayload): Partial<Shipment> {
    const changes: Record<string, string | number> = {};
    for (const key of p.applyKeys) {
      const f = a.fields.find((x) => x.key === key);
      const raw = (p.values[key] ?? '').trim();
      if (!f?.shipmentKey || !raw) continue;
      changes[f.shipmentKey] = f.format === 'number' ? toNumber(raw) : raw;
    }
    return changes as Partial<Shipment>;
  }
}
