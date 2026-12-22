import { client, fill, loadIndex, mode, modeSel, onChange, selectModel } from './vehicle-details.ts';

const makeSel = document.querySelector<HTMLSelectElement>('#make')!;
const modelSel = document.querySelector<HTMLSelectElement>('#model')!;
const modelLabel = document.querySelector<HTMLLabelElement>('label[for="model"]')!;
let modelRevision = 0;

async function updateModels() {
  const pending = ++modelRevision;
  const placeholder = mode() === 'model' ? 'Select model' : 'Select family';
  fill(modelSel, [], placeholder);
  selectModel();
  if (!makeSel.value) return;
  const models = await client().models(makeSel.value);
  if (pending === modelRevision) fill(modelSel, models, placeholder);
}

onChange(modeSel, () => {
  modelLabel.textContent = mode() === 'model' ? 'Model' : 'Model family';
  return updateModels();
});
onChange(makeSel, updateModels);
modelSel.addEventListener('change', () => {
  selectModel(modelSel.value ? { make: makeSel.value, model: modelSel.value } : undefined);
});

const index = await loadIndex();
if (index) {
  fill(
    makeSel,
    index.makes.map((make) => make.name),
    'Select make',
  );
}
