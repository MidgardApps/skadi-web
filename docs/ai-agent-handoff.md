# AI Agent Handoff

Living snapshot for the next agent. The backlog is [issues.yml](issues.yml). Guardrails are the
`docs/guardrails` submodule.

## Delivery status

| Item | Status |
|------|--------|
| `SKW-001` Bootstrap | Done |
| `SKW-002` Accounts and teams | Done. `web/src/ui/account/`, `web/src/ui/team/` |
| `SKW-003` Vault and sharing | Done. `web/src/crypto/`, `web/src/vault/`, `web/src/ui/vault/` |
| `SKW-004` Season and races | Done. `web/src/ui/season/`, `web/src/ui/race/` |
| `SKW-005` Ranking and history | Done. `web/src/ui/scoring/`, `web/src/ui/history/` |
| `SKW-006` Enrollments and budget | Done. `web/src/ui/enrollment/` |
| `SKW-007` Results and statistics | Done. `web/src/ui/results/`, `web/src/ui/statistics/` |
| `SKW-008` Installable app and notices | Done. `web/pwa/`, `web/src/ui/notices/` |
| `SKW-009` Vault, key trust, and review findings | Done in 1.1.0. `web/src/vault/trust.ts`, `web/src/vault/teamKey.ts`, `web/src/vault/state.ts` |
| `SKW-010` Headers, scanner findings, and web pack gaps | Done in 1.1.0. `web/e2e/`, `web/nginx.conf`, `web/src/api/paging.ts` |
| `SKW-011` Local browser checks | Done. `BROWSER_CHECKS=1 sh scripts/e2e.sh`, `scripts/nodedevops-pin.sh` |
| `SKW-012` Dependabot git registry | Attached. Open until a Dependabot run after the merge clones the submodules |
| `SKW-013` Autocomplete purpose of every field | Done. `web/src/vault/fields.ts` |
| `SKW-014` Findings of the wave 10 review | Done in 1.2.0. `web/src/vault/state.ts`, `web/src/ui/account/signOut.ts`, `web/pwa/sw.js`, `web/api-headers.conf` |
| `SKW-015` Owner, sections, and the shown profile | Done in 1.4.0. `web/src/ui/team/`, `web/src/ui/session.tsx` (`useDecides`), `web/src/crypto/audit.ts` (`keysAfter`) |
| `SKW-016` Lists without known titles | Done in 1.5.0. `web/src/listLayout.ts` masks and asks, `web/src/resultList.ts` reads. `web/contract/list-cases.json` is shared with the API |
| `SKW-017` League | Done in 1.6.0. `web/src/league/` reads a file on the main thread, which takes half a second for the largest one. `web/src/ui/league/` `web/src/league/elements.ts` reads GPX and TCX without `DOMParser`, which CodeQL refuses for the text of a file. |
| `SKW-018` Circuits and refunds | Done in 1.7.0. `web/src/crypto/refund.ts` (protocol 1.2), `web/src/vault/refund.ts`, `web/src/ui/refunds/`, `web/src/ui/circuits/`. `web/src/ui/vault/Trust.tsx` asks about the key of a team for shares and refunds |
| `SKW-020` Optional name, address by choice | Done in 1.8.0. `aliasOf` in `web/src/ui/account/SignUp.tsx`, `web/src/ui/team/OwnAddress.tsx`, `web/e2e/address.spec.ts` |
| `SKW-021` Fixes of the wave 10 review | Done in 1.8.0. `web/src/listLayout.ts` (`codesOf`), the mutation groups `league` and `refund`, and image checks in the local gate |
| `SKW-022` AGPL, source link, and result link | Done in 1.8.0. `web/src/source.ts`, `web/src/ui/layout/Footer.tsx`, `Proof` in `web/src/ui/results/ResultsPage.tsx` |
| `SKW-023` Move to MidgardApps | Done in 1.8.1. The image is a private package of the organisation, and skadi-api 1.8.2 starts it |
| `SKW-024` Second factor | Done in 1.9.0. `web/src/ui/account/Factor.tsx`, `SignIn.tsx`, `Proof.tsx` (password and code before what cannot be undone), `FactorNeeded.tsx`, `web/e2e/factor.spec.ts` |
| `SKW-025` Slow connections | Done in 1.9.0. `web/nginx.conf`, found by the attack test |
| `SKW-026` Who creates a team, state of invitations | Done in 1.10.0. `web/src/ui/Home.tsx`, `mailState` in `web/src/ui/manage/invite.ts`, `web/e2e/invitations.spec.ts` |
| `SKW-027` One place for every function | Done in 1.11.0. `web/src/ui/manage/` (`ManageFrame`, `Scope`), `web/src/ui/account/ProfilePage.tsx`, `web/src/ui/layout/Moved.tsx` |
| `SKW-028` Votes before and after a race | Done in 1.11.0. `web/src/ui/race/Vote.tsx`, `ReviewForm.tsx`, `ReviewCard.tsx`, `web/src/ui/scoring/ReviewsPage.tsx` |
| `SKW-029` Times of a run | Done in 1.11.0. `web/src/league/measure.ts` (totals of the file first, then a window), `web/src/league/boards.ts` |
| `SKW-030` Vault in plain words | Done in 1.11.0. `web/src/ui/vault/SafetyPage.tsx`, `web/src/vault/fields.ts` (`newProblems`) |
| `SKW-031` Shared parts and icons | Done in 1.11.0. `web/src/ui/parts/` (`icons.ts`, `DateField`, `FilePicker`, `Choices`, `Chips`), `web/e2e/review.ts` |
| `SKW-032` Release check and registry list | Done in 1.11.0. `.github/workflows/release.yml`, `registry-sweep.yml` |
| `SKW-033` Administration | Done in 1.12.0. `web/src/ui/admin/` (`ProofForm` for changes that need the password), `web/e2e/administration.spec.ts` |
| `SKW-034` Protocol 2 | Done in 1.12.0. `web/src/crypto/primitives.ts` (`seal` chooses the protocol by the KEM key of the receiver), `withKem` in `web/src/vault/content.ts`, `kem_teams` and `checkTeam` in `web/src/vault/trust.ts` |
| `SKW-035` Page of a result | Done in 1.12.0. `web/src/ui/results/PageSearch.tsx`, `waitFor` in `web/src/listLayout.ts` |
| `SKW-036` Stolen passwords | Done in 1.12.0. `newPasswordOf` in `web/src/leaked.ts`. Tests have no `fetch`, so a test that needs an answer replaces it |
| `SKW-037` Bar and tabs in sight | Done in 1.13.0. `useRouteFocus` in `web/src/ui/parts/Live.tsx`, `web/e2e/place.spec.ts`. `administration.spec.ts` uses the real API |
| `SKW-038` Fewer questions | Done in 1.13.0. `suggestedDeadline` in `web/src/ui/race/TermsPanel.tsx`, hours in `DateField`, presets in `ScoringPage.tsx` |
| `SKW-039` Climb | Done in 1.13.0. `web/src/climb.ts`, `SectionFilter` in `StatisticsPage.tsx` |
| `SKW-040` Typed key | Done in 1.13.0. `TypedKey` in `web/src/ui/account/FactorApp.tsx`, `web/src/ui/parts/CopyButton.tsx` |
| `SKW-041` Two sections in one race | Done in 1.14.0. `useEntry` in `web/src/ui/race/entry.tsx`: `?seccao=` chooses, and every write sends `entry_id` |
| `SKW-042` Key of a section | Done in 1.14.0. `KeyOwner` in `web/src/crypto/envelope.ts`, `trusted_sections` in the vault, `web/src/ui/team/KeyPanel.tsx`, `web/contract/vectors-v2.1.json` |
| `SKW-043` Passkey as second factor | Done in 1.14.0. `web/src/passkeyFactor.ts`, `useProve` in `web/src/ui/account/Proof.tsx`, `web/e2e/factor.spec.ts` |

