# Review Desk

A request approval workflow built with Next.js App Router, React, TypeScript and Zod. Try the app with fictional information only. No registration, external service or API key is needed for the local demo.

[Live demo](https://review-desk-aas-26.silkenhippo8.chatgpt.site) · [30-second walkthrough](https://review-desk-aas-26.silkenhippo8.chatgpt.site/walkthrough.mp4)

## Run

Use Node.js 24 and npm. From the project root:

```sh
npm ci
npm run dev
```

Visit http://localhost:3000. Create a request, save it, submit it, then switch to Reviewer and approve or reject it. A creator can cancel a pending request. Try creating another draft and switching roles before submitting. The reviewer cannot see that draft.

```sh
npm test
npm run check
npm run build
npm start
```

## Design and assumptions

- Each browser gets an opaque, HttpOnly, day-long workspace cookie. The server selects the user and role from that workspace. The demo switch intentionally simulates two identities in the same sandbox. Production access would use authenticated identities and remove this switch.
- The creator owns their drafts and may submit or cancel them. Reviewers decide on submitted requests only. Approved, Rejected and Cancelled are terminal. The brief does not define reopening a rejected item, so a revision starts as a new request.
- The workflow in `lib/workflow.ts` validates every transition. The server controls ID, actor, owner, timestamps and status. Strict Zod schemas reject unexpected properties. History is appended on successful changes.
- The API in `lib/api.ts` uses standard Request and Response objects. The App Router adapter lives in `app/api/[...path]/route.ts`. A revision check rejects competing writes. The UI derives action labels from the same rules, while the server makes all permission decisions.
- By default a Next.js process stores workspaces in memory. Restarting the process clears them. Each workspace supports up to 100 requests. For a multi-instance deployment, run `drizzle/0001_sessions.sql` once on a PostgreSQL database, then set DATABASE_URL to its server-only connection URI. This also works with a Supabase PostgreSQL connection. Use the provider's secure connection settings.
- The hosted demonstration bundles the same React view, API, validation and business logic for a Worker with a D1 SQL database. The Next.js adapter supports memory or PostgreSQL. The SQL test exercises the shared queries with an in-memory SQLite database.
- The optional Worker packaging script uses the system zip utility, a hosting manifest supplied by the deployment owner and an optional demo/walkthrough.mp4. The public code download deliberately omits the manifest, recording and generated outputs. The Next.js commands above run independently of these files.
- With no API key, note extraction is a local template. To enable structured LLM extraction on a private installation, set OPENAI_API_KEY and optionally OPENAI_MODEL in `.env.local`. Only the note is sent. The model must return title and description through a strict JSON schema, and the server validates both. The creator reviews them before saving. Never commit credentials.
- Expired sessions are excluded on reads and removed on a subsequent workspace creation. The sample application is for evaluation only.

## HTTP interface

First GET /api/requests and retain the cookie. Write endpoints accept JSON.

| Route | Input or behavior |
| --- | --- |
| GET /api/requests | Visible items, role and revision |
| GET /api/requests/:id | One visible request |
| POST /api/requests | title and description, returns 201 with the new draft first |
| PATCH /api/requests/:id | action is submit, cancel, approve or reject |
| POST /api/demo | role is Creator or Reviewer |
| POST /api/extract | text returns editable title and description |

Errors include a stable code, message and optional field details. Typical failures include 400 for invalid JSON, 401 for an absent session, 403 for insufficient privileges, 404 for missing resources, 409 for invalid or stale changes, 415 for unsupported media and 422 for field validation.

## Verification and limits

Tests cover both storage paths, role checks, invalid status changes, forged fields, write conflicts, workspace isolation and local extraction. A live PostgreSQL service and paid model calls are optional and were not used in the demo. AI assistance was used in preparing and testing this implementation.
