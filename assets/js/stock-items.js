// One item list for the whole hospital. Every module asks this file "what kind of item is this?" and "where is it?".
//
//   Item type   Lives in           Ledger                 Sold on pharmacy bill   Expiry
//   MEDICINE    medicines list     movements (batches)    yes                     required
//   CONSUMABLE  medicines list     movements (batches)    yes                     optional
//   GENERAL     medicines list     movements (batches)    no                      none
//   LAB         labKits list       kitMovements (lots)    no                      required
//
// Places are the `locations` collection: Central Store, Pharmacy, Wards, ICU, OT, Laboratory, Front Office, Housekeeping …
// The store receives everything; any place can ask for anything; the store decides what to send.
import { store } from './data-service.js';
import { can } from './auth.js';

export const ITEM_TYPES = {
  MEDICINE: { label: 'Medicine', many: 'Medicines', icon: 'pill', tone: 'navy', hint: 'Tablets, syrups, injections, IV fluids — sold by the pharmacy' },
  CONSUMABLE: { label: 'Consumable', many: 'Consumables', icon: 'syringe', tone: 'teal', hint: 'Syringes, cannulas, gloves, cotton — used on patients' },
  LAB: { label: 'Lab item', many: 'Lab items', icon: 'flask-conical', tone: 'ok', hint: 'Reagents, rapid cards, tubes, controls — used by the lab' },
  GENERAL: { label: 'General item', many: 'General items', icon: 'package', tone: 'neutral', hint: 'Cleaning, stationery, linen, bill rolls — no expiry' }
};
export const TYPE_ORDER = ['MEDICINE', 'CONSUMABLE', 'LAB', 'GENERAL'];
/** Groups offered for a general item (the category field). */
export const GENERAL_GROUPS = ['Housekeeping', 'Stationery', 'Linen', 'Kitchen & Pantry', 'Maintenance', 'Other'];

/** Type of an item in the medicines list. Old records without `itemType` are worked out from their category. */
export function itemTypeOf(m) {
  if (!m) return null;
  if (m.itemType) return m.itemType;
  return m.category === 'Medical Consumables' || m.form === 'Consumable' ? 'CONSUMABLE' : 'MEDICINE';
}
export const typeLabel = (t) => ITEM_TYPES[t]?.label || t;
/** Can the pharmacy sell it on a patient bill? Only medicines and consumables. */
export const isSellable = (m) => !!m && ['MEDICINE', 'CONSUMABLE'].includes(itemTypeOf(m));
/** Does a batch of this type need an expiry date? */
export const needsExpiry = (t) => t === 'MEDICINE' || t === 'LAB';
export const allowsExpiry = (t) => t !== 'GENERAL';
/** Medicines-list items of the given type(s). */
export const itemsOfType = (...types) => store.all('medicines').filter((m) => types.includes(itemTypeOf(m)));

/** Type of a receipt / request line: a lab line carries `kitId`, everything else `medicineId`. */
export function lineType(it) {
  if (it?.kitId) return 'LAB';
  return it?.medicineId ? itemTypeOf(store.get('medicines', it.medicineId)) : null;
}
export function lineName(it) {
  if (it?.kitId) return store.get('labKits', it.kitId)?.name || it.kitId;
  return store.get('medicines', it?.medicineId)?.brandName || it?.medicineId || '—';
}
/** Short description under the name, the same everywhere. */
export function itemSub(m) {
  const t = itemTypeOf(m);
  if (t === 'GENERAL') return [m.category, m.packSize].filter(Boolean).join(' · ');
  return [m.genericName, m.strength, m.form, m.packSize].filter(Boolean).join(' · ');
}

/**
 * Every active item in one searchable list (for Receive Stock, Requests, search boxes).
 * value is "M:<medicineId>" or "L:<kitId>".
 */
export function catalog({ types = TYPE_ORDER, includeInactive = false } = {}) {
  const out = [];
  for (const m of store.all('medicines')) {
    const t = itemTypeOf(m);
    if (!types.includes(t) || (!includeInactive && !m.active)) continue;
    out.push({ value: 'M:' + m.id, id: m.id, type: t, label: m.brandName, sub: `${typeLabel(t)} · ${itemSub(m)}`, unit: m.dispensingUnit || m.unit, keywords: `${m.code} ${m.manufacturer || ''} ${m.barcode || ''} ${m.category || ''}` });
  }
  if (types.includes('LAB')) for (const k of store.all('labKits')) {
    if (!includeInactive && k.active === false) continue;
    out.push({ value: 'L:' + k.id, id: k.id, type: 'LAB', label: k.name, sub: `Lab item · ${k.packSize > 1 ? `${k.packLabel} of ${k.packSize} ${k.unit}s` : `per ${k.unit}`}`, unit: k.unit, keywords: `${k.id} ${k.supplier || ''} ${k.kind}` });
  }
  return out;
}
export const splitKey = (v) => { const [p, id] = String(v || '').split(':'); return p === 'L' ? { kitId: id } : p === 'M' ? { medicineId: id } : {}; };

// ---------------- places ----------------
export const STORE_ID = () => store.settings().storeLocationId || 'LOC-02';
export const PHARMACY_ID = () => store.settings().pharmacyLocationId || 'LOC-01';
export const TRANSIT_ID = 'LOC-90';
export const LAB_PLACE_ID = 'LOC-06';
/** Places that can hold stock and ask the store for it (not the store itself, not "on the way"). */
export const places = ({ all = false } = {}) => store.all('locations').filter((l) => (all || l.active) && !['STORE', 'TRANSIT'].includes(l.type) && l.id !== STORE_ID());
export const place = (id) => store.get('locations', id);
export const placeName = (id) => place(id)?.name || '—';
/** Does the place record use against a patient (wards, ICU, OT) or against the department? */
export const usesForPatient = (id) => place(id)?.use === 'PATIENT';
/** Places the user works in (by role). The owner / admin can act for every place. */
export function myPlaces(user) {
  if (!user) return [];
  const all = places();
  if (can('hospital.approve', user) || user.role === 'SUPER_ADMIN') return all;
  return all.filter((l) => (l.staffRoles || []).includes(user.role));
}
export const PLACE_ICON = { PHARMACY: 'store', WARD: 'bed-double', DEPT: 'building-2', SUB_STORE: 'warehouse', LAB: 'flask-conical' };
export const placeIcon = (l) => (l?.id === LAB_PLACE_ID ? 'flask-conical' : l?.code === 'HSK' ? 'spray-can' : l?.code === 'FRONT' ? 'concierge-bell' : l?.code === 'OT' ? 'scissors' : l?.code === 'ICU' ? 'heart-pulse' : PLACE_ICON[l?.type] || 'map-pin');
