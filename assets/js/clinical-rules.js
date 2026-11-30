// OP / IP business rules as PURE functions — shared by the app and the seed-data generator (like pricing.js).
// No store access here: callers pass in the records and settings they need.
import { r2 } from './pricing.js';

/**
 * IP bed billing in 24-hour blocks, counted from the admission time (client rule).
 *   - Every completed 24 hours = 1 day.
 *   - Time left over after the completed blocks (or a stay shorter than 24 hours):
 *       up to and including `halfDayMaxHours` (8 h)  → half a day
 *       more than `halfDayMaxHours`                  → one full day
 *   - Bed transfers: each block's charge is shared between bed categories in proportion to the hours spent
 *     in each, so a block is charged exactly once (no double charging).
 *
 * @param stays  [{ bedId, category, from, to|null }]  an open stay runs until `endTs`
 * @param endTs  ISO time the bill is calculated up to (now for a running bill, finalisation time for a final bill)
 * @returns [{ from, to, minutes, units, shares: { CATEGORY: minutes } }]  one entry per billing period
 */
export function bedDayPlan(stays, endTs, { halfDayMaxHours = 8 } = {}) {
  const list = [...stays].sort((a, b) => a.from.localeCompare(b.from));
  if (!list.length) return [];
  const MIN = 60000; const BLOCK = 24 * 60;
  const start = Math.floor(new Date(list[0].from).getTime() / MIN);
  const end = Math.max(start + 1, Math.floor(new Date(endTs).getTime() / MIN));
  const total = end - start; const full = Math.floor(total / BLOCK); const rest = total - full * BLOCK;
  const periods = [];
  for (let i = 0; i < full; i++) periods.push({ s: start + i * BLOCK, e: start + (i + 1) * BLOCK, units: 1 });
  if (rest > 0) periods.push({ s: start + full * BLOCK, e: end, units: rest <= halfDayMaxHours * 60 ? 0.5 : 1 });
  const segs = list.map((st) => ({ category: st.category, s: Math.floor(new Date(st.from).getTime() / MIN), e: st.to ? Math.floor(new Date(st.to).getTime() / MIN) : end }));
  return periods.map((p) => {
    const shares = {};
    for (const g of segs) { const m = Math.min(p.e, g.e) - Math.max(p.s, g.s); if (m > 0) shares[g.category] = (shares[g.category] || 0) + m; }
    return { from: new Date(p.s * MIN).toISOString(), to: new Date(p.e * MIN).toISOString(), minutes: p.e - p.s, units: p.units, shares };
  });
}

/** Group a bed-day plan into bill lines: one ROOM line and one NURSING line per bed category (quantity in days). */
export function bedChargeLines(plan, categories) {
  const by = {};
  for (const p of plan) {
    const covered = Object.values(p.shares).reduce((t, m) => t + m, 0) || 1;
    for (const [cat, m] of Object.entries(p.shares)) {
      const c = categories[cat] || { label: cat, rate: 0, nursing: 0 };
      by[cat] ||= { label: c.label, days: 0, rate: c.rate, nursingRate: c.nursing, from: p.from, to: p.to };
      by[cat].days += p.units * m / covered; by[cat].to = p.to;
    }
  }
  const lines = [];
  for (const g of Object.values(by)) {
    const qty = Math.round(g.days * 100) / 100;
    lines.push({ group: 'ROOM', description: `${g.label} — bed charges`, qty, rate: g.rate, amount: r2(g.days * g.rate), from: g.from, to: g.to, auto: true });
    if (g.nursingRate) lines.push({ group: 'NURSING', description: `${g.label} — nursing care`, qty, rate: g.nursingRate, amount: r2(g.days * g.nursingRate), from: g.from, to: g.to, auto: true });
  }
  return lines;
}

/**
 * Insurance / TPA / corporate payer split.
 *   claimable      = net bill − non-payable items
 *   co-pay         = claimable × co-pay %
 *   payer pays     = min(approved amount, claimable − co-pay)
 *   patient pays   = net bill − payer pays   (co-pay + non-payable + anything above the approved amount)
 */
