# LeadLoop — MERN Project Plan

**Purpose:** A build-ready project plan for the Frigga Cloud Software Developer Intern assessment. It defines a practical small-business problem, MVP, workflows, architecture, data model, API, validation, verification plan, development schedule, and Code0 usage log. This is a plan only: no application has been built and no Code0 activities have been completed yet.

## 1. Project choice

### LeadLoop: inquiry and follow-up tracker for small service businesses

**One-line pitch:** LeadLoop helps an independent business owner turn incoming inquiries into booked work by keeping every lead, next follow-up, and outcome in one simple pipeline.

Small service businesses often get potential customer inquiries through phone calls, walk-ins, WhatsApp, social media, and referrals. When the owner is also doing the actual work, it is easy to forget to reply, lose track of a quote, or miss the right day to follow up. LeadLoop gives the owner one lightweight place to record inquiries, see who needs a response, and learn which opportunities became work.

**Target users:** solo operators and small service teams such as repair technicians, photographers, tutors, home-service providers, designers, and independent consultants. The MVP is designed for one owner/account at a time; it does not assume a particular trade.

### Why this project fits the assessment

- It solves a visible business-development problem: missed inquiries and inconsistent follow-up can mean lost work.
- Its demo workflow is clear: capture a lead, set a next action, move it through the pipeline, record the result.
- It demonstrates full-stack work: forms and dashboards in React, owner-scoped APIs in Express, persistent lead and activity records in MongoDB, plus authentication and validation.
- Its scope is achievable in 72 hours without payment processing, messaging integrations, or third-party APIs.
- It is easy to explain to a reviewer who has not seen the project before.

## 2. Product goals and boundaries

### User goals

1. Capture a potential customer's details and what they need.
2. Know which inquiries need attention today or are overdue.
3. Remember what was discussed and what was promised next.
4. Track whether the opportunity is new, being discussed, quoted, won, or lost.
5. Get a basic view of open pipeline value and completed outcomes.

### MVP success criteria

- A new owner can register, sign in, sign out, and return to their account.
- The owner can create, view, edit, search, filter, and delete leads.
- Every lead is private to its owner, enforced by the API.
- The owner can record a dated interaction and set a next follow-up date.
- Leads can move through valid stages, and the dashboard reflects those changes.
- Invalid input and common API errors result in clear, safe feedback.

### In scope

- Account registration and authentication.
- A lead pipeline with the stages `new`, `contacted`, `quoted`, `won`, and `lost`.
- Lead details: contact name, at least one contact method, service needed, lead source, estimated value, stage, next follow-up date, and notes.
- Interaction timeline entries such as call, message, meeting, or note.
- Dashboard counts for open leads, follow-ups due/overdue, won leads, and open estimated value.
- Search, stage/source filters, follow-up sorting, and basic responsive layout.

### Out of scope for this assessment MVP

- Sending or reading WhatsApp, SMS, or email; automated reminders; calendar sync; invoicing; online payments; quote/PDF generation; staff permissions; customer portals; marketing campaigns; AI-generated sales advice.
- Treating LeadLoop as a full accounting, ERP, or customer-support system.

The owner records that an interaction happened; LeadLoop does not send messages. State this plainly in the interface and README so users understand the boundary.

## 3. Core workflows

### A. Capture a new inquiry

1. Owner selects **Add lead**.
2. Owner enters the contact name, a phone number or email, service requested, source, optional estimated value, and optional next follow-up date.
3. API validates the payload, associates the record with the signed-in owner, and saves it as `new`.
4. The lead appears in the pipeline and contributes to the dashboard's open-lead count.

### B. Follow up and record context

1. Owner opens the **Follow-ups** view, sorted overdue first, then due today, then upcoming.
2. Owner opens a lead, reviews previous interactions, and records a call/message/meeting/note summary.
3. Owner sets or changes the next follow-up date and stage.
4. The activity and updated lead persist; dashboard numbers refresh.

### C. Move an opportunity to an outcome

1. Owner updates a lead to `quoted`, `won`, or `lost`.
2. A won lead is removed from open pipeline value and included in won totals; a lost lead is retained for history and excluded from open totals.
3. The owner can still search and view closed leads for context.

## 4. Functional requirements and acceptance criteria

