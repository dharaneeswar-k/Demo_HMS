// Patient Management (BRD module 01) — registration, unique Patient ID (UHID), duplicate check and visit history.
import { isConfidential, canSeeConfidential } from './labrules.js';
import { currentUser } from './auth.js';
import { store } from './data-service.js';
import { can } from './auth.js';
import { audit } from './services.js';
import { applyRegistrationFee } from './clinical.js';

const digits = (p) => String(p || '').replace(/\D/g, '').slice(-10);
export const ageFromDob = (dob) => { if (!dob) return null; const d = new Date(dob + 'T00:00:00'); const n = new Date(); let a = n.getFullYear() - d.getFullYear(); if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--; return a; };
export const patientAge = (p) => ageFromDob(p.dob) ?? p.age ?? null;

export function nextUhid() {
  const max = store.all('patients').reduce((m, p) => Math.max(m, Number(String(p.uhid).replace(/\D/g, '')) || 0), 26000);
  return 'NH-UH-' + String(max + 1).padStart(6, '0');
}

/** Possible duplicates: same mobile number (families often share one) or same name + age. */
export function findDuplicates({ name, phone, dob, age }, excludeId) {
  const n = String(name || '').trim().toLowerCase(); const ph = digits(phone);
  const a = ageFromDob(dob) ?? (age === '' || age == null ? null : Number(age));
  return store.all('patients').filter((p) => p.id !== excludeId && ((ph && digits(p.phone) === ph) || (n && p.name.toLowerCase() === n && (a == null || Math.abs((patientAge(p) ?? -99) - a) <= 1))))
    .map((p) => ({ patient: p, strong: !!(ph && digits(p.phone) === ph && p.name.toLowerCase() === n) }));
}

export function validatePatient(d) {
  const errs = {};
  if (!String(d.name || '').trim() || String(d.name).trim().length < 2) errs.name = 'Enter the patient’s full name.';
  if (!d.gender) errs.gender = 'Select gender.';
  if (!d.dob && (d.age === '' || d.age == null)) errs.age = 'Enter date of birth or age.';
  if (d.dob && d.dob > new Date().toISOString().slice(0, 10)) errs.age = 'Date of birth cannot be in the future.';
  if (d.age !== '' && d.age != null && (!Number.isInteger(Number(d.age)) || Number(d.age) < 0 || Number(d.age) > 120)) errs.age = 'Enter a valid age (0–120).';
  if (!/^[6-9]\d{9}$/.test(digits(d.phone))) errs.phone = 'Enter a valid 10-digit mobile number.';
  if (d.altPhone && !/^\d{10}$/.test(digits(d.altPhone))) errs.altPhone = 'Enter a valid 10-digit number.';
  if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(d.email).trim())) errs.email = 'Enter a valid email address.';
  if (d.pincode && !/^\d{6}$/.test(d.pincode)) errs.pincode = 'Pincode must be 6 digits.';
  return errs;
}

const fmtPhone = (p) => { const x = digits(p); return x ? `+91 ${x.slice(0, 5)} ${x.slice(5)}` : ''; };

/** `registrationPay` (optional): payment for the one-time registration fee, collected in the same transaction. */
export function registerPatient(d, user, { registrationPay = null } = {}) {
  if (!can('patient.register', user)) throw new Error('You are not allowed to register patients.');
  const errs = validatePatient(d); if (Object.keys(errs).length) throw new Error(Object.values(errs)[0]);
  return store.transaction(() => {
    const id = store.nextId('patients', 'PAT-');
    const p = store.insert('patients', { id, uhid: nextUhid(), name: d.name.trim().replace(/\s+/g, ' '), gender: d.gender, dob: d.dob || '', age: d.dob ? ageFromDob(d.dob) : Number(d.age),
      phone: fmtPhone(d.phone), altPhone: d.altPhone ? fmtPhone(d.altPhone) : '', address: String(d.address || '').trim(), email: String(d.email || '').trim(), city: d.city || 'Hosur', pincode: d.pincode || '', guardianName: d.guardianName || '',
      bloodGroup: d.bloodGroup || '', allergies: d.allergies || '', registeredAt: new Date().toISOString(), registeredBy: user.id, active: true });
    audit(user, 'PATIENT_REGISTERED', 'PATIENT', id, `${p.uhid} · ${p.name}`);
    applyRegistrationFee(p, registrationPay, user); // registration fee (when set): paid now, or due at the first OP visit / admission
    return p;
  });
}
export function updatePatient(id, d, user) {
  if (!can('patient.edit', user) && !can('patient.register', user)) throw new Error('You are not allowed to edit patients.');
  const errs = validatePatient(d); if (Object.keys(errs).length) throw new Error(Object.values(errs)[0]);
  return store.transaction(() => {
    const p = store.get('patients', id);
    const before = `${p.name} / ${p.phone}`;
    Object.assign(p, { name: d.name.trim(), gender: d.gender, dob: d.dob || '', age: d.dob ? ageFromDob(d.dob) : Number(d.age), phone: fmtPhone(d.phone), altPhone: d.altPhone ? fmtPhone(d.altPhone) : '',
      address: String(d.address || '').trim(), email: String(d.email || '').trim(), city: d.city || 'Hosur', pincode: d.pincode || '', guardianName: d.guardianName || '', bloodGroup: d.bloodGroup || '', allergies: d.allergies || '', updatedAt: new Date().toISOString(), updatedBy: user.id });
    audit(user, 'PATIENT_UPDATED', 'PATIENT', id, `${before} → ${p.name} / ${p.phone}`);
    return p;
  });
}

