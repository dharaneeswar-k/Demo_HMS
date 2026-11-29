// Validation rules for GRNs and master forms.
import { store } from './data-service.js';
import { daysUntil, grnTotals, lineCalc, medName } from './calculations.js';
import { ymd } from './utils.js';
import { lineType, lineName, typeLabel } from './stock-items.js';

/**
 * Validate a GRN.
 * errors   → block submission
 * warnings → shown on review, staff must acknowledge
 * exceptions → conditions that escalate the GRN to owner approval at posting time
 */
export function validateGrn(g) {
  const errors = []; const warnings = []; const exceptions = [];
  const s = store.settings(); const ap = s.approval || {};
  const E = (msg, step, line) => errors.push({ msg, step, line });
  const W = (msg, step, line) => warnings.push({ msg, step, line });

  // Step 1
  if (!g.supplierId) E('Supplier is required.', 1);
  const sup = g.supplierId && store.get('suppliers', g.supplierId);
  if (sup && sup.status !== 'ACTIVE') { W(`Supplier ${sup.name} is marked inactive.`, 1); exceptions.push(`Supplier ${sup.name} is inactive`); }
  if (!g.invoiceNo?.trim()) E('Supplier invoice number is required.', 1);
  if (!g.invoiceDate) E('Invoice date is required.', 1);
  else if (g.invoiceDate > ymd()) E('Invoice date cannot be in the future.', 1);
  if (!g.locationId) E('Receiving location is required.', 1);
  if (g.invoiceNo?.trim() && g.supplierId) {
    const dup = store.all('grns').find((x) => x.id !== g.id && x.supplierId === g.supplierId && x.invoiceNo.trim().toLowerCase() === g.invoiceNo.trim().toLowerCase() && !['CANCELLED', 'REJECTED'].includes(x.status));
    if (dup) E(`Duplicate GRN: invoice ${g.invoiceNo} from this supplier is already recorded in ${dup.id} (${dup.status}).`, 1);
  }

  // GST e-invoice QR (step 1): must belong to the chosen supplier and this invoice
  const q = g.einvoice;
  if (q) {
    if (sup && q.sellerGstin && sup.gstNumber && q.sellerGstin !== String(sup.gstNumber).toUpperCase()) W(`The scanned GST QR belongs to GSTIN ${q.sellerGstin}, but ${sup.name} is ${sup.gstNumber}. Check the supplier.`, 1);
    if (q.docNo && g.invoiceNo?.trim() && q.docNo.toLowerCase() !== g.invoiceNo.trim().toLowerCase()) W(`Invoice number ${g.invoiceNo} does not match the scanned GST QR (${q.docNo}).`, 1);
  }

  // Step 3 — documents. Either attach them now, or record that they will be uploaded later (with a reason).
  const later = !!g.docsLater;
  if (!later) {
    if (!g.attachments?.invoice) E('Supplier invoice is missing — upload it, or tick “Upload documents later”.', 3);
    if (!g.attachments?.photos?.length) E('Delivery photo is missing — add one, or tick “Upload documents later”.', 3);
  } else {
    if (!g.docsLaterReason?.trim()) E('Choose why the documents are not available now.', 3);
    const miss = [!g.attachments?.invoice && 'supplier invoice', !g.attachments?.photos?.length && 'delivery photo'].filter(Boolean);
    if (miss.length) W(`To upload later: ${miss.join(' and ')}. The store gets a reminder until ${miss.length > 1 ? 'they are' : 'it is'} added.`, 3);
  }

  // Step 2 — items
  const items = g.items || [];
  if (!items.length) E('Add at least one item line.', 2);
  const seen = new Map();
  items.forEach((it, i) => {
    // What each line asks for depends on the item type:
    //   Medicine   batch · mfg · expiry · PTR · MRP          Consumable  batch · expiry optional · rate · MRP
    //   Lab item   lot · expiry · packs · rate per pack · cold chain       General  qty · rate (no batch, no expiry)
    const L = i + 1; const type = lineType(it); const name = type ? lineName(it) : `Line ${L}`;
    const lab = type === 'LAB'; const gen = type === 'GENERAL'; const med = type === 'MEDICINE';
    if (!type) E(`Line ${L}: choose the item.`, 2, L);
    if (!gen && !it.batchNo?.trim()) E(`Line ${L} (${name}): ${lab ? 'lot' : 'batch'} number is missing.`, 2, L);
    if ((med || lab) && !it.expiryDate) E(`Line ${L} (${name}): expiry date is missing.`, 2, L);
    if (med && !it.mfgDate) E(`Line ${L} (${name}): manufacturing date is missing.`, 2, L);
    else if (it.mfgDate && it.mfgDate > ymd()) E(`Line ${L} (${name}): manufacturing date cannot be in the future.`, 2, L);
    else if (it.mfgDate && it.expiryDate && it.mfgDate >= it.expiryDate) E(`Line ${L} (${name}): manufacturing date must be before the expiry date.`, 2, L);
    const unitWord = lab ? 'packs' : 'quantity';
    const rq = Number(it.receivedQty); const fq = Number(it.freeQty || 0); const iq = Number(it.invoiceQty);
    if (!(rq > 0) || !Number.isInteger(rq)) E(`Line ${L} (${name}): received ${unitWord} must be a whole number greater than 0.`, 2, L);
    if (fq < 0 || !Number.isInteger(fq)) E(`Line ${L} (${name}): free quantity cannot be negative.`, 2, L);
    if (it.invoiceQty !== '' && it.invoiceQty != null && (iq < 0 || !Number.isInteger(iq))) E(`Line ${L} (${name}): invoice quantity is invalid.`, 2, L);
    if (!(Number(it.ptr) > 0)) E(`Line ${L} (${name}): ${lab ? 'rate per pack' : med ? 'purchase rate (PTR)' : 'rate'} must be greater than 0.`, 2, L);
    if ((med || type === 'CONSUMABLE') && !(Number(it.mrp) > 0)) E(`Line ${L} (${name}): MRP must be greater than 0.`, 2, L);
    if (lab) {
      const k = store.get('labKits', it.kitId);
      if (k?.storage === 'COLD' && !it.coldOk) E(`Line ${L} (${name}): this item must arrive cold (2–8 °C). Tick “Arrived cold”, or do not accept the box.`, 2, L);
      const lot = it.batchNo?.trim() && store.all('labLots').find((x) => x.kitId === it.kitId && x.lot.toLowerCase() === it.batchNo.trim().toLowerCase());
      if (lot && it.expiryDate && lot.expiry !== it.expiryDate) E(`Line ${L} (${name}): lot ${it.batchNo} was received before with expiry ${lot.expiry}. Check the box.`, 2, L);
    }
    if ((med || type === 'CONSUMABLE') && Number(it.ptr) > 0 && Number(it.mrp) > 0 && Number(it.ptr) > Number(it.mrp)) W(`Line ${L} (${name}): PTR is higher than MRP — please re-check the invoice.`, 2, L);
    const disc = Number(it.discountPct || 0); if (disc < 0 || disc > 100) E(`Line ${L} (${name}): discount must be between 0 and 100%.`, 2, L);
    if (it.expiryDate) {
      const d = daysUntil(it.expiryDate);
      if (d < 0) {
        W(`Line ${L} (${name}): batch ${it.batchNo || ''} is already EXPIRED (${it.expiryDate}). Owner approval is required and the batch will be blocked from issue.`, 2, L);
        exceptions.push(`${name} batch ${it.batchNo} delivered already expired (${it.expiryDate})`);
      }
      else if (d <= (ap.shortDatedDays || 30)) { W(`Line ${L} (${name}): short-dated batch — expires in ${d} day(s).`, 2, L); if (ap.ownerApprovalForExpiredOrShortDated) exceptions.push(`${name} batch ${it.batchNo} expires in ${d} day(s)`); }
      else if (d <= (s.expiryThresholdDays || 90)) W(`Line ${L} (${name}): near-expiry batch — expires in ${d} day(s).`, 2, L);
    }
    if (rq > 0 && it.invoiceQty !== '' && it.invoiceQty != null && iq !== rq) {
      const pct = iq ? Math.abs(rq - iq) / iq * 100 : 100;
      W(`Line ${L} (${name}): invoice quantity ${iq} vs received ${rq} (${pct.toFixed(1)}% variance).`, 2, L);
      if (pct > (ap.discrepancyPctThreshold || 10)) exceptions.push(`${name}: quantity variance ${pct.toFixed(1)}% (invoice ${iq}, received ${rq})`);
    }
    if (it.kitId && it.batchNo?.trim()) {
      const k = 'L:' + it.kitId + '|' + it.batchNo.trim().toUpperCase();
      if (seen.has(k)) E(`Line ${L} (${name}): duplicate lot ${it.batchNo} — already entered on line ${seen.get(k)}. Combine the packs into one line.`, 2, L);
      else seen.set(k, L);
    }
    if (it.medicineId && it.batchNo?.trim() && !gen) {
      const k = it.medicineId + '|' + it.batchNo.trim().toUpperCase();
      if (seen.has(k)) E(`Line ${L} (${name}): duplicate batch ${it.batchNo} — already entered on line ${seen.get(k)}. Combine the quantities into one line.`, 2, L);
      else seen.set(k, L);
      const existing = store.all('batches').find((b) => b.medicineId === it.medicineId && b.batchNo.toUpperCase() === it.batchNo.trim().toUpperCase());
      if (existing && ((existing.expiryDate || '') !== (it.expiryDate || '') || Number(existing.mrp) !== Number(it.mrp)))
        W(`Line ${L} (${name}): batch ${it.batchNo} already exists in inventory with expiry ${existing.expiryDate || 'none'} and MRP ₹${existing.mrp}. Values differ — verify with the physical pack.`, 2, L);
    }
    const mrec = it.medicineId && store.get('medicines', it.medicineId);
    if (mrec && !mrec.active) W(`Line ${L}: ${mrec.brandName} is marked inactive in the item list.`, 2, L);
  });

  const t = grnTotals(g);
  if (Number(g.invoiceAmount) > 0 && items.length) {
    const diff = Math.abs(t.grand - Number(g.invoiceAmount));
    if (diff > Math.max(1, Number(g.invoiceAmount) * 0.01)) W(`Invoice amount ₹${Number(g.invoiceAmount).toFixed(2)} differs from calculated grand total ₹${t.grand.toFixed(2)}.`, 4);
  }
  if (q?.itemCount && items.length) {
    const meds = new Set(items.map((it) => it.kitId ? 'L:' + it.kitId : it.medicineId).filter(Boolean)).size;
    if (meds !== q.itemCount && items.length !== q.itemCount) W(`The GST QR says the invoice has ${q.itemCount} item(s); you entered ${meds} item(s). Check nothing is missing.`, 4);
  }
  if (t.grand > (ap.highValueThreshold || Infinity)) exceptions.push(`High-value receipt (₹${t.grand.toFixed(0)} exceeds ₹${ap.highValueThreshold})`);
  return { errors, warnings, exceptions, ok: errors.length === 0 };
}

