// Supplier invoice import: distributors (Marg, Busy, Tally…) export the bill as Excel (.xlsx) or CSV.
// Each row becomes a GRN line: medicine, batch, mfg & expiry, quantity, free, PTR, MRP, discount, GST.
// Medicine matching, in order:
//   1. names this supplier's file used before and the store linked once ("remembered", kept on the supplier)
//   2. item / product code or barcode
//   3. brand name
// Rows that still cannot be matched are shown so the store keeper picks the medicine once; nothing is posted until verified.
import { store } from './data-service.js';
import { downloadCSV } from './components.js';

const norm = (h) => String(h ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const HEAD = Object.fromEntries(Object.entries({
  name: ['product', 'item', 'medicine', 'description', 'product name', 'item name', 'particulars', 'product description', 'item description', 'name of item', 'medicine name'],
  code: ['code', 'item code', 'product code', 'medicine code', 'barcode'],
  batch: ['batch', 'batch no', 'batch number', 'batchno', 'b no'], mfg: ['mfg', 'mfg date', 'mfd', 'manufacturing date', 'mfg dt'],
  exp: ['exp', 'expiry', 'exp date', 'expiry date', 'exp dt', 'expiry dt'],
  qty: ['qty', 'quantity', 'billed qty', 'received qty', 'qnty', 'bill qty'], free: ['free', 'free qty', 'sch', 'scheme', 'sch qty', 'fqty'],
  ptr: ['ptr', 'rate', 'purchase rate', 'price', 'pur rate', 'p rate', 'prate'], mrp: ['mrp', 'm r p'],
  disc: ['disc', 'discount', 'cd', 'disc per', 'dis'], gst: ['gst', 'tax', 'igst', 'gst rate', 'gst per']
}).map(([k, names]) => [k, names.map(norm)]));

function splitCSV(line) {
  const out = []; let cur = ''; let q = false;
  for (let i = 0; i < line.length; i++) { const c = line[i]; if (c === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; } else if ((c === ',' || c === '\t' || c === ';') && !q) { out.push(cur.trim()); cur = ''; } else cur += c; }
  out.push(cur.trim()); return out;
}
/** dd/mm/yyyy, dd-mm-yy, mm/yy, mm/yyyy, yyyy-mm-dd or an Excel date number → yyyy-mm-dd (month-only expiry = last day of that month). */
export function parseDate(v, endOfMonth = false) {
  v = String(v ?? '').trim(); if (!v) return '';
  let m;
  if (/^\d{5}(\.\d+)?$/.test(v) && +v > 20000 && +v < 80000) return new Date(Math.round((+v - 25569) * 86400000)).toISOString().slice(0, 10);
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(v))) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  if ((m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(v))) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  if ((m = /^(\d{1,2})[/.-](\d{2,4})$/.exec(v))) { const y = +(m[2].length === 2 ? '20' + m[2] : m[2]); const mo = +m[1]; const d = endOfMonth ? new Date(y, mo, 0).getDate() : 1; return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`; }
  return '';
}
const num = (v) => { const n = Number(String(v ?? '').replace(/[₹,%\s]/g, '')); return Number.isFinite(n) ? n : 0; };

// ---------------- remembered names (per supplier) ----------------
/** The key a supplier's item name is remembered by: lower case, punctuation and extra spaces removed. */
export const aliasKey = (name) => norm(name);
export const supplierAliases = (supplierId) => (supplierId && store.get('suppliers', supplierId)?.itemAliases) || {};

/**
 * Find our item for a row of the supplier's file — any type: medicine, consumable, general item (item list) or lab item (lab list).
 * Returns { med, kit, key, how } — key = "M:<id>" or "L:<kitId>", how = remembered | code | name | null.
 */
export function matchRow(name, code, supplierId) {
  const meds = store.all('medicines').filter((m) => m.active !== false);
  const kits = store.all('labKits').filter((k) => k.active !== false);
  const hit = (med, kit, how) => ({ med: med || null, kit: kit || null, key: med ? 'M:' + med.id : kit ? 'L:' + kit.id : '', how: med || kit ? how : null });
  const al = supplierAliases(supplierId);
  for (const k of [aliasKey(name), aliasKey(code)].filter(Boolean)) {
    const v = al[k]; if (!v) continue;
    if (v.startsWith('L:')) { const kit = kits.find((x) => x.id === v.slice(2)); if (kit) return hit(null, kit, 'remembered'); }
    const med = meds.find((m) => m.id === v.replace(/^M:/, '')); if (med) return hit(med, null, 'remembered');
  }
  const c = String(code || '').trim().toLowerCase();
  if (c) {
    const byCode = meds.find((m) => [m.id, m.code, m.barcode].filter(Boolean).some((x) => String(x).toLowerCase() === c)); if (byCode) return hit(byCode, null, 'code');
    const kitCode = kits.find((k) => k.id.toLowerCase() === c); if (kitCode) return hit(null, kitCode, 'code');
  }
  const n = String(name || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!n) return hit(null, null, null);
  const med = meds.find((m) => m.brandName.toLowerCase() === n) || meds.find((m) => n.startsWith(m.brandName.toLowerCase() + ' ')) || meds.find((m) => m.brandName.toLowerCase().startsWith(n));
  if (med) return hit(med, null, 'name');
  const kit = kits.find((k) => k.name.toLowerCase() === n) || kits.find((k) => n.startsWith(k.name.toLowerCase() + ' ')) || kits.find((k) => k.name.toLowerCase().startsWith(n));
  return hit(null, kit, 'name');
}
export const matchMedicine = (name, code, supplierId) => matchRow(name, code, supplierId).med;

// ---------------- rows → GRN lines ----------------
/**
 * Turn a table (array of rows of cell text) into GRN lines. The header row does not have to be the first row —
 * distributor exports often start with the firm name, address and bill number, so the first row that has an item
 * column and a quantity column is used.
 */
export function parseInvoiceRows(table, supplierId) {
  const rows = table.map((r) => (r || []).map((c) => String(c ?? '').trim())); // blank rows kept so row numbers match the file
  let hi = -1; let col = null;
  for (let i = 0; i < Math.min(rows.length, 30) && hi < 0; i++) {
    if (!rows[i].some(Boolean)) continue;
    const head = rows[i].map(norm);
    const c = Object.fromEntries(Object.entries(HEAD).map(([k, names]) => [k, head.findIndex((h) => names.includes(h))]));
    if ((c.name >= 0 || c.code >= 0) && c.qty >= 0) { hi = i; col = c; }
  }
  if (hi < 0) {
    if (!rows.some((r) => r.some(Boolean))) throw new Error('The file is empty.');
    throw new Error('Could not find the item and quantity columns. The file needs a header row with columns like “Product” and “Qty” — see the sample format.');
  }
  const lines = []; const unmatched = [];
  rows.slice(hi + 1).forEach((c, i) => {
    const g = (k) => (col[k] >= 0 ? c[col[k]] || '' : '');
    if (!c.some(Boolean) || (!g('name') && !g('code'))) return;
    if (/^(total|grand total|sub ?total|net amount)/i.test(g('name')) && !g('batch')) return; // totals row at the bottom of the bill
    const { med, kit, key, how } = matchRow(g('name'), g('code'), supplierId);
    const line = { row: hi + i + 2, name: g('name') || g('code'), code: g('code'), key, medicineId: med?.id || '', kitId: kit?.id || '', how, batchNo: g('batch').toUpperCase(), mfgDate: parseDate(g('mfg')), expiryDate: parseDate(g('exp'), true),
      invoiceQty: num(g('qty')), receivedQty: num(g('qty')), freeQty: num(g('free')), ptr: num(g('ptr')), mrp: num(g('mrp')), discountPct: num(g('disc')), gstPct: col.gst >= 0 && g('gst') !== '' ? num(g('gst')) : (med?.gstPct ?? 12), gstGiven: col.gst >= 0 && g('gst') !== '' };
    (key ? lines : unmatched).push(line);
  });
  if (!lines.length && !unmatched.length) throw new Error('The file has a header row but no item rows under it.');
  return { lines, unmatched, headerRow: hi + 1 };
}
export function parseInvoiceCSV(text, supplierId) {
  return parseInvoiceRows(text.replace(/^﻿/, '').split(/\r?\n/).map(splitCSV), supplierId);
}

// ---------------- Excel (.xlsx) without a library ----------------
// An .xlsx file is a zip of XML files. We read the zip directory, inflate the first worksheet and the shared strings
// with the browser's built-in DecompressionStream, and read the cells.
async function inflateRaw(bytes) {
  const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
async function unzip(buf) {
  const dv = new DataView(buf); const td = new TextDecoder();
  let e = buf.byteLength - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('This is not a valid Excel (.xlsx) file.');
  const count = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
  const files = {};
  for (let i = 0; i < count; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true); const size = dv.getUint32(p + 20, true);
    const nl = dv.getUint16(p + 28, true); const xl = dv.getUint16(p + 30, true); const cl = dv.getUint16(p + 32, true); const local = dv.getUint32(p + 42, true);
    files[td.decode(new Uint8Array(buf, p + 46, nl))] = { method, size, local };
    p += 46 + nl + xl + cl;
  }
  return {
    names: Object.keys(files),
    async text(name) {
      const f = files[name]; if (!f) return null;
      const start = f.local + 30 + dv.getUint16(f.local + 26, true) + dv.getUint16(f.local + 28, true);
      const raw = new Uint8Array(buf, start, f.size);
      return td.decode(f.method === 0 ? raw : await inflateRaw(raw));
    }
  };
}
const colIndex = (ref) => { let n = 0; for (const ch of ref.replace(/\d+$/, '')) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };
export async function readXlsx(buf) {
  const z = await unzip(buf);
  const xml = (t) => new DOMParser().parseFromString(t, 'application/xml');
  const txt = (el) => [...el.getElementsByTagName('t')].map((t) => t.textContent).join('');
  const sst = await z.text('xl/sharedStrings.xml');
  const shared = sst ? [...xml(sst).getElementsByTagName('si')].map(txt) : [];
  // first sheet in workbook order
  let sheetPath = null;
  const wb = await z.text('xl/workbook.xml'); const rels = await z.text('xl/_rels/workbook.xml.rels');
  if (wb && rels) {
    const first = xml(wb).getElementsByTagName('sheet')[0];
    const rid = first && (first.getAttribute('r:id') || first.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'));
    const rel = rid && [...xml(rels).getElementsByTagName('Relationship')].find((r) => r.getAttribute('Id') === rid);
    if (rel) { const t = rel.getAttribute('Target').replace(/^\//, ''); sheetPath = t.startsWith('xl/') ? t : 'xl/' + t; }
  }
  if (!sheetPath || !z.names.includes(sheetPath)) sheetPath = z.names.filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort((a, b) => parseInt(a.match(/\d+/)) - parseInt(b.match(/\d+/)))[0];
  if (!sheetPath) throw new Error('No worksheet found in this Excel file.');
  const doc = xml(await z.text(sheetPath));
  const table = [];
  [...doc.getElementsByTagName('row')].forEach((r) => {
    const out = [];
    for (const c of r.getElementsByTagName('c')) {
      const t = c.getAttribute('t'); const v = c.getElementsByTagName('v')[0]?.textContent ?? '';
      const val = t === 's' ? shared[+v] ?? '' : t === 'inlineStr' ? txt(c) : t === 'b' ? (v === '1' ? 'TRUE' : 'FALSE') : v;
      const ref = c.getAttribute('r'); out[ref ? colIndex(ref) : out.length] = val;
    }
    const n = +r.getAttribute('r'); // Excel leaves out empty rows; place each row at its real number
    table[n > 0 ? n - 1 : table.length] = Array.from(out, (x) => x ?? '');
  });
  return Array.from(table, (x) => x || []);
}

/** Read a supplier file (Excel .xlsx, CSV or tab-separated text) into GRN lines. */
export async function parseInvoiceFile(file, supplierId) {
  const name = (file.name || '').toLowerCase();
  if (/\.xls$/.test(name)) throw new Error('Old Excel (.xls) files cannot be read. In Excel use File → Save As → “Excel Workbook (.xlsx)” or “CSV”, then import again.');
  if (/\.xlsx$/.test(name) || file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') return parseInvoiceRows(await readXlsx(await file.arrayBuffer()), supplierId);
  return parseInvoiceCSV(await file.text(), supplierId);
}

// ---------------- copy the last bill ----------------
/** Posted receipts from a supplier, newest first. */
export const supplierBills = (supplierId) => store.all('grns').filter((x) => x.supplierId === supplierId && x.status === 'POSTED').sort((a, b) => (b.postedAt || b.receivedAt).localeCompare(a.postedAt || a.receivedAt));
/** Lines to start a new receipt from an earlier one: same medicines, rates, discount and GST; batch, dates and quantities left empty. */
export function linesFromBill(grnId) {
  const g = store.get('grns', grnId); if (!g) return [];
  const seen = new Set();
  const keyOf = (it) => (it.kitId ? 'L:' + it.kitId : it.medicineId ? 'M:' + it.medicineId : '');
  return g.items.filter((it) => keyOf(it) && !seen.has(keyOf(it)) && seen.add(keyOf(it))).map((it) => {
    if (it.kitId) return { key: keyOf(it), kitId: it.kitId, ptr: Number(it.ptr) || '', mrp: '', discountPct: Number(it.discountPct) || 0, gstPct: Number(it.gstPct ?? 12) };
    const m = store.get('medicines', it.medicineId);
    return { key: keyOf(it), medicineId: it.medicineId, ptr: Number(it.ptr) || '', mrp: Number(it.mrp) || '', discountPct: Number(it.discountPct) || 0, gstPct: m?.gstPct ?? it.gstPct ?? 12 };
  }).filter((l) => (l.kitId ? store.get('labKits', l.kitId)?.active !== false : store.get('medicines', l.medicineId)?.active !== false));
}

export function downloadSampleInvoice() {
  const meds = store.all('medicines').slice(0, 4);
  downloadCSV('supplier-invoice-format.csv', ['Product', 'Batch', 'Mfg', 'Expiry', 'Qty', 'Free', 'PTR', 'MRP', 'Disc %', 'GST %'],
    meds.map((m, i) => [i === 0 ? `${m.brandName.toUpperCase().replace(" ", "-")} TAB 15S` : m.brandName, `B${24 + i}A${100 + i}`, '08/2026', '07/2028', 20 + i * 10, i % 2 ? 2 : 0, '', '', 0, m.gstPct]));
}
