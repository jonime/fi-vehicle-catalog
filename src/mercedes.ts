// Exact register designations validated against known commercial names in the 2026-09-30 snapshot.
// See FINDINGS.md for the discovery and validation counts.
const variants = new Map([
  ['4D SEDAN C 220D-202121/269', 'C 220 D'],
  ['4D SEDAN E 200-210035/283', 'E 200'],
  ['4D SEDAN E 220 DIESEL-210004/283', 'E 220 D'],
  ['4D C 180 SEDAN-203035/272', 'C 180'],
  ['4D C 200 CDI SEDAN-203007/272', 'C 200 CDI'],
  ['4D E 220 CDI SEDAN-211006/285', 'E 220 CDI'],
  ['5D 270CDI KOMBI AUTOMATIC-5-163113-4X4/282', 'ML 270 CDI'],
  ['4D C 200 CDI SEDAN AUTOMATIC-203007/272', 'C 200 CDI'],
  ['4D SEDAN 190-201023/2670', '190'],
  ['4D SEDAN C 200 CDI-202134/269', 'C 200 CDI'],
  ['4D C 180 SEDAN AUTOMATIC-203035/272', 'C 180'],
  ['4D E 240 SEDAN AUTOMATIC-211061/285', 'E 240'],
  ['4D E 320 SEDAN AUTOMATIC-211065/285', 'E 320'],
  ['CLK 320 COUPE AUTOMATIC-209365/272', 'CLK 320'],
]);

export function recoverMercedesVariant(designation: string | undefined) {
  return variants.get(designation?.trim() ?? '');
}
