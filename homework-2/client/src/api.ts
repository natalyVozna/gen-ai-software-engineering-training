import type {
  Category,
  Classification,
  Priority,
  Status,
  Ticket,
} from '../../src/models/ticket';

export interface TicketFilters {
  category?: Category;
  priority?: Priority;
  status?: Status;
}

export type TicketPayload = Pick<
  Ticket,
  | 'customer_id'
  | 'customer_email'
  | 'customer_name'
  | 'subject'
  | 'description'
  | 'status'
  | 'assigned_to'
  | 'tags'
  | 'metadata'
> &
  Partial<Pick<Ticket, 'category' | 'priority'>>;

export interface ImportSummary {
  total: number;
  successful: number;
  failed: number;
  errors: { row: number; field: string; message: string }[];
}

export interface ErrorDetail {
  field: string;
  message: string;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly details: ErrorDetail[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface ErrorBody {
  error: { message: string; details?: ErrorDetail[] };
}

function isErrorBody(body: unknown): body is ErrorBody {
  return (
    typeof body === 'object' &&
    body !== null &&
    'error' in body &&
    typeof body.error === 'object' &&
    body.error !== null &&
    'message' in body.error
  );
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  let body: unknown;
  try {
    response = await fetch(path, init);
    body = await response.json();
  } catch (error) {
    if (init?.signal?.aborted) throw error;
    // No connection, or a body that is not JSON (a proxy without an API).
    throw new ApiError(
      'The server did not answer. Check that the API is running, then try again.',
    );
  }
  if (response.ok) return body as T;
  if (isErrorBody(body)) {
    throw new ApiError(body.error.message, body.error.details);
  }
  throw new ApiError(
    `The request failed with status ${response.status}. Try again.`,
  );
}

function jsonRequest(method: 'POST' | 'PUT', body: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

function ticketPath(id: string) {
  return `/tickets/${encodeURIComponent(id)}`;
}

export function listTickets(filters: TicketFilters, signal: AbortSignal) {
  const query = new URLSearchParams({ ...filters }).toString();
  return request<Ticket[]>(query ? `/tickets?${query}` : '/tickets', {
    signal,
  });
}

export function getTicket(id: string, signal?: AbortSignal) {
  return request<Ticket>(ticketPath(id), { signal });
}

export function createTicket(payload: TicketPayload, autoClassify: boolean) {
  const path = autoClassify ? '/tickets?auto_classify=true' : '/tickets';
  return request<Ticket>(path, jsonRequest('POST', payload));
}

export function updateTicket(id: string, changes: Partial<TicketPayload>) {
  return request<Ticket>(ticketPath(id), jsonRequest('PUT', changes));
}

export function classifyTicket(id: string) {
  return request<Classification>(`${ticketPath(id)}/auto-classify`, {
    method: 'POST',
  });
}

export function importTickets(file: File, autoClassify: boolean) {
  const body = new FormData();
  body.append('file', file);
  const path = autoClassify
    ? '/tickets/import?auto_classify=true'
    : '/tickets/import';
  return request<ImportSummary>(path, { method: 'POST', body });
}
