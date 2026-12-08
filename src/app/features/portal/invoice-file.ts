import { Client, Invoice, Shipment } from '../../core/models/operations.model';
import { Tenant } from '../../core/models/tenant.model';
import { formatXof } from '../../shared/ui';

const esc = (v: string): string => v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const fmtDate = (iso: string): string => new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });

/** Facture imprimable (HTML autonome) — document de démonstration généré côté navigateur. */
export function buildInvoiceHtml(invoice: Invoice, tenant: Tenant | null, client: Client | undefined, shipment: Shipment | undefined, statusLabel: string): string {
  const rest = invoice.amountXof - invoice.paidXof;
  const brand = tenant?.branding.primaryColor ?? '#2563EB';
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><title>Facture ${esc(invoice.number)}</title>
<style>
  body{font-family:Inter,Arial,sans-serif;color:#172B4D;margin:0;padding:48px;max-width:820px}
  h1{margin:0;font-size:26px;color:${brand}} .muted{color:#64748B;font-size:13px}
  .row{display:flex;justify-content:space-between;gap:24px;margin-bottom:32px}
  table{width:100%;border-collapse:collapse;margin-top:8px} th,td{padding:12px 10px;border-bottom:1px solid #E2E8F0;text-align:left;font-size:14px}
  th{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:#64748B} td.r,th.r{text-align:right}
  .total{margin-top:24px;margin-left:auto;width:320px;font-size:14px} .total div{display:flex;justify-content:space-between;padding:6px 0}
  .total .due{font-size:18px;font-weight:700;border-top:2px solid ${brand};margin-top:6px;padding-top:12px}
  .badge{display:inline-block;padding:3px 10px;border-radius:999px;background:#EFF6FF;color:${brand};font-size:12px;font-weight:700}
  footer{margin-top:48px;font-size:12px;color:#64748B;border-top:1px solid #E2E8F0;padding-top:14px}
</style></head><body>
<div class="row"><div><h1>${esc(tenant?.name ?? 'Kyao Nexus')}</h1><p class="muted">${esc(tenant?.address ?? '')}<br>${esc(tenant?.city ?? '')}, ${esc(tenant?.country ?? '')}<br>${esc(tenant?.email ?? '')} · ${esc(tenant?.phone ?? '')}<br>RCCM ${esc(tenant?.rccm ?? '—')} · NCC ${esc(tenant?.taxId ?? '—')}</p></div>
<div style="text-align:right"><h1>FACTURE</h1><p class="muted"><b>${esc(invoice.number)}</b><br>Émise le ${fmtDate(invoice.issuedAt)}<br>Échéance le ${fmtDate(invoice.dueAt)}</p><span class="badge">${esc(statusLabel)}</span></div></div>
<div class="row"><div><p class="muted">Facturé à</p><b>${esc(client?.name ?? '—')}</b><p class="muted">${esc(client?.contactName ?? '')}<br>${esc(client?.email ?? '')}<br>${esc(client?.city ?? '')}, ${esc(client?.country ?? '')}</p></div>
<div style="text-align:right"><p class="muted">Dossier</p><b>${esc(shipment?.reference ?? '—')}</b><p class="muted">${esc(shipment?.goods ?? '')}<br>${esc(shipment ? `${shipment.origin.city} → ${shipment.destination.city}` : '')}</p></div></div>
<table><thead><tr><th>Désignation</th><th class="r">Montant</th></tr></thead><tbody>
<tr><td>Prestations de transit, transport et formalités — dossier ${esc(shipment?.reference ?? '')}</td><td class="r">${formatXof(invoice.amountXof)}</td></tr></tbody></table>
<div class="total"><div><span>Total facturé</span><span>${formatXof(invoice.amountXof)}</span></div><div><span>Déjà réglé</span><span>${formatXof(invoice.paidXof)}</span></div><div class="due"><span>Reste à payer</span><span>${formatXof(rest)}</span></div></div>
<footer>Document généré par Kyao Nexus (démonstration) — aucune valeur comptable ou légale.</footer>
</body></html>`;
}

export function downloadBlob(filename: string, content: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
