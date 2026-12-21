# LeadLoop

LeadLoop helps an independent business owner turn incoming inquiries into booked work by keeping every lead, next follow-up and outcome in one simple pipeline.

Small service businesses get inquiries by phone, walk-in, social media and referral. When the owner is also doing the work, replies get forgotten and quotes go cold. LeadLoop gives them one place to record each inquiry, see who needs a response today, and learn which opportunities became work.

**LeadLoop sends thank-you emails, emails you write, and review replies you publish. Interactions you log are private and are never sent.**

![Dashboard with summary cards and due follow-ups](docs/screenshots/dashboard.png)

## Features

- **Accounts:** register, sign in and sign out, with a session that survives a refresh. Owners can also register with the Google account that manages their business on Google Maps. Each account has one currency (Indian rupees by default) and one timezone.
- **Settings:** change your name, business name, currency, timezone and password, or delete the account. Owners who registered with Google can add a password.
- **Teams:** invite people to work on your leads. Business settings and connections stay with the owner.
- **Lead capture:** contact, service, source, estimated value, follow-up date and notes. A phone number or an email is enough.
- **Pipeline:** `new`, `contacted`, `quoted`, `won` and `lost`, with combined search, filters and sorting.
- **Follow-ups:** grouped as overdue, due today and upcoming, in the account's timezone.
- **Activity history:** log a call, message, meeting or note, and reschedule in the same step.
- **Dashboard:** follow-ups due, open leads, open estimated value and won leads.
- **Thank-you emails:** new leads with an email address are thanked automatically from the owner's own Gmail, in the business's wording.
- **Enquiry form:** share one public link. Customers who fill it in become leads, and get a thank-you email if they leave an address.
- **Google reviews:** each new Google Maps review becomes a lead by itself, pops up in the app, and can be answered publicly from LeadLoop.
- **Contact:** write an email from your own Gmail, open WhatsApp, or add a follow-up to Google Calendar.
- **Reminders:** one email a day when follow-ups are due.

| Leads | Follow-ups |
|---|---|
| ![Lead list](docs/screenshots/leads.png) | ![Follow-up groups](docs/screenshots/follow-ups.png) |
| **Lead detail** | **Mobile** |
| ![Lead detail and timeline](docs/screenshots/lead-detail.png) | <img src="docs/screenshots/leads-mobile.png" alt="Lead cards on a phone" width="260"> |

![Dashboard with Google reviews](docs/screenshots/google-reviews.png)

The screenshots show the running app with fictional data. The reviews come from a simulated Google, not the live service.

## Technologies

- **Client:** React, React Router, Vite, plain CSS
- **API:** Node.js, Express, Zod (validation), bcryptjs, jsonwebtoken, Nodemailer, Helmet, cors, cookie-parser, express-rate-limit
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

## Set up Google

This is optional. Without it, leads and follow-ups work, and the Google buttons explain that setup is needed.

