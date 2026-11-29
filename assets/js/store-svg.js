// Studio-grade vector SVG artwork for Store Stocks (dosage forms, storage conditions, and segregation zones).
// Uses unique per-call gradient IDs so inline SVGs never clash across card grids.
import { esc, icon, titleCase } from './utils.js';

let _uid = 0;
const gid = (p) => `${p}-${++_uid}`;

function normForm(formOrItem, category = '', opts = {}) {
  const isObj = formOrItem && typeof formOrItem === 'object';
  const rawForm = isObj ? (formOrItem.form || '') : (formOrItem || '');
  const rawCat = isObj ? (formOrItem.category || category || '') : (category || '');
  const rawType = isObj ? (formOrItem.itemType || opts.itemType || '') : (opts.itemType || '');
  const rawName = isObj
    ? `${formOrItem.brandName || formOrItem.name || ''} ${formOrItem.genericName || ''}`
    : `${opts.name || ''} ${opts.genericName || ''}`;

  const f = String(rawForm).toLowerCase();
  const c = String(rawCat).toLowerCase();
  const t = String(rawType).toUpperCase();
  const n = String(rawName).toLowerCase();

  const isGeneral = t === 'GENERAL' || f === 'general' || /\b(stationery|housekeeping|linen|kitchen|pantry|facility|utility)\b/.test(c);
  if (isGeneral) {
    if (/\b(a4|a3|a5|ream|bond\s*paper|copier)\b/.test(n)) return 'gen_a4';
    if (/\b(thermal|bill\s*roll|receipt\s*roll|pos\s*roll)\b/.test(n)) return 'gen_billroll';
    if (/\b(tissue|toilet|napkin|paper\s*towel|wipes)\b/.test(n)) return 'gen_tissue';
    if (/\b(ball\s*pen|pen|pencil|marker|highlighter)\b/.test(n)) return 'gen_pen';
    if (/\b(bed\s*sheet|sheet|blanket|pillow|towel|curtain|drape)\b/.test(n)) return 'gen_linen';
    if (/\b(gown|scrub|uniform|coat|apron)\b/.test(n)) return 'gen_gown';
    if (/\b(cleaner|lizol|phenyl|disinfectant|bleach|detergent|5\s*l|jerry)\b/.test(n)) return 'gen_can';
    if (/\b(hand\s*wash|handwash|sanitizer|sanitiser|pump|liquid\s*soap|shampoo)\b/.test(n)) return 'gen_pump';
    if (/\b(garbage|trash|waste\s*bag|bin\s*bag|liner)\b/.test(n)) return 'gen_bag';
    return 'general';
  }

  const isConsumable = t === 'CONSUMABLE' || f.includes('consum') || c.includes('consum');
  if (isConsumable) {
    if (/\b(cannula|venflon|intracath|butterfly)\b/.test(n)) return 'cons_cannula';
    if (/\b(syringe|dispovan|hypodermic)\b/.test(n) || f.includes('syringe')) return 'cons_syringe';
    if (/\b(glove|gloves|latex|nitrile)\b/.test(n) || f.includes('glove')) return 'cons_gloves';
    if (/\b(cotton|gauze|bandage|crepe|dressing|swab)\b/.test(n) || f.includes('gauze')) return 'cons_cotton';
    if (/\b(mask|n95|respirator|shield)\b/.test(n)) return 'cons_mask';
    return 'consumable';
  }

  if (f.includes('tablet') || f.includes('tab')) return 'tablet';
  if (f.includes('caps')) return 'capsule';
  if (f.includes('syrup') || f.includes('susp') || f.includes('elixir') || f.includes('solution') || f.includes('liquid')) return 'syrup';
  if (f.includes('inject') || f.includes('vial') || f.includes('amp')) return 'injection';
  if (f.includes('drop') || c.includes('ophthalmic') || c.includes('ent')) return 'drops';
  if (f.includes('cream') || f.includes('oint') || f.includes('gel') || f.includes('lotion')) return 'cream';
  if (f.includes('iv') || f.includes('fluid') || f.includes('infusion') || c.includes('iv fluid')) return 'iv_fluid';
  if (f.includes('syringe')) return 'cons_syringe';
  if (f.includes('glove')) return 'cons_gloves';
  if (f.includes('gauze')) return 'cons_cotton';
  if (f.includes('inhal') || f.includes('spray') || f.includes('resp')) return 'inhaler';
  return t === 'MEDICINE' ? 'medicine' : 'medicine';
}

export function classifyStorage(storage = '') {
  const s = String(storage).toLowerCase();
  if (s.includes('2–8') || s.includes('2-8') || s.includes('refrigerat') || s.includes('cold')) {
    return { key: 'cold', label: 'Cold chain (2–8°C)', short: '2–8°C' };
  }
  if (s.includes('25')) {
    return { key: 'cool', label: 'Cool (<25°C)', short: '<25°C' };
  }
  if (s.includes('light') || s.includes('sunlight')) {
    return { key: 'cool', label: 'Protect from light', short: 'Amber / Dark' };
  }
  return { key: 'ambient', label: 'Room / Dry (<30°C)', short: 'Room <30°C' };
}

function tempBadgeSVG(cold, frozen) {
  if (!cold && !frozen) return '';
  const bg = frozen ? '#E0E7FF' : '#E0F2FE';
  const fg = frozen ? '#4338CA' : '#0284C7';
  return `<g transform="translate(38 4)"><circle cx="7" cy="7" r="6.5" fill="${bg}" stroke="${fg}" stroke-width="1.15"/><path d="M7 3v8M3.5 5l7 4M10.5 5l-7 4" stroke="${fg}" stroke-width="1.1" stroke-linecap="round"/></g>`;
}

/**
 * Studio-illustrated Store item SVG (56x56 viewBox).
 * Supports Medicine dosage forms, Consumable devices & sterile pack fallback, and General items & utility crate fallback.
 * size: 'xs' (20px pill tab), 'sm' (28px compact), 'md' (48px card), 'lg' (64px detail hero)
 */