## Commands / CI

`sh scripts/check-ci-local.sh` runs every gate. Only its last line, `check-ci-local passed`, means
success. `sh scripts/e2e.sh` runs only the browser tests, against the API release in `web/api.lock`.
`SKADI_API_IMAGE=skadi-api:local` tests another API, and `SHOTS=1` writes a picture of every page.

The browser tests run on every pull request: `ci.yml` calls `node-e2e` (Playwright, axe on the sign-in
pages, and the installable-app checks, which cost about 8 minutes) and `common-secret-leak`
(`scripts/e2e.sh --project=desktop race-day`, then a search of the database, the logs, and the mail for the
marked values in `web/e2e/people.ts`). `scripts/e2e.sh` runs the same stack locally. Both images are pinned by
digest, and `scripts/check-api-image.sh` fails when the API image is not the release of `web/api.lock`.
`scripts/run-ops-local.sh .github/workflows/ops.yml` runs the ops jobs from the pinned commondevops.

`web/api.lock` follows the lock format of the scaffold (`repository`, `tag`, and files with paths from the
repository root). `npm run contract -- check --release` and `-- update vX.Y.Z` run its script.

Pinned reusable workflows: `commondevops` v6.33.0, `containerdevops` 6.27.0, `nodedevops` 1.11.0.

