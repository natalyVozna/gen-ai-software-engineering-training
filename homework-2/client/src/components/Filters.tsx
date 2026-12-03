import type { TicketFilters } from '../api';
import { CATEGORY_LABELS, PRIORITY_LABELS, STATUS_LABELS } from '../labels';
import { setFilters } from '../route';
import { Options } from './common';

const FILTERS = [
  { key: 'category', label: 'Category', labels: CATEGORY_LABELS },
  { key: 'priority', label: 'Priority', labels: PRIORITY_LABELS },
  { key: 'status', label: 'Status', labels: STATUS_LABELS },
] as const;

export function Filters({ filters }: { filters: TicketFilters }) {
  function change(key: keyof TicketFilters, value: string) {
    const next: Record<string, string> = { ...filters, [key]: value };
    if (!value) delete next[key];
    setFilters(next);
  }

  return (
    <form
      className="filters"
      aria-label="Filter tickets"
      onSubmit={(event) => event.preventDefault()}
    >
      {FILTERS.map(({ key, label, labels }) => (
        <label key={key} className="field">
          <span>{label}</span>
          <select
            name={key}
            value={filters[key] ?? ''}
            onChange={(event) => change(key, event.target.value)}
          >
            <option value="">All</option>
            <Options labels={labels} />
          </select>
        </label>
      ))}
    </form>
  );
}
