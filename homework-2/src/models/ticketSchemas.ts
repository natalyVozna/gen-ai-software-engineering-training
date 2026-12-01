import { z } from 'zod';
import {
  CATEGORIES,
  DESCRIPTION_MAX_LENGTH,
  DESCRIPTION_MIN_LENGTH,
  DEVICE_TYPES,
  PRIORITIES,
  SOURCES,
  STATUSES,
  SUBJECT_MAX_LENGTH,
} from './ticket';

const requiredText = z.string().trim().min(1);

const metadata = z.strictObject({
  source: z.enum(SOURCES).optional(),
  browser: z.string().optional(),
  device_type: z.enum(DEVICE_TYPES).optional(),
});

// No defaults here: zod applies .default() to optional fields too,
// so a partial update would reset the fields the client did not send.
const ticketFields = {
  customer_id: requiredText,
  customer_email: z.string().trim().pipe(z.email()),
  customer_name: requiredText,
  subject: requiredText.max(SUBJECT_MAX_LENGTH),
  description: z
    .string()
    .trim()
    .min(DESCRIPTION_MIN_LENGTH)
    .max(DESCRIPTION_MAX_LENGTH),
  category: z.enum(CATEGORIES),
  priority: z.enum(PRIORITIES),
  status: z.enum(STATUSES),
  assigned_to: requiredText.nullable(),
  tags: z.array(requiredText),
  metadata,
};

export const createTicketSchema = z.strictObject({
  ...ticketFields,
  // TicketService defaults these two: it must know whether they were sent.
  category: ticketFields.category.optional(),
  priority: ticketFields.priority.optional(),
  status: ticketFields.status.default('new'),
  assigned_to: ticketFields.assigned_to.default(null),
  tags: ticketFields.tags.default([]),
  metadata: ticketFields.metadata.default({}),
});

export const updateTicketSchema = z
  .strictObject(ticketFields)
  .partial()
  .refine((fields) => Object.keys(fields).length > 0, {
    message: 'At least one field is required',
  });

export const ticketFiltersSchema = z.strictObject({
  category: ticketFields.category.optional(),
  priority: ticketFields.priority.optional(),
  status: ticketFields.status.optional(),
});

export const autoClassifyQuerySchema = z.strictObject({
  auto_classify: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => value === 'true'),
});

export type CreateTicketInput = z.infer<typeof createTicketSchema>;
export type UpdateTicketInput = z.infer<typeof updateTicketSchema>;
export type TicketFilters = z.infer<typeof ticketFiltersSchema>;
