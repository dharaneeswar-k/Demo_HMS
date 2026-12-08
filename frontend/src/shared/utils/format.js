import { env } from '../../config/env.js';

// The server sends UTC times; screens always show hospital time (Asia/Kolkata).
const dateTime = new Intl.DateTimeFormat('en-IN', {
  timeZone: env.hospitalTimeZone, day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  hour12: true,
});
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 });

/** '2026-12-08T16:54:35Z' -> '08 Dec 2026, 10:24 pm' (hospital time). Empty for a missing value. */
export function formatDateTime(isoUtc) {
  if (!isoUtc) return '';
  const d = new Date(isoUtc);
  return Number.isNaN(d.getTime()) ? '' : dateTime.format(d);
}

/** 1234.5 -> '₹1,234.50' (Indian grouping). */
export function formatMoney(amount) {
  const n = Number(amount);
  return Number.isFinite(n) ? money.format(n) : '';
}
