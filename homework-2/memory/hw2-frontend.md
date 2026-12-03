---
name: hw2-frontend
description: "HW2 React front-end: ports, Vite proxy, shared model, structure, pitfalls and what is still unverified (step 8)"
metadata:
  type: project
---

`homework-2/client/` is its own npm package (React 19, Vite 8, TypeScript 6.0). Start the API (`npm run dev` in `homework-2/`), then `npm run dev` in `client/`: port 5173, preview 4173.

- Vite proxies `/tickets` to `http://localhost:3000`; there was no CORS problem and the API has no CORS setup.
- The client imports `src/models/ticket.ts` (types, enums, length and file size limits). Keep that file free of imports; `vite.config.ts` allows `../src/models`.
- Structure: `api.ts`, `route.ts` (hash = screen, query = filters), `ticketForm.ts` (validation, payloads), `components/`.
- `PUT` sends only changed fields; auto-classify asks first when `classification.overridden`.
- No delete button, no pagination, no client unit tests.

**Pitfalls and fixes:**
- Setting a server error to `undefined` in state hid the client error of that field → delete the key.
- `jsx: react-jsx` resolved `react/jsx-runtime` for the shared model from outside the repository → `paths` entry in `client/tsconfig.json`.
- The filters and the form both use `name="category"`, `priority`, `status`: scope selectors to `.pane` in UI checks.

**Why:** the step 8 decisions were made in an autonomous session and the user has not reviewed them yet.

**How to apply:** verify UI changes in a browser at 375 px and desktop width; Safari desktop and iOS are still unchecked. Related: [[hw2-architecture]], [[hw2-ticket-api]], [[hw2-import]], [[hw2-classification]].
