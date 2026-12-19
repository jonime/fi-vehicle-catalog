import { createClient } from '../src/client.ts';
import type { DimStats } from '../src/types.ts';

const catalog = createClient(async (file) => {
  const url = `data/${file}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to load ${url}: ${response.status}`);
  return response.json();
});

const makeSel = document.querySelector<HTMLSelectElement>('#make')!;
const modelSel = document.querySelector<HTMLSelectElement>('#model')!;
const yearSel = document.querySelector<HTMLSelectElement>('#year')!;
const result = document.querySelector<HTMLElement>('#result')!;
const meta = document.querySelector<HTMLElement>('#meta')!;

const fill = (sel: HTMLSelectElement, items: string[], placeholder: string) => {
  sel.replaceChildren(new Option(placeholder, ''), ...items.map((i) => new Option(i, i)));
  sel.disabled = items.length === 0;
};

// Median, with the min–max range when the registered vehicles differ
const fmt = (d: DimStats | undefined) => (!d ? '–' : d.min === d.max ? String(d.median) : `${d.median} <small>(${d.min}–${d.max})</small>`);

const DIMS = [
  ['length', 'Length', 'mm'],
  ['width', 'Width', 'mm'],
  ['height', 'Height', 'mm'],
  ['mass', 'Kerb mass', 'kg'],
  ['technicalMaxMass', 'Max mass (technical)', 'kg'],
  ['legalMaxMass', 'Max mass (road traffic)', 'kg'],
] as const;

async function showVehicle() {
  result.replaceChildren();
  if (!makeSel.value || !modelSel.value || !yearSel.value) return;
  const y = await catalog.vehicle(makeSel.value, modelSel.value, Number(yearSel.value));
  if (!y) return;
  const rows = DIMS.map(([k, label, unit]) => `<tr><td>${label} (${unit})</td><td>${fmt(y.dimensions[k])}</td></tr>`).join('');
  result.innerHTML = `<table><thead><tr><th>${y.vehicles} registered vehicles</th><th>Median <small>(min–max)</small></th></tr></thead><tbody>${rows}</tbody></table>`;
}

makeSel.addEventListener('change', async () => {
  fill(modelSel, makeSel.value ? await catalog.models(makeSel.value) : [], 'Select model');
  fill(yearSel, [], 'Select year');
  result.replaceChildren();
});
modelSel.addEventListener('change', async () => {
  const years = modelSel.value ? await catalog.years(makeSel.value, modelSel.value) : [];
  fill(yearSel, years.map((y) => String(y.year)).reverse(), 'Select year');
  result.replaceChildren();
});
yearSel.addEventListener('change', showVehicle);

const index = await catalog.index();
fill(
  makeSel,
  index.makes.map((m) => m.name),
  'Select make',
);
fill(modelSel, [], 'Select model');
fill(yearSel, [], 'Select year');
meta.textContent = `Data: Traficom vehicle register (CC BY 4.0), snapshot ${index.source.lastModified}.`;
