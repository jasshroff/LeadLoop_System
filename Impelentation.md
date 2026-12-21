# LeadLoop: implementation

This document describes how LeadLoop is built as of 21 December 2026, after the fixes for security findings 1 to 5d. It replaces the original project plan, which was written before any code existed. [README.md](README.md) covers setup, features and Code0 usage.

## 1. Problem and scope

Small service businesses lose work when enquiries arrive through many channels and nobody follows up in time. LeadLoop keeps each enquiry, its next follow-up and its outcome in one pipeline for one business, with optional team members.

### Built

| Area | What exists |
| --- | --- |
| Accounts | Email and password, or Google sign-in. Email confirmation, forgotten-password links, settings, account deletion |
| Teams | Owner invites up to 10 members by link or email; owner-only settings; members paused after a password reset |
| Leads | Create, edit, delete, search, filter, sort, 25 a page; stages `new`, `contacted`, `quoted`, `won`, `lost` |
| Follow-ups | Overdue, due today and upcoming, in the account's timezone; activity log with rescheduling |
| Dashboard | Follow-ups due, open leads, open value, won leads, due list, review feed |
| Automatic leads | Public enquiry form; new Google Maps reviews |
| Email | Thank-you emails, written emails and daily reminders from the owner's own Gmail; account emails through SMTP |
| Google | Business Profile reviews: feed, pop-ups, public replies, older reviews on request |
| Other contact | WhatsApp link and Google Calendar event, filled in from the lead |

### Changed from the original plan

The plan kept messaging, automation and teams out of scope. All three were added on request:

- emails sent from the owner's Gmail;
- automatic leads from the enquiry form and Google reviews;
- teams;
- background jobs for reviews and reminders.

The plan's JWT-only session became a JWT tied to a session record, so signing out ends the session on the server too.

### Not built

- WhatsApp or SMS sending.
- Two-way calendar sync.
- Invoicing and payments.
- Several currencies in one account.
- A CAPTCHA.

## 2. Architecture

```text
React page → services/api.js → Express route → middleware (auth, validation, limits)
           → controller → service → Mongoose model → MongoDB
                                  ↘ googleApi.js → Google OAuth, Gmail, Business Profile
                                  ↘ mailer.js    → SMTP (account emails only)
```

- **Client (`client/src`):** React 19 single-page app.
  - `pages/` has one component per screen; `components/` holds shared parts.
  - `context/` keeps the signed-in user and the review feed.
  - `services/api.js` is the only module that calls the API. It sends cookies and turns error responses into one error type.
- **API (`server/src`):** Express 5.
  - Routes stay thin: they validate input with Zod, then call a controller.
  - Services hold all the business rules.
  - `googleApi.js` is the only module that talks to Google.
- **Database:** MongoDB through Mongoose. Indexes are created explicitly at startup. Queries fail fast, rather than queueing, while the database is down, and the API answers 503.
- **Background jobs (`services/jobs.js`):** every five minutes the API syncs Google reviews and sends due reminders. Each job claims its work with an atomic update first, so several servers never repeat it.
- **Hosting:** in production the API serves the built client from one origin, which keeps cookies first-party. `render.yaml` describes this as one Render web service, with Node pinned to version 22 by `.node-version`.

## 3. Data model

| Collection | Key fields | Notes |
| --- | --- | --- |
| `users` | `name`, `businessName`, `email` (unique), `passwordHash`, `googleSub`, `currencyCode`, `timeZone`, `memberOf`, `pausedAt`, `emailVerified`, `thankYouEmail`, `enquiryForm`, `reminders`, `emailsToday` | `memberOf` marks a team member. Members see the owner's business fields |
| `leads` | `ownerId`, `contactName`, `phone`, `email`, `serviceRequested`, `source`, `estimatedValue`, `stage`, `nextFollowUpOn`, `notes`, `activities[]`, `thankYou`, `viaForm`, `googleReviewId`, `expiresAt` | `nextFollowUpOn` is a `YYYY-MM-DD` string. `expiresAt` is set only on untouched review leads |
| `sessions` | `userId`, `createdAt`, `expiresAt` | One per signed-in device; deleted by MongoDB when expired |
| `accounttokens` | `purpose` (`reset`, `verify`, `invite`), `userId`, `email`, `tokenHash`, `expiresAt` | Single-use; only a SHA-256 hash is stored |
| `googleconnections` | `ownerId`, `googleEmail`, `refreshToken` (encrypted), `locationName`, `autoLead`, `syncStartedAt`, `problem` | Business Profile access for reviews |
| `gmailconnections` | `ownerId`, `googleEmail`, `refreshToken` (encrypted), `problem` | Send-only Gmail access |
| `reviews` | `ownerId`, `googleReviewId`, `reviewerName`, `starRating`, `comment`, `seenAt`, `fetchedAt` | Deleted 30 days after last fetch, per Google's policy |
| `ratelimits` | `_id` (limiter and IP), `hits`, `resetAt` | Shared rate-limit counts; expire on their own |