export function medFormSVG(formOrItem, category = '', opts = {}) {
  const kind = normForm(formOrItem, category, opts);
  const size = opts.size || 'md';
  const cls = `inv-form-svg is-${size} is-${kind}`;

  const a = gid('a');
  const b = gid('b');
  const c = gid('c');

  let inner = '';
  switch (kind) {
    case 'tablet':
      inner = `
        <defs>
          <linearGradient id="${a}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#F1F5F9"/>
            <stop offset="55%" stop-color="#DCE4EE"/>
            <stop offset="100%" stop-color="#C0CDD9"/>
          </linearGradient>
          <linearGradient id="${b}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#FFFFFF"/>
            <stop offset="100%" stop-color="#D7E8EA"/>
          </linearGradient>
        </defs>
        <rect x="9" y="13" width="38" height="30" rx="5.5" transform="rotate(-8 28 28)" fill="#0F2C44" opacity="0.1"/>
        <rect x="9" y="12" width="38" height="30" rx="5.5" transform="rotate(-8 28 28)" fill="url(#${a})" stroke="#8EA4B8" stroke-width="1.35"/>
        <rect x="12" y="15" width="32" height="24" rx="3" transform="rotate(-8 28 27)" fill="none" stroke="#FFFFFF" stroke-width="1" stroke-dasharray="1.5 2.5" opacity="0.8"/>
        <g transform="rotate(-8 28 28)">
          <circle cx="19" cy="21" r="4.3" fill="url(#${b})" stroke="#0A7C86" stroke-width="1.2"/>
          <line x1="16.5" y1="21" x2="21.5" y2="21" stroke="#0A7C86" stroke-width="1" opacity="0.55"/>
          <circle cx="28" cy="21" r="4.3" fill="url(#${b})" stroke="#0A7C86" stroke-width="1.2"/>
          <line x1="25.5" y1="21" x2="30.5" y2="21" stroke="#0A7C86" stroke-width="1" opacity="0.55"/>
          <circle cx="37" cy="21" r="4.3" fill="url(#${b})" stroke="#0A7C86" stroke-width="1.2"/>
          <circle cx="19" cy="33" r="4.3" fill="url(#${b})" stroke="#0A7C86" stroke-width="1.2"/>
          <circle cx="28" cy="33" r="4.3" fill="url(#${b})" stroke="#0A7C86" stroke-width="1.2"/>
          <line x1="25.5" y1="33" x2="30.5" y2="33" stroke="#0A7C86" stroke-width="1" opacity="0.55"/>
          <circle cx="37" cy="33" r="4.3" fill="#CBD5E1" stroke="#94A3B8" stroke-width="1" opacity="0.55"/>
          <path d="M16 18.5a2 2 0 0 1 2.2-1.2" fill="none" stroke="#FFFFFF" stroke-width="1.2" stroke-linecap="round"/>
          <path d="M25 18.5a2 2 0 0 1 2.2-1.2" fill="none" stroke="#FFFFFF" stroke-width="1.2" stroke-linecap="round"/>
        </g>`;
      break;

    case 'capsule':
      inner = `
        <defs>
          <linearGradient id="${a}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#1496A1"/>
            <stop offset="100%" stop-color="#075B63"/>
          </linearGradient>
          <linearGradient id="${b}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#FFFFFF"/>
            <stop offset="100%" stop-color="#DCE8EC"/>
          </linearGradient>
          <linearGradient id="${c}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#1D4363"/>
            <stop offset="100%" stop-color="#0F2C44"/>
          </linearGradient>
        </defs>
        <g transform="translate(32 22) rotate(32)">
          <rect x="-5.5" y="-12" width="11" height="24" rx="5.5" fill="url(#${b})" stroke="#64748B" stroke-width="1.15" opacity="0.92"/>
          <path d="M-5.5 -6.5a5.5 5.5 0 0 1 11 0V0h-11Z" fill="url(#${c})"/>
        </g>
        <g transform="translate(23 29) rotate(-36)">
          <rect x="-7.5" y="-16" width="15" height="32" rx="7.5" fill="#0F2C44" opacity="0.1" transform="translate(1.5 2)"/>
          <rect x="-7.5" y="-16" width="15" height="32" rx="7.5" fill="url(#${b})" stroke="#0F2C44" stroke-width="1.3"/>
          <path d="M-7.5 -8.5a7.5 7.5 0 0 1 15 0V0h-15Z" fill="url(#${a})" stroke="#0F2C44" stroke-width="1.3"/>
          <line x1="-7.5" y1="0" x2="7.5" y2="0" stroke="#0F2C44" stroke-width="1.1"/>
          <path d="M-4 -11v20" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" opacity="0.55"/>
        </g>`;
      break;

    case 'syrup':
      inner = `
        <defs>
          <linearGradient id="${a}" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#B45309"/>
            <stop offset="45%" stop-color="#D97706"/>
            <stop offset="100%" stop-color="#78350F"/>
          </linearGradient>
          <linearGradient id="${b}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#E6F4F5"/>
            <stop offset="100%" stop-color="#FFFFFF"/>
          </linearGradient>
        </defs>
        <ellipse cx="28" cy="48.5" rx="12" ry="2.2" fill="#0F2C44" opacity="0.12"/>
        <rect x="22" y="7" width="12" height="6.5" rx="1.8" fill="#0A7C86" stroke="#0F2C44" stroke-width="1.25"/>
        <path d="M23.5 9h9" stroke="#99F6E4" stroke-width="0.9" opacity="0.6"/>
        <path d="M23 13.5h10v3l4.5 4.2c1 1 1.5 2.3 1.5 3.8v20.5a3 3 0 0 1-3 3H20a3 3 0 0 1-3-3V24.5c0-1.5.5-2.8 1.5-3.8l4.5-4.2v-3Z" fill="url(#${a})" stroke="#0F2C44" stroke-width="1.35" stroke-linejoin="round"/>
        <rect x="19.5" y="25.5" width="17" height="15" rx="1.5" fill="url(#${b})" stroke="#0F2C44" stroke-width="0.95"/>
        <rect x="19.5" y="25.5" width="17" height="4" rx="1" fill="#0A7C86"/>
        <path d="M28 33.5v4.5M25.75 35.75h4.5" stroke="#0A7C86" stroke-width="1.4" stroke-linecap="round"/>
        <path d="M20.5 20.5v23" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" opacity="0.42"/>`;
      break;

    case 'injection':
      inner = `
        <defs>
          <linearGradient id="${a}" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#E0F2FE"/>
            <stop offset="50%" stop-color="#FFFFFF"/>
            <stop offset="100%" stop-color="#BAE6FD"/>
          </linearGradient>
          <linearGradient id="${b}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#38BDF8" stop-opacity="0.35"/>
            <stop offset="100%" stop-color="#0A7C86" stop-opacity="0.5"/>
          </linearGradient>
        </defs>
        <ellipse cx="26" cy="48.5" rx="14" ry="2.2" fill="#0F2C44" opacity="0.1"/>
        <!-- Small companion ampoule -->
        <path d="M38.5 19l1.8 4.8v19.5a2 2 0 0 1-2 2h-4.6a2 2 0 0 1-2-2V23.8L33.5 19c-.4-1.3.4-2.5 1.5-2.5h2c1.1 0 1.9 1.2 1.5 2.5Z" fill="url(#${a})" stroke="#475569" stroke-width="1.1"/>
        <line x1="33.5" y1="22.5" x2="38.5" y2="22.5" stroke="#0A7C86" stroke-width="1.1"/>
        <rect x="32.5" y="33" width="7" height="10.5" rx="1" fill="#0A7C86" opacity="0.22"/>
        <!-- Main glass vial -->
        <rect x="17" y="9" width="12" height="3.2" rx="1.4" fill="#0A7C86" stroke="#0F2C44" stroke-width="1.2"/>
        <rect x="16" y="12" width="14" height="4.5" rx="1.2" fill="#CBD5E1" stroke="#0F2C44" stroke-width="1.2"/>
        <path d="M18 16.5h10v2.5l3 2.8v23.5a2.5 2.5 0 0 1-2.5 2.5h-11a2.5 2.5 0 0 1-2.5-2.5V21.8l3-2.8v-2.5Z" fill="url(#${a})" stroke="#0F2C44" stroke-width="1.35" stroke-linejoin="round"/>
        <rect x="15.7" y="30" width="14.6" height="16.8" rx="1.8" fill="url(#${b})"/>
        <ellipse cx="23" cy="30" rx="7.3" ry="1.3" fill="#7DD3FC" opacity="0.7"/>
        <rect x="16.5" y="22.5" width="13" height="8" rx="1" fill="#FFFFFF" stroke="#0F2C44" stroke-width="0.9"/>
        <path d="M18.5 25.5h9M18.5 28h6" stroke="#0A7C86" stroke-width="1.2" stroke-linecap="round"/>`;
      break;

    case 'drops':
      inner = `
        <defs>
          <linearGradient id="${a}" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#F8FAFC"/>
            <stop offset="100%" stop-color="#DBEAFE"/>
          </linearGradient>
        </defs>
        <ellipse cx="25" cy="48.5" rx="10" ry="2" fill="#0F2C44" opacity="0.1"/>
        <!-- Tapered dropper tip + cap -->
        <path d="M23.5 8.5c0-1 .7-1.8 1.5-1.8s1.5.8 1.5 1.8l1.2 6h-5.4l1.2-6Z" fill="#E2E8F0" stroke="#0F2C44" stroke-width="1.2"/>
        <rect x="20" y="14.5" width="10" height="4.5" rx="1" fill="#0A7C86" stroke="#0F2C44" stroke-width="1.2"/>
        <path d="M18.5 19h13l2.2 4.2v21a2.8 2.8 0 0 1-2.8 2.8H19.1a2.8 2.8 0 0 1-2.8-2.8v-21L18.5 19Z" fill="url(#${a})" stroke="#0F2C44" stroke-width="1.35"/>
        <rect x="17" y="25.5" width="16" height="14" rx="1.5" fill="#FFFFFF" stroke="#0F2C44" stroke-width="0.95"/>
        <rect x="17" y="25.5" width="16" height="4.5" rx="1" fill="#0A7C86"/>
        <!-- Hanging teal micro-drop -->
        <path d="M39.5 17.5c0 0 4.5 5.2 4.5 8.2a4.5 4.5 0 1 1-9 0c0-3 4.5-8.2 4.5-8.2Z" fill="#0A7C86" opacity="0.18" stroke="#0A7C86" stroke-width="1.3"/>
        <path d="M37.8 24.5a2 2 0 0 0 1.4 2.4" fill="none" stroke="#FFFFFF" stroke-width="1.2" stroke-linecap="round"/>`;
      break;

    case 'cream':
      inner = `
        <defs>
          <linearGradient id="${a}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#FFFFFF"/>
            <stop offset="65%" stop-color="#E2E8F0"/>
            <stop offset="100%" stop-color="#CBD5E1"/>
          </linearGradient>
        </defs>
        <g transform="rotate(-38 28 28)">
          <rect x="18" y="42" width="20" height="5" rx="1.2" fill="#94A3B8" stroke="#0F2C44" stroke-width="1.2"/>
          <path d="M21 15h14l3 27H18l3-27Z" fill="url(#${a})" stroke="#0F2C44" stroke-width="1.35" stroke-linejoin="round"/>
          <rect x="20.2" y="24" width="15.6" height="10" rx="1" fill="#0A7C86"/>
          <path d="M25.5 29h5M28 26.5v5" stroke="#FFFFFF" stroke-width="1.4" stroke-linecap="round"/>
          <path d="M24 11.5h8v3.5h-8z" fill="#0F2C44" stroke="#0F2C44" stroke-width="1"/>
          <rect x="24.5" y="7" width="7" height="4.8" rx="1" fill="#0A7C86" stroke="#0F2C44" stroke-width="1.2"/>
          <line x1="22.5" y1="18" x2="21.5" y2="39" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" opacity="0.75"/>
        </g>`;
      break;

    case 'iv_fluid':
      inner = `
        <defs>
          <linearGradient id="${a}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#F0F9FF"/>
            <stop offset="48%" stop-color="#E0F2FE"/>
            <stop offset="100%" stop-color="#BAE6FD"/>
          </linearGradient>
          <linearGradient id="${b}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#38BDF8" stop-opacity="0.22"/>
            <stop offset="100%" stop-color="#0A7C86" stop-opacity="0.34"/>
          </linearGradient>
        </defs>
        <rect x="14" y="9" width="28" height="36" rx="6" fill="url(#${a})" stroke="#0F2C44" stroke-width="1.35"/>
        <circle cx="28" cy="13" r="1.8" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.1"/>
        <path d="M15 27c4-1.8 8 1.5 13 0s9-1.5 13 0v14a4.8 4.8 0 0 1-4.8 4.8H19.8A4.8 4.8 0 0 1 15 41V27Z" fill="url(#${b})"/>
        <rect x="19" y="18" width="18" height="12" rx="2" fill="#FFFFFF" stroke="#0A7C86" stroke-width="1"/>
        <path d="M22 22h12M22 26h8" stroke="#0A7C86" stroke-width="1.4" stroke-linecap="round"/>
        <path d="M36 33h3M36 37h3M36 41h3" stroke="#0F2C44" stroke-width="1" stroke-linecap="round" opacity="0.45"/>
        <rect x="21" y="45" width="4" height="4.5" rx="1" fill="#0A7C86" stroke="#0F2C44" stroke-width="1.1"/>
        <rect x="31" y="45" width="4" height="4.5" rx="1" fill="#E2E8F0" stroke="#0F2C44" stroke-width="1.1"/>`;
      break;

    case 'cons_syringe':
      inner = `
        <defs>
          <linearGradient id="${a}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#F8FAFC"/>
            <stop offset="100%" stop-color="#E2E8F0"/>
          </linearGradient>
        </defs>
        <g transform="rotate(42 28 28)">
          <!-- Needle + Hub -->
          <line x1="28" y1="4.5" x2="28" y2="14" stroke="#64748B" stroke-width="1.4" stroke-linecap="round"/>
          <path d="M25.5 14h5l.8 4h-6.6l.8-4Z" fill="#0A7C86" stroke="#0F2C44" stroke-width="1.15"/>
          <!-- Barrel -->
          <rect x="22.5" y="18" width="11" height="20" rx="1.5" fill="url(#${a})" stroke="#0F2C44" stroke-width="1.3"/>
          <!-- Graduations -->
          <path d="M22.5 22h3.5M22.5 26h4.5M22.5 30h3.5M22.5 34h4.5" stroke="#0A7C86" stroke-width="1.1"/>
          <!-- Plunger stopper & rod -->
          <rect x="23.5" y="28" width="9" height="3" rx="0.8" fill="#0A7C86"/>
          <line x1="28" y1="31" x2="28" y2="46.5" stroke="#0F2C44" stroke-width="2.2"/>
          <rect x="20" y="38" width="16" height="2.4" rx="1" fill="#CBD5E1" stroke="#0F2C44" stroke-width="1.1"/>
          <rect x="22.5" y="46.5" width="11" height="2.6" rx="1" fill="#0A7C86" stroke="#0F2C44" stroke-width="1.1"/>
        </g>`;
      break;

    case 'cons_cannula':
      inner = `
        <defs>
          <linearGradient id="${a}" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#E6F4F5"/>
            <stop offset="100%" stop-color="#CCFBF1"/>
          </linearGradient>
        </defs>
        <g transform="rotate(-28 28 28)">
          <!-- Fixation butterfly wings -->
          <path d="M12 24c0-2.5 2-4 5.5-4h21c3.5 0 5.5 1.5 5.5 4v6c0 2.2-2 3.5-5.5 3.5h-21c-3.5 0-5.5-1.3-5.5-3.5V24Z" fill="url(#${a})" stroke="#0A7C86" stroke-width="1.25"/>
          <circle cx="16.5" cy="27" r="1.4" fill="#FFFFFF" stroke="#0A7C86" stroke-width="1"/>
          <circle cx="39.5" cy="27" r="1.4" fill="#FFFFFF" stroke="#0A7C86" stroke-width="1"/>
          <!-- Injection port turret & snap cap -->
          <rect x="23.5" y="13.5" width="9" height="5.5" rx="1.5" fill="#0A7C86" stroke="#0F2C44" stroke-width="1.2"/>
          <rect x="24.5" y="19" width="7" height="14" rx="1.5" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.25"/>
          <!-- Catheter needle & sheath above -->
          <path d="M26 7h4v6.5h-4Z" fill="#CBD5E1" stroke="#0F2C44" stroke-width="1.1"/>
          <line x1="28" y1="2.5" x2="28" y2="7" stroke="#0F2C44" stroke-width="1.35" stroke-linecap="round"/>
          <!-- Luer lock rear plug below -->
          <rect x="24" y="33" width="8" height="10" rx="1.5" fill="#0F2C44"/>
          <rect x="23" y="42.5" width="10" height="3.5" rx="1.2" fill="#E2E8F0" stroke="#0F2C44" stroke-width="1.1"/>
        </g>`;
      break;

    case 'cons_gloves':
      inner = `
        <defs>
          <linearGradient id="${a}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#FFFFFF"/>
            <stop offset="100%" stop-color="#E6F4F5"/>
          </linearGradient>
          <linearGradient id="${b}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#E0F2FE"/>
            <stop offset="100%" stop-color="#BAE6FD"/>
          </linearGradient>
        </defs>
        <ellipse cx="28" cy="49" rx="15" ry="2" fill="#0F2C44" opacity="0.1"/>
        <!-- Rear glove -->
        <path d="M29 11.5c0-1.2.9-2 2-2s2 .8 2 2v9l1-7.5c.2-1.1 1.1-1.8 2.1-1.7 1 .1 1.8 1 1.7 2.1l-1 8.6 1.5-5.8c.3-1 1.3-1.6 2.2-1.3 1 .3 1.5 1.3 1.2 2.3l-2.4 9.5v8.5l-12 2V24l-2.4-2.5c-.7-.8-.7-2 .1-2.7.8-.7 2-.6 2.7.2l1.3 1.4v-8.9Z" fill="url(#${b})" stroke="#0A7C86" stroke-width="1.15" stroke-linejoin="round"/>
        <!-- Front surgical glove -->
        <path d="M18.5 13.5c0-1.2 1-2.2 2.2-2.2 1.2 0 2.2 1 2.2 2.2v10l.5-8.5c.1-1.2 1-2.1 2.2-2.1 1.2.1 2.1 1 2 2.2l-.4 8.8 1.3-6.4c.2-1.1 1.3-1.9 2.4-1.6 1.1.2 1.8 1.3 1.6 2.4l-1.5 7.4 1.6-3.4c.5-1 1.7-1.4 2.7-.9.9.5 1.3 1.7.8 2.6L32 33v7.5H17.5V29l-3.6-4.2c-.8-.9-.7-2.2.2-3 .9-.7 2.2-.6 3 .2l1.4 1.6V13.5Z" fill="url(#${a})" stroke="#0F2C44" stroke-width="1.3" stroke-linejoin="round"/>
        <!-- Cuff rim -->
        <rect x="16.5" y="40.5" width="16.5" height="4.5" rx="1.6" fill="#0A7C86" stroke="#0F2C44" stroke-width="1.2"/>
        <circle cx="24.5" cy="33" r="3" fill="#E6F4F5" stroke="#0A7C86" stroke-width="1"/>`;
      break;

    case 'cons_cotton':
      inner = `
        <defs>
          <linearGradient id="${a}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#FFFFFF"/>
            <stop offset="65%" stop-color="#F1F5F9"/>
            <stop offset="100%" stop-color="#E2E8F0"/>
          </linearGradient>
        </defs>
        <ellipse cx="28" cy="47.5" rx="17" ry="2.2" fill="#0F2C44" opacity="0.1"/>
        <!-- Unrolled soft cotton flap on right -->
        <path d="M29 33h16.5c1.4 0 2.5 1.1 2.5 2.5v4.5a3 3 0 0 1-3 3H25V33Z" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.25" stroke-linejoin="round"/>
        <!-- Rolled cylinder -->
        <path d="M12 16.5h22c4.5 0 7.5 4.8 7.5 12S38.5 43 34 43H12Z" fill="url(#${a})" stroke="#0F2C44" stroke-width="1.35" stroke-linejoin="round"/>
        <!-- Paper wrapper belly band -->
        <path d="M20 16.5h10v26.5H20Z" fill="#E6F4F5" stroke="#0A7C86" stroke-width="1.1"/>
        <path d="M25 26.5v5.5M22.25 29.25h5.5" stroke="#0A7C86" stroke-width="1.5" stroke-linecap="round"/>
        <!-- Left spiral face -->
        <ellipse cx="13.5" cy="29.75" rx="5.5" ry="13.25" fill="#F8FAFC" stroke="#0F2C44" stroke-width="1.3"/>
        <path d="M13.5 23.5c-1.8 0-3 2.8-3 6.2 0 3.5 1.3 6.3 3 6.3 1.4 0 2.4-2 2.4-4.5 0-2-.8-3.4-1.8-3.4-.8 0-1.4 1.1-1.4 2.4" fill="none" stroke="#0A7C86" stroke-width="1.25" stroke-linecap="round"/>`;
      break;

    case 'cons_mask':
      inner = `
        <path d="M13 21c-3.5 0-5 2.5-5 6.5s1.5 6.5 5 6.5M43 21c3.5 0 5 2.5 5 6.5s-1.5 6.5-5 6.5" fill="none" stroke="#0F2C44" stroke-width="1.4" stroke-linecap="round"/>
        <rect x="13" y="16" width="30" height="23" rx="5" fill="#E0F2FE" stroke="#0F2C44" stroke-width="1.35"/>
        <rect x="19" y="18.5" width="18" height="2" rx="1" fill="#0A7C86"/>
        <path d="M15.5 23.5h25M15.5 28h25M15.5 32.5h25" stroke="#0A7C86" stroke-width="1.2" stroke-linecap="round"/>`;
      break;

    case 'consumable':
      inner = `
        <!-- Common Medical Consumables Sterile Pouch / Kit -->
        <defs>
          <linearGradient id="${a}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#FFFFFF"/>
            <stop offset="100%" stop-color="#E6F4F5"/>
          </linearGradient>
        </defs>
        <ellipse cx="28" cy="48.5" rx="14.5" ry="2" fill="#0F2C44" opacity="0.1"/>
        <rect x="11" y="9" width="34" height="38" rx="4.5" fill="url(#${a})" stroke="#0F2C44" stroke-width="1.35"/>
        <!-- Tear seal rim -->
        <line x1="11" y1="15.5" x2="45" y2="15.5" stroke="#0A7C86" stroke-width="1.15" stroke-dasharray="2.5 2"/>
        <path d="M45 13l-2.5 2.5L45 18" fill="none" stroke="#0A7C86" stroke-width="1.2" stroke-linecap="round"/>
        <!-- Clear sterile window & medical cross -->
        <rect x="15.5" y="19.5" width="25" height="22" rx="3" fill="#FFFFFF" stroke="#0A7C86" stroke-width="1.1"/>
        <circle cx="28" cy="28.5" r="6.8" fill="#E6F4F5" stroke="#0A7C86" stroke-width="1.15"/>
        <path d="M28 24.8v7.4M24.3 28.5h7.4" stroke="#0A7C86" stroke-width="2" stroke-linecap="round"/>
        <path d="M19.5 38.5h17" stroke="#64748B" stroke-width="1.1" stroke-linecap="round"/>`;
      break;

    case 'gen_a4':
      inner = `
        <defs>
          <linearGradient id="${a}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#FFFFFF"/>
            <stop offset="100%" stop-color="#E2E8F0"/>
          </linearGradient>
        </defs>
        <ellipse cx="28" cy="48.5" rx="16" ry="2.2" fill="#0F2C44" opacity="0.1"/>
        <!-- Ream base stack (500 sheets thickness) -->
        <path d="M10 38v4.5c0 1.3 1 2.3 2.3 2.3h31.4c1.3 0 2.3-1 2.3-2.3V38" fill="#CBD5E1" stroke="#0F2C44" stroke-width="1.3" stroke-linejoin="round"/>
        <path d="M10 33.5h36v4.5H10z" fill="#E2E8F0" stroke="#0F2C44" stroke-width="1.2"/>
        <!-- Top clean crisp A4 sheet pack -->
        <path d="M10 11.5h26.5L46 21v12.5H10V11.5Z" fill="url(#${a})" stroke="#0F2C44" stroke-width="1.35" stroke-linejoin="round"/>
        <path d="M36.5 11.5V21H46" fill="#E6F4F5" stroke="#0F2C44" stroke-width="1.25" stroke-linejoin="round"/>
        <!-- A4 teal wrap belly band & badge -->
        <rect x="10" y="21.5" width="36" height="8.5" fill="#0A7C86" stroke="#0F2C44" stroke-width="1.1"/>
        <text x="28" y="28" text-anchor="middle" fill="#FFFFFF" font-size="7.2" font-weight="800" font-family="system-ui,sans-serif">A4</text>
        <path d="M14.5 16.5h15" stroke="#94A3B8" stroke-width="1.2" stroke-linecap="round"/>`;
      break;

    case 'gen_billroll':
      inner = `
        <ellipse cx="27" cy="48.5" rx="15" ry="2.2" fill="#0F2C44" opacity="0.1"/>
        <!-- Unrolled printed receipt slip -->
        <path d="M33 20v23l-2.5-1.5-2.5 1.5-2.5-1.5-2.5 1.5V27" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.2" stroke-linejoin="round"/>
        <path d="M25 31.5h6M25 35h5M25 38.5h6" stroke="#0A7C86" stroke-width="1.1" stroke-linecap="round"/>
        <!-- Wound roll body -->
        <rect x="10" y="13" width="23" height="22" rx="10" fill="#F8FAFC" stroke="#0F2C44" stroke-width="1.35"/>
        <path d="M21 13h14c4 0 7 4.9 7 11s-3 11-7 11H21" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.35"/>
        <!-- Hollow roll core -->
        <ellipse cx="19" cy="24" rx="5.8" ry="8.5" fill="#E2E8F0" stroke="#0F2C44" stroke-width="1.15"/>
        <ellipse cx="19" cy="24" rx="2.6" ry="3.8" fill="#0A7C86"/>`;
      break;

    case 'gen_tissue':
      inner = `
        <ellipse cx="28" cy="48" rx="15" ry="2.2" fill="#0F2C44" opacity="0.1"/>
        <!-- Trailing tissue sheet -->
        <path d="M33.5 23v19.5c0 1.4 1.1 2.5 2.5 2.5h8V25.5" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.3" stroke-linejoin="round"/>
        <path d="M34 34h10" stroke="#94A3B8" stroke-width="1" stroke-dasharray="2 2"/>
        <!-- Perforated tissue roll -->
        <rect x="11" y="13" width="25" height="28" rx="4.5" fill="#F8FAFC" stroke="#0F2C44" stroke-width="1.35"/>
        <ellipse cx="23.5" cy="14" rx="12.5" ry="4.5" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.3"/>
        <ellipse cx="23.5" cy="14" rx="4.2" ry="1.6" fill="#0A7C86"/>
        <path d="M16 25h15M16 30h12" stroke="#0A7C86" stroke-width="1.15" stroke-linecap="round" opacity="0.5"/>`;
      break;

    case 'gen_pen':
      inner = `
        <ellipse cx="28" cy="48" rx="14" ry="2" fill="#0F2C44" opacity="0.1"/>
        <!-- Subtle memo corner behind -->
        <rect x="11" y="13" width="26" height="33" rx="3.5" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.25"/>
        <path d="M16 21h14M16 26.5h11M16 32h9" stroke="#CBD5E1" stroke-width="1.3" stroke-linecap="round"/>
        <!-- Studio Ballpoint Pen diagonal -->
        <g transform="translate(31 28) rotate(35)">
          <rect x="-3.5" y="-17" width="7" height="25" rx="2.5" fill="#0A7C86" stroke="#0F2C44" stroke-width="1.3"/>
          <rect x="-3.5" y="-17" width="7" height="6" rx="2" fill="#0F2C44"/>
          <line x1="2.2" y1="-11" x2="2.2" y2="-2" stroke="#FFFFFF" stroke-width="1.2" stroke-linecap="round"/>
          <path d="M-3.5 8h7L0 17-3.5 8Z" fill="#E2E8F0" stroke="#0F2C44" stroke-width="1.2" stroke-linejoin="round"/>
          <circle cx="0" cy="16.5" r="1" fill="#0F2C44"/>
        </g>`;
      break;

    case 'gen_linen':
      inner = `
        <defs>
          <linearGradient id="${a}" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#FFFFFF"/>
            <stop offset="100%" stop-color="#E6F4F5"/>
          </linearGradient>
        </defs>
        <ellipse cx="28" cy="48" rx="18" ry="2.2" fill="#0F2C44" opacity="0.1"/>
        <!-- Bottom folded sheet -->
        <rect x="9" y="33" width="38" height="11" rx="4.5" fill="#E2E8F0" stroke="#0F2C44" stroke-width="1.3"/>
        <line x1="15" y1="38.5" x2="41" y2="38.5" stroke="#94A3B8" stroke-width="1.1"/>
        <!-- Middle folded sheet -->
        <rect x="10" y="23" width="36" height="11" rx="4.5" fill="url(#${a})" stroke="#0F2C44" stroke-width="1.3"/>
        <line x1="16" y1="28.5" x2="40" y2="28.5" stroke="#0A7C86" stroke-width="1.15" opacity="0.65"/>
        <!-- Top crisp folded cotton bed sheet -->
        <rect x="11" y="13" width="34" height="11" rx="4.5" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.35"/>
        <rect x="23" y="15.5" width="10" height="5.5" rx="1.2" fill="#0A7C86"/>
        <path d="M28 16.8v2.9M26.55 18.25h2.9" stroke="#FFFFFF" stroke-width="1.2" stroke-linecap="round"/>`;
      break;

    case 'gen_gown':
      inner = `
        <ellipse cx="28" cy="48.5" rx="14" ry="2" fill="#0F2C44" opacity="0.1"/>
        <path d="M20 11h16l8 7-4 6.5-4-3v23.5H20V21.5l-4 3L12 18l8-7Z" fill="#E6F4F5" stroke="#0F2C44" stroke-width="1.35" stroke-linejoin="round"/>
        <path d="M23 11c1.2 2.8 8.8 2.8 10 0" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.2"/>
        <line x1="20" y1="28.5" x2="36" y2="28.5" stroke="#0A7C86" stroke-width="1.4"/>
        <rect x="29" y="17.5" width="4.5" height="5" rx="1" fill="#FFFFFF" stroke="#0A7C86" stroke-width="1"/>`;
      break;

    case 'gen_can':
      inner = `
        <defs>
          <linearGradient id="${a}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#E6F4F5"/>
            <stop offset="100%" stop-color="#BAE6FD"/>
          </linearGradient>
        </defs>
        <ellipse cx="28" cy="48.5" rx="15" ry="2.2" fill="#0F2C44" opacity="0.1"/>
        <!-- Spout cap -->
        <rect x="17" y="8" width="9" height="4.5" rx="1.4" fill="#0A7C86" stroke="#0F2C44" stroke-width="1.2"/>
        <!-- Molded 5L Jerrycan body -->
        <path d="M16 12.5h18c4.2 0 7.5 3.3 7.5 7.5v22a4 4 0 0 1-4 4H16.5a4 4 0 0 1-4-4V18a5.5 5.5 0 0 1 3.5-5.5Z" fill="url(#${a})" stroke="#0F2C44" stroke-width="1.35" stroke-linejoin="round"/>
        <!-- Integrated carry handle cutout -->
        <rect x="29" y="16" width="8" height="4.5" rx="2" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.2"/>
        <!-- Front product label + hygiene drop -->
        <rect x="16.5" y="24.5" width="21" height="16.5" rx="2.5" fill="#FFFFFF" stroke="#0A7C86" stroke-width="1.1"/>
        <path d="M27 27.5s3.5 3.8 3.5 6a3.5 3.5 0 1 1-7 0c0-2.2 3.5-6 3.5-6Z" fill="#0A7C86" opacity="0.85"/>`;
      break;

    case 'gen_pump':
      inner = `
        <ellipse cx="28" cy="48.5" rx="13" ry="2.2" fill="#0F2C44" opacity="0.1"/>
        <!-- Pump nozzle & neck -->
        <path d="M24 9.5h12l1.5 2.5h-9.5v4.5h-4V9.5Z" fill="#0F2C44" stroke="#0F2C44" stroke-width="1" stroke-linejoin="round"/>
        <rect x="23" y="16.5" width="10" height="4" rx="1.2" fill="#0A7C86" stroke="#0F2C44" stroke-width="1.2"/>
        <!-- Bottle -->
        <rect x="15" y="20.5" width="26" height="25.5" rx="6" fill="#E6F4F5" stroke="#0F2C44" stroke-width="1.35"/>
        <rect x="19" y="26.5" width="18" height="13.5" rx="2" fill="#FFFFFF" stroke="#0A7C86" stroke-width="1"/>
        <path d="M28 29.2s3.2 3.4 3.2 5.4a3.2 3.2 0 1 1-6.4 0c0-2 3.2-5.4 3.2-5.4Z" fill="#0A7C86"/>`;
      break;

    case 'gen_bag':
      inner = `
        <ellipse cx="28" cy="48.5" rx="15" ry="2.2" fill="#0F2C44" opacity="0.1"/>
        <!-- Tied garbage bag roll & liner -->
        <path d="M21 15l3-4.5h8l3 4.5 5 8.5v19a3.5 3.5 0 0 1-3.5 3.5h-17A3.5 3.5 0 0 1 16 42.5v-19L21 15Z" fill="#334155" stroke="#0F2C44" stroke-width="1.35" stroke-linejoin="round"/>
        <rect x="20" y="14.5" width="16" height="3" rx="1.5" fill="#0A7C86" stroke="#0F2C44" stroke-width="1"/>
        <path d="M23 27l5 5 5-5" fill="none" stroke="#94A3B8" stroke-width="1.2" stroke-linecap="round"/>
        <rect x="21" y="34" width="14" height="6" rx="1.5" fill="#FFFFFF" opacity="0.9"/>
        <path d="M24 37h8" stroke="#0A7C86" stroke-width="1.4" stroke-linecap="round"/>`;
      break;

    case 'general':
      inner = `
        <!-- Common General Supplies Carton / Utility Crate -->
        <defs>
          <linearGradient id="${a}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#FFFFFF"/>
            <stop offset="100%" stop-color="#E2E8F0"/>
          </linearGradient>
        </defs>
        <ellipse cx="28" cy="48" rx="17" ry="2.2" fill="#0F2C44" opacity="0.1"/>
        <rect x="10" y="18" width="36" height="27" rx="4" fill="url(#${a})" stroke="#0F2C44" stroke-width="1.35"/>
        <!-- Reinforced top lid -->
        <rect x="8.5" y="12.5" width="39" height="6.5" rx="2.5" fill="#0F2C44"/>
        <rect x="21" y="23.5" width="14" height="3.2" rx="1.5" fill="#0A7C86"/>
        <!-- Inventory label tag -->
        <rect x="15" y="30" width="26" height="10" rx="2" fill="#FFFFFF" stroke="#0A7C86" stroke-width="1"/>
        <path d="M18.5 33.5h11M18.5 36.8h7" stroke="#0A7C86" stroke-width="1.25" stroke-linecap="round"/>
        <circle cx="36" cy="35" r="2.2" fill="#0A7C86"/>`;
      break;

    case 'medicine':
      inner = `
        <!-- Common Pharmaceutical Medicine Pack -->
        <ellipse cx="28" cy="48" rx="16" ry="2.2" fill="#0F2C44" opacity="0.1"/>
        <rect x="10" y="13" width="36" height="31" rx="4.5" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.35"/>
        <rect x="10" y="13" width="36" height="8" rx="3" fill="#0A7C86" stroke="#0F2C44" stroke-width="1.2"/>
        <circle cx="20" cy="32.5" r="6" fill="#E6F4F5" stroke="#0A7C86" stroke-width="1.2"/>
        <path d="M20 29.5v6M17 32.5h6" stroke="#0A7C86" stroke-width="1.6" stroke-linecap="round"/>
        <path d="M30 29.5h10M30 34.5h7" stroke="#0F2C44" stroke-width="1.5" stroke-linecap="round"/>`;
      break;

    case 'inhaler':
    default:
      inner = `
        <rect x="19" y="10" width="13" height="11" rx="2" fill="#E2E8F0" stroke="#0F2C44" stroke-width="1.25"/>
        <path d="M17 18h17v18c0 2.5 1.8 3 4.5 3H43v7H20a4 4 0 0 1-4-4V18h1Z" fill="#0A7C86" stroke="#0F2C44" stroke-width="1.35" stroke-linejoin="round"/>
        <rect x="39" y="39" width="4" height="7" rx="1" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.1"/>`;
      break;
  }

  return `<svg class="${cls}" viewBox="0 0 56 56" width="56" height="56" aria-hidden="true">${inner}${tempBadgeSVG(opts.cold, opts.frozen)}</svg>`;
}

