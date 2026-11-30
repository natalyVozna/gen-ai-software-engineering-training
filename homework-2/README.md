# Homework 2: Intelligent Customer Support System

> **Student Name**: Natalia Nesterchuk
> **Date Submitted**: 2026-11-30
> **AI Tools Used**: Claude Code

---

## Project Overview

A customer support ticket system: multi-format ticket import, automatic classification and a web front-end. See [TASKS.md](TASKS.md) for the requirements. Work in progress.

**Stack:** Node.js, Express and TypeScript with in-memory storage; React, Vite and TypeScript; Jest and Supertest; ESLint and Prettier.

**Why this stack:** one language (TypeScript) for the backend and the front-end; React and Vite are already familiar; Express is simple and allowed by `TASKS.md`.

---

## AI Workflow Log

### Step 1 — Auto memory and CLAUDE.md

- **Model / effort / mode:** Claude Sonnet 5.5, low effort, Manual mode; plan first, changes after approval
- **Prompt:** "Read homework-2/docs/PLAN.md. Do step 1. Give a short plan first and wait for my OK."
- **AI proposal → my decision:** point auto memory to `homework-2/memory/` and add `homework-2/CLAUDE.md` with code style rules; approved, with my reasons for the stack.
- **What AI got wrong / what I corrected:** AI wrote my GitHub username instead of my full name; corrected.
- **Verification:** settings file parses as JSON; no absolute paths or email in `CLAUDE.md` and `README.md`; `claude-md-improver` audit of `homework-2/CLAUDE.md`. Checked by me in new sessions: auto memory is enabled, the stack fact was saved to `homework-2/memory/` and recalled in a new session. Memory files scanned: no secrets, personal data or machine-local paths.

### Step 2 — claude-mem plugin

- **Model / effort / mode:** Claude Sonnet 5.5, low effort; plan first, changes after approval
- **Prompt:** "Read homework-2/docs/PLAN.md. Do step 2: I have already run the install commands. Run the checks from the plan and show the real output; for the isolation check, tell me what to do. Create homework-2/docs/memory-setup.md."
- **AI proposal → my decision:** run read-only checks, write `docs/memory-setup.md` and add this log entry; approved with one correction.
- **What AI got wrong / what I corrected:** AI's plan said `README.md` was still the HW1 template. It had already been replaced with the HW2 skeleton in step 1 (commit c1ee40d); I corrected the plan so that only this log entry was added.
- **Verification:** `claude plugin list` shows `claude-mem@thedotmack` with `Scope: local`; the plugin is enabled in local settings and not mentioned in user settings; the viewer returns HTTP 200 and opens in the browser; `telemetry.json` is absent and `CLAUDE_MEM_TELEMETRY=0` is set. I ran the install commands myself. Isolation check: I ran a session with one prompt in an empty repository outside this one; a recount showed no claude-mem records for it. Details: [docs/memory-setup.md](docs/memory-setup.md).