1. Create a project in [Google Cloud Console](https://console.cloud.google.com).
2. Set up the OAuth consent screen. While the app is in testing, add each owner's Google account as a **test user**. Google may end access after about seven days in testing, and owners then reconnect.
3. Create an OAuth client of type **Web application** with the redirect address `http://localhost:5173/api/google/callback`. Add your public address when you deploy.
4. Put `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `APP_URL` in `.env`, then restart the app.

Google does not accept network addresses such as `192.168.1.5`, so use `localhost` or your public address. Google tokens are encrypted with a key derived from `JWT_SECRET`; if you change that secret, owners must reconnect.

### Thank-you emails through Gmail

Enable the **Gmail API**, and add the scope `https://www.googleapis.com/auth/gmail.send` to the consent screen. No separate approval is needed while testing. Each owner then clicks **Connect Gmail** on the **Emails** page.

- Emails are sent from the owner's own mailbox. The Google account must match the email they registered with, and must have Gmail or Google Workspace mail.
- LeadLoop can send only. It cannot read the mailbox.
- A lead with an email address is thanked once, when it is added. Owners can untick it for one lead, turn it off, or edit the wording.
- If sending fails, the lead is still saved and shows **Try again**.
- Each account can send 50 emails a day. Sample addresses such as `@example.com` are skipped.

Before a public launch, Google must verify the app, because sending email is a sensitive permission.

### Follow-up reminders and written emails

These also use the connected Gmail, and count towards the 50 emails a day. The reminder goes out after 8 am in the account's timezone, only if something is due, and can be turned off on the **Emails** page.

### Google reviews

LeadLoop uses the Google Business Profile APIs, because they prove who manages a store and return its reviews. Google must approve your project first:

1. [Request Basic API Access](https://developers.google.com/my-business/content/prereqs). Google asks for a Business Profile that has been verified and active for at least 60 days, and a website for that business. Until approval, the quota is 0 and Google refuses every request.
2. Enable the **My Business Account Management API**, the **My Business Business Information API** and the **Google My Business API**. The last one is hidden until you are approved.
3. Add the scope `https://www.googleapis.com/auth/business.manage` to the consent screen.

- Only locations that Google reports as verified can be connected.
- The server checks for new reviews about every five minutes, even when nobody has LeadLoop open. While Google refuses access, it tries once an hour.
- Each new review becomes a lead due for follow-up the same day. This can be turned off on the **Google reviews** page.
- **Google never shares a reviewer's email address or phone number.** To reach a reviewer, publish a reply, which Google tells them about. Once you have their email, add it to the lead and write to them from LeadLoop.
- The 50 most recently updated reviews are kept here. Older ones are loaded from Google when you ask for them, and are not stored.
- A review lead that nobody has worked on is removed after 30 days, to follow the same policy. Editing it or logging anything keeps it.
- Google's policy limits storage, so reviews are deleted 30 days after they were last fetched. Disconnecting deletes them at once.
- Disconnecting also revokes Google access, unless the same Google account is still used for Gmail.

## Enquiry form

Turn it on under **Settings** and share the link. It needs no Google setup; only the thank-you email does.

- Each enquiry becomes a lead due for follow-up the same day. A second one from the same person within 24 hours is added to the first lead.
- Names and requests containing links are refused, because they appear in the thank-you email.
- One visitor can send 20 enquiries in 15 minutes. One form accepts 100 new leads and sends 25 thank-you emails in 24 hours.
- **Get a new link** stops the old link at once.

The link uses the address LeadLoop is opened at, so deploy the app before sharing it with customers. A `localhost` link works only on your own computer.

## Password-reset emails

Forgotten-password and email-confirmation links need a mail account for LeadLoop itself, because someone who is locked out cannot use their own Gmail connection. Fill in `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` and `EMAIL_FROM` in `.env`, and set `APP_URL`. For Gmail, the host is `smtp.gmail.com`, the port is `587`, and the password is an [app password](https://myaccount.google.com/apppasswords). Without this, the app still works and says that it cannot send those links.

Resetting a forgotten password closes every way into the account: all devices are signed out, team members are paused until the owner allows them again in **Settings**, pending invitations are cancelled, and a linked Google sign-in is removed. Changing the password in **Settings** only signs out the owner's other devices, so use **Forgotten your password?** if someone else may have had access.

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
- **Sessions:** a JWT in an HTTP-only cookie, `Secure` in production, tied to a record in MongoDB. Signing out deletes the record, so a copied cookie stops working. State-changing requests from unknown origins are refused.
- **Background work:** the API checks reviews and sends reminders every five minutes. Both claim their work in MongoDB first, so several servers do not repeat it.
- **Errors:** one handler returns `{ "error": { "code", "message", "fields" } }` and never exposes stack traces.

### API

All routes start with `/api`. Everything except register, login, logout, health, Google sign-in, emailed links and the enquiry form needs a session.

| Method | Route | Purpose |
|---|---|---|
| `POST` | `/auth/register`, `/auth/login`, `/auth/logout` | Manage the session |
| `GET` | `/auth/me` | Current profile |
| `POST` | `/auth/forgot`, `/auth/reset` | Password-reset link |
| `POST` | `/auth/verify`, `/auth/verify/resend` | Email confirmation |
| `POST` | `/auth/invitation`, `/auth/join` | Read and accept a team invitation |
| `GET` | `/dashboard/summary` | Counts, open value and due leads |
| `GET` | `/leads` | List; query: `stage`, `source`, `search`, `followUp`, `sort`, `page` (25 a page) |
| `POST` | `/leads` | Create a lead, always as `new` |
| `GET`, `PATCH`, `DELETE` | `/leads/:id` | Read, edit or delete a lead |
| `PATCH` | `/leads/:id/stage` | Change stage |
| `POST` | `/leads/:id/thank-you` | Send the thank-you email, if it has not been sent |
| `GET` | `/settings/account` | Whether the account has a password |
| `DELETE` | `/settings/account` | Delete the account; needs the password and `confirm: "DELETE"` |
| `PUT` | `/settings/profile`, `/settings/password` | Update details; change or set the password |
| `POST` | `/leads/:id/emails` | Email the lead from the owner's Gmail |
| `GET`, `POST` | `/enquiries/:slug` | Public: read or submit an enquiry form |
| `GET`, `PUT` | `/settings/enquiry` | Enquiry form link and on/off |
| `POST` | `/settings/enquiry/link` | Replace the link |
| `GET` | `/settings/team` | Members and invitations |
| `POST`, `DELETE` | `/settings/team/invitations` | Invite someone, which needs the current password, or cancel with `/:id` |
| `DELETE` | `/settings/team/members/:id` | Remove a member |
| `POST` | `/settings/team/members/:id/restore` | Allow a paused member to sign in again |
| `GET`, `PUT` | `/settings/email` | Thank-you email wording, on/off and Gmail status |
| `DELETE` | `/settings/email/connection` | Disconnect Gmail |
| `POST` | `/leads/:id/activities` | Log an interaction; optional `nextFollowUpOn` reschedules |
| `GET` | `/google/start`, `/google/callback` | Google sign-in, registration and Gmail connection |
| `POST` | `/google/connect` | Connect Google reviews and sign-in; needs the current password |
| `GET` | `/google/status`, `/google/locations` | Whether Google is set up; the owner's businesses |
| `PUT` | `/google/location` | Choose the business to follow |
| `DELETE` | `/google/connection` | Disconnect Google and delete its data |
| `GET` | `/reviews` | Review feed; syncs first if it is out of date |
| `POST` | `/reviews/sync`, `/reviews/seen` | Check now; mark as read |
| `GET` | `/reviews/older` | Older reviews, straight from Google |
| `POST` | `/reviews/:id/reply`, `/reviews/:id/lead` | Publish a reply; add as a lead |
| `PUT` | `/reviews/settings` | Turn automatic leads on or off |
| `GET` | `/health` | API and database status |

## Deployment

**Live demo:** not deployed yet.

The simplest setup is one Node service that serves both the API and the client:

1. Create a MongoDB Cloud database and allow connections from your host.
2. Build with `npm install --include=dev && npm run build`, and start with `npm start`.
3. Set `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, and `TRUST_PROXY` to the number of proxies in front of the app (often `1`). Without it, rate limiting treats all visitors as one.

To host the client separately, build it with `VITE_API_URL` set to the API's address, set `CLIENT_ORIGIN` to the client's exact origin, and use `COOKIE_SAMESITE=none`. Some browsers block third-party cookies, so one service is more reliable.

## Verification

Checked on 18 to 20 December 2026, on macOS with Node 22.23 and Chrome.

| Check | Result |
|---|---|
| `npm test` | 128 server and 16 client tests passed |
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
| Google registration, store choice, review pop-up, automatic lead with nobody signed in, public reply, older reviews, disconnect | Passed in the browser and in tests, against a simulated Google |
| Thank-you email: connect Gmail, sender, one per lead, failure and retry, daily limit, custom wording | Passed in tests and in the browser, against a simulated Google |
| Settings: edit details, change password, other devices signed out | Passed in the browser and in tests |
| Password reset and email confirmation links | Passed in the browser and in tests, with a simulated mail account |
| Team: invite, join, owner-only settings, removal | Passed in the browser and in tests |
| Enquiry form: public submission to lead, spam checks, limits, new link | Passed in the browser and in tests |
| Account deletion: owner removes business, team and Google access; member leaves; other accounts untouched | Passed in the browser and in tests |
| Daily reminder, timing and once a day | Passed in tests |
| Currency conversion, with and without a transaction | Passed in the browser and in tests |
| Paged lists; rate limits shared between servers; copied session ended by sign-out | Passed in tests |

Not checked: delivery through live Gmail, the live Business Profile APIs, a public deployment, separate client and API hosts, other browsers, and screen readers.

## Code0 experience

To be completed with three to five activities that actually took place, using the log template in section 12 of the [project plan](Impelentation.md).

## Limitations

- Google does not share reviewers' contact details, so LeadLoop cannot email someone just because they left a review.
- Automatic leads come from Google reviews and the enquiry form. Phone calls, walk-ins and social messages are entered by hand.
- The enquiry form has limits and a hidden trap for bots, but no CAPTCHA.
- WhatsApp and Google Calendar open with the details filled in. LeadLoop does not send or save anything there itself.
- Review checks and reminders run only while the server is running. Some free hosts pause idle servers.
- Google reviews need Google's approval, and Gmail sending needs Google's verification before a public launch.
- Each account uses one currency at a time. The email address can't be changed, and a person can belong to only one team.
- Accounts whose email is not confirmed can still be used; they see a reminder to confirm it.
- Estimated values show pipeline size. They are not invoices or revenue.