/**
 * Studio-illustrated Lab Supply / Kit SVG (56x56 viewBox) for Store Stocks & Lab Stock integration.
 * kind: 'REAGENT' | 'CARTRIDGE' | 'RAPID' | 'STRIP' | 'CONTROL' | 'CONSUMABLE'
 */
export function labKindSVG(kind = 'REAGENT', opts = {}) {
  const k = String(kind || 'REAGENT').toUpperCase();
  const size = opts.size || 'md';
  const cls = `inv-form-svg is-${size} is-lab-${k.toLowerCase()}`;

  const a = gid('la');
  const b = gid('lb');

  let inner = '';
  switch (k) {
    case 'REAGENT':
      inner = `
        <defs>
          <linearGradient id="${a}" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#0F2C44"/>
            <stop offset="55%" stop-color="#1E4B6E"/>
            <stop offset="100%" stop-color="#0A2133"/>
          </linearGradient>
          <linearGradient id="${b}" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#CCFBF1"/>
            <stop offset="55%" stop-color="#FFFFFF"/>
            <stop offset="100%" stop-color="#99F6E4"/>
          </linearGradient>
        </defs>
        <ellipse cx="28" cy="48.5" rx="16" ry="2.2" fill="#0F2C44" opacity="0.1"/>
        <!-- Tall dark bottle behind -->
        <rect x="29" y="8" width="10" height="4.5" rx="1.3" fill="#0A7C86" stroke="#0F2C44" stroke-width="1.15"/>
        <path d="M28 12.5h12l2.5 4.2v27a2.5 2.5 0 0 1-2.5 2.5H28a2.5 2.5 0 0 1-2.5-2.5v-27L28 12.5Z" fill="url(#${a})" stroke="#0F2C44" stroke-width="1.25"/>
        <rect x="27.5" y="21" width="13" height="12" rx="1.2" fill="#FFFFFF" opacity="0.95"/>
        <path d="M30 25h8M30 28.5h5" stroke="#0A7C86" stroke-width="1.3" stroke-linecap="round"/>
        <!-- Front calibrated reagent bottle -->
        <rect x="14" y="13" width="9" height="4.5" rx="1.3" fill="#0F2C44" stroke="#0F2C44" stroke-width="1.15"/>
        <path d="M13 17.5h11l2.8 4.2v23.5a2.5 2.5 0 0 1-2.5 2.5H12.7a2.5 2.5 0 0 1-2.5-2.5V21.7L13 17.5Z" fill="url(#${b})" stroke="#0F2C44" stroke-width="1.3"/>
        <rect x="11" y="29" width="15" height="17.5" rx="1.8" fill="#0A7C86" opacity="0.28"/>
        <rect x="12" y="22.5" width="13" height="8" rx="1" fill="#FFFFFF" stroke="#0A7C86" stroke-width="0.95"/>
        <path d="M14.5 25.5h8M14.5 28h5.5" stroke="#0F2C44" stroke-width="1.1" stroke-linecap="round"/>`;
      break;

    case 'CARTRIDGE':
      inner = `
        <defs>
          <linearGradient id="${a}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#F8FAFC"/>
            <stop offset="100%" stop-color="#DCE6F0"/>
          </linearGradient>
        </defs>
        <rect x="10" y="12" width="36" height="33" rx="5" fill="#0F2C44" opacity="0.09" transform="translate(0 1.5)"/>
        <path d="M12 11h26l6 6v24a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4V15a4 4 0 0 1 4-4Z" fill="url(#${a})" stroke="#0F2C44" stroke-width="1.35" stroke-linejoin="round"/>
        <rect x="14" y="16" width="24" height="12" rx="2" fill="#0A7C86"/>
        <rect x="17" y="18.5" width="12" height="7" rx="1" fill="#E0F2FE" stroke="#FFFFFF" stroke-width="0.8"/>
        <circle cx="34" cy="22" r="2.2" fill="#99F6E4"/>
        <!-- Microfluidic contacts & barcode -->
        <rect x="14" y="32" width="4" height="7" rx="0.8" fill="#D97706" stroke="#0F2C44" stroke-width="0.8"/>
        <rect x="20" y="32" width="4" height="7" rx="0.8" fill="#D97706" stroke="#0F2C44" stroke-width="0.8"/>
        <rect x="26" y="32" width="4" height="7" rx="0.8" fill="#D97706" stroke="#0F2C44" stroke-width="0.8"/>
        <rect x="33" y="32" width="7" height="7" rx="1.2" fill="#FFFFFF" stroke="#0F2C44" stroke-width="0.9"/>
        <circle cx="36.5" cy="35.5" r="1.5" fill="#0A7C86"/>`;
      break;

    case 'RAPID':
      inner = `
        <rect x="14" y="8" width="24" height="40" rx="5" fill="#0F2C44" opacity="0.09" transform="translate(1.5 1.5)"/>
        <rect x="14" y="8" width="24" height="40" rx="5" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.35"/>
        <rect x="17.5" y="12" width="17" height="5" rx="1.5" fill="#0A7C86"/>
        <!-- Result cassette window C / T -->
        <rect x="19" y="20" width="14" height="14" rx="2" fill="#F1F5F9" stroke="#64748B" stroke-width="1"/>
        <line x1="21.5" y1="24" x2="30.5" y2="24" stroke="#DC2626" stroke-width="1.6" stroke-linecap="round"/>
        <line x1="21.5" y1="29.5" x2="30.5" y2="29.5" stroke="#0A7C86" stroke-width="1.3" stroke-dasharray="1.5 1.5" stroke-linecap="round"/>
        <!-- Sample drop well -->
        <circle cx="26" cy="40.5" r="3.8" fill="#E0F2FE" stroke="#0A7C86" stroke-width="1.2"/>
        <circle cx="26" cy="40.5" r="1.5" fill="#0A7C86"/>
        <!-- Companion buffer dropper bottle -->
        <path d="M40.5 22l1.8 4.2v15a2 2 0 0 1-2 2h-1.8a2 2 0 0 1-2-2v-15l1.8-4.2h2.2Z" fill="#E6F4F5" stroke="#0A7C86" stroke-width="1.1"/>`;
      break;

    case 'STRIP':
      inner = `
        <ellipse cx="22" cy="48" rx="10.5" ry="2" fill="#0F2C44" opacity="0.1"/>
        <!-- Strip Canister -->
        <rect x="12" y="11" width="19" height="4.5" rx="1.5" fill="#0F2C44"/>
        <rect x="13" y="15.5" width="17" height="31" rx="3" fill="#F8FAFC" stroke="#0F2C44" stroke-width="1.35"/>
        <rect x="14.5" y="21" width="14" height="17" rx="1" fill="#0A7C86" opacity="0.18" stroke="#0A7C86" stroke-width="0.9"/>
        <rect x="16" y="24" width="3.5" height="3.5" rx="0.6" fill="#059669"/>
        <rect x="21" y="24" width="3.5" height="3.5" rx="0.6" fill="#D97706"/>
        <rect x="16" y="29.5" width="3.5" height="3.5" rx="0.6" fill="#0284C7"/>
        <rect x="21" y="29.5" width="3.5" height="3.5" rx="0.6" fill="#7C3AED"/>
        <!-- Leaning Reagent Test Strip -->
        <g transform="rotate(24 38 28)">
          <rect x="35" y="8" width="6" height="36" rx="1.5" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.2"/>
          <rect x="36.2" y="11" width="3.6" height="3.6" rx="0.5" fill="#F59E0B"/>
          <rect x="36.2" y="16" width="3.6" height="3.6" rx="0.5" fill="#10B981"/>
          <rect x="36.2" y="21" width="3.6" height="3.6" rx="0.5" fill="#0A7C86"/>
        </g>`;
      break;

    case 'CONTROL':
      inner = `
        <ellipse cx="28" cy="48.5" rx="11" ry="2" fill="#0F2C44" opacity="0.11"/>
        <rect x="22" y="9" width="12" height="4" rx="1.4" fill="#0F2C44"/>
        <rect x="20.5" y="13" width="15" height="4" rx="1.2" fill="#CBD5E1" stroke="#0F2C44" stroke-width="1.2"/>
        <path d="M21 17h14l2.5 3.8v23.5a2.8 2.8 0 0 1-2.8 2.8H21.3a2.8 2.8 0 0 1-2.8-2.8V20.8L21 17Z" fill="#FEF3C7" stroke="#0F2C44" stroke-width="1.35"/>
        <rect x="19" y="24" width="18" height="15" rx="1.5" fill="#FFFFFF" stroke="#0F2C44" stroke-width="0.95"/>
        <circle cx="28" cy="31.5" r="5" fill="none" stroke="#0A7C86" stroke-width="1.3"/>
        <circle cx="28" cy="31.5" r="2.2" fill="#0A7C86"/>`;
      break;

    case 'CONSUMABLE':
    default: {
      const nm = String(opts.name || '').toLowerCase();
      if (/\b(urine|container|specimen\s*cup)\b/.test(nm)) {
        inner = `
          <ellipse cx="28" cy="48.5" rx="12.5" ry="2" fill="#0F2C44" opacity="0.1"/>
          <rect x="13.5" y="10" width="29" height="6.5" rx="2" fill="#0A7C86" stroke="#0F2C44" stroke-width="1.3"/>
          <path d="M17 12v3M22 12v3M28 12v3M34 12v3M39 12v3" stroke="#99F6E4" stroke-width="1" opacity="0.7"/>
          <path d="M16 16.5h24l-2.5 27a3.5 3.5 0 0 1-3.5 3.2H22a3.5 3.5 0 0 1-3.5-3.2l-2.5-27Z" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.35" stroke-linejoin="round"/>
          <rect x="19" y="24" width="18" height="12" rx="1.5" fill="#FEF3C7" stroke="#D97706" stroke-width="0.9"/>
          <path d="M22 28h12M22 31.5h8" stroke="#0F2C44" stroke-width="1.15" stroke-linecap="round"/>`;
      } else {
        const single = /\bedta|lavender\b/.test(nm) ? ['#7C3AED', '#DDD6FE'] : /\bserum|plain|red\b/.test(nm) ? ['#DC2626', '#FECACA'] : /\bfluoride|grey|gray\b/.test(nm) ? ['#64748B', '#E2E8F0'] : null;
        inner = single ? `
          <rect x="15" y="36" width="26" height="10" rx="2.5" fill="#E2E8F0" stroke="#0F2C44" stroke-width="1.3"/>
          <rect x="21" y="9" width="14" height="6" rx="2" fill="${single[0]}" stroke="#0F2C44" stroke-width="1.25"/>
          <path d="M22.5 15h11v23.5a5.5 5.5 0 0 1-11 0V15Z" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.3"/>
          <path d="M23.5 27h9v11a4.5 4.5 0 0 1-9 0V27Z" fill="${single[1]}"/>
          <rect x="24" y="19" width="8" height="6.5" rx="1" fill="#F8FAFC" stroke="#94A3B8" stroke-width="0.8"/>`
        : `
          <!-- Vacutainer Specimen Tubes in Rack -->
          <rect x="9" y="34" width="38" height="12" rx="2.5" fill="#E2E8F0" stroke="#0F2C44" stroke-width="1.3"/>
          <line x1="9" y1="38.5" x2="47" y2="38.5" stroke="#94A3B8" stroke-width="1.1"/>
          <!-- Tube 1: Lavender EDTA -->
          <rect x="15" y="11" width="10" height="4.5" rx="1.5" fill="#7C3AED" stroke="#0F2C44" stroke-width="1.15"/>
          <path d="M16 15.5h8v20.5a4 4 0 0 1-8 0V15.5Z" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.2"/>
          <path d="M16.5 27h7v8.5a3.5 3.5 0 0 1-7 0V27Z" fill="#DDD6FE"/>
          <!-- Tube 2: Serum Red -->
          <rect x="31" y="11" width="10" height="4.5" rx="1.5" fill="#DC2626" stroke="#0F2C44" stroke-width="1.15"/>
          <path d="M32 15.5h8v20.5a4 4 0 0 1-8 0V15.5Z" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.2"/>
          <path d="M32.5 25h7v10.5a3.5 3.5 0 0 1-7 0V25Z" fill="#FECACA"/>`;
      }
      break;
    }
  }

  return `<svg class="${cls}" viewBox="0 0 56 56" width="56" height="56" aria-hidden="true">${inner}${tempBadgeSVG(opts.cold, opts.frozen)}</svg>`;
}

