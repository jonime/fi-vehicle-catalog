import { createClient, type SelectionMode } from '../src/client.ts';
import type { DimStats, YearEntry } from '../src/types.ts';

async function load(file: string) {
  const url = `data/${file}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to load ${url}: ${response.status}`);
  return response.json();
}

const clients = {
  model: createClient(load),
  family: createClient(load, { selection: 'family' }),
  hybrid: createClient(load, { selection: 'hybrid' }),
};
const modeSel = document.querySelector<HTMLSelectElement>('#mode')!;
const makeSel = document.querySelector<HTMLSelectElement>('#make')!;
const modelSel = document.querySelector<HTMLSelectElement>('#model')!;
const modelLabel = document.querySelector<HTMLLabelElement>('label[for="model"]')!;
const yearSel = document.querySelector<HTMLSelectElement>('#year')!;
const variantSel = document.querySelector<HTMLSelectElement>('#variant')!;
const variantField = document.querySelector<HTMLElement>('#variant-field')!;
const refine = document.querySelector<HTMLButtonElement>('#refine')!;
const result = document.querySelector<HTMLElement>('#result')!;
const meta = document.querySelector<HTMLElement>('#meta')!;

const mode = () => modeSel.value as SelectionMode;
const client = () => clients[mode()];
let revision = 0;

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

function showVehicle(year: YearEntry | undefined, heading: string) {
  result.replaceChildren();
  if (!year) return;
  const rows = DIMS.map(([k, label, unit]) => `<tr><td>${label} (${unit})</td><td>${fmt(year.dimensions[k])}</td></tr>`).join('');
  const title = document.createElement('h2');
  title.textContent = heading;
  result.append(title);
  result.insertAdjacentHTML(
    'beforeend',
    `<table><thead><tr><th>${year.vehicles} registered vehicles</th><th>Median <small>(min–max)</small></th></tr></thead><tbody>${rows}</tbody></table>`,
  );
}

function resetVariant() {
  fill(variantSel, [], 'Select variant');
  variantField.hidden = true;
  refine.hidden = true;
  result.replaceChildren();
}

async function updateModels() {
  const pending = ++revision;
  fill(modelSel, [], mode() === 'model' ? 'Select model' : 'Select family');
  fill(yearSel, [], 'Select year');
  resetVariant();
  if (!makeSel.value) return;
  const models = await client().models(makeSel.value);
  if (pending === revision) fill(modelSel, models, mode() === 'model' ? 'Select model' : 'Select family');
}

async function updateYears() {
  const pending = ++revision;
  fill(yearSel, [], 'Select year');
  resetVariant();
  if (!modelSel.value) return;
  const years = await client().years(makeSel.value, modelSel.value);
  if (pending === revision) fill(yearSel, years.map((y) => String(y.year)).reverse(), 'Select year');
}

async function updateVehicle() {
  const pending = ++revision;
  resetVariant();
  if (!yearSel.value) return;
  const make = makeSel.value;
  const model = modelSel.value;
  const year = Number(yearSel.value);
  const selection = mode();
  const catalog = client();
  if (selection === 'model') {
    const vehicle = await catalog.vehicle(make, model, year);
    if (pending === revision) showVehicle(vehicle, 'Vehicle dimensions');
    return;
  }
  const variants = await catalog.variants(make, model, year);
  if (pending !== revision) return;
  if (variants.length > 1) {
    fill(variantSel, variants, 'Select variant');
    variantField.hidden = selection !== 'hybrid';
    refine.hidden = selection !== 'family';
  }
  if (selection === 'hybrid') {
    if (variants.length === 1) {
      const vehicle = await catalog.variant(make, variants[0], year);
      if (pending === revision) showVehicle(vehicle, `${variants[0]} dimensions`);
    }
    return;
  }
  const entry = await catalog.make(make);
  const vehicle = await catalog.vehicle(make, model, year);
  const aggregate = entry?.families?.some((family) => family.name === model);
  if (pending === revision) showVehicle(vehicle, aggregate ? 'Vehicle dimensions (family aggregate)' : 'Vehicle dimensions');
}

async function updateVariant() {
  const pending = ++revision;
  const variant = variantSel.value;
  const catalog = client();
  const make = makeSel.value;
  const year = Number(yearSel.value);
  if (!variant && mode() === 'family') {
    const aggregate = await catalog.vehicle(make, modelSel.value, year);
    if (pending === revision) showVehicle(aggregate, 'Vehicle dimensions (family aggregate)');
    return;
  }
  const vehicle = variant ? await catalog.variant(make, variant, year) : undefined;
  if (pending === revision) showVehicle(vehicle, `${variant} dimensions`);
}

function onChange(element: HTMLSelectElement, update: () => Promise<void>) {
  element.addEventListener('change', () => {
    const request = update();
    const pending = revision;
    request.catch(() => {
      if (pending === revision) result.textContent = 'Could not load vehicle data. Change the selection to try again.';
    });
  });
}

onChange(modeSel, () => {
  modelLabel.textContent = mode() === 'model' ? 'Model' : 'Model family';
  return updateModels();
});
onChange(makeSel, updateModels);
onChange(modelSel, updateYears);
onChange(yearSel, updateVehicle);
onChange(variantSel, updateVariant);
refine.addEventListener('click', () => {
  refine.hidden = true;
  variantField.hidden = false;
  variantSel.focus();
});

try {
  const index = await clients.model.index();
  fill(
    makeSel,
    index.makes.map((m) => m.name),
    'Select make',
  );
  meta.textContent = `Data: Traficom vehicle register (CC BY 4.0), snapshot ${index.source.lastModified}.`;
} catch {
  result.textContent = 'Could not load the catalog. Reload the page to try again.';
}
