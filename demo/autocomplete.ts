import type { SelectionMode } from '../src/client.ts';
import { createVehicleSearch, type SelectorEntry, type VehicleSearchResult } from '../src/search.ts';

type AutocompleteOptions = {
  search: HTMLInputElement;
  suggestions: HTMLUListElement;
  searchStatus: HTMLElement;
  mode: () => SelectionMode;
  loadSelector: () => Promise<SelectorEntry[]>;
  onSelect: (match: VehicleSearchResult) => void;
};

export function setupAutocomplete({ search, suggestions, searchStatus, mode, loadSelector, onSelect }: AutocompleteOptions) {
  const searches = new Map<SelectionMode, ReturnType<typeof createVehicleSearch>>();
  let searchRevision = 0;
  let matches: VehicleSearchResult[] = [];
  let active = -1;

  function reset() {
    searchRevision++;
    matches = [];
    active = -1;
    search.setAttribute('aria-expanded', 'false');
    search.removeAttribute('aria-activedescendant');
    suggestions.hidden = true;
    suggestions.replaceChildren();
    searchStatus.textContent = '';
  }

  async function updateSuggestions() {
    reset();
    const query = search.value;
    if (!query.trim()) return;
    const selection = mode();
    const pending = searchRevision;
    try {
      let find = searches.get(selection);
      if (!find) {
        const selector = await loadSelector();
        if (pending !== searchRevision) return;
        find = createVehicleSearch(selector, { selection });
        searches.set(selection, find);
      }
      matches = find(query);
      for (const [index, { make, model }] of matches.entries()) {
        const option = document.createElement('li');
        option.id = `suggestion-${index}`;
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', 'false');
        option.textContent = `${make} ${model}`;
        suggestions.append(option);
      }
      suggestions.hidden = matches.length === 0;
      search.setAttribute('aria-expanded', String(!suggestions.hidden));
      searchStatus.textContent = matches.length ? `${matches.length} ${matches.length === 1 ? 'match' : 'matches'} shown.` : 'No matches.';
    } catch {
      if (pending === searchRevision) searchStatus.textContent = 'Could not load search. Try typing again.';
    }
  }

  function chooseMatch(index: number) {
    const match = matches[index];
    const { make, model } = match;
    search.value = `${make} ${model}`;
    reset();
    onSelect(match);
  }

  search.addEventListener('input', updateSuggestions);
  search.addEventListener('blur', reset);
  suggestions.addEventListener('mousedown', (event) => event.preventDefault());
  suggestions.addEventListener('click', (event) => {
    const option = (event.target as Element).closest('li');
    if (option) chooseMatch(Array.from(suggestions.children).indexOf(option));
  });
  search.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      reset();
    } else if (event.key === 'Enter' && active !== -1) {
      event.preventDefault();
      chooseMatch(active);
    } else if (matches.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      suggestions.children[active]?.setAttribute('aria-selected', 'false');
      const step = event.key === 'ArrowDown' ? 1 : -1;
      active = active === -1 && step === -1 ? matches.length - 1 : (active + step + matches.length) % matches.length;
      const option = suggestions.children[active];
      option.setAttribute('aria-selected', 'true');
      search.setAttribute('aria-activedescendant', option.id);
      option.scrollIntoView({ block: 'nearest' });
    }
  });

  return { reset };
}
