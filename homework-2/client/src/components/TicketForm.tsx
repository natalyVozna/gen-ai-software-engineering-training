import { useRef, useState, type ChangeEvent, type SubmitEvent } from 'react';
import {
  DESCRIPTION_MAX_LENGTH,
  DESCRIPTION_MIN_LENGTH,
  SUBJECT_MAX_LENGTH,
  type Ticket,
} from '../../../src/models/ticket';
import { ApiError, createTicket, updateTicket } from '../api';
import {
  CATEGORY_LABELS,
  DEVICE_LABELS,
  PRIORITY_LABELS,
  SOURCE_LABELS,
  STATUS_LABELS,
} from '../labels';
import { links, useUnsavedChangesWarning } from '../route';
import {
  toChanges,
  toFormField,
  toFormValues,
  toPayload,
  validateForm,
  type FormErrors,
  type FormField,
} from '../ticketForm';
import { ErrorMessage, Options, ScreenTitle } from './common';
import { Field } from './Field';

interface Props {
  ticket?: Ticket;
  // `isCurrent` is false when the user has left the form before the answer came.
  onSaved: (ticket: Ticket, message: string, isCurrent: boolean) => void;
}

function toServerFieldErrors(error: Error): FormErrors {
  const details = error instanceof ApiError ? error.details : [];
  return Object.fromEntries(
    details.flatMap(({ field, message }) => {
      const formField = toFormField(field);
      return formField ? [[formField, message]] : [];
    }),
  );
}