/**
 * Segregation zone vector illustration (44x44 viewBox) for top zone cards and section headings.
 */
export function zoneSVG(zone) {
  switch (zone) {
    case 'store': // Central Store Warehouse Bays & Boxes
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <path d="M6 15 22 7l16 8v21a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V15Z" fill="#E0E7EF" stroke="#0F2C44" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M10 19h24v19H10z" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.2"/>
        <line x1="10" y1="28.5" x2="34" y2="28.5" stroke="#94A3B8" stroke-width="1.2"/>
        <rect x="13" y="21.5" width="7" height="5.5" rx="1" fill="#0A7C86" opacity="0.22" stroke="#0A7C86" stroke-width="1.1"/>
        <rect x="22" y="21.5" width="9" height="5.5" rx="1" fill="#0F2C44" opacity="0.16" stroke="#0F2C44" stroke-width="1.1"/>
        <rect x="13" y="30.5" width="9" height="6" rx="1" fill="#0F2C44" opacity="0.18" stroke="#0F2C44" stroke-width="1.1"/>
        <rect x="24" y="30.5" width="7" height="6" rx="1" fill="#0A7C86" opacity="0.85" stroke="#0F2C44" stroke-width="1.1"/>
      </svg>`;

    case 'pharmacy': // Pharmacy Selling Counter & Dispenser Shelf
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <rect x="7" y="10" width="30" height="26" rx="3" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.5"/>
        <path d="M7 10h30v6H7z" fill="#0A7C86" stroke="#0F2C44" stroke-width="1.4"/>
        <line x1="10" y1="26" x2="34" y2="26" stroke="#CBD5E1" stroke-width="1.2"/>
        <rect x="11" y="19" width="5" height="6" rx="1.2" fill="#E0F2FE" stroke="#0A7C86" stroke-width="1.1"/>
        <rect x="18.5" y="18.5" width="6" height="6.5" rx="1.2" fill="#D1FAE5" stroke="#059669" stroke-width="1.1"/>
        <rect x="27" y="19.5" width="6" height="5.5" rx="1.2" fill="#FEF3C7" stroke="#D97706" stroke-width="1.1"/>
        <path d="M5 36h34v2.5a1.5 1.5 0 0 1-1.5 1.5h-31A1.5 1.5 0 0 1 5 38.5V36Z" fill="#0F2C44"/>
        <circle cx="33" cy="13" r="5" fill="#10B981" stroke="#FFFFFF" stroke-width="1.5"/>
        <path d="M33 11v4M31 13h4" stroke="#FFFFFF" stroke-width="1.3" stroke-linecap="round"/>
      </svg>`;

    case 'refill': // Transfer & Shortage Queue
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <rect x="6" y="14" width="14" height="16" rx="2.5" fill="#FEF3C7" stroke="#D97706" stroke-width="1.4"/>
        <path d="M13 18.5v5.5M13 26.5v1" stroke="#B45309" stroke-width="1.8" stroke-linecap="round"/>
        <rect x="24" y="14" width="14" height="16" rx="2.5" fill="#E6F4F5" stroke="#0A7C86" stroke-width="1.4"/>
        <path d="M16 10h12l-3-3M28 10l-3 3" fill="none" stroke="#0F2C44" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M28 35H16l3-3M16 35l3 3" fill="none" stroke="#0A7C86" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;

    case 'vault': // Expiring & Held-Back Quarantine Vault
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <path d="M22 6 35 11v11c0 8.5-5.6 15.2-13 17-7.4-1.8-13-8.5-13-17V11L22 6Z" fill="#FEF2F2" stroke="#DC2626" stroke-width="1.5" stroke-linejoin="round"/>
        <circle cx="22" cy="21.5" r="7" fill="#FFFFFF" stroke="#DC2626" stroke-width="1.3"/>
        <path d="M22 17.8v4l2.8 1.8" fill="none" stroke="#B91C1C" stroke-width="1.5" stroke-linecap="round"/>
      </svg>`;

    case 'lab': // Laboratory Reagents & Kits Dispatch
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <path d="M17 8h10v3.5l-1.5 1.5 6.8 14.8c.9 2-.5 4.2-2.7 4.2H14.4c-2.2 0-3.6-2.2-2.7-4.2L18.5 13 17 11.5V8Z" fill="#E6F4F5" stroke="#0F2C44" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M13.5 23.5c3-1.4 5.5 1.2 8.5 0s5.5-1.2 8.5 0l1.4 3.2c.6 1.5-.4 3.3-2.1 3.3H14.2c-1.7 0-2.7-1.8-2.1-3.3l1.4-3.2Z" fill="#0A7C86" opacity="0.72"/>
        <circle cx="20" cy="21" r="1.4" fill="#0A7C86"/>
        <circle cx="24" cy="18" r="1" fill="#0F2C44"/>
      </svg>`;

    case 'meds': // Store Medicines Reserve (Pill Box + Cross)
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <rect x="7" y="11" width="30" height="24" rx="4" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.5"/>
        <rect x="7" y="11" width="30" height="7" rx="3" fill="#0F2C44"/>
        <circle cx="15" cy="26" r="4.2" fill="#E6F4F5" stroke="#0A7C86" stroke-width="1.3"/>
        <path d="M15 24v4M13 26h4" stroke="#0A7C86" stroke-width="1.4" stroke-linecap="round"/>
        <rect x="23" y="22.5" width="10" height="2.6" rx="1.2" fill="#0F2C44"/>
        <rect x="23" y="27.5" width="7" height="2.6" rx="1.2" fill="#0A7C86"/>
      </svg>`;

    case 'consumables': // Medical Consumables Sterile Tray & Glove/Syringe Emblem
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <rect x="8" y="8" width="28" height="28" rx="4.5" fill="#E6F4F5" stroke="#0F2C44" stroke-width="1.45"/>
        <line x1="8" y1="14" x2="36" y2="14" stroke="#0A7C86" stroke-width="1.2" stroke-dasharray="2.5 2"/>
        <rect x="12" y="17.5" width="20" height="14.5" rx="2.5" fill="#FFFFFF" stroke="#0A7C86" stroke-width="1.2"/>
        <path d="M22 21v7.5M18.25 24.75h7.5" stroke="#0A7C86" stroke-width="2" stroke-linecap="round"/>
      </svg>`;

    case 'general': // General Utility & Facility Supply Crate
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <rect x="7" y="14" width="30" height="21" rx="3.5" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.45"/>
        <rect x="5.5" y="10" width="33" height="5.5" rx="2" fill="#0F2C44"/>
        <rect x="17" y="18.5" width="10" height="2.6" rx="1.2" fill="#0A7C86"/>
        <rect x="12" y="24" width="20" height="7.5" rx="1.5" fill="#E6F4F5" stroke="#0A7C86" stroke-width="1.1"/>
        <path d="M15.5 27.8h8" stroke="#0F2C44" stroke-width="1.3" stroke-linecap="round"/>
      </svg>`;

    case 'requests': // Stock Requests & Internal Dispatch Clipboard
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <rect x="9" y="8" width="24" height="29" rx="4" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.45"/>
        <rect x="15" y="5.5" width="12" height="4.5" rx="1.5" fill="#0A7C86" stroke="#0F2C44" stroke-width="1.1"/>
        <path d="M14 17h13M14 22.5h10M14 28h7" stroke="#0F2C44" stroke-width="1.35" stroke-linecap="round"/>
        <circle cx="32" cy="30" r="6.5" fill="#E6F4F5" stroke="#0A7C86" stroke-width="1.35"/>
        <path d="M29.5 30h5M32.5 27.5 35 30l-2.5 2.5" fill="none" stroke="#0A7C86" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;

    case 'batches': // Layered Expiry & Batch Inventory Stack
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <rect x="8" y="24" width="28" height="12" rx="3" fill="#E2E8F0" stroke="#0F2C44" stroke-width="1.3"/>
        <rect x="8" y="15" width="28" height="12" rx="3" fill="#E6F4F5" stroke="#0F2C44" stroke-width="1.3"/>
        <rect x="8" y="6" width="28" height="12" rx="3" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.45"/>
        <rect x="12" y="9.5" width="9" height="4.5" rx="1.2" fill="#0A7C86"/>
        <path d="M24 12h8M13 21h14M13 30h10" stroke="#0F2C44" stroke-width="1.3" stroke-linecap="round"/>
      </svg>`;

    case 'adjust': // Stock Balance Scales / Audit Correction
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <path d="M22 8v26M14 34h16" stroke="#0F2C44" stroke-width="1.6" stroke-linecap="round"/>
        <path d="M10 14h24" stroke="#0A7C86" stroke-width="1.6" stroke-linecap="round"/>
        <path d="M10 14l-3.5 9h7L10 14ZM34 14l-3.5 9h7L34 14Z" fill="#E6F4F5" stroke="#0F2C44" stroke-width="1.2" stroke-linejoin="round"/>
        <circle cx="22" cy="14" r="2.5" fill="#0A7C86"/>
      </svg>`;

    case 'barcode': // Barcode Label Sticker Roll
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <rect x="7" y="10" width="30" height="24" rx="4" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.45"/>
        <rect x="7" y="10" width="30" height="6" rx="2" fill="#0A7C86"/>
        <path d="M12 20v9M15 20v9M17.5 20v9M21 20v9M23 20v9M26.5 20v9M29 20v9M32 20v9" stroke="#0F2C44" stroke-width="1.5" stroke-linecap="round"/>
      </svg>`;

    case 'inTransit': // Ward / Lab Delivery Shuttle
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <rect x="6" y="13" width="20" height="16" rx="3" fill="#E6F4F5" stroke="#0F2C44" stroke-width="1.4"/>
        <path d="M26 17h7l5 5.5V29H26V17Z" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.4" stroke-linejoin="round"/>
        <circle cx="14" cy="31.5" r="3.5" fill="#FFFFFF" stroke="#0A7C86" stroke-width="1.5"/>
        <circle cx="32" cy="31.5" r="3.5" fill="#FFFFFF" stroke="#0A7C86" stroke-width="1.5"/>
        <path d="M12 21h8" stroke="#0A7C86" stroke-width="1.4" stroke-linecap="round"/>
      </svg>`;

    case 'posCart': // Pharmacy Dispensing Counter & Receipt
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <path d="M10 8h19l6 6v22a2.5 2.5 0 0 1-2.5 2.5h-22A2.5 2.5 0 0 1 8 36V10.5A2.5 2.5 0 0 1 10.5 8Z" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.45" stroke-linejoin="round"/>
        <path d="M29 8v6h6" fill="#E6F4F5" stroke="#0F2C44" stroke-width="1.25" stroke-linejoin="round"/>
        <circle cx="17" cy="21" r="4.2" fill="#E6F4F5" stroke="#0A7C86" stroke-width="1.2"/>
        <path d="M17 19v4M15 21h4" stroke="#0A7C86" stroke-width="1.4" stroke-linecap="round"/>
        <path d="M24 20h6M14 29h14M14 33h9" stroke="#0F2C44" stroke-width="1.35" stroke-linecap="round"/>
      </svg>`;

    case 'cashNote': // Cash Drawer / Banknote Settlement
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <rect x="6" y="13" width="32" height="20" rx="3.5" fill="#E6F4F5" stroke="#0F2C44" stroke-width="1.45"/>
        <rect x="9.5" y="16.5" width="25" height="13" rx="2" fill="#FFFFFF" stroke="#0A7C86" stroke-width="1.15"/>
        <circle cx="22" cy="23" r="4.2" fill="#E6F4F5" stroke="#0A7C86" stroke-width="1.25"/>
        <path d="M13 21v4M31 21v4" stroke="#0F2C44" stroke-width="1.4" stroke-linecap="round"/>
      </svg>`;

    case 'upiScan': // Digital UPI & Card Payments
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <rect x="13" y="6" width="18" height="32" rx="3.5" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.45"/>
        <rect x="16" y="11" width="12" height="19" rx="1.5" fill="#E6F4F5" stroke="#0A7C86" stroke-width="1.1"/>
        <path d="M19 20.5l2.2 2.2 4-4.2" fill="none" stroke="#0A7C86" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="22" cy="34" r="1.3" fill="#0F2C44"/>
      </svg>`;

    case 'refund': // Sales Returns & Credit Shield
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <rect x="8" y="10" width="28" height="24" rx="4" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.45"/>
        <path d="M27 20H16l3.5-3.5M16 20l3.5 3.5" fill="none" stroke="#0A7C86" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M17 27h11" stroke="#0F2C44" stroke-width="1.5" stroke-linecap="round" opacity="0.65"/>
      </svg>`;

    case 'closing': // Counter Lock & Shift Audit
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <path d="M15 19v-4a7 7 0 0 1 14 0v4" fill="none" stroke="#0F2C44" stroke-width="1.7" stroke-linecap="round"/>
        <rect x="10" y="19" width="24" height="18" rx="4" fill="#E6F4F5" stroke="#0F2C44" stroke-width="1.45"/>
        <circle cx="22" cy="27" r="2.6" fill="#0A7C86"/>
        <path d="M22 29.5v3.5" stroke="#0A7C86" stroke-width="1.7" stroke-linecap="round"/>
      </svg>`;

    case 'patients': // Patient Profile & UHID Identity Card
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <rect x="6" y="9" width="32" height="26" rx="4.5" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.45"/>
        <circle cx="16" cy="20" r="4.2" fill="#E6F4F5" stroke="#0A7C86" stroke-width="1.3"/>
        <path d="M10.5 30c1-3.2 3-4.6 5.5-4.6s4.5 1.4 5.5 4.6" fill="none" stroke="#0A7C86" stroke-width="1.4" stroke-linecap="round"/>
        <path d="M24 18h9M24 23h7M24 28h5" stroke="#0F2C44" stroke-width="1.4" stroke-linecap="round"/>
      </svg>`;

    case 'opQueue': // Outpatient Token & Stethoscope Queue
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <rect x="8" y="8" width="28" height="28" rx="5" fill="#E6F4F5" stroke="#0F2C44" stroke-width="1.45"/>
        <path d="M14 13v7a6 6 0 0 0 12 0v-7" fill="none" stroke="#0F2C44" stroke-width="1.5" stroke-linecap="round"/>
        <path d="M20 26v3.5a3.5 3.5 0 0 0 7 0V24" fill="none" stroke="#0A7C86" stroke-width="1.5" stroke-linecap="round"/>
        <circle cx="29" cy="22" r="3" fill="#0A7C86"/>
      </svg>`;

    case 'beds': // Hospital Bed & Ward Occupancy
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <path d="M7 16v18M37 22v12M7 28h30" stroke="#0F2C44" stroke-width="1.6" stroke-linecap="round"/>
        <rect x="10" y="21" width="7" height="5" rx="2" fill="#FFFFFF" stroke="#0A7C86" stroke-width="1.3"/>
        <path d="M18 21h14a4 4 0 0 1 4 4v3H18v-7Z" fill="#E6F4F5" stroke="#0F2C44" stroke-width="1.35"/>
      </svg>`;

    case 'tpa': // Insurance & Cashless Shield
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <path d="M22 6 35 11v11c0 8.5-5.6 15.2-13 17-7.4-1.8-13-8.5-13-17V11L22 6Z" fill="#E6F4F5" stroke="#0F2C44" stroke-width="1.45" stroke-linejoin="round"/>
        <path d="M22 15v10M17 20h10" stroke="#0A7C86" stroke-width="2" stroke-linecap="round"/>
      </svg>`;

    case 'mrd': // Medical Records Folder
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <path d="M7 11a3 3 0 0 1 3-3h8l3 4h13a3 3 0 0 1 3 3v18a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3V11Z" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.45"/>
        <rect x="12" y="18" width="20" height="12" rx="2" fill="#E6F4F5" stroke="#0A7C86" stroke-width="1.2"/>
        <path d="M22 21v6M19 24h6" stroke="#0A7C86" stroke-width="1.6" stroke-linecap="round"/>
      </svg>`;

    case 'services': // Clinical Services & Vital Monitor
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <rect x="7" y="9" width="30" height="22" rx="4" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.45"/>
        <path d="M10 21h5l2.5-6 3.5 11 3-7 2 2h7" fill="none" stroke="#0A7C86" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M16 35h12" stroke="#0F2C44" stroke-width="1.7" stroke-linecap="round"/>
      </svg>`;

    case 'packages': // Health Checkup Package
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <path d="M22 7 35 14v16l-13 7-13-7V14L22 7Z" fill="#E6F4F5" stroke="#0F2C44" stroke-width="1.45" stroke-linejoin="round"/>
        <path d="M9 14l13 7 13-7M22 21v16" fill="none" stroke="#0A7C86" stroke-width="1.4"/>
      </svg>`;

    case 'suppliers': // Vendor Warehouse & Transport
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <rect x="7" y="10" width="22" height="22" rx="3.5" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.45"/>
        <path d="M13 17h10M13 22h7" stroke="#0A7C86" stroke-width="1.4" stroke-linecap="round"/>
        <path d="M29 18h6l4 4.5V32H29V18Z" fill="#E6F4F5" stroke="#0F2C44" stroke-width="1.35" stroke-linejoin="round"/>
        <circle cx="15" cy="34" r="3" fill="#0A7C86"/>
        <circle cx="33" cy="34" r="3" fill="#0A7C86"/>
      </svg>`;

    case 'analytics': // Executive Trends & Reports
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <rect x="7" y="9" width="30" height="26" rx="4" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.45"/>
        <rect x="12" y="23" width="4.5" height="7" rx="1" fill="#0A7C86"/>
        <rect x="19.5" y="18" width="4.5" height="12" rx="1" fill="#0F2C44"/>
        <rect x="27" y="14" width="4.5" height="16" rx="1" fill="#0A7C86" opacity=".75"/>
      </svg>`;

    case 'alerts': // Priority Alerts Bell
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <path d="M22 8a9 9 0 0 0-9 9v7l-2.5 3.5h23L31 24v-7a9 9 0 0 0-9-9Z" fill="#FFF5E0" stroke="#0F2C44" stroke-width="1.45" stroke-linejoin="round"/>
        <path d="M19 31.5a3 3 0 0 0 6 0" fill="none" stroke="#A45A00" stroke-width="1.6" stroke-linecap="round"/>
        <circle cx="31" cy="12" r="4" fill="#C4281C" stroke="#FFFFFF" stroke-width="1.3"/>
      </svg>`;

    case 'users': // Staff Accounts & Role Badge
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <circle cx="18" cy="17" r="5" fill="#E6F4F5" stroke="#0F2C44" stroke-width="1.45"/>
        <path d="M9 32c1-5 4.2-7.5 9-7.5s8 2.5 9 7.5" fill="none" stroke="#0F2C44" stroke-width="1.5" stroke-linecap="round"/>
        <circle cx="31" cy="18" r="3.5" fill="#FFFFFF" stroke="#0A7C86" stroke-width="1.3"/>
        <path d="M35 31c-.6-3.2-2.4-5-5.2-5" fill="none" stroke="#0A7C86" stroke-width="1.4" stroke-linecap="round"/>
      </svg>`;

    case 'settings': // Configuration & Masters
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <circle cx="22" cy="22" r="10" fill="#E6F4F5" stroke="#0F2C44" stroke-width="1.45"/>
        <circle cx="22" cy="22" r="4" fill="#FFFFFF" stroke="#0A7C86" stroke-width="1.5"/>
        <path d="M22 8v4M22 32v4M8 22h4M32 22h4M12.5 12.5l2.8 2.8M28.7 28.7l2.8 2.8M31.5 12.5l-2.8 2.8M15.3 28.7l-2.8 2.8" stroke="#0F2C44" stroke-width="1.5" stroke-linecap="round"/>
      </svg>`;

    default: // Unified Stock Portfolio
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <rect x="8" y="9" width="28" height="26" rx="4" fill="#E6F4F5" stroke="#0A7C86" stroke-width="1.5"/>
        <rect x="13" y="15" width="18" height="4.5" rx="2" fill="#0F2C44"/>
        <rect x="13" y="22.5" width="12" height="4.5" rx="2" fill="#0A7C86"/>
        <circle cx="31" cy="25" r="4.5" fill="#FFFFFF" stroke="#0A7C86" stroke-width="1.4"/>
        <path d="M29.2 25l1.3 1.3 2.5-2.6" fill="none" stroke="#0A7C86" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;
  }
}

