# Contributing

Nothing goes straight to `master`. Every change is a branch, a pull request, and green checks.

## The loop
1. `git checkout -b fix/short-name` (prefixes: `fix/`, `feat/`, `security/`, `chore/`, `ci/`, `docs/`).
2. Make the change. Add a test that fails without it.
3. `npm run verify` locally (type check, lint, i18n, palette, tests, build).
4. Push the branch and open a pull request. Fill in the template.
5. Wait for **CI gate** to go green, get the review, then squash-merge.

## What the checks do
One workflow, `ci.yml`, one run per change.
- **Safety - secrets and dependencies**: fails on a key or token anywhere in the code or its history, on a high or critical known vulnerability, and on a newly added vulnerable package.
- **Safety - code scan (CodeQL)**: scans the TypeScript for security bugs.
- **Backend 1**: types and tests of `convex/` (`npm run verify:backend`).
- **Frontend 1**: words, palette, lint, types, build and tests of `frontend/` (`npm run verify:frontend`), then proves no server secret is in the website files.
- **Frontend 2**: opens every page in a real browser, light and dark, desktop and phone (sample data, no secrets). The tests against a backend run in the same job and are advisory: they never turn it red.
- **CI gate** is the single required check. It is red if any job above is red or was skipped by mistake.
- On a push to master only the two Safety jobs run: the merged code already passed the rest in its pull request.
- **Release 1 to 4** deploy and test the live app. See [docs/RELEASING.md](docs/RELEASING.md).

## One-time GitHub setup (Settings of the repo)
Branch protection:
1. Settings, Branches, Add branch ruleset (or "Add classic branch protection rule") for `master`.
2. Turn on: *Require a pull request before merging* (1 approval, dismiss stale approvals, require review from Code Owners).
3. Turn on: *Require status checks to pass*, and add **CI gate** as the only required check. Turn on *Require branches to be up to date*.
4. Turn on: *Require conversation resolution*, *Block force pushes*, *Restrict deletions*. Turn on *Do not allow bypassing the above settings* (this applies it to admins too).
5. If you work alone, GitHub will not let you approve your own pull request. Keep "1 approval" and add a second account, or set approvals to 0 and keep every other rule; the checks still gate the merge.

Security features: Settings, Code security: turn on Dependabot alerts, Dependabot security updates, secret scanning and push protection.

Production deploys: see [docs/RELEASING.md](docs/RELEASING.md). There is no separate deploy workflow. The same `CI` run has two more stages after the gate, **Deploy backend (Convex)** and then **Deploy frontend (Vercel)**, which start only when you run the workflow by hand on `master` with *Deploy* ticked, and after you approve the `production` environment.