export function TicketForm({ ticket, onSaved }: Props) {
  const [initial] = useState(() => toFormValues(ticket));
  const [values, setValues] = useState(initial);
  const [autoClassify, setAutoClassify] = useState(false);
  const [isSubmitted, setSubmitted] = useState(false);
  const [isSaving, setSaving] = useState(false);
  const [failure, setFailure] = useState<Error>();
  const [serverErrors, setServerErrors] = useState<FormErrors>({});
  const [isSaved, setSaved] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  const errors: FormErrors = {
    ...(isSubmitted && validateForm(values)),
    ...serverErrors,
  };
  const isDirty = Object.entries(values).some(
    ([field, value]) => initial[field as FormField] !== value,
  );
  useUnsavedChangesWarning(isDirty && !isSaved);

  function bind(field: FormField) {
    return {
      value: values[field],
      onChange: (
        event: ChangeEvent<
          HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
        >,
      ) => {
        const { value } = event.target;
        setValues((current) => ({ ...current, [field]: value }));
        // A leftover `undefined` key would hide the client error of this field.
        setServerErrors((current) => {
          const remaining = { ...current };
          delete remaining[field];
          return remaining;
        });
      },
    };
  }

  function focusFirst(invalid: FormErrors) {
    const controls = Array.from(form.current?.elements ?? []);
    const first = controls.find(
      (control) => invalid[control.getAttribute('name') as FormField],
    );
    (first as HTMLElement | undefined)?.focus();
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    setSubmitted(true);
    setFailure(undefined);
    setServerErrors({});
    const invalid = validateForm(values);
    if (Object.keys(invalid).length > 0) {
      focusFirst(invalid);
      return;
    }
    const changes = ticket && toChanges(initial, values);
    if (changes && Object.keys(changes).length === 0) {
      onSaved(ticket, 'There were no changes to save.', true);
      return;
    }

    const openedAt = window.location.hash;
    setSaving(true);
    try {
      const saved = ticket
        ? await updateTicket(ticket.id, changes ?? {})
        : await createTicket(toPayload(values), autoClassify);
      setSaved(true);
      onSaved(
        saved,
        ticket ? 'Changes saved.' : 'Ticket created.',
        window.location.hash === openedAt,
      );
    } catch (caught) {
      const error = caught as Error;
      const fieldErrors = toServerFieldErrors(error);
      setFailure(error);
      setServerErrors(fieldErrors);
      focusFirst(fieldErrors);
    } finally {
      setSaving(false);
    }
  }

  const emptyChoice = autoClassify ? 'Automatic' : 'Default';
  const errorCount = Object.values(errors).filter(Boolean).length;

  return (
    <form ref={form} className="form" onSubmit={submit} noValidate>
      <ScreenTitle>{ticket ? 'Edit ticket' : 'New ticket'}</ScreenTitle>

      <fieldset>
        <legend>Issue</legend>
        <Field
          name="subject"
          label="Subject"
          error={errors.subject}
          hint={`${values.subject.trim().length} of ${SUBJECT_MAX_LENGTH} characters`}
        >
          {(control) => (
            <input
              {...control}
              {...bind('subject')}
              type="text"
              autoComplete="off"
              required
            />
          )}
        </Field>
        <Field
          name="description"
          label="Description"
          error={errors.description}
          hint={`${values.description.trim().length} characters, from ${DESCRIPTION_MIN_LENGTH} to ${DESCRIPTION_MAX_LENGTH}`}
        >
          {(control) => (
            <textarea
              {...control}
              {...bind('description')}
              rows={6}
              autoComplete="off"
              required
            />
          )}
        </Field>
      </fieldset>

      <fieldset>
        <legend>Customer</legend>
        <div className="field-grid">
          <Field name="customer_name" label="Name" error={errors.customer_name}>
            {(control) => (
              <input
                {...control}
                {...bind('customer_name')}
                type="text"
                autoComplete="off"
                required
              />
            )}
          </Field>
          <Field
            name="customer_email"
            label="Email"
            error={errors.customer_email}
          >
            {(control) => (
              <input
                {...control}
                {...bind('customer_email')}
                type="email"
                autoComplete="off"
                spellCheck={false}
                required
              />
            )}
          </Field>
          <Field
            name="customer_id"
            label="Customer ID"
            error={errors.customer_id}
          >
            {(control) => (
              <input
                {...control}
                {...bind('customer_id')}
                type="text"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                required
              />
            )}
          </Field>
        </div>
      </fieldset>

      <fieldset>
        <legend>Handling</legend>
        {!ticket && (
          <label className="checkbox">
            <input
              type="checkbox"
              name="auto_classify"
              checked={autoClassify}
              onChange={(event) => setAutoClassify(event.target.checked)}
            />
            <span>
              Auto-classify on create. A category or priority chosen below is
              kept.
            </span>
          </label>
        )}
        <div className="field-grid">
          <Field name="category" label="Category" error={errors.category}>
            {(control) => (
              <select {...control} {...bind('category')}>
                {!ticket && <option value="">{emptyChoice}</option>}
                <Options labels={CATEGORY_LABELS} />
              </select>
            )}
          </Field>
          <Field name="priority" label="Priority" error={errors.priority}>
            {(control) => (
              <select {...control} {...bind('priority')}>
                {!ticket && <option value="">{emptyChoice}</option>}
                <Options labels={PRIORITY_LABELS} />
              </select>
            )}
          </Field>
          <Field name="status" label="Status" error={errors.status}>
            {(control) => (
              <select {...control} {...bind('status')}>
                <Options labels={STATUS_LABELS} />
              </select>
            )}
          </Field>
          <Field
            name="assigned_to"
            label="Assigned to (optional)"
            error={errors.assigned_to}
          >
            {(control) => (
              <input
                {...control}
                {...bind('assigned_to')}
                type="text"
                autoComplete="off"
              />
            )}
          </Field>
        </div>
        <Field
          name="tags"
          label="Tags (optional)"
          error={errors.tags}
          hint="Separate tags with commas."
        >
          {(control) => (
            <input
              {...control}
              {...bind('tags')}
              type="text"
              autoComplete="off"
              autoCapitalize="off"
            />
          )}
        </Field>
      </fieldset>

      <fieldset>
        <legend>Metadata (optional)</legend>
        <div className="field-grid">
          <Field name="source" label="Source" error={errors.source}>
            {(control) => (
              <select {...control} {...bind('source')}>
                <option value="">Not set</option>
                <Options labels={SOURCE_LABELS} />
              </select>
            )}
          </Field>
          <Field name="browser" label="Browser" error={errors.browser}>
            {(control) => (
              <input
                {...control}
                {...bind('browser')}
                type="text"
                autoComplete="off"
              />
            )}
          </Field>
          <Field
            name="device_type"
            label="Device type"
            error={errors.device_type}
          >
            {(control) => (
              <select {...control} {...bind('device_type')}>
                <option value="">Not set</option>
                <Options labels={DEVICE_LABELS} />
              </select>
            )}
          </Field>
        </div>
      </fieldset>

      {failure && <ErrorMessage error={failure} />}
      {errorCount > 0 && !failure && (
        <p className="error-box" role="alert">
          Fix {errorCount === 1 ? 'the marked field' : 'the marked fields'},
          then save again.
        </p>
      )}
      <div className="actions">
        <button type="submit" className="button primary" disabled={isSaving}>
          {isSaving ? 'Saving…' : ticket ? 'Save changes' : 'Create ticket'}
        </button>
        <a
          className="button"
          href={ticket ? links.ticket(ticket.id) : links.list}
        >
          Cancel
        </a>
      </div>
    </form>
  );
}
