# LeadLoop

LeadLoop helps an independent business owner turn incoming inquiries into booked work by keeping every lead, next follow-up and outcome in one simple pipeline.

Small service businesses get inquiries by phone, walk-in, social media and referral. When the owner is also doing the work, replies get forgotten and quotes go cold. LeadLoop gives them one place to record each inquiry, see who needs a response today, and learn which opportunities became work.

**LeadLoop records conversations. It does not send calls, messages or emails.**

![Dashboard with summary cards and due follow-ups](docs/screenshots/dashboard.png)

## Features

- **Accounts:** register, sign in and sign out, with a session that survives a refresh. Owners can also register with the Google account that manages their business on Google Maps. Each account has one currency (Indian rupees by default) and one timezone.
- **Lead capture:** contact, service, source, estimated value, follow-up date and notes. A phone number or an email is enough.
- **Pipeline:** `new`, `contacted`, `quoted`, `won` and `lost`, with combined search, filters and sorting.
- **Follow-ups:** grouped as overdue, due today and upcoming, in the account's timezone.
- **Activity history:** log a call, message, meeting or note, and reschedule in the same step.
- **Dashboard:** follow-ups due, open leads, open estimated value and won leads.
- **Google reviews:** new Google Maps reviews pop up and appear on the dashboard, and can be turned into leads.

| Leads | Follow-ups |
|---|---|
| ![Lead list](docs/screenshots/leads.png) | ![Follow-up groups](docs/screenshots/follow-ups.png) |
| **Lead detail** | **Mobile** |
| ![Lead detail and timeline](docs/screenshots/lead-detail.png) | <img src="docs/screenshots/leads-mobile.png" alt="Lead cards on a phone" width="260"> |

![Dashboard with Google reviews](docs/screenshots/google-reviews.png)

The screenshots show the running app with fictional data. The reviews come from a simulated Google, not the live service.

## Technologies

- **Client:** React, React Router, Vite, plain CSS
- **API:** Node.js, Express, Zod (validation), bcryptjs, jsonwebtoken, Helmet, cors, cookie-parser, express-rate-limit
- **Database:** MongoDB with Mongoose
- **Tests:** Vitest, Supertest, mongodb-memory-server, React Testing Library

## Setup

You need Node.js 22.22.2 or later and MongoDB, either running locally or on MongoDB Cloud (cloud.mongodb.com).

```bash
git clone https://github.com/jasshroff/LeadLoop_System.git
cd LeadLoop_System
npm install
cp .env.example .env
```

Edit `.env`: set `MONGODB_URI`, a random `JWT_SECRET` and a `DEMO_PASSWORD`. Then:

```bash
npm run seed   # optional: creates or resets demo@example.com with fictional leads
npm run dev    # client on http://localhost:5173, API on port 4000
```

| Command | Purpose |
|---|---|
| `npm run dev` | Run the client and API with live reload |
| `npm run dev:lan` | The same, but open to other devices on your network. Use it only on networks you trust |
| `npm test` | Run all server and client tests |
| `npm run build` | Build the client into `client/dist` |
| `npm start` | Run the API, which also serves the built client when `NODE_ENV=production` |

The server tests use a temporary in-memory MongoDB, never the one in `.env`. The first run may download a MongoDB binary.

## Connect Google reviews

This is optional. Without it, everything else works and the Google buttons explain that setup is needed.

LeadLoop uses the Google Business Profile APIs, because they prove who manages a store and return its reviews. Google must approve your project first:

