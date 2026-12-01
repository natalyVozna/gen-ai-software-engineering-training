import {
  DESCRIPTION_MAX_LENGTH,
  DESCRIPTION_MIN_LENGTH,
  SUBJECT_MAX_LENGTH,
  type Category,
  type DeviceType,
  type Priority,
  type Source,
  type Status,
  type Ticket,
  type TicketMetadata,
} from '../../src/models/ticket';
import type { TicketPayload } from './api';

export interface FormValues {
  customer_id: string;
  customer_name: string;
  customer_email: string;
  subject: string;
  description: string;
  category: Category | '';
  priority: Priority | '';
  status: Status;
  assigned_to: string;
  tags: string;
  source: Source | '';
  browser: string;
  device_type: DeviceType | '';
}

export type FormField = keyof FormValues;
export type FormErrors = Partial<Record<FormField, string>>;

// The same pattern as z.email() in zod 4, which the API uses.
const EMAIL =
  /^(?!\.)(?!.*\.\.)([A-Za-z0-9_'+\-.]*)[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/;

const METADATA_FIELDS: FormField[] = ['source', 'browser', 'device_type'];

export function toFormValues(ticket?: Ticket): FormValues {
  return {
    customer_id: ticket?.customer_id ?? '',
    customer_name: ticket?.customer_name ?? '',
    customer_email: ticket?.customer_email ?? '',
    subject: ticket?.subject ?? '',
    description: ticket?.description ?? '',
    category: ticket?.category ?? '',
    priority: ticket?.priority ?? '',
    status: ticket?.status ?? 'new',
    assigned_to: ticket?.assigned_to ?? '',
    tags: ticket?.tags.join(', ') ?? '',
    source: ticket?.metadata.source ?? '',
    browser: ticket?.metadata.browser ?? '',
    device_type: ticket?.metadata.device_type ?? '',
  };
}

export function validateForm(values: FormValues): FormErrors {
  const errors: FormErrors = {};
  const email = values.customer_email.trim();
  const subject = values.subject.trim();
  const description = values.description.trim();

  if (!values.customer_id.trim()) {
    errors.customer_id = 'Enter the customer ID.';
  }
  if (!values.customer_name.trim()) {
    errors.customer_name = 'Enter the customer’s name.';
  }
  if (!EMAIL.test(email)) {
    errors.customer_email = 'Enter an email address like name@example.com.';
  }
  if (!subject) {
    errors.subject = 'Enter a subject.';
  } else if (subject.length > SUBJECT_MAX_LENGTH) {
    errors.subject = `Shorten the subject to ${SUBJECT_MAX_LENGTH} characters.`;
  }
  if (description.length < DESCRIPTION_MIN_LENGTH) {
    errors.description = `Describe the issue in at least ${DESCRIPTION_MIN_LENGTH} characters.`;
  } else if (description.length > DESCRIPTION_MAX_LENGTH) {
    errors.description = `Shorten the description to ${DESCRIPTION_MAX_LENGTH} characters.`;
  }
  return errors;
}

function toMetadata(values: FormValues): TicketMetadata {
  const browser = values.browser.trim();
  return {
    ...(values.source && { source: values.source }),
    ...(browser && { browser }),
    ...(values.device_type && { device_type: values.device_type }),
  };
}

// An empty category or priority is not sent: the API then chooses it.
export function toPayload(values: FormValues): TicketPayload {
  return {
    customer_id: values.customer_id.trim(),
    customer_name: values.customer_name.trim(),
    customer_email: values.customer_email.trim(),
    subject: values.subject.trim(),
    description: values.description.trim(),
    ...(values.category && { category: values.category }),
    ...(values.priority && { priority: values.priority }),
    status: values.status,
    assigned_to: values.assigned_to.trim() || null,
    tags: values.tags
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean),
    metadata: toMetadata(values),
  };
}

// Only edited fields are sent, so untouched data cannot be changed by the form.
export function toChanges(
  initial: FormValues,
  values: FormValues,
): Partial<TicketPayload> {
  const payload = toPayload(values);
  const edited = (Object.keys(values) as FormField[]).filter(
    (field) => values[field] !== initial[field],
  );
  const keys = new Set<string>(
    edited.map((field) =>
      METADATA_FIELDS.includes(field) ? 'metadata' : field,
    ),
  );
  return Object.fromEntries(
    Object.entries(payload).filter(([key]) => keys.has(key)),
  );
}

// The API names fields as `metadata.browser` or `tags.0`.
export function toFormField(apiField: string): FormField | undefined {
  const [first = '', second] = apiField.split('.');
  const name = first === 'metadata' ? second : first;
  const fields = Object.keys(toFormValues()) as FormField[];
  return fields.find((field) => field === name);
}
