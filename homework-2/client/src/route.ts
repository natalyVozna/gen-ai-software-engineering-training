import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { CATEGORIES, PRIORITIES, STATUSES } from '../../src/models/ticket';
import type { TicketFilters } from './api';

// The hash holds the screen and the query string holds the filters,
// so that reload, Back and shared links keep both.
export type Route =
  | { screen: 'list' | 'new' | 'import' }
  | { screen: 'ticket' | 'edit'; id: string };

export const links = {
  list: '#/',
  new: '#/new',
  import: '#/import',
  ticket: (id: string) => `#/tickets/${id}`,
  edit: (id: string) => `#/tickets/${id}/edit`,
};

const FILTERS_CHANGED = 'filterschange';

function subscribe(onChange: () => void) {
  const events = ['hashchange', 'popstate', FILTERS_CHANGED];
  events.forEach((event) => window.addEventListener(event, onChange));
  return () => {
    events.forEach((event) => window.removeEventListener(event, onChange));
  };
}

function parseRoute(hash: string): Route {
  const [first, id, action] = hash.replace(/^#\/?/, '').split('/');
  if (first === 'new' || first === 'import') return { screen: first };
  if (first === 'tickets' && id) {
    return { screen: action === 'edit' ? 'edit' : 'ticket', id };
  }
  return { screen: 'list' };
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  return useMemo(() => parseRoute(hash), [hash]);
}

function oneOf<T extends string>(values: readonly T[], value: string | null) {
  return values.find((candidate) => candidate === value);
}

// Unknown values in the address bar are ignored.
function parseFilters(search: string): TicketFilters {
  const query = new URLSearchParams(search);
  const category = oneOf(CATEGORIES, query.get('category'));
  const priority = oneOf(PRIORITIES, query.get('priority'));
  const status = oneOf(STATUSES, query.get('status'));
  return {
    ...(category && { category }),
    ...(priority && { priority }),
    ...(status && { status }),
  };
}

export function useFilters(): TicketFilters {
  const search = useSyncExternalStore(subscribe, () => window.location.search);
  return useMemo(() => parseFilters(search), [search]);
}

export function setFilters(filters: TicketFilters) {
  const url = new URL(window.location.href);
  url.search = new URLSearchParams({ ...filters }).toString();
  window.history.replaceState(null, '', url);
  window.dispatchEvent(new Event(FILTERS_CHANGED));
}

export function navigate(hash: string) {
  window.location.hash = hash;
}

// Asks before a link or a page unload throws away unsaved form input.
export function useUnsavedChangesWarning(isDirty: boolean) {
  useEffect(() => {
    if (!isDirty) return;
    const onUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element).closest('a[href^="#/"]');
      // A new tab or the link to this screen keeps the form.
      const keepsForm =
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        link?.getAttribute('href') === window.location.hash;
      if (!link || keepsForm) return;
      if (!window.confirm('Discard your unsaved changes?')) {
        event.preventDefault();
      }
    };
    window.addEventListener('beforeunload', onUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [isDirty]);
}