Main indexes:

- `users.email`, unique;
- `leads` on owner, stage and follow-up date, and on owner and update time;
- a unique partial index on owner and Google review ID, so a review becomes at most one lead;
- expiry indexes on sessions, tokens, reviews, rate limits and expiring leads.

## 4. API

All routes start with `/api` and return `{ "data": ... }`, or `{ "error": { "code", "message", "fields" } }`. Routes marked public work without a session; all others return 401 without one.

| Area | Routes |
| --- | --- |
| Auth (public) | `POST /auth/register`, `/auth/login`, `/auth/logout`, `/auth/forgot`, `/auth/reset`, `/auth/verify`, `/auth/invitation`, `/auth/join`; `GET /auth/options` |
| Auth | `GET /auth/me`; `POST /auth/verify/resend` |
| Leads | `GET`, `POST /leads`; `GET`, `PATCH`, `DELETE /leads/:id`; `PATCH /leads/:id/stage`; `POST /leads/:id/activities`, `/leads/:id/thank-you`, `/leads/:id/emails` |
| Dashboard | `GET /dashboard/summary` |
| Settings | `GET`, `DELETE /settings/account`; `PUT /settings/profile`, `/settings/password`; `GET`, `PUT /settings/email`; `DELETE /settings/email/connection` |
| Owner only | `GET`, `PUT /settings/enquiry`; `POST /settings/enquiry/link`; `GET /settings/team`; `POST`, `DELETE /settings/team/invitations`; `DELETE /settings/team/members/:id`; `POST /settings/team/members/:id/restore` |
| Enquiry form (public) | `GET`, `POST /enquiries/:slug` |
| Google | `GET /google/status`, `/google/start`, `/google/callback`, `/google/locations`; `POST /google/connect`; `PUT /google/location`; `DELETE /google/connection` |
| Reviews | `GET /reviews`, `/reviews/older`; `POST /reviews/sync`, `/reviews/seen`, `/reviews/:id/reply`, `/reviews/:id/auto-reply`, `/reviews/:id/lead`; `PUT /reviews/settings` |
| Health (public) | `GET /health` |

## 5. Key rules

- **Ownership:** every query for leads, reviews, team and settings includes the owner's ID, taken from the session and never from the request. Missing, malformed and foreign IDs give the same 404.
- **Contact:** a lead needs a phone number or an email address. Leads from Google reviews are exempt, because Google never shares reviewers' contact details. Updates enforce the rule inside the database query, so two simultaneous edits cannot clear both.
- **Dates:** "today" comes from the account's timezone. One function decides overdue, today and upcoming for lists, the dashboard and reminders.
- **Emails:**
  - Each lead gets at most one thank-you, even when two requests arrive together.
  - Each account can send 50 emails a day, and the public form can use at most 25 of them.
  - Reserved sample addresses such as `@example.com` are skipped.
- **Review leads:** created only for reviews first seen after connecting, minus seven days. An untouched one expires after 30 days; any edit or logged activity keeps it.
- **Currency change:** optionally converts every estimate at a rate the owner enters, inside a transaction on replica sets such as MongoDB Cloud.

## 6. Security design

