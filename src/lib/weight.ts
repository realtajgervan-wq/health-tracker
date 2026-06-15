// Weight unit conversion — DISPLAY ONLY. Storage is always canonical kg (SPEC
// §4); these helpers convert at the UI boundary so weight can be shown/entered
// in pounds without touching the data layer.

export const KG_PER_LB = 0.45359237;

/** Stored kg → display pounds. */
export function kgToLb(kg: number): number {
  return kg / KG_PER_LB;
}

/** Entered pounds → stored kg. */
export function lbToKg(lb: number): number {
  return lb * KG_PER_LB;
}
