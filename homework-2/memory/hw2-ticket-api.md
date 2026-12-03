---
name: hw2-ticket-api
description: "HW2 ticket model constraints, endpoint map, update and validation rules (step 4)"
metadata:
  node_type: memory
  type: project
  originSessionId: e1007ada-9bd6-4707-a8a3-59abd2749c15
  modified: 2026-11-30T12:26:28.448Z
---

**Endpoints:** `POST /tickets` (201), `GET /tickets?category&priority&status` (AND), `GET /tickets/:id`, `PUT /tickets/:id`, `DELETE /tickets/:id` (204); unknown id → 404.

**Model constraints:** required on create: `customer_id`, `customer_email`, `customer_name`, `subject` (1–200), `description` (10–2000); text is trimmed. Defaults: `category` other, `priority` medium (both set in `TicketService.create`, after the classifier), `status` new, `assigned_to` null, `tags` [], `metadata` {}.

**Rules:**
- `PUT` is partial; `metadata` is replaced as a whole; `{}` → 400.
- Unknown and server-managed fields and unknown query parameters → 400.
- `POST`/`PUT`: non-JSON `Content-Type` → 415; no body → 400.
- `resolved_at` is set on `resolved`/`closed`, kept while the ticket stays resolved, cleared on reopen.

**How to apply:** schemas live in `src/models/ticketSchemas.ts`; routes validate with `validate()` from `src/routes/validate.ts`, services use the schema plus `toErrorDetails()` from `src/models/errorDetails.ts`. Keep `.default()` only in the create schema, and none on `category`/`priority`: zod 4 applies defaults to optional fields, so a `create.partial()` update schema would reset unsent fields.

Related: [[hw2-architecture]], [[hw2-import]], [[hw2-classification]].
