# LeadLoop

LeadLoop helps an independent service business turn incoming enquiries into booked work. It keeps every lead, the next follow-up and the outcome in one simple pipeline.

**Live app:** [leadloop-system.onrender.com](https://leadloop-system.onrender.com/sign-in). It runs on Render's free plan, so the first visit after a quiet spell can take about a minute to load.

Small businesses such as repair technicians, tutors, photographers and home-service providers get enquiries by phone, walk-in, WhatsApp, Google Maps and referral. When the owner is also doing the work, replies get forgotten and quotes go cold. LeadLoop gives them one place to record each enquiry, see who needs a reply today, and learn which opportunities became work.

![Dashboard with summary cards, due follow-ups and Google reviews](docs/screenshots/google-reviews.png)

The screenshots show the running app with fictional data. Google reviews come from a simulated Google, because live access needs Google's approval (see [Limitations](#limitations)).

## Features

### Leads and follow-ups

- **Lead capture:** contact name, phone or email (one is enough), service, source, estimated value, follow-up date and notes.
- **Pipeline:** `new`, `contacted`, `quoted`, `won` and `lost`, with search, filters, sorting and 25 leads a page.
- **Follow-ups:** grouped as overdue, due today and upcoming, in the account's own timezone.
- **Activity history:** log a call, message, meeting or note, and set the next follow-up in the same step.
- **Dashboard:** follow-ups due, open leads, open estimated value and won leads.

### Leads that arrive by themselves

- **Enquiry form:** a public link to share on Google Maps, WhatsApp or a website. Each enquiry becomes a lead due that day.
- **Google reviews:** each new Google Maps review becomes a lead, pops up in the app, and can be answered publicly from LeadLoop, in your own words or with one click on **Auto reply**.

### Staying in touch

- **Thank-you emails:** new leads with an email address are thanked automatically, from the owner's own Gmail, in wording the owner chooses. Google does not share reviewers' addresses, so a reviewer is thanked once the owner adds one to their lead.
- **Written emails:** email a lead from the lead page, also through the owner's Gmail.
- **WhatsApp and Google Calendar:** open a chat, or add the follow-up to a calendar, with the details filled in.
- **Daily reminder:** one email after 8 am when follow-ups are due.

### Accounts

- Register with email and password, or with the Google account that manages the business on Google Maps.
- Teams of up to 10 people. Business settings and connections stay with the owner.
- Settings for name, business name, currency (with conversion), timezone and password.
- Forgotten-password and email-confirmation links, and account deletion.

| Leads | Follow-ups |
| --- | --- |
| ![Lead list with filters](docs/screenshots/leads.png) | ![Follow-ups grouped by due date](docs/screenshots/follow-ups.png) |
| **Lead detail** | **On a phone** |
| ![Lead detail with WhatsApp, calendar and email actions](docs/screenshots/lead-detail.png) | <img src="docs/screenshots/leads-mobile.png" alt="Lead cards on a phone" width="260"> |
| **Settings** | **Emails** |
| ![Settings with enquiry form and team](docs/screenshots/settings.png) | ![Gmail connection and thank-you wording](docs/screenshots/thank-you-emails.png) |

## Technologies

| Part | Used |
| --- | --- |
| Client | React 19, React Router, Vite, plain CSS |
| API | Node.js 22, Express 5, Zod, bcryptjs, jsonwebtoken, Helmet, cors, cookie-parser, express-rate-limit, Nodemailer |
| Database | MongoDB (MongoDB Cloud or local) with Mongoose |
| Google | OAuth 2.0, Gmail API (send only), Business Profile APIs (reviews) |
| Tests | Vitest, Supertest, mongodb-memory-server, React Testing Library, Playwright for browser checks |

## Getting started

You need Node.js 22.22.2 or later, and a MongoDB database, either on [MongoDB Cloud](https://cloud.mongodb.com) or running locally.

```bash
git clone https://github.com/jasshroff/LeadLoop_System.git
cd LeadLoop_System
npm install
cp .env.example .env     # then fill in at least MONGODB_URI, JWT_SECRET and DEMO_PASSWORD
npm run seed             # optional: creates demo@example.com with fictional leads
npm run dev              # open http://localhost:5173
```

On MongoDB Cloud, add your computer's IP address under **Network Access**, or the app cannot connect.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Client and API with live reload |
| `npm run dev:lan` | The same, reachable from other devices on your network. Use only on networks you trust |
| `npm test` | All server and client tests. They use a temporary in-memory database, never the one in `.env` |
| `npm run build` | Build the client into `client/dist` |
| `npm start` | Run the API, which also serves the built client when `NODE_ENV=production` |

### Configuration

All settings live in `.env`, which git ignores. `.env.example` lists them with placeholders.

| Variable | Needed for |
| --- | --- |
| `MONGODB_URI`, `JWT_SECRET` (32+ characters) | Always |
| `PORT`, `CLIENT_ORIGIN`, `COOKIE_SAMESITE`, `TRUST_PROXY`, `NODE_ENV` | Hosting; the defaults suit local use |
| `DEMO_PASSWORD` | `npm run seed` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `APP_URL` | Google sign-in, Gmail and reviews (optional) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | Password-reset and confirmation emails (optional) |

Everything optional can be left blank: the app works, and its screens explain what needs setting up.

On a live server:

- Set `NODE_ENV=production`. Cookies are marked `Secure` only then.
- Set `TRUST_PROXY` to the number of proxies in front of the API; the server will not start without it, except on Render, where it defaults to `1`. It is often `1` on hosts such as Render, Railway or Fly, and `0` if visitors connect directly. The server cannot tell if the number is wrong. Too low, and all visitors share one rate limit; too high, and forged addresses avoid it.
- Do not run `npm run seed`. It refuses in production, and refuses the example password everywhere, because the demo account's email is public.

### Optional: Google

1. Create a project in [Google Cloud Console](https://console.cloud.google.com) and an OAuth client of type **Web application**, with the redirect address `http://localhost:5173/api/google/callback`.
2. On the consent screen, add each owner's Google account as a test user while the app is in testing.
3. **For Gmail:** enable the Gmail API and add the scope `https://www.googleapis.com/auth/gmail.send`. Owners then click **Connect Gmail** on the **Emails** page. The Google account must match the email they registered with.
4. **For reviews:** [request Business Profile API access](https://developers.google.com/my-business/content/prereqs). Google asks for a profile verified and active for 60 days and a website. After approval, enable all three APIs: **My Business Account Management**, **My Business Business Information** and **Google My Business** (`mybusiness.googleapis.com`), which provides the reviews. Then add the scope `https://www.googleapis.com/auth/business.manage`.

Google does not accept network addresses such as `192.168.1.5`, so connect from `localhost` or a public address.

### Optional: password-reset emails

These need a mail account for LeadLoop itself, because someone who is locked out cannot use their own Gmail connection. For Gmail, use `smtp.gmail.com`, port `587` and an [app password](https://myaccount.google.com/apppasswords).

## Deployment

LeadLoop is live on [Render](https://render.com) at [leadloop-system.onrender.com](https://leadloop-system.onrender.com/sign-in). The steps below are for deploying your own copy.

The repository includes a Render Blueprint, `render.yaml`. It describes one web service, in Render's Singapore region, that runs the API and serves the built client, so cookies stay on one site.

### Before you deploy

1. **Database:** in MongoDB Cloud, create a database user with a strong password just for LeadLoop. Under **Network Access**, allow `0.0.0.0/0`, because Render's free plan has no fixed outgoing address. That leaves the password as the only protection, so keep it long and random.
2. **Code:** merge into `main` and push. Render deploys from GitHub.

### Deploy

1. In Render, choose **New > Blueprint**, connect the GitHub repository, and select `main`.
2. Render reads `render.yaml`:
   - it sets `NODE_ENV=production` and `TRUST_PROXY=1`;
   - it generates a random `JWT_SECRET`;
   - it asks for `MONGODB_URI` and `APP_URL`.
3. For `APP_URL`, enter the service's address, such as `https://leadloop.onrender.com`. If Render gives the service a different address, change `APP_URL` to match and redeploy.
4. Render builds with `npm ci --include=dev && npm run build` and starts with `npm start`. A deploy counts as healthy once `/api/health` answers, which needs MongoDB to be reachable.

### After the first deploy

- **Google sign-in, Gmail and reviews:** add `https://<your address>/api/google/callback` as a redirect address in Google Cloud Console. Then add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to the service's environment in Render.
- **Enquiry form:** copy the link from **Settings** on the live site and test it from a phone.
- **Don't run `npm run seed`** on the live database. It refuses in production anyway.

### What to know about the free plan

- **It sleeps after 15 minutes without visitors** and takes about a minute to wake. While asleep, review checks and daily reminders don't run.
- **Outgoing mail is blocked on ports 465 and 587**, so password-reset emails cannot be sent. Gmail thank-you emails still work.
- A paid plan removes both limits.

### Rehearsed on this computer

On 21 December 2026, a clean copy was installed and built the way Render does, then started with production settings.

- It refused to start without `TRUST_PROXY`, or with an `http://` `APP_URL`.
- With correct settings, `/api/health` answered 200 and deep links served the app.
- Both cookies came back `Secure` on an HTTPS request.

### Checked on the live site

Also on 21 December 2026, these were checked at `https://leadloop-system.onrender.com`, without signing in:

- `/api/health` answered 200, which means MongoDB is reachable.
- `/sign-in` and the deep link `/leads` served the app.
- `/api/leads` and `/api/auth/me` returned 401 without a session.
- `http://` addresses redirect to `https://`, and the security headers are present.

On 22 December 2026, the site was checked again after pull request #6 was merged. It served the same build as `main` at `d41caa2`, with **Auto reply**, the reviewer thank-you and the message for a switched-off Google API. The new build was not live two minutes after merging, but was within 30 minutes, so after merging, check **Events** in Render before testing.

## How it works

```text
React page → services/api.js → Express route → auth and validation middleware
           → controller → service → Mongoose model → MongoDB
```

- The browser never talks to MongoDB. Every query for leads, reviews and settings includes the signed-in owner's ID.
- Follow-up dates are stored as calendar dates (`2026-12-21`), and one server rule decides "overdue" and "due today" in the account's timezone.
- Every five minutes the API checks Google for reviews and sends due reminders, even when nobody has the app open.

[Impelentation.md](Impelentation.md) has the full design: data model, API, security measures and test strategy.

## Security

The main protections:

- **Passwords:** hashed with bcrypt; failed sign-ins are rate-limited, and the limits are kept in MongoDB, so a restart does not reset them.
- **Guesses from many addresses:** after 20 wrong passwords for one account in 15 minutes, only browsers that have signed in to it before can keep trying, up to their own limit of 20. They are recognised by a 180-day cookie, `leadloop_device`, which gives no access by itself.
- **Reset emails:** at most one per person every five minutes. Asking again does not cancel an earlier link; using one link cancels the rest.
- **Sessions:** an HTTP-only cookie (`Secure` in production) tied to a session record. Signing out deletes the record, so a copied cookie stops working.
- **Cross-site requests:** state-changing requests from unknown origins are refused.
- **Data access:** checked on the server for every request. Another account's lead returns the same 404 as a missing one.
- **Input:** validated on the server; unknown fields are rejected.
- **Google tokens:** encrypted at rest.
- **Errors:** never show stack traces or internals.
- **Sensitive actions:** inviting someone, connecting Google and deleting the account all ask for the password again.
- **Password reset:** signs out every device, pauses team members until the owner allows them again, cancels invitations and unlinks Google sign-in.
- **Enquiry form:** refuses links in the fields that appear in emails, and has rate and daily limits.

### Security review status

On 21 December 2026, Code0's Security Reviewer checked the code at commit `55d3f50`, then reviewed it again after the first fixes (see [Code0 experience](#code0-experience)). It confirmed the findings below by testing them. It also found that `npm audit` reports no vulnerabilities, that no secrets are in the git history, and that every protected endpoint returns 401 without a session.

| # | Finding | Status |
| --- | --- | --- |
| 1 | Team members and a linked Google sign-in kept access after a password reset | Fixed by Code0, merged in pull request #1 |
| 2 | Registration counted only failed attempts towards its rate limit, so accounts and confirmation emails could be created without limit | Fixed: every registration attempt now counts |
| 3 | The enquiry form's link filter let some links through, such as `evil.com?x` | Fixed: a domain followed by a path, query, port or punctuation is refused |
| 4 | Reset emails were not limited per person, and each request cancelled the previous link | Fixed by Code0: one email every five minutes, and earlier links keep working |
| 5a | A wrong `TRUST_PROXY` let one visitor block sign-in for everyone, or avoid the limit | Fixed by Code0: required in production, with a limit per account as well. The number itself must still be right |
| 5b | The demo seed ran in production with the example password | Fixed by Code0: both are refused |
| 5c | The session cookie was not `Secure` when `NODE_ENV` was not `production` | Fixed: every cookie is `Secure` on any HTTPS visit, and whenever `APP_URL` uses `https://` |
| 5d | `APP_URL` could start with `http://` in production, so emailed links would not be encrypted | Fixed: the server refuses to start in production unless `APP_URL` uses `https://` (`localhost` excepted) |

Smaller gaps remain in two of the fixes. For finding 2, joining a team counts only failed attempts, and the confirmation email includes the name as typed. For finding 3, `evil.xn--p1ai` and `evil。com` (with a full-width dot) are still accepted.

## Verification

Checked between 18 and 22 December 2026 on macOS with Node 22.23 and Chrome. Most checks were run while each feature was built. `npm test`, the build and `npm audit` were run again on 21 December, after the security fixes. The tests and the build were run again on 22 December, for the review changes in pull request #6.

| Check | Result |
| --- | --- |
| `npm test` | 157 server and 16 client tests passed |
| `npm run build` | Passed |
| `npm audit` | 0 vulnerabilities |
| Register, sign in, refresh, sign out, wrong password, duplicate email | Passed in the browser and in tests |
| A second account cannot read or change another's lead, review or team | Passed in tests for every endpoint |
| Lead validation: phone-only, email-only, missing contact, bad date, negative value | Passed in tests and the browser |
| Follow-ups either side of midnight in the account's timezone | Passed in tests |
| Enquiry form, Google review leads, Gmail thank-yous, reminders, team, password reset, account deletion | Passed in tests and the browser, against a simulated Google and mail server |
| Database stopped and restarted | The API answered 503, then recovered without a restart |
| MongoDB Cloud connection | Passed: registered, added a lead and refreshed |
| Reviewer thank-you when an email is added; **Auto reply** suited to the rating, never replacing a known reply | Passed in tests, against a simulated Google and Gmail |
| Live site on Render | Health check, page loading, 401 without a session, HTTPS redirect and the latest build passed (see [Checked on the live site](#checked-on-the-live-site)) |
| Phone width (360 to 390 px) | No sideways scrolling on the main pages |

**Not checked:** live Gmail delivery, the live Google Business Profile APIs (including a real **Auto reply**), signed-in use of the live site, sign-in limits from two networks, browsers other than Chrome, and screen readers.

Code0's notes say the screens for its finding 1 fix had not been checked in a browser. The only screen change since is account deletion, which was checked.

## Code0 experience

I used Code0 (Code-Zero), Frigga Cloud's AI assistant for VS Code, in three ways, across four activities:
- **Managing git branches:** setting up the branch structure for this repository.
- **Security checks:** reviewing the whole app, and writing tests that prove each fix.
- **Fixing bugs:** planning a fix with me, then making and testing it on its own branch.

Code0 works through specialist agents, such as Git Helper, Security Reviewer, Bug Hunter and PR Reviewer. For larger changes it writes a plan, which I approve before any code changes.

Everything below comes from Code0's saved notes and plan and from the git history. Each claim was checked independently.

### 1. Managing git branches

- **Date:** 20 December 2026. **Agent:** Git Helper.
- **What I asked:** keep feature work off `main`, so that `main` stays a stable core.
- **What Code0 did:** created ten local branches from `main` at `55d3f50`, one per area: `feature/accounts`, `leads`, `follow-ups`, `dashboard`, `settings`, `team`, `thank-you-emails`, `enquiry-form`, `google-reviews` and `reminders`. For its own security fix it later worked on a separate branch, `code0/lock-out-intruders-on-password-reset`.
- **How it helped:** fixes could be built and tested away from `main`, then merged through a pull request (#1) once checked.
- **Checked independently:** `git branch` lists all eleven branches. The fix branch reached `main` through pull request #1, merged on 21 December. The ten `feature/*` branches are local and have no commits of their own yet.

### 2. Writing and checking security checks

- **Date:** 21 December 2026. **Agent:** Security Reviewer.
- **What I asked:** review the whole application for security problems before real customers use it.
- **What Code0 did:**
  - Checked for leaked secrets, injection, authorisation mistakes and risky dependencies.
  - Confirmed three findings by actually testing them (see [Security review status](#security-review-status)).
  - Confirmed that every protected endpoint returns 401 without a session, that `npm audit` is clean, and that no secrets are in the git history.
  - Wrote new automated tests with its fix, in `server/tests/account.test.js` and `google.test.js`. They prove an intruder is locked out after a reset, and that inviting or connecting Google fails without the right password.
- **How it helped:** it found a real weakness that ordinary feature tests had missed: someone who got into an account kept access even after the owner reset the password.
- **Checked independently:** I reproduced findings 2 and 3 before they were fixed. After all the fixes, on 21 December, the 160 tests pass and `npm audit` reports 0 vulnerabilities.

### 3. Fixing bugs

- **Date:** 21 December 2026. **Agents:** Code-Zero lead, with the Security Reviewer.
- **What I asked:** fix finding 1 first, because it was the most serious.
- **What Code0 did:**
  - Wrote a plan with the options considered. For team members after a reset, it weighed removing them, emailing a list, and pausing them until the owner approves each one.
  - After I approved the plan, made three commits co-authored by Code-Zero (`925157a`, `b5609ba`, `13c7429`):
    - a password reset now signs out every device, pauses team members, cancels invitations and unlinks Google sign-in;
    - inviting someone and connecting Google ask for the password again;
    - the screens and README were updated to match.
- **What I accepted:** pausing rather than removing members, so staff don't need new invitations. A normal password change still leaves the team alone, so routine changes don't interrupt them.
- **Checked independently:** the code matches the plan; paused members are refused both at sign-in and in sessions already open. The tests pass, and the fix was merged into `main` through pull request #1.
- **Findings 2 and 3:** Code0 found them, and they were fixed afterwards without Code0:
  - registration now counts every attempt, not only failed ones;
  - the enquiry form's link filter now also catches `evil.com?x`, `evil.com.` and `evil.in:8080`.

  New tests cover both.

### 4. A second security review, and more fixes

- **Date:** 21 December 2026. **Agents:** Security Reviewer, then the Code-Zero lead.
- **What I asked:** check the code again after the first fixes, then fix what was still open.
- **What Code0 found:**
  - Findings 4 and 5 were still open, and it reproduced them: reset emails could flood one person and cancel their earlier link, and there were four configuration risks, 5a to 5d.
  - Gaps in the fixes for findings 2 and 3, such as `evil.xn--p1ai` still passing the link filter.
- **What Code0 did:** after I approved its plan, it fixed findings 4, 5a and 5b in commit `221475b` (co-authored by Code-Zero), with new tests, and documented the settings in `fdfefad`:
  - `TRUST_PROXY` is now required in production;
  - each account has its own sign-in limit as well;
  - the demo seed refuses production and the example password;
  - reset emails go out at most once every five minutes.
- **What I decided:** after many wrong passwords for one account, block strangers but not browsers that have signed in to it before. Blocking everyone would let anyone who knows an owner's email keep them out. The rejected alternative was no limit per account at all.
- **Checked independently:** the code has the changes the plan describes, and all 144 server and 16 client tests pass on `main`. The plan's check of sign-in limits from two networks needs a live host. The app is now live, but this check has not been done yet.
- **Afterwards:** findings 5c and 5d were fixed without Code0, with new tests in `server/tests/deployment.test.js`. The smaller gaps listed under [Security review status](#security-review-status) are still open.

### Other tools

Most of the application was written with an AI coding assistant, Claude Code. Code0 was used for the branch, security and bug-fixing work above.

## Development workflow

- `main` is the stable core. Work happens on branches (`feature/*`, or Code0's own) and reaches `main` through a pull request, as Code0's fix did in #1.
- Changes are verified with `npm test` and `npm run build` before they are merged.
- `.env` and every other `*.env` file except `.env.example` are ignored by git, so credentials stay out of the repository.

## Limitations

- **The live site sleeps.** On Render's free plan it stops after 15 minutes without visitors and takes about a minute to wake, so a customer opening the enquiry form may have to wait.
- **Password-reset emails need a paid host plan, or another host.** Render's free plan blocks outgoing mail on ports 465 and 587. Gmail thank-you emails are unaffected, because they use Google's web API.
- **Google reviews need Google's approval.** Until then, Google refuses every request (error 429), and no review leads arrive. Approval does not switch the APIs on: if the **Google reviews** page says an API is switched off, enable it in Google Cloud (see [Optional: Google](#optional-google)).
- **Gmail needs verification for public use.** Gmail sending works for test users now. Before a public launch, Google must verify the app, and in testing mode access may end after about 7 days.
- **No reviewer contact details.** Google never shares a reviewer's email or phone number. Owners reach reviewers through a public reply, written or with **Auto reply**. A reviewer is emailed a thank-you only once the owner adds their address to the lead.
- **Review leads expire.** Google's policy limits storing review content to 30 days, so untouched review leads are removed after that.
- **Manual for other channels.** Phone calls, walk-ins and social-media messages are entered by hand. WhatsApp and Google Calendar open with details filled in, but LeadLoop does not post there itself.
- **No CAPTCHA on the enquiry form.** It has limits and a hidden trap for bots.
- **Background work needs a running server.** Review checks and reminders stop while the server is asleep, as happens on the live site's free plan.
- **Account limits:** one currency at a time, the email address can't be changed, and a person belongs to one team.
- **Auto reply uses fixed wording.** The text depends only on the rating, and can be replaced afterwards with **Replace reply**. A reply made directly on Google in the last few minutes may not be known yet, so LeadLoop could replace it.
- **Estimates only.** Values show pipeline size; they are not invoices or revenue.
- **Two small review findings are open,** with a few gaps in the earlier fixes. See [Security review status](#security-review-status).
- **During a password-guessing attack,** an owner on a new device must wait 15 minutes, reset the password or sign in with Google.