## Conventions

- Text for people is Portuguese from Portugal. Code and docs are in English.
- Logic lives in `web/src/*.ts` and is tested alone. Pages are tested through `App` with `open` from
  `web/src/test/app.tsx`.
- Read with the queries of `useServices`, and write with `useAction`, which refreshes every query.
- Only `VaultProvider` changes the vault. Use `change` for edits: they run one after the other on the
  newest version.
- `useDecides(section)` tells whether the account decides about a race. The API checks the same rule, so the
  pages only hide what it would refuse. A section admin never sees the team key or an admin page, and opens data only
  with a key of the section (`key_section_id` of the entry).
- `web/src/ui/team/photo.ts` strips the colour profile that Chrome and Safari write into a canvas file. The API
  refuses any metadata. Check a change there with `sh scripts/e2e.sh sections`, because jsdom has no canvas.
- An icon comes from `ICONS` in `web/src/ui/parts/icons.ts`, so the same thing always looks the same. Text stays next to it.
- Every date uses `DateField`. A test chooses one with `chooseDate`, in `web/src/test/app.tsx` and in `web/e2e/people.ts`. An hour is two lists, "hora" and "minuto".
- `docker-compose.e2e.yml` invites `chefe-desktop@example.org` and `chefe-mobile@example.org` and makes them app
  admins with the console of skadi-api. A test opens the mail, and turns the factor on with `turnFactorOn`.
- `review` in `web/e2e/review.ts` fails when a text with a line of its own ends before 85 % of its card. Do not limit the
  width of a text inside a card.
- Pages below `/perfil` and `/cofre` are in no team: a part that calls `useTeam` breaks there. Pass the team to it.
- Decrypted data stays in the state of one page. Never put it in a query cache, storage, or a log.
- Nothing caches an answer of the API.
- Paged lists (races, ranking) are read to the end by `web/src/api/paging.ts`, which fails on a repeated cursor or after 20 pages instead of returning a short list. A read that gets a 503 with `Retry-After` is repeated twice at most (`web/src/api/retry.ts`, wait capped at 5 s); writes are never repeated.
- Key trust (protocol section 7 of skadi-api): `crypto/envelope.ts` (fingerprint, address check, key match),
  `vault/trust.ts`, `vault/teamKey.ts`, `vault/migrate.ts` (`people` for old vaults), `vault/state.ts`
  (`choose`, rollback rule), `vault/rebase.ts`. The vectors are `web/contract/vectors-v1.1.json`, pinned by `api.lock` (skadi-api v1.1.0). `crypto/audit.ts` follows a change of the audit key (7.8).
- What the app keeps on the device (WEB-DATA-002): IndexedDB `skadi.vaults` (encrypted vault documents),
  localStorage (theme), Cache Storage `skadi-<version>` and `skadi-meta` (shell files, no API answer).
  Sign-out and account deletion lock the vault, clear the query and mutation caches, and end push.
- `SignedIn` gives the pages the account id as their key, and the query of the account drops every other
  answer when the id changes. So nothing of one account reaches another in the same tab.
- An admin without a second factor counts as an athlete for the server when it asks for one. `second_factor_needed` of the team says so, and `WithoutRights` in `web/src/ui/session.tsx` then explains it.
- Browser tests import `test` from `web/e2e/fixtures.ts`. Pages from `person()` are watched too.

## Known pitfalls