| Area | Requirement | Acceptance check |
|---|---|---|
| Authentication | Register, sign in, sign out, restore session | Refreshing while signed in retains the session; signing out blocks protected API routes. |
| Lead capture | Create and edit a lead | Name and service are required; at least one of phone/email is required; invalid amount/date is rejected. |
| Ownership | Scope lead and activity data to the account | A second user cannot view or mutate the first user's lead by guessing its ID. |
| Pipeline | List and filter by stage, source, and search text | Filters combine predictably and show only the signed-in owner's records. |
| Follow-ups | Sort and filter by due date; record an interaction | Overdue/today/upcoming grouping matches the configured account timezone; activity persists. |
| Stage changes | Move a lead through allowed stages and close it as won/lost | Dashboard open totals update correctly; closed leads remain accessible. |
| Dashboard | Show open count, due count, won count, and open estimated value | Metrics are computed from that owner's persisted leads and exclude won/lost value from the open pipeline. |
| Error handling | Handle validation, network, auth, and not-found errors | User sees a clear message; API does not reveal stack traces or private records. |

## 5. Suggested interface

1. **Sign in / registration:** short forms with clear error messages.
2. **Dashboard:** four summary cards, a follow-ups-due list, and a primary **Add lead** action.
3. **Lead pipeline:** table on desktop and cards on narrow screens; stage, source, next follow-up, and estimated value are visible without opening each lead.
4. **Lead detail/edit:** contact and opportunity details, current stage, next action date, notes, and activity timeline.
5. **Follow-ups view:** due/overdue leads sorted by next action, with quick access to log an interaction and reschedule.

Use accessible labels, keyboard-operable controls, visible focus states, and text labels in addition to color for stages and due states. Provide useful empty states, such as a prompt to add a first lead, instead of blank dashboard panels.

## 6. Technical architecture

### Stack

- **MongoDB Atlas** — persistent user, lead, and interaction data.
- **Node.js + Express** — REST API, authentication, validation, ownership checks, and error responses.
- **React + Vite** — single-page user interface.
- **Mongoose** — schema validation, timestamps, indexes, and persistence.
- **bcrypt** (or bcryptjs) — password hashing.
- **JWT in an HTTP-only cookie** — signed-in session; configure cookie, CORS, and allowed origins for the deployment.
- **One styling approach** (plain CSS modules or a small utility framework) — choose early and use consistently.

### Request flow

`React page/component → frontend API module → Express route → authentication/validation middleware → controller/service → Mongoose model → MongoDB`

The browser never connects directly to MongoDB. The server sets `ownerId` from the authenticated session; it never trusts a client-submitted owner ID.

### Suggested repository layout

```text
leadloop/
  client/
    src/
      components/
      pages/
      context/
      services/api.js
      utils/
  server/
    src/
      config/
      middleware/
      models/
      routes/
      controllers/
      services/
      app.js
      server.js
  .env.example
  README.md
```

Keep modules small and responsibilities clear. Avoid adding packages or layers that do not help implement or verify the agreed MVP.

## 7. Data model

### User

| Field | Type | Rules |
|---|---|---|
| `name` | String | Trimmed, required, 1–80 characters |
| `businessName` | String | Trimmed, required, 1–100 characters |
| `email` | String | Trimmed, lowercase, required, valid format, unique index |
| `passwordHash` | String | Required; hashed server-side and never returned |
| `currencyCode` | String | Selected at registration from a small supported list; one currency per account so lead values can be summed safely |
| `timeZone` | String | Valid IANA timezone selected/detected at setup and used for follow-up date boundaries |
| `createdAt`, `updatedAt` | Dates | Managed by Mongoose timestamps |

### Lead

| Field | Type | Rules |
|---|---|---|
| `ownerId` | ObjectId reference to User | Required; assigned by server from authenticated session |
| `contactName` | String | Trimmed, required, 1–100 characters |
| `phone` | String | Optional, normalized/trimmed, maximum 30 characters |
| `email` | String | Optional, normalized to lowercase, valid format if supplied |
| `serviceRequested` | String | Trimmed, required, 1–160 characters |
| `source` | String enum | `phone`, `walk-in`, `referral`, `social`, `website`, `other` |
| `estimatedValue` | Number or null | Optional, finite, non-negative; interpreted in the owner's `currencyCode` |
| `stage` | String enum | `new`, `contacted`, `quoted`, `won`, `lost`; defaults to `new` |
| `nextFollowUpOn` | String or null | Optional date-only value in `YYYY-MM-DD`; validate as a real calendar date |
| `notes` | String | Optional, maximum 2,000 characters |
| `activities` | Array of subdocuments | Interaction type, summary, and occurrence timestamp; server-generated timestamp |
| `createdAt`, `updatedAt` | Dates | Managed by Mongoose timestamps |

An activity subdocument has `type` (`call`, `message`, `meeting`, or `note`), a required summary (1–500 characters), and `occurredAt`. Activity changes must go through an endpoint that verifies ownership of the parent lead.

**Date handling:** Store `nextFollowUpOn` as a calendar date string, not a JavaScript timestamp. Use the account's IANA `timeZone` to determine what “today,” “overdue,” and “due today” mean. Keep the same rule in dashboard metrics and follow-up lists to avoid boundary mismatches.