/** Everything that happened to a patient, newest first. Consultations and admissions join this list when those modules go live. */
export function patientHistory(patientId) {
  const p = store.get('patients', patientId); if (!p) return [];
  const bills = store.all('bills').filter((b) => b.patientId === patientId);
  const billIds = new Set(bills.map((b) => b.id));
  const items = [{ kind: 'REGISTERED', at: p.registeredAt, title: 'Patient registered', detail: `Patient ID ${p.uhid}`, by: p.registeredBy }];
  bills.forEach((b) => items.push({ kind: 'BILL', at: b.at, title: `Pharmacy sale ${b.id}`, detail: `${b.lineCount} item(s)${b.doctor ? ' · ' + b.doctor : ''}`, amount: b.grandTotal, status: b.status, ref: b.id, by: b.cashierId }));
  store.all('pReturns').filter((r) => billIds.has(r.billId)).forEach((r) => items.push({ kind: 'RETURN', at: r.at, title: `Medicine return ${r.id}`, detail: `Against ${r.billId} · ${r.reason}`, amount: -r.refundAmount, status: r.status, ref: r.id, by: r.requestedBy }));
  (store.all('hbills') || []).filter((b) => b.patientId === patientId).forEach((b) => items.push({ kind: 'HBILL', at: b.at, title: `Hospital bill ${b.id}`, detail: b.items.map((x) => x.name).slice(0, 4).join(', ') + (b.items.length > 4 ? ` +${b.items.length - 4}` : '') + (b.doctor ? ' · ' + b.doctor : ''), amount: b.grandTotal, status: b.status, ref: b.id, by: b.counterUserId }));
  (store.all('orders') || []).filter((o) => o.patientId === patientId && o.category === 'LAB' && o.status === 'COMPLETED').forEach((o) => { const hide = isConfidential(o) && !canSeeConfidential(currentUser());
    items.push({ kind: 'LAB', at: o.lab.verifiedAt, title: hide ? 'Lab report — confidential test' : `Lab report — ${o.name}${o.lab.amendedAt ? ' (amended)' : ''}`, detail: hide ? 'Restricted — the patient collects it at the lab' : `${o.lab.reportNo} · ${o.accession}`, ref: hide ? null : o.id, by: o.lab.verifiedBy }); });
  (store.all('orders') || []).filter((o) => o.patientId === patientId && o.category !== 'LAB' && o.status === 'COMPLETED').forEach((o) => items.push({ kind: 'SERVICE', at: o.performedAt, title: o.name, detail: o.notes || 'Done', ref: o.id, by: o.performedBy }));
  (store.all('patientPackages') || []).filter((x) => x.patientId === patientId).forEach((x) => items.push({ kind: 'PACKAGE', at: x.startAt, title: `Package — ${store.get('packages', x.packageId)?.name}`, detail: `Valid till ${x.validUntil} · ${x.status.toLowerCase()}`, ref: x.id, by: null }));
  (store.all('medicalRecords') || []).filter((r) => r.patientId === patientId).forEach((r) => items.push({ kind: 'ADMISSION', at: r.admittedAt, title: `${r.episodeType === 'IP' ? 'Admission' : r.episodeType === 'DAYCARE' ? 'Day care' : 'Visit'} — ${r.diagnosis || 'diagnosis pending'}`, detail: `${r.mrdNo}${r.ipNo ? ' · ' + r.ipNo : ''} · ${r.ward || ''}${r.dischargedAt ? ' · discharged ' + r.dischargedAt.slice(0, 10) : ' · admitted'}`, ref: r.id, by: r.createdBy }));
  // OP visits and admissions (modules 02, 03)
  const docName = (id) => store.get('doctors', id)?.name || '';
  (store.all('opVisits') || []).filter((v) => v.patientId === patientId).forEach((v) => items.push({ kind: 'OP_VISIT', at: v.at, title: `OP visit ${v.token} · ${docName(v.doctorId)}`, detail: (v.consultation?.diagnosis || []).join('; ') || v.chiefComplaint || v.visitType.replace('_', ' ').toLowerCase(),
    status: v.status, ref: v.id, href: '#/op/visits/' + v.id, icon: 'stethoscope', by: v.createdBy }));
  (store.all('ipAdmissions') || []).filter((a) => a.patientId === patientId).forEach((a) => items.push({ kind: 'ADMISSION', at: a.admittedAt, title: `Admission ${a.id} · ${docName(a.doctorId)}`, detail: a.provisionalDiagnosis + (a.discharge?.dischargedAt ? ` · discharged ${a.discharge.dischargedAt.slice(0, 10)}` : ''),
    status: a.status, ref: a.id, href: '#/ip/admissions/' + a.id, icon: 'bed-double', by: a.createdBy }));
  return items.sort((a, b) => String(b.at).localeCompare(String(a.at)));
}
export function patientStats(patientId) {
  const bills = store.all('bills').filter((b) => b.patientId === patientId && b.status !== 'CANCELLED');
  const hb = (store.all('hbills') || []).filter((b) => b.patientId === patientId && b.status !== 'CANCELLED');
  const hPaid = (b) => b.payments.filter((p) => p.kind === 'PAYMENT').reduce((t, p) => t + p.amount, 0);
  return { bills: bills.length + hb.length, spent: bills.reduce((t, b) => t + b.grandTotal, 0) + hb.reduce((t, b) => t + b.grandTotal, 0),
    due: bills.reduce((t, b) => t + (b.balanceDue || 0), 0) + hb.reduce((t, b) => t + Math.max(0, b.grandTotal - hPaid(b)), 0), lastVisit: [...bills, ...hb].map((b) => b.at).concat((store.all('opVisits') || []).filter((v) => v.patientId === patientId && v.status !== 'CANCELLED').map((v) => v.at)).sort().at(-1) || null };
}
