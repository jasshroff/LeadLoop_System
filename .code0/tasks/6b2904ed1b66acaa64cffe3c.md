# Fix 5a (TRUST_PROXY misconfiguration weakens or breaks sign-in limits; add a per-account limit), 5b (demo seed accepts the placeholder password and runs in production), then finding 4 (reset emails can flood one person and cancel their earlier link).

Plan: `6b2904ed1b66acaa64cffe3c`
Repositories: jasshroff/leadloop_system

## Tasks

- [x] Require the proxy setting and limit guesses per account
- [x] Refuse unsafe demo seeding
- [ ] Limit reset emails per person
- [ ] Document the new settings and limits

---

Written by code0 when the plan was approved. The plan itself lives outside this
repository — see `~/.code0/plans/` — because a plan can span repositories and is
not a source file. This note is the thread back to it.