**Indexes:** unique index on `User.email`; compound indexes on `Lead.ownerId + stage + nextFollowUpOn` and `Lead.ownerId + updatedAt` for the primary list views.

## 8. API outline

Prefix routes with `/api`. Return JSON consistently and use standard HTTP status codes.

| Method | Route | Purpose |
|---|---|---|
| `POST` | `/auth/register` | Validate account, hash password, create user, establish session |
| `POST` | `/auth/login` | Verify credentials and establish session |
| `POST` | `/auth/logout` | Clear session cookie |
| `GET` | `/auth/me` | Return safe profile fields for current user |
| `GET` | `/dashboard/summary` | Return current user's counts, open pipeline value, and due leads |
| `GET` | `/leads` | List current user's leads; query: `stage`, `source`, `search`, `followUp`, `sort` |
| `POST` | `/leads` | Create a lead owned by current user |
| `GET` | `/leads/:id` | Read one of the current user's leads and activity history |
| `PATCH` | `/leads/:id` | Update allowed lead fields |
| `POST` | `/leads/:id/activities` | Add an interaction to an owned lead |
| `PATCH` | `/leads/:id/stage` | Change stage using allowed values |
| `DELETE` | `/leads/:id` | Delete an owned lead after confirmation |

**Response convention:** successful reads return `{ "data": ... }`; list responses can include `{ "data": [...], "meta": { "count": 0 } }`. Errors return `{ "error": { "code": "VALIDATION_ERROR", "message": "Please check the highlighted fields.", "fields": {} } }` when field details apply. Never return stack traces, password hashes, or database internals.

**Authorization rule:** Every lead and activity query must be scoped by authenticated `ownerId`. Updates/deletes must match both the record ID and `ownerId`; do not fetch or mutate a lead by ID alone.

## 9. Validation, security, and error handling

- Validate request bodies, query parameters, Mongo ObjectIds, enums, lengths, email/phone formats, calendar dates, and numeric values on the server.
- Require at least one of phone or email. Do not require both, since some small-business inquiries arrive by phone or walk-in without an email address.
- Reject unexpected fields and prevent client changes to `ownerId`, `passwordHash`, timestamps, or server-generated activity timestamps.
- Hash passwords and compare hashes; never log passwords, tokens, or full contact data unnecessarily.
- Use HTTP-only cookies; use `Secure` in production and configure an appropriate `SameSite` value. If frontend/API are on separate origins, set exact CORS origins and credentials; never use wildcard credentialed CORS.
- Add security headers and request-size limits. Rate-limit authentication endpoints if it fits the deployment setup.
- Centralize Express error mapping for validation failures, duplicate email, unauthorized requests, not-found/foreign-owned records, and unexpected failures.
- Use a shared React API helper for credentials and non-2xx responses. Keep form input on recoverable failures and show an actionable message.
- Keep secrets in environment variables. Commit `.env.example` with placeholder values only.
- Make the interface clear that recording a message is not the same as sending one; there are no communication integrations in the MVP.

## 10. Verification plan

No tests have been run as part of this planning document. During implementation, verify the following major workflows and automate the highest-risk server rules where time permits.

| Check | Expected result |
|---|---|
| Register, sign in, refresh, and sign out | Session works across refresh; logout blocks protected routes. |
| Duplicate email or invalid credentials | Safe, clear error; no duplicate user or leaked account details. |
| Create lead with only a phone, then another with only email | Both are accepted; lead is owned by the signed-in user. |
| Submit no contact method, missing service, invalid stage/source, malformed date, negative value, or oversized summary | API rejects it; UI identifies relevant fields. |
| Search/filter by stage and source | Results combine as expected and are scoped to current user. |
| Add call/message/note activity | Activity persists and appears in the correct lead timeline. |
| Mark lead won or lost | It leaves the open pipeline value; counts and closed filters update. |
| User A requests User B's lead or activity endpoint | API returns a consistent non-disclosing not-found response; no data changes. |
| Due date yesterday/today/tomorrow at timezone boundary | Overdue, due today, and upcoming labels match the account timezone rule. |
| Database unavailable or network error | API fails safely and interface shows a recoverable error state. |

Prioritize automated tests for validation, owner scoping, stage totals, and follow-up date boundaries. Add a focused frontend check for lead form validation if the chosen setup allows it quickly. In the final README, report only checks actually performed and their real results.

## 11. 72-hour build plan