export const lineIssues = (g, lineNo) => {
  const v = validateGrn(g);
  return { errors: v.errors.filter((e) => e.line === lineNo), warnings: v.warnings.filter((w) => w.line === lineNo) };
};

// Simple field validators used by master forms
export const rules = {
  required: (v) => (String(v ?? '').trim() ? null : 'This field is required.'),
  phone: (v) => (!v || /^[+\d][\d\s-]{7,16}$/.test(v) ? null : 'Enter a valid phone number.'),
  email: (v) => (!v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? null : 'Enter a valid email address.'),
  gstin: (v) => (!v || /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v) ? null : 'GSTIN format: 33AAAAA0000A1Z5'),
  nonNegInt: (v) => (v === '' || (Number.isInteger(Number(v)) && Number(v) >= 0) ? null : 'Enter a whole number ≥ 0.'),
  positive: (v) => (Number(v) > 0 ? null : 'Must be greater than 0.')
};
/** Validate a <form> whose inputs carry data-rules="required,email". Shows inline errors. */
export function validateForm(form) {
  let ok = true;
  form.querySelectorAll('[data-rules]').forEach((inp) => {
    const field = inp.closest('.field');
    const msg = inp.dataset.rules.split(',').map((r) => rules[r.trim()]?.(inp.value)).find(Boolean);
    field?.classList.toggle('has-error', !!msg);
    let e = field?.querySelector('.field-error');
    if (msg && field) { if (!e) { e = document.createElement('div'); e.className = 'field-error'; field.appendChild(e); } e.textContent = msg; }
    else e?.remove();
    if (msg) ok = false;
  });
  if (!ok) form.querySelector('.has-error input, .has-error select, .has-error textarea')?.focus();
  return ok;
}
export { lineCalc };