| Threat | Measure |
| --- | --- |
| Password guessing | bcrypt hashes; rate limits on sign-in, password checks and email links, stored in MongoDB so they survive restarts |
| Stolen or copied session | HTTP-only cookie, `Secure` in production; a session record that sign-out, password reset and account deletion remove |
| Cross-site requests | `SameSite` cookies, and state-changing requests from unknown origins refused; exact CORS origins, no wildcard |
| Seeing another account's data | Owner ID in every query; identical 404s |
| Injection and unexpected fields | Zod with strict objects; Mongo operators in input are rejected; search text is escaped before use as a pattern |
| Account takeover through Google | Google sign-in never attaches to an existing password account by email alone; connecting Google needs the password |
| Lasting access after a break-in | A forgotten-password reset ends all sessions, pauses members, cancels invitations and unlinks Google sign-in |
| Sensitive actions | Password again (or a sign-in within 10 minutes for Google-only owners) before inviting, connecting Google, changing the password and deleting the account |
| Spam through the enquiry form | Links refused in emailed fields; bot trap; per-visitor and daily limits; replaceable link |
| Leaked tokens | Google refresh tokens encrypted with AES-256-GCM; emailed links stored as hashes and kept out of server logs |
| Error leaks | One error handler; no stack traces or internals in responses |
| Secrets in git | `.env` and `*.env` ignored; only `.env.example` with placeholders is committed |

### Review findings

Code0's Security Reviewer reviewed commit `55d3f50` on 21 December 2026, and again after the first fixes.

| # | Finding | Status |
| --- | --- | --- |
| 1 | Team members and a linked Google sign-in survived a password reset | Fixed by Code0 in `925157a`, `b5609ba` and `13c7429`; merged in pull request #1 |
| 2 | `/auth/register` counted only failures, so registrations and confirmation emails were unlimited | Fixed: its own limiter counts every attempt (`routes/authRoutes.js`) |
| 3 | The enquiry-form link filter accepted `evil.com?x` | Fixed: a domain followed by a path, query, port, punctuation or the end is refused (`validation/leadSchemas.js`) |
| 4 | Reset emails could flood one person, and each cancelled the previous link | Fixed by Code0 in `221475b`: one email per person every five minutes (`User.resetSentAt`); earlier links keep working until one is used |
| 5a | A wrong `TRUST_PROXY` let one visitor block sign-in for everyone, or avoid the limit | Fixed by Code0 in `221475b`: required in production, plus a per-account limit that spares browsers known through the `leadloop_device` cookie |
| 5b | The demo seed ran in production with the example password | Fixed by Code0 in `221475b`: `loadDemoPassword` refuses both |
| 5c | The session cookie was not `Secure` when `NODE_ENV` was not `production` | Fixed: `isSecureRequest` marks every cookie `Secure` on an HTTPS request (seen through `TRUST_PROXY`) or when `APP_URL` uses `https://` (`services/sessionService.js`) |
| 5d | `APP_URL` could use `http://` in production | Fixed: `loadConfig` refuses it, except for `localhost` (`config/env.js`) |

Smaller gaps remain:
- joining a team counts only failed attempts;
- the confirmation email includes the name as typed;
- the link filter still accepts `evil.xn--p1ai` and `evil。com` (with a full-width dot).

## 7. Testing

- **Server:** 154 tests in `server/tests`, using Supertest against the real Express app and an in-memory MongoDB. Google and Gmail are replaced by a fake `fetch`, and a separate replica-set test covers transactions. They cover:
  - validation and ownership;
  - follow-up dates either side of midnight;
  - race conditions, such as simultaneous sign-ups, edits and sends;
  - rate limits, sessions, team rules, password reset and account deletion;
  - review sync, email limits and the enquiry form.
- **Client:** 16 tests in `client/tests` for the lead form, money formatting and contact links.
- **Browser:** scripted Chrome runs with Playwright covered every main workflow, against temporary databases and simulated Google and mail servers. These scripts are not in the repository.
- **Last run:** 21 December 2026, after the fixes for 5c and 5d: all 170 tests passed, `npm run build` passed, and `npm audit` found 0 vulnerabilities.

## 8. Branches

- `main`: the stable core. It includes Code0's fix branch, merged through pull request #1 at `02a94a1`, and the fixes for findings 2 and 3.
- `code0/lock-out-intruders-on-password-reset`: Code0's branch for finding 1, now merged.
- `feature/*`: ten local branches made by Code0's Git Helper for feature work. They still point at the older `55d3f50` and have no commits of their own; update them from `main` before using them.

## 9. Next steps

1. Fix the smaller gaps above.
2. Check Code0's finding 1 screens in a browser: paused team members and the password prompts.
3. On the live site, https://leadloop-system.onrender.com (see the README's Deployment section), check the sign-in limits from two networks, and test the enquiry form from a phone.
4. Test with live Google services: Gmail sending as a test user, then reviews after Business Profile approval.
5. Before a public launch:
   - get Google to verify the app;
   - send account emails from your own domain;
   - consider a CAPTCHA on the enquiry form.
