# Releasing to production

There is one pipeline, `ci.yml`. The release stages sit at the end of the same run as the checks.

```mermaid
flowchart LR
  subgraph Checks
    S["Safety<br/>secrets, dependencies, CodeQL"]
    B1["Backend 1<br/>types, tests"]
    F1["Frontend 1<br/>words, palette, lint,<br/>types, build, tests"] --> F2["Frontend 2<br/>browser tests"]
  end
  S --> G{{"CI gate"}}
  B1 --> G
  F2 --> G
  G --> R1["Release 1<br/>deploy backend<br/>(Convex)"]
  R1 --> R2["Release 2<br/>live test"]
  R2 --> R3["Release 3<br/>deploy website<br/>(Vercel)"]
  R3 --> R4["Release 4<br/>live test, both together"]
```

| What happened | What runs |
|---|---|
| Pull request | Every check. Nothing is deployed. |
| Merge to `master` | Safety only, because the pull request already passed the rest on the same code. Then the release, if `AUTO_DEPLOY` is on. |
| Run by hand | Every check, then the release if you tick **deploy** (`master` only). |

## How to release

**By hand (the default).** Actions, **Pipeline**, Run workflow, branch `master`, tick **Deploy to production after the checks pass**.

**On every merge.** Set the repository variable `AUTO_DEPLOY` to `true` (Settings, Secrets and variables, Actions, Variables). Turn it on only after one release by hand has worked. Delete the variable to go back.

Either way:

1. If `Production` has a required reviewer, the run pauses at **Release 1** and again at **Release 3** and asks you. Runs on `master` wait for each other, so approve or reject a waiting one.
2. **Release 1** checks that every secret and variable below is set, then runs `npx convex deploy`.
3. **Release 2** checks that the live backend answers and publishes its sign-in keys. If not, the website is not touched.
4. **Release 3** builds and deploys the website.
5. **Release 4** checks that the live website opens, has its security headers and was built for this backend.
6. Sign in once on production.

The live test is `scripts/smoke-test.sh`. It only reads, and you can run it yourself at any time:

```
CONVEX_SITE_URL=https://<deployment>.convex.site SITE_URL=https://<website> bash scripts/smoke-test.sh all
```

Any red stage stops everything after it. A failed Convex deploy leaves the previous version running. A failed live test does not undo the deploy before it.

## One-time setup (yours, in GitHub and Vercel)

1. **Settings, Environments**: open `Production` (it already exists, made by Vercel; the name is not case sensitive). Tick **Required reviewers** and add yourself **before** adding any secret. Without a reviewer a release does not stop to ask you.
2. In that environment add these **secrets**:
   - `CONVEX_DEPLOY_KEY` (Convex dashboard, the production deployment, Settings, Deploy keys).
   - `VERCEL_TOKEN` (Vercel, Account Settings, Tokens), `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` (both are in `.vercel/project.json` after running `npx vercel link` once in the repo, or in the project settings).
3. In that environment add two **variables**: `CONVEX_SITE_URL`, for example `https://your-deployment.convex.site`, and `SITE_URL`, the address people open, for example `https://app.your-domain.com`. The live tests use them.
4. In **Vercel**, set `VITE_CONVEX_URL` to the production Convex URL for the Production environment. Then turn **off** automatic Git deployments for the production branch (Project, Settings, Git, Ignored Build Step set to `exit 0`, or disconnect Production Branch), because this pipeline now does that deploy. Left on, Vercel would deploy on every push to `master` ahead of the backend.
5. On the **production Convex deployment** set `JWT_PRIVATE_KEY`, `SITE_URL`, `RESEND_API_KEY` and `RESEND_FROM_EMAIL` (see the README, Configuration). Use a different `JWT_PRIVATE_KEY` from development. Leave `AUTH_REQUIRE_EMAIL_VERIFICATION` and `AUTH_LOG_LINKS` unset.

The pipeline checks all of them first and names the missing ones, before anything is deployed.

## Before the first public release

- Fill in `entity` and the other `[bracketed]` details in `frontend/src/legal/documents.json`, have a lawyer review the text, then set `reviewed` to `true`. The app and the marketing site both read this file.
- Replace the placeholder address in `frontend/public/.well-known/security.txt` and `marketing-site/.well-known/security.txt`.
- Check what backups your Convex plan keeps, and restore one into a test deployment.
- Try these by hand on production: sign-up, the emailed link, an invite, uploading a logo, export, and deleting a test workspace.

## Marketing site

It is a separate static site and is not part of the pipeline. Rebuild it against production first, or its contact form keeps posting to the development backend:

```
cd marketing-site
MARKETING_URL=https://<your-domain> CONTACT_ENDPOINT=https://<production-deployment>.convex.site/contact python build.py
```

Commit the result, then create a second Vercel project with the root directory `marketing-site`. Its `vercel.json` sets clean URLs and security headers. Set `CONTACT_ALLOWED_ORIGIN` on the production Convex deployment to the site's address.

## If a release goes wrong

- Stages stop on the first failure. Convex deploys are not partial.
- To go back, revert the commit on `master`, wait for CI, and run the release again. For the website alone, Vercel can also put the previous deployment back at once (Deployments, Promote to Production).
- Convex does not undo data changes. Releases here only add fields and tables, so reverting code does not need a data rollback.