export function payerSplit({ net, nonPayable = 0, approved = 0, coPayPct = 0, selfPay = false }) {
  net = r2(net); nonPayable = r2(Math.min(net, Math.max(0, nonPayable)));
  if (selfPay) return { net, nonPayable, claimable: 0, coPay: 0, payerPays: 0, excess: 0, patientPays: net };
  const claimable = r2(net - nonPayable);
  const coPay = r2(claimable * (Number(coPayPct) || 0) / 100);
  const payerPays = r2(Math.max(0, Math.min(Number(approved) || 0, claimable - coPay)));
  const excess = r2(Math.max(0, claimable - coPay - payerPays));
  return { net, nonPayable, claimable, coPay, payerPays, excess, patientPays: r2(net - payerPays) };
}

/** Simple service bill: Σ qty × rate, a bill-level discount %, rounded to the rupee (healthcare services carry no GST). */
export function priceServices(lines, discountPct = 0) {
  const priced = lines.map((l) => ({ ...l, qty: Number(l.qty) || 0, rate: r2(l.rate), amount: r2((Number(l.qty) || 0) * (Number(l.rate) || 0)) }));
  const gross = r2(priced.reduce((s, l) => s + l.amount, 0));
  const discount = r2(gross * (Number(discountPct) || 0) / 100);
  const beforeRound = r2(gross - discount);
  const total = Math.round(beforeRound);
  return { lines: priced, gross, discountPct: Number(discountPct) || 0, discount, roundOff: r2(total - beforeRound), total };
}

/**
 * OP visit type and consultation fee (client rule).
 * A return to the SAME DEPARTMENT within `freeReturnHours` (48 h) of the patient's last PAID consultation in that
 * department is free. A free return does not restart the window. After the window the consultation fee applies:
 * the doctor's revisit fee if the patient has seen this doctor before, otherwise the new-visit fee.
 * @param history [{ doctorId, departmentId, at, visitType }] earlier visits of this patient (not cancelled)
 * @param now     ISO time of the new visit
 */
export function opVisitPolicy({ history, doctor, now, emergency = false, emergencyFee = 0, freeReturnHours = 48 }) {
  const dept = history.filter((v) => v.departmentId === doctor.departmentId).sort((a, b) => b.at.localeCompare(a.at));
  const lastPaid = dept.find((v) => v.visitType !== 'FOLLOW_UP') || null;
  const hours = lastPaid ? (new Date(now) - new Date(lastPaid.at)) / 3600000 : null;
  const freeReturn = !!lastPaid && hours >= 0 && hours <= freeReturnHours;
  const validTill = lastPaid ? new Date(new Date(lastPaid.at).getTime() + freeReturnHours * 3600000).toISOString() : null;
  const seenDoctor = history.some((v) => v.doctorId === doctor.id);
  const base = { freeReturn, validTill, lastPaid, freeReturnHours };
  if (emergency) return { ...base, visitType: 'EMERGENCY', fee: Math.max(emergencyFee, doctor.fees.new) };
  if (freeReturn) return { ...base, visitType: 'FOLLOW_UP', fee: 0 };
  if (seenDoctor) return { ...base, visitType: 'REVISIT', fee: doctor.fees.revisit };
  return { ...base, visitType: 'NEW', fee: doctor.fees.new };
}

export const bmi = (wKg, hCm) => { const w = Number(wKg); const h = Number(hCm) / 100; return w > 0 && h > 0 ? Math.round(w / (h * h) * 10) / 10 : null; };

/** Flags for out-of-range adult vitals (screening only — the doctor decides). */
export function vitalFlags(v = {}) {
  const f = {};
  const [sys, dia] = String(v.bp || '').split('/').map(Number);
  if (sys && dia) { if (sys >= 140 || dia >= 90) f.bp = 'High'; else if (sys < 90 || dia < 60) f.bp = 'Low'; }
  const p = Number(v.pulse); if (p) { if (p > 100) f.pulse = 'High'; else if (p < 60) f.pulse = 'Low'; }
  const t = Number(v.temp); if (t) { if (t >= 100.4) f.temp = 'Fever'; else if (t < 95) f.temp = 'Low'; }
  const s = Number(v.spo2); if (s && s < 94) f.spo2 = 'Low';
  const r = Number(v.rr); if (r) { if (r > 22) f.rr = 'High'; else if (r < 10) f.rr = 'Low'; }
  const g = Number(v.grbs); if (g) { if (g > 200) f.grbs = 'High'; else if (g < 70) f.grbs = 'Low'; }
  return f;
}