- The browser tests open `http://localhost`, because a passkey belongs to a name and not to an address. The address
  is in `scripts/e2e.sh`, `docker-compose.e2e.yml`, and `base_url` of `ci.yml`, and the three have to agree. The user of the
  passkey of the vault and the one of the second factor must differ, or a device replaces the first by the second.

- The bar on top is sticky. A focus or a scroll to an element must stop short of it: `scroll-padding-block` in `web/src/index.css`
  does that, and links inside of the bar have a negative `scroll-margin-block`, or a focus in the bar would move the page.
- A click of Playwright can scroll the page first. To test a place on the page, use `page.mouse.click` on the box of the element.
- A second run of the browser tests on a stack that stayed up (`KEEP_STACK=1`) gets 429 for new accounts after some runs, and the
  invitations of the app admins are used up. Start a new stack for a whole run.
- skadi-api 1.9.0 and later allow 1800 requests in a minute for each address. A page needs 8 on average, and the
  browser tests send up to 1600 in a minute, so `docker-compose.e2e.yml` sets `REQUESTS_PER_MINUTE` to 0.
- The repository moved to `MidgardApps`; the shared workflows stay with `pirlruc`. Their CI images are private packages, so
  the calls of `common-secrets-sast` and `common-supply-chain` pass `container_username` and the secret
  `GHCR_READ_TOKEN`, which exists for Actions and for Dependabot.
