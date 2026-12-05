// Barcode helpers (pure). Scanners and databases disagree on the length of
// the same product code: a Canadian or US box carries a 12-digit UPC-A, Open
// Food Facts often files it as the 13-digit EAN with a leading 0, and small
// packs print a compressed 8-digit UPC-E. Lookups try every form.

export const BARCODE_RE = /^\d{6,14}$/;

export function isBarcode(code: string): boolean {
  return BARCODE_RE.test(code);
}

/** Expand an 8-digit UPC-E (number system 0 or 1) to its 12-digit UPC-A. */
export function upcEToUpcA(code: string): string | null {
  if (!/^[01]\d{7}$/.test(code)) return null;
  const ns = code[0];
  const d = code.slice(1, 7);
  const check = code[7];
  const last = d[5];
  let body: string;
  if (last === "0" || last === "1" || last === "2") body = `${d[0]}${d[1]}${last}0000${d[2]}${d[3]}${d[4]}`;
  else if (last === "3") body = `${d[0]}${d[1]}${d[2]}00000${d[3]}${d[4]}`;
  else if (last === "4") body = `${d[0]}${d[1]}${d[2]}${d[3]}00000${d[4]}`;
  else body = `${d[0]}${d[1]}${d[2]}${d[3]}${d[4]}0000${last}`;
  return `${ns}${body}${check}`;
}

/** Every form a product code may be filed under, the scanned form first. */
export function barcodeVariants(code: string): string[] {
  const out = [code];
  const add = (c: string | null) => {
    if (c && isBarcode(c) && !out.includes(c)) out.push(c);
  };
  if (code.length === 14 && code.startsWith("0")) add(code.slice(1));
  const c13 = out.find((c) => c.length === 13);
  if (c13?.startsWith("0")) add(c13.slice(1)); // EAN-13 → UPC-A
  if (code.length === 12) add(`0${code}`); // UPC-A → EAN-13
  if (code.length === 8) {
    const upcA = upcEToUpcA(code);
    if (upcA) {
      add(upcA);
      add(`0${upcA}`);
    }
  }
  return out;
}

/** sourceId of a user's own food for a barcode (unique per user). */
export function ownBarcodeSourceId(code: string, userId: string): string {
  return `bc:${code}:${userId}`;
}
