# HK CRM

Multi-tenant lead and sales workspace for HK SoftTech. Import a list, work a pipeline, schedule follow-ups, and ask the copilot questions that stay inside the data you can see.

## What is real

- Email and password accounts, with optional social sign-in when those providers are configured.
- Each organization is isolated. Executives only see leads assigned to them or created by them.
- CSV and Excel import with column mapping, validation, and duplicate handling (skip, update, or separate).
- Pipeline moves, follow-ups, tasks, webinars, packages, templates, and an audit log.
- Lead score is calculated from fields on the record. Reasons are shown on the lead.
- WhatsApp is click-to-chat (`wa.me`). It does not send messages from the server and does not report delivery.
- The Pro control is a plan flag that lifts the custom-field cap. No card is charged.

## AI

The copilot calls Gemini only when `GEMINI_API_KEY` is present on the server. Without it, the app still shows database counts and saved templates, and says that Gemini is not configured. The model cannot create or edit leads.

## Local data

Postgres is provided by the workspace (`DATABASE_URL` on deploy, embedded Postgres in preview). Migrations in `migrations/` run on build. The first owner can load a sample sales book from onboarding.

Do not commit secrets. The platform injects database and auth settings. `GEMINI_API_KEY` stays server-side.

## Environment configuration

The local preview uses the embedded database and workspace auth defaults. For local Gemini access, `GEMINI_API_KEY` can be loaded from the ignored `.env` file; production values belong in the hosting platform's server-side environment. Never put credentials in client-side `VITE_` variables.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Production Postgres connection string. |
| `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `GROK_AUTH_ISSUER`, `GROK_AUTH_CLIENT_ID`, `GROK_AUTH_CLIENT_SECRET` | Auth settings provisioned by the hosting platform. |
| `GEMINI_API_KEY` | Optional server-only key for Gemini copilot responses. |
| `VITE_AUTH_ENABLED` | Build-time auth switch managed by the workspace/deployment configuration. |

## Deploy

The app is a TanStack Start project aimed at Vercel. Publish from the project host after the production build succeeds. Set `GEMINI_API_KEY` in the host’s server environment if you want live copilot answers. Leave it unset to keep the honest “not configured” state.