- An image name takes lower case only, and `github.repository_owner` is `MidgardApps`. Write `ghcr.io/midgardapps/...`,
  pass `github_owner: midgardapps` to `container-publish`, and let the `*-handoff` job of `images.yml` push the image for the scan, until [containerdevops 406](https://github.com/pirlruc/containerdevops/issues/406) is fixed. The ruleset of `main` requires the `*-scan` checks by name.
- `ops` checks read the private guardrails repository with the Actions secret `GUARDRAILS_READ_TOKEN`.
  Dependabot runs cannot see it, so they use the Dependabot secret `DEPENDABOT_GITHUB_TOKEN`.
- The test runner needs Node 24. The gate uses the container.
- The Content-Security-Policy forbids blob workers, so the spreadsheet packages are imported from
  their `universal` and `universal-single-thread` entries.
- nginx does not know `.mjs`. Without the rule in `web/nginx.conf`, reading a PDF fails.
- The hosted job `secrets-sast` scans for secrets, and the local gate runs Gitleaks from the root with `.gitleaks.toml`.
- `package-lock.json` still says GPL-3.0-only for this app. The licence gate of a release matches every package, so
  AGPL-3.0-only there would fail it. `npm install` writes the new value: put the old line back.
  `scripts/check-licenses.sh` finds it.
- The Playwright image in `scripts/e2e.sh` must have the version of `@playwright/test`.
- BuildKit of Docker 28, which CI uses, gives a folder made by `COPY --chmod` the mode 0755. So the
  Dockerfile copies the folder above `/tmp`.
- nginx appends to `X-Forwarded-For`. The API reads it from the right and skips only `TRUSTED_PROXY_NETWORKS`.
- The mutation score runs from `mutation-node.yml` every Sunday as eight `node-mutation` jobs (1.11.0): crypto, vault
  (content, log, and share), trust (the other files of `src/vault` but `passkey.ts`), fields, tables (tables, resultList, listLayout, names, and dateParts), rules (pricing, ranking, and
  enrollments), league (`src/league`), and refund (`crypto/refund.ts`, `vault/refund.ts`, and `iban.ts`).
  `web/src/mutation.test.ts` fails when a file is in no group. The command runner of Stryker has no per-test coverage, so every mutant runs the whole test command.
  Each job runs `npm run mutation:<group>`, which mutates that group and runs only `test:mutation:<group>`, the tests
  that reach it, and each group meets the floor of the pinned node profile on its own. Stryker counts a timeout as
  killed, so read the `# timeout` column: on 2026-12-23 the hosted vault job at concurrency 4 timed out 128 of 137
  mutants (a false 100%), so it runs at concurrency 2 with a 120-minute limit. `src/ui/vault/vault.test.tsx` runs
  Argon2id at the enforced minimum and takes 12 s, so only the vault group runs it. To run a group here like a hosted
  runner, use the full Node 24 image (the slim one has no `ps`) with `--cpus 4 --memory 16g`: `npm run
  mutation:<group>` in `web/`.
- The GHCR package skadi-api must let this repository pull it, or the hosted browser tests cannot start the stack.
- A GITHUB_TOKEN release raises no `release` event. `release.yml` therefore publishes the image, creates the
  release, and writes the digests in one run on the tag push, and `images.yml` no longer publishes.
- Prettier (`npm run format`) is the formatter and `format:check` is a gate. The commit that reformatted the tree is in `.git-blame-ignore-revs`.
- The CSP has `style-src 'self'`. A `style` attribute in HTML is blocked and fails the e2e fixture. A `style` prop of React is allowed, because React sets it from code.
- The service worker keeps the cache of the previous version (`skadi-meta` entry `/current`) until `clean()` runs after activation.
- `VERSION` of the service worker hashes the content of `index.html` and `public/` too. Other names carry a hash.
- An answer of `/api/` gets its headers from `web/api-headers.conf`. Keep it equal to `api/src/skadi/middleware.py`.
- pdfjs-dist 6 has no `isEvalSupported` option, so it cannot be turned off. The CSP allows `wasm-unsafe-eval` only.
- `@stryker-mutator/core` pins `minimatch ~10.2`, which has two advisories. `web/package.json` overrides it to 11.x under Stryker only (#49). Drop the override when Stryker moves to minimatch 11.
- The machine default `node` may be 22; the web tests need Node 24. The gate runs them in containers, but a direct `npm test` or Stryker run needs Node 24 first on `PATH`.
- The local gate moves `.cache` away while it checks ignore dates, because `commondevops` has its own.
- Do not start the browser tests in the last minutes before midnight UTC. The race of today in `web/e2e/calendar.mjs` is then a race of yesterday, and `league.spec.ts` waits for it until its time limit.
- A release of `skadi-api` makes the contract of every later pull request here old, because `client-contract` wants the newest release. Run `npm run contract -- update <tag>` and change the digest in `docker-compose.e2e.yml` first.

## Suggested next work

- `SKW-019-T2`: move to a newer TypeScript when `openapi-typescript` and `typescript-eslint` accept it. Then
  remove its entry under `ignore` in `.github/dependabot.yml` and the deviation SC-DEP-003 (review 2027-06-30).
- Move to a newer LTS of Node in one step: the gates, `web/Dockerfile`, `docker-compose.e2e.yml`, the
  workflow, and `@types/node`. Dependabot skips it until then.

## Recent history

- Wave 1 started on 2026-12-19 and ends with 1.0.0.
- Wave 2 (epics SKW-009 and SKW-010): key trust, headers, scanner, and the web guardrail pack. Released as 1.1.0 on 2026-12-23 with the skadi-api 1.1.0 contract (#47).
- The hosted signed-out axe step reads only the open forms: a signed-out visit to an unknown address goes to sign-in. The local gate does not run that step.
- #49 (after 1.1.0) overrides minimatch under Stryker for two advisories; no release, dev-only.
- 1.0.1 moves to Vite 8, ESLint 10, React Router 8, jsdom 31, and knip 6.

- Wave 11 (1.8.0 on 2026-12-28): SKW-020 to SKW-022, with skadi-api 1.8.0.
- Move to MidgardApps (1.8.1 on 2026-12-28): links, image name, and the access to the CI images (SKW-023).
- Second factor (1.9.0 on 2026-12-29): SKW-024, with skadi-api 1.10.0.
- Teams by permission and the state of invitations (1.10.0 on 2026-12-29): SKW-026, with skadi-api 1.12.0.
- Wave 14 (1.11.0 on 2026-12-30): SKW-027 to SKW-032, with skadi-api 1.13.0.
- Wave 14 (1.12.0 on 2026-12-30): SKW-033 to SKW-036, with skadi-api 1.14.0.
- Wave 15, first step (1.13.0 on 2026-12-30): SKW-037 to SKW-040, with skadi-api 1.16.0.
- Wave 15, second step (1.14.0 on 2026-12-30): SKW-041 to SKW-043, with skadi-api 1.17.0.

*Last updated: 2026-12-30 — 1.14.0 lets two sections go to one race, gives a section its own key, and takes a passkey as second factor. It needs skadi-api 1.17.0, which the contract names. skadi-api 1.17.1 starts this image.*