1. Create a project in [Google Cloud Console](https://console.cloud.google.com).
2. [Request Basic API Access](https://developers.google.com/my-business/content/prereqs). Google asks for a Business Profile that has been verified and active for at least 60 days, and a website for that business. Until approval, the quota is 0 and Google refuses every request.
3. Enable the **Google My Business API**, **My Business Account Management API** and **My Business Business Information API**.
4. Set up the OAuth consent screen with the scope `https://www.googleapis.com/auth/business.manage`. While the app is in testing, add each owner's Google account as a test user.
5. Create an OAuth client of type **Web application** with the redirect address `http://localhost:5173/api/google/callback`. Add your public address when you deploy.
6. Put `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `APP_URL` in `.env`, then restart the app.

How it behaves:

- Only locations that Google reports as verified can be connected.
- The server asks Google for reviews at most every five minutes, and only while someone has LeadLoop open.
- Google does not share reviewers' contact details, so owners add a phone number or email when turning a review into a lead.
- Google's policy limits storage, so reviews are deleted 30 days after they were last fetched. Disconnecting deletes them at once and revokes access.
- Google access tokens are encrypted with a key derived from `JWT_SECRET`. If you change that secret, owners must reconnect.
- Google does not accept network addresses such as `192.168.1.5`, so connect from `localhost` or your public address.

## Architecture

```text
React page → services/api.js → Express route → auth + validation middleware
           → controller → service → Mongoose model → MongoDB
```

```text
client/src/   pages, components, context (session), services (API calls), utils
server/src/   config, routes, middleware, validation, controllers, services, models, utils
```

- **Ownership:** every lead query includes the signed-in user's ID. Missing, malformed and foreign lead IDs all get the same 404.
- **Dates:** follow-up dates are stored as `YYYY-MM-DD`, not timestamps. One server rule decides overdue, today and upcoming for both the lists and the dashboard.
- **Sessions:** a JWT in an HTTP-only cookie, `Secure` in production. State-changing requests from unknown origins are refused.
- **Errors:** one handler returns `{ "error": { "code", "message", "fields" } }` and never exposes stack traces.

### API

All routes start with `/api`. Everything except register, login, logout, health and Google sign-in needs a session.

| Method | Route | Purpose |
|---|---|---|
| `POST` | `/auth/register`, `/auth/login`, `/auth/logout` | Manage the session |
| `GET` | `/auth/me` | Current profile |
| `GET` | `/dashboard/summary` | Counts, open value and due leads |
| `GET` | `/leads` | List; query: `stage`, `source`, `search`, `followUp`, `sort` |
| `POST` | `/leads` | Create a lead, always as `new` |
| `GET`, `PATCH`, `DELETE` | `/leads/:id` | Read, edit or delete a lead |
| `PATCH` | `/leads/:id/stage` | Change stage |
| `POST` | `/leads/:id/activities` | Log an interaction; optional `nextFollowUpOn` reschedules |
| `GET` | `/google/start`, `/google/callback` | Google sign-in, registration and connection |
| `GET` | `/google/status`, `/google/locations` | Whether Google is set up; the owner's businesses |
| `PUT` | `/google/location` | Choose the business to follow |
| `DELETE` | `/google/connection` | Disconnect Google and delete its data |
| `GET` | `/reviews` | Review feed; syncs first if it is out of date |
| `POST` | `/reviews/sync`, `/reviews/seen` | Check now; mark as read |
| `GET` | `/health` | API and database status |

## Deployment

**Live demo:** not deployed yet.

The simplest setup is one Node service that serves both the API and the client:

1. Create a MongoDB Cloud database and allow connections from your host.
2. Build with `npm install --include=dev && npm run build`, and start with `npm start`.
3. Set `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, and `TRUST_PROXY` to the number of proxies in front of the app (often `1`). Without it, rate limiting treats all visitors as one.

To host the client separately, build it with `VITE_API_URL` set to the API's address, set `CLIENT_ORIGIN` to the client's exact origin, and use `COOKIE_SAMESITE=none`. Some browsers block third-party cookies, so one service is more reliable.

## Verification

Checked on 18 and 19 December 2026, on macOS with Node 22.23 and Chrome.

| Check | Result |
|---|---|
| `npm test` | 58 server and 9 client tests passed |
| Register, refresh, sign out, bad credentials | Passed in the browser and in tests |
| Duplicate email, including simultaneous sign-ups | Passed in tests |
| Phone-only and email-only leads; invalid input rejected with field errors | Passed in tests |
| Add, edit, log an interaction, reschedule, mark won, delete | Passed in the browser |
| Search and combined filters | Passed in the browser and in tests |
| A second account cannot read or change a lead | Passed in tests for every lead endpoint |
| Yesterday, today and tomorrow either side of local midnight | Passed in tests (New York time) |
| Network failure: clear message, typed input kept, retry works | Passed in the browser |
| Database stopped and restarted | API returned 503, then recovered without a restart |
| Production build served by the API, with secure cookies | Passed in the browser |
| No horizontal scrolling at 390 px | Passed on four main pages |
| MongoDB Cloud: register, add a lead and refresh, opened through the computer's network address (19 December 2026) | Passed in the browser |
| Google registration, store choice, review pop-up, review to lead, disconnect | Passed in the browser and in tests, against a simulated Google |

Not checked: the live Google APIs, a public deployment, separate client and API hosts, other browsers, and screen readers.

## Code0 experience

To be completed with three to five activities that actually took place, using the log template in section 12 of the [project plan](Impelentation.md).

## Limitations

- Leads and follow-ups are entered by hand. There are no messaging, calendar or reminder integrations. Only Google reviews arrive automatically.
- Estimated values show pipeline size. They are not invoices or revenue.
- Google reviews need Google's approval, show the 50 most recently updated at most, and can't be replied to from LeadLoop.
- One user, one currency and one timezone per account. These can't be changed after registration.
- There is no password reset or email verification.
- Signing out clears the browser's cookie. A copied session token would stay valid until it expires, after 7 days at most.
- The lead list is not paginated, so it suits hundreds of leads rather than many thousands.
- Sign-in rate limits are held in memory, so they reset on restart and are not shared between servers.
