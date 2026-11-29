// GST e-invoice QR code (India). Every B2B invoice from a supplier above the e-invoice limit carries a QR code signed by
// the GST portal (IRP). Inside is a signed token (JWT): header.payload.signature. The payload's "data" holds:
//   SellerGstin, BuyerGstin, DocNo, DocTyp, DocDt (dd/mm/yyyy), TotInvVal, ItemCnt, MainHsnCode, Irn, IrnDt
// It proves the invoice (number, date, supplier, amount) — it does NOT contain the item lines.
// We read it offline; checking the signature needs the government's public key and is left to the GST portal / verify app.
import { parseDate } from './grn-import.js';

function b64urlToText(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
  const bin = atob(s); return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}
const textToB64url = (t) => btoa(String.fromCharCode(...new TextEncoder().encode(t))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Read the text of a GST e-invoice QR. Throws a plain-language error when it is something else. */
export function parseEInvoiceQR(text) {
  text = String(text || '').trim();
  if (!text) throw new Error('Nothing was scanned.');
  let obj;
  try {
    const parts = text.split('.');
    if (parts.length === 3 && parts[1].length > 20) obj = JSON.parse(b64urlToText(parts[1]));
    else if (text.startsWith('{')) obj = JSON.parse(text);
  } catch { obj = null; }
  if (!obj) throw new Error('This is not a GST e-invoice QR code. Scan the QR printed at the top of the tax invoice (not a UPI / payment QR).');
  let d = obj.data ?? obj;
  if (typeof d === 'string') { try { d = JSON.parse(d); } catch { throw new Error('The QR code could not be read. Try scanning again.'); } }
  const out = {
    sellerGstin: String(d.SellerGstin || '').toUpperCase(), buyerGstin: String(d.BuyerGstin || '').toUpperCase(),
    docNo: String(d.DocNo || '').trim(), docType: d.DocTyp || 'INV', docDate: parseDate(d.DocDt), total: Number(d.TotInvVal) || 0,
    itemCount: Number(d.ItemCnt) || 0, hsn: d.MainHsnCode || '', irn: d.Irn || '', irnDate: d.IrnDt || ''
  };
  if (!out.docNo || !out.sellerGstin) throw new Error('The QR was read, but it has no invoice number or supplier GSTIN.');
  if (out.docType && out.docType !== 'INV') throw new Error(`This QR is for a ${out.docType === 'CRN' ? 'credit note' : out.docType === 'DBN' ? 'debit note' : out.docType}, not an invoice.`);
  return out;
}

/** A sample e-invoice QR text for the demo (same shape as a real one; the signature part is a dummy). */
export function demoEInvoiceQR({ sellerGstin, buyerGstin = '33AABCN1234F1Z5', docNo, docDate, total, itemCount = 4 }) {
  const [y, m, d] = docDate.split('-');
  const data = { SellerGstin: sellerGstin, BuyerGstin: buyerGstin, DocNo: docNo, DocTyp: 'INV', DocDt: `${d}/${m}/${y}`, TotInvVal: total, ItemCnt: itemCount, MainHsnCode: '30049099',
    Irn: [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join(''), IrnDt: `${y}-${m}-${d} 10:15:00` };
  return [textToB64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' })), textToB64url(JSON.stringify({ data: JSON.stringify(data), iss: 'NIC' })), 'DEMO-SIGNATURE'].join('.');
}

/** Can this browser read QR codes from the camera / a photo by itself? (Chrome on Android, Mac, ChromeOS: yes.) */
export async function qrDetector() {
  if (!('BarcodeDetector' in window)) return null;
  try { const f = await window.BarcodeDetector.getSupportedFormats(); if (!f.includes('qr_code')) return null; } catch { return null; }
  return new window.BarcodeDetector({ formats: ['qr_code'] });
}