export function storageMiniSVG(key) {
  if (key === 'cold') {
    return `<svg class="inv-st-ic" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M8 1.5v13M2.5 4.75l11 6.5M13.5 4.75l-11 6.5" stroke="#0284C7" stroke-width="1.4" stroke-linecap="round"/></svg>`;
  }
  if (key === 'cool') {
    return `<svg class="inv-st-ic" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="8" r="5" fill="#E0F2FE" stroke="#0A7C86" stroke-width="1.3"/><path d="M8 4.8v3.6l2.2 1.2" fill="none" stroke="#0A7C86" stroke-width="1.3" stroke-linecap="round"/></svg>`;
  }
  return `<svg class="inv-st-ic" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><rect x="3" y="4" width="10" height="8" rx="1.5" fill="#F1F5F9" stroke="#64748B" stroke-width="1.2"/><path d="M6 7h4" stroke="#64748B" stroke-width="1.2" stroke-linecap="round"/></svg>`;
}

/**
 * Studio vector artwork (44x44) for Receive Stock (GRN) zone cards & card tiles.
 */
export function grnZoneSVG(kind = 'all') {
  switch (kind) {
    case 'pending': // Inspection Checklist & Shield
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <rect x="8" y="8" width="24" height="28" rx="4" fill="#FFFBEB" stroke="#0F2C44" stroke-width="1.4"/>
        <rect x="14" y="6" width="12" height="4" rx="1.5" fill="#D97706" stroke="#0F2C44" stroke-width="1.1"/>
        <path d="M13 17h10M13 22.5h12M13 28h7" stroke="#0F2C44" stroke-width="1.35" stroke-linecap="round"/>
        <circle cx="32" cy="30" r="7" fill="#FFFFFF" stroke="#D97706" stroke-width="1.4"/>
        <path d="M32 26.8v3.5l2.2 1.4" fill="none" stroke="#B45309" stroke-width="1.4" stroke-linecap="round"/>
      </svg>`;

    case 'posted': // Delivered Parcel + Verified Seal
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <path d="M7 15 22 8l15 7v16l-15 7-15-7V15Z" fill="#E6F4F5" stroke="#0F2C44" stroke-width="1.45" stroke-linejoin="round"/>
        <path d="M7 15 22 22l15-7M22 22v16M14.5 11.5 29.5 18.5" fill="none" stroke="#0F2C44" stroke-width="1.2"/>
        <circle cx="33" cy="31" r="7" fill="#059669" stroke="#FFFFFF" stroke-width="1.6"/>
        <path d="M30 31.2l2 2.1 4-4.2" fill="none" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;

    case 'docs': // Invoice Paper + Camera Overlay
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <path d="M10 7h15l7 7v23H10V7Z" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.4" stroke-linejoin="round"/>
        <path d="M25 7v7h7" fill="#E2E8F0" stroke="#0F2C44" stroke-width="1.2" stroke-linejoin="round"/>
        <path d="M14 19h13M14 24h9M14 29h6" stroke="#0A7C86" stroke-width="1.35" stroke-linecap="round"/>
        <rect x="23" y="24" width="15" height="12" rx="3" fill="#FEF2F2" stroke="#DC2626" stroke-width="1.3"/>
        <circle cx="30.5" cy="30" r="3" fill="#FFFFFF" stroke="#DC2626" stroke-width="1.2"/>
      </svg>`;

    case 'draft': // Draft Box with Pencil
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <rect x="8" y="10" width="26" height="26" rx="4" fill="#F8FAFC" stroke="#0F2C44" stroke-width="1.4" stroke-dasharray="3 2"/>
        <path d="M15 29l1.5-5 11-11 3.5 3.5-11 11L15 29Z" fill="#E6F4F5" stroke="#0A7C86" stroke-width="1.35" stroke-linejoin="round"/>
      </svg>`;

    default: // All GRNs / Dock Parcel Box
      return `<svg class="inv-zone-svg" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <rect x="7" y="13" width="30" height="23" rx="4" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.45"/>
        <path d="M7 19h30" stroke="#0F2C44" stroke-width="1.3"/>
        <path d="M16 13V9h12v4" fill="#E6F4F5" stroke="#0A7C86" stroke-width="1.3"/>
        <rect x="13" y="23.5" width="12" height="3" rx="1.2" fill="#0A7C86"/>
        <rect x="13" y="29" width="8" height="3" rx="1.2" fill="#94A3B8"/>
        <circle cx="31" cy="27.5" r="4" fill="#E6F4F5" stroke="#0A7C86" stroke-width="1.3"/>
        <path d="M29.4 27.5l1.1 1.2 2.2-2.3" fill="none" stroke="#0A7C86" stroke-width="1.3" stroke-linecap="round"/>
      </svg>`;
  }
}

/**
 * Studio intake & document action illustrations (52x52) for the Receive Stock Workbench.
 */
export function grnActionSVG(kind = 'qr') {
  switch (kind) {
    case 'import':
      return `<svg class="grn-act-svg" viewBox="0 0 52 52" width="48" height="48" aria-hidden="true">
        <path d="M12 7h19l9 9v28a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3V10a3 3 0 0 1 3-3Z" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.45" stroke-linejoin="round"/>
        <path d="M31 7v9h9" fill="#E6F4F5" stroke="#0F2C44" stroke-width="1.3" stroke-linejoin="round"/>
        <rect x="13" y="21" width="22" height="19" rx="2" fill="#E6F4F5" stroke="#0A7C86" stroke-width="1.2"/>
        <line x1="13" y1="27" x2="35" y2="27" stroke="#0A7C86" stroke-width="1.1"/>
        <line x1="13" y1="33" x2="35" y2="33" stroke="#0A7C86" stroke-width="1.1"/>
        <line x1="21" y1="21" x2="21" y2="40" stroke="#0A7C86" stroke-width="1.1"/>
      </svg>`;

    case 'copy':
      return `<svg class="grn-act-svg" viewBox="0 0 52 52" width="48" height="48" aria-hidden="true">
        <rect x="9" y="12" width="22" height="28" rx="3.5" fill="#F1F5F9" stroke="#64748B" stroke-width="1.3"/>
        <rect x="18" y="8" width="24" height="31" rx="3.5" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.45"/>
        <rect x="22" y="14" width="15" height="3.5" rx="1.2" fill="#0A7C86"/>
        <path d="M22 22h16M22 27h16M22 32h10" stroke="#0F2C44" stroke-width="1.4" stroke-linecap="round"/>
      </svg>`;

    case 'manual':
      return `<svg class="grn-act-svg" viewBox="0 0 52 52" width="48" height="48" aria-hidden="true">
        <rect x="7" y="16" width="38" height="24" rx="4" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.45"/>
        <path d="M12 22h4M19 22h4M26 22h4M33 22h4M12 28h5M20 28h5M28 28h9" stroke="#0A7C86" stroke-width="2" stroke-linecap="round"/>
        <rect x="15" y="33" width="22" height="3" rx="1.2" fill="#0F2C44" opacity="0.75"/>
      </svg>`;

    case 'invoiceDoc':
      return `<svg class="grn-act-svg" viewBox="0 0 52 52" width="46" height="46" aria-hidden="true">
        <path d="M13 7h19l8 8v29a2.5 2.5 0 0 1-2.5 2.5h-24A2.5 2.5 0 0 1 11 44V9.5A2.5 2.5 0 0 1 13.5 7Z" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.4" stroke-linejoin="round"/>
        <path d="M32 7v8h8" fill="#E6F4F5" stroke="#0F2C44" stroke-width="1.2"/>
        <path d="M16 20h15M16 25h18M16 30h12" stroke="#64748B" stroke-width="1.4" stroke-linecap="round"/>
        <circle cx="34" cy="36" r="6" fill="#E6F4F5" stroke="#0A7C86" stroke-width="1.3"/>
        <path d="M32 36l1.5 1.5 3-3" fill="none" stroke="#0A7C86" stroke-width="1.4" stroke-linecap="round"/>
      </svg>`;

    case 'photoProof':
      return `<svg class="grn-act-svg" viewBox="0 0 52 52" width="46" height="46" aria-hidden="true">
        <rect x="8" y="14" width="36" height="26" rx="4.5" fill="#FFFFFF" stroke="#0F2C44" stroke-width="1.45"/>
        <path d="M18 14l2.5-4h11L34 14" fill="#E6F4F5" stroke="#0F2C44" stroke-width="1.35" stroke-linejoin="round"/>
        <circle cx="26" cy="27" r="7.5" fill="#E6F4F5" stroke="#0A7C86" stroke-width="1.4"/>
        <circle cx="26" cy="27" r="3" fill="#0F2C44"/>
        <circle cx="37.5" cy="19.5" r="1.5" fill="#0A7C86"/>
      </svg>`;

    default: // 'qr'
      return `<svg class="grn-act-svg" viewBox="0 0 52 52" width="44" height="44" aria-hidden="true">
        <path d="M8 15V9h6M38 9h6v6M8 37v6h6M44 37v6h-6" fill="none" stroke="#0F2C44" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <rect x="13" y="13" width="10" height="10" rx="1.5" fill="#E6F4F5" stroke="#0A7C86" stroke-width="1.4"/>
        <rect x="29" y="13" width="10" height="10" rx="1.5" fill="#E6F4F5" stroke="#0A7C86" stroke-width="1.4"/>
        <rect x="13" y="29" width="10" height="10" rx="1.5" fill="#E6F4F5" stroke="#0A7C86" stroke-width="1.4"/>
        <rect x="16.5" y="16.5" width="3" height="3" fill="#0F2C44"/>
        <rect x="32.5" y="16.5" width="3" height="3" fill="#0F2C44"/>
        <rect x="16.5" y="32.5" width="3" height="3" fill="#0F2C44"/>
        <line x1="9" y1="26" x2="43" y2="26" stroke="#0A7C86" stroke-width="1.6" stroke-dasharray="3 2"/>
      </svg>`;
  }
}

const PILL_META = {
  IN_STOCK: ['In stock', 'ok', 'check-circle-2'],
  LOW_STOCK: ['Running low', 'warn', 'alert-triangle'],
  OUT_OF_STOCK: ['Out of stock', 'danger', 'x-circle'],
  ACTIVE: ['Active', 'ok', 'check-circle-2'],
  INACTIVE: ['Inactive', 'neutral', 'pause-circle'],
  NEAR_EXPIRY: ['Near expiry', 'warn', 'calendar-clock'],
  EXPIRED: ['Expired', 'danger', 'calendar-x'],
  QUARANTINED: ['Quarantined', 'purple', 'shield-off'],
  DEPLETED: ['Depleted', 'neutral', 'archive'],
  RETURNED: ['Returned', 'neutral', 'undo-2'],
  COMPLETED: ['Completed', 'ok', 'check-circle-2'],
  APPROVED: ['Approved', 'ok', 'check-circle-2'],
  REJECTED: ['Rejected', 'danger', 'x-circle'],
  CANCELLED: ['Cancelled', 'neutral', 'ban'],
  PENDING: ['Pending', 'warn', 'hourglass'],
  PENDING_MANAGER: ['Pending manager', 'warn', 'hourglass'],
  PENDING_OWNER: ['Pending owner', 'purple', 'shield-alert'],
  REQUESTED: ['Requested', 'info', 'inbox'],
  ISSUED: ['On the way', 'warn', 'truck'],
  RECEIVED: ['Received', 'ok', 'package-check'],
  SHORT: ['Short arrival', 'danger', 'alert-triangle'],
  OK: ['In stock', 'ok', 'check-circle-2'],
  LOW: ['Running low', 'warn', 'alert-triangle'],
  OUT: ['Out of stock', 'danger', 'x-circle'],
  PAID: ['Paid', 'ok', 'check-circle-2'],
  PARTIALLY_PAID: ['Partially paid', 'warn', 'hourglass'],
  UNPAID: ['Unpaid', 'danger', 'alert-circle'],
  SUBMITTED: ['Submitted', 'info', 'lock'],
  VERIFIED: ['Verified', 'ok', 'shield-check'],
  NOT_SUBMITTED: ['Not submitted', 'warn', 'calendar-x']
};

/** Dot-free semantic pill used uniformly across Store, Lab Supplies, Transfers & Batches screens. */
export function pillHTML(label, tone = 'neutral', ic = '') {
  return `<span class="grn-pill is-${tone}">${ic ? icon(ic) : ''}<span>${esc(label)}</span></span>`;
}

/** Map a domain status key into a clean dot-free pill badge. */
export function statePillFor(status, customLabel = '') {
  const [defLabel, tone, ic] = PILL_META[status] || [titleCase(status || 'Unknown'), 'neutral', 'circle'];
  return pillHTML(customLabel || defLabel, tone, ic);
}
