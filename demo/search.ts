import type { SelectorEntry } from '../src/search.ts';
import { setupAutocomplete } from './autocomplete.ts';
import { load, loadIndex, mode, modeSel, selectModel } from './vehicle-details.ts';

const search = document.querySelector<HTMLInputElement>('#search')!;
search.addEventListener('input', () => selectModel());

const autocomplete = setupAutocomplete({
  search,
  suggestions: document.querySelector<HTMLUListElement>('#suggestions')!,
  searchStatus: document.querySelector<HTMLElement>('#search-status')!,
  mode,
  loadSelector: async () => (await load('selector.json')) as SelectorEntry[],
  onSelect: selectModel,
});

modeSel.addEventListener('change', () => {
  search.value = '';
  autocomplete.reset();
  selectModel();
});

if (await loadIndex()) search.disabled = false;