| Time block | Work | Reviewable result |
|---|---|---|
| Hours 0–4 | Confirm scope, create repository, wire client/server, configure environment | Both apps boot locally; `.env.example` and README outline exist |
| Hours 4–14 | Mongo connection, user/lead schemas, auth routes, session middleware | Register/login/me/logout work and are manually verified |
| Hours 14–28 | Lead CRUD, ownership checks, validation, activities, error handling | API workflows work for two separate accounts |
| Hours 28–42 | React auth flow, dashboard, lead form, pipeline list/detail | Main user workflow works against the real API |
| Hours 42–52 | Follow-up view, filters, stage transitions, responsive/error/empty states | Demo workflow is complete and understandable |
| Hours 52–60 | Run verification plan, fix defects, check date rules and access control | Actual verification results and limitations recorded |
| Hours 60–68 | Deploy app and database, capture genuine screenshots/demo | Public demo works from a clean browser session |
| Hours 68–72 | Finish README, actual Code0 log, repository cleanup, submission check | Public repository is complete and reviewer-ready |

If time gets tight, preserve the complete register/sign-in → capture lead → follow-up → stage/outcome workflow first. Visual polish and secondary dashboard details come after the core workflow is verified.

## 12. Code0 usage plan and evidence log

The assessment specifically asks for three to five development activities using the Code0 VS Code Extension. Use Code0 during implementation and keep the record factual. This plan does not claim any Code0 activity has happened. For each completed activity, keep the actual prompt/task, suggestion, independent check, changes accepted or rejected, and outcome. Do not include passwords, database URLs, tokens, or real customer data in prompts.

| Planned activity | Example task for Code0 | Independent verification | Outcome/evidence to record |
|---|---|---|---|
| Understand the project and plan its structure | Ask it to inspect the current repository and suggest a minimal React/Express structure for the agreed LeadLoop MVP | Check that each proposed module serves a real responsibility; confirm install/start commands work | Actual files changed and app startup result |
| Develop the lead form | Ask it to help build a lead create/edit form with conditional phone/email validation and useful field errors | Try phone-only, email-only, neither, malformed contact, invalid date, and negative value; compare with server rules | Actual cases verified and any mismatch fixed |
| Implement API and Mongo integration | Ask it to draft/review owner-scoped lead CRUD and interaction endpoints | Inspect every database query for owner scoping; test with two accounts and altered record IDs | Endpoints exercised, defects found, final behavior |
| Debug a real issue | Provide a redacted failing request or test output and ask it to identify likely cause | Reproduce the bug, inspect proposed change, rerun the same check, and check adjacent behavior | Actual root cause, patch, and verification result |
| Review the test and README coverage | Ask it to identify missing cases in implemented workflows or clarify setup instructions | Execute each described command/check; ensure screenshots and README match the deployed app | Documentation/tests corrected and final outcome |

### Log template to complete during the build

For each completed Code0 activity, record:

- **Activity and date:**
- **What I asked Code0:**
- **What it suggested or changed:**
- **What I independently inspected or tested:**
- **What I accepted, modified, or rejected, and why:**
- **Outcome/evidence:**

The submitted README should contain three to five completed entries. Replace these planned examples with activities that actually occurred; never present planned work as completed work. Link the Code0 VS Code Extension and explain its contribution accurately.

## 13. README and submission checklist

The public GitHub repository README should include:

1. **Name and description:** LeadLoop pitch and the small-business problem it addresses.
2. **Features:** lead capture, follow-ups, activity history, pipeline stages, and dashboard.
3. **Technologies:** MongoDB, Express, React, Node.js, plus supporting packages actually used.
4. **Architecture:** request-flow diagram or a short explanation of client, API, and database responsibilities.
5. **Setup:** prerequisites, clone/install commands, environment variables, database setup, and run commands.
6. **Demo:** working deployment link and screenshots or short recording captured from the real app.
7. **Verification:** exact commands and user workflows actually checked, with results.
8. **Code0 experience:** three to five truthful activity records, independent checks, and outcomes.
9. **Limitations:** actual remaining limitations at submission time, including lack of sending/automation integrations.
10. **Security:** no real credentials, database URLs, tokens, or customer data in Git or screenshots.

Before submission, verify the repository is public, README renders, the app loads in a clean session, demo data/instructions work, and no secrets or unrelated files are committed. Calculate the deadline from the actual email receipt time; the assessment states 72 hours from receipt.

## 14. Limitations to disclose if still present

- Leads and follow-ups are entered manually; the app does not import or send WhatsApp, SMS, email, or social messages.
- Estimated values are for pipeline visibility and are not invoices, revenue accounting, or guaranteed sales.
- Each account uses one configured currency and timezone; multi-currency reporting and team accounts are out of scope.
- A free deployment tier may have cold starts or service limits; mention it only if true for the chosen host.

---

**Recommended project decision:** Build LeadLoop as a focused inquiry-to-follow-up CRM for one small service business per account. Prioritize reliable authentication, private lead records, an easy follow-up queue, interaction history, and clear verification. It has a direct business-development benefit and a complete, explainable MERN implementation scope for the assessment.
