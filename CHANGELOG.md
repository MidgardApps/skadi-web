# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.14.0] - 2026-12-30

### Added

- Two sections can go to the same race, each with its own terms, sign-ups, and trips. The page shows one section at
  a time, and its address keeps the choice.
- A key for each section, on the page of the section. With it, the admins of the section ask for enrolment data and
  open it. Refunds stay with the key of the team.
- "Quem pode abrir" before an athlete shares data.
- A passkey as second factor, alone or next to the authenticator app, to sign in and to confirm.

### Changed

- "Segundo fator" lists what is turned on, and each method goes away on its own.
- It needs skadi-api 1.17.0.

### Fixed

- A page that could not read the key of a team said "A carregar…" for ever.
- The spoken names of four buttons did not have the words on them.

## [1.13.0] - 2026-12-30

### Added

- The climb ("D+") next to each distance, in lists, sign-up, runners, enrolments, and results. A trail distance
  without one says "D+ por anunciar".
- A section filter in "Estatísticas", so trail runners see their own kilometres and climb.
- The key of the second factor can be typed or copied, with the account and the settings that an app asks for.
- "A equipa paga tudo" as the subsidy of a race. New races start with it.
- A weekly check that the read tokens of this repository end within 90 days.

### Changed

- The deadline of the team starts two days before the race closes. While nobody knows that date, it stays empty
  and says why.
- Every hour is chosen as 00 to 23, whatever the language of the browser.
- The preset in use is marked in "Critérios", and "Próprias" brings the own numbers back.
- It needs skadi-api 1.16.0.

### Removed

- The preset "Estrada e Trail", and "Prioridade" and "Ajuste de qualidade" of a race.

### Fixed

- A click on a tab of a scrolled page hid the title and the tabs under the bar of the app.
- A copy that the browser refuses is now said, also for recovery codes.
- "Decisão da equipa" is right after the prices, and no longer below the map.

## [1.12.0] - 2026-12-30

### Added

- "Administração" for app admins: accounts, invitations of every team, the language model that reads the columns
  of results, and the state of the service. Each change asks for the password and a code.
- The athlete gives the address of a page with results, and confirms the row that was found.
- Protocol 2: shares, refunds, and team keys are sealed with P-256 and ML-KEM-768 together. A vault gets its
  second key when it opens. The admins then compare their fingerprints once more, and one of them changes the key
  of the team.
- A new password that is in a public list of stolen ones is refused. Only five characters of its hash leave the
  browser, to Have I Been Pwned.

### Changed

- A list whose columns have no known titles is read with the model of Skadi, and no longer with that of the
  calendar.
- It needs skadi-api 1.14.0.

### Fixed

- A table with a cell of many lines could be split at the wrong mark.

### Security

- `minimatch` 11.0.25, which only tools use (GHSA-p9q2-3w37-w9wr).

## [1.11.0] - 2026-12-30

### Added

- "Gerir" for admins, with one page each for races, criteria, sections, people, invitations, budget, refunds,
  history, and settings. An admin of a section sees those that work for one section.
- Admins of a section can add another admin or an athlete to it, from the team or by mail.
- Criteria and scores for each section. The criteria of the team are where a new section starts.
- Athletes vote on the candidates of their sections. After a race, who took part says whether to come back,
  together with a mark from 1 to 5. Admins see the answers of a year in "Para a próxima época".
- A run shows its total time, the moving time, the descent, and the time of each kilometre.
- Icons in menus, filters, and buttons, and a chip for each active filter.

### Changed

- "Conta" is now "Perfil", with the name, the visibility for each team, the password, the second factor, and the
  devices. Old addresses lead to the new pages.
- Only admins see scores and criteria.
- The vault has four tabs, and its password is called "palavra-passe do cofre" everywhere. The page says what the
  copy on the server holds, and what deleting it means.
- The identity card asks for nine digits. The last three characters are not needed, and are dropped.
- A date is chosen as year, month, and day, whatever the language of the browser.
- The league shows one board at a time, with the own best places on top.
- It needs skadi-api 1.13.0.

### Fixed

- The time and the climb of a run were too low, because single steps of the GPS decided when somebody stood still.
  Bring the same file again to correct a run.
- Texts fill their card instead of breaking in the middle.
- "Nova equipa" no longer shows to an account that may not create one.
- The access log no longer asks to create a vault.

## [1.10.0] - 2026-12-29

### Added

- The team page says for each invitation whether the mail waits, left, or failed, and whether the invitation
  expired. "Enviar de novo" sends a new one, and the old link stops working.

### Changed

- The first page offers "Criar equipa" only to an account that may create a team, and tells everybody else to ask
  for an invitation.
- It needs skadi-api 1.12.0.

## [1.9.0] - 2026-12-29

### Added

- An account can have a second factor: "Conta" shows a QR code and a key for an authenticator app, then ten
  recovery codes to copy or to save. The same section makes new codes and turns the second factor off.
- The sign-in asks for a code of the app, or for a recovery code, when the account has a second factor.
- An admin whose server asks for a second factor reads what is missing, instead of "Página não encontrada".

### Changed

- It needs skadi-api 1.10.0.
- Deleting the account or a team, and giving a team to another admin, asks for a code too when the account has a
  second factor.
- The browser tests turn off the limit on requests of skadi-api, because all of them share one address.

### Fixed

- Many slow connections no longer block the web server for a minute. It takes 2048 connections in place of 128,
  and ends one that sends nothing for 10 to 15 seconds.

## [1.8.1] - 2026-12-28

### Changed

- The project moved to <https://github.com/MidgardApps/skadi-web>. The image is now `ghcr.io/midgardapps/skadi-web`. Versions up to 1.8.0 stay under the old name.
- The source link on every page and the image label name the new home.
- The contract and the browser tests use skadi-api 1.8.1 from its new home.

## [1.8.0] - 2026-12-28

### Added

- The name is optional at sign-up, in an invitation, and in the account. Without one, others see a neutral label.
- A member shows the e-mail to the admins of a team, or hides it again, next to the name and the photo.
- An athlete can link the own result to a page. The team sees the name of the site before opening it.
- Every page links the source code, also before the login.

### Changed

- The licence is AGPL-3.0-only. Published versions keep GPL-3.0-only.
- It needs skadi-api 1.8.0.
- Vite 8.4.5 and read-excel-file 9.3.31.

### Fixed

- Only known age groups that appear in two rows or more leave the browser when a list has no known titles, so a
  bib or a club does not.
- The server no longer tells the API that the visitor uses `http`.

## [1.7.0] - 2026-12-28

### Added

- Refunds. An athlete asks the team for the price of a sign-up on the page of the race. The account holder, the
  IBAN, and a receipt are sealed on the device, and a photo loses its place and camera first. The page
  "Reembolsos" lets an admin open an account, approve, pay, or refuse with a reason.
- Circuits. A page shows the races of a circuit in a year with the results of the athletes, and an admin can add
  circuits of the team to a race.

### Changed

- It needs skadi-api 1.7.0.

## [1.6.0] - 2026-12-28

### Added

- The league of a team, for whoever wants to be in it. A member brings the GPX, FIT, or TCX file of a run, and
  the app reads it on the device and shows what it sends: the day, the surface, the distance, the climb, and the
  times. The file, the heart rate, and the hours stay on the device.
- The run of a race also sends a simplified course, which its results page shows on a map after a click.
- Boards of trainings and of races, for all time, a year, or a month, and for the team or a section.

### Changed

- It needs skadi-api 1.6.0.

## [1.5.0] - 2026-12-28

### Added

- An uploaded list of results without known titles is read by its columns. The browser asks the server which
  column is which, with titles and masked values. No name, bib, or time leaves the device.

### Changed

- The account says that Skadi may look for the names of the athlete in public lists of results.
- It needs skadi-api 1.5.0.

## [1.4.0] - 2026-12-28

### Added

- Sections, such as road and trail. Everybody chooses where they belong, and an admin of a section decides
  its races, enrollments, costs, and results. The season and the budget show one section or all of them.
- The owner of a team passes it on or deletes it, and is the only one who ends another admin.
- A member can show a name and a photo to one team, after reading what that means, and take both back at any
  time. The browser cuts the photo to a small square and leaves its metadata behind.
- The access log follows a new signing key of the server that the old key signed (protocol 1.1, 7.8).

### Changed

- It needs skadi-api 1.4.0.

### Fixed

- The names of the buttons for a member start with the text that they show, so voice control finds them.

## [1.2.0] - 2026-12-28

### Added

- A weekly scan of the released image, with its signature, and a weekly check of the Node.js end-of-life
  date and of the deviations that are due for review.
- An invitation for another address offers to change the account.

### Changed

- markdownlint findings in the committed files fail the documentation check (DOC-LINT-003).
- The page of a confirmation link asks for the password and sends nothing before the person confirms.
  Mail programs open links, and somebody else may have typed the password of the registration. It needs
  skadi-api 1.2.0.
- Answers of `/api/` carry one set of security headers, the strict one of the API. They carried two.
- The field "Género" of the vault has the autocomplete token `sex` (SKW-013, WEB-A11Y-001).
- The local gate runs the axe and installable-app checks of the hosted browser job (SKW-011), and it
  fails when the comparison of the CI jobs fails. Before, it printed a note and continued.
- The browser tests use Postgres 18.7 and name the trusted proxy network.

### Fixed

- A change of only the page or a public file now reaches an installed app, and the app reads such files
  from the cache of its own version. Before, it could show an old page after an update.
- A sign-up no longer sends a distance that was withdrawn. When only the sharing fails, the page shows
  the enrollment and offers to share again.

### Security

- An open vault, answers, and forms no longer stay when another tab signs in with another account.
- A device without a vault refuses a backup whose revision is not the one that the server reports. A
  backup that a device opens now stays on it, so an older one is noticed later (protocol 7.6).
- Shared data opens only with the team key that this admin accepted.
- A sign-out and a deleted account end the push subscription of the browser.
- The key derivation accepts one lane only, as the protocol says, and an imported `.vault` file has to
  have every part with its type.
- A CSV export also neutralizes a formula after quotes (APP-SHEET-001).
- Dependabot reads the private submodules with its own token, and it also updates the images of the
  Compose files (SKW-012).
- Closed minimatch advisories GHSA-c859-jr93-m5j4 and GHSA-g3hv-75wg-m249 by overriding minimatch to
  11.0.22 inside the mutation-testing tool (Stryker pins an affected 10.x). Only that copy moves; the
  other minimatch copies are unchanged.

## [1.1.0] - 2026-12-23

### Security

- Key trust: the app shows a fingerprint of each user key, derives the public key of a team key from
  the key that it opens and refuses a key that does not match, and checks the address of every
  shared envelope. Members are listed in the vault with the fingerprint that the reader compared.
  A key that changes is flagged before the app gives anybody access.
- A backup from the server replaces the stored vault only when it has the revision that the server
  reports and is newer. Otherwise the app says that the server went back in time.
- A save that meets a newer vault is rebased on the backup instead of failing.
- Sign-out and account deletion lock the vault and clear every cached answer, even if the call fails.
- The page policy has no inline styles, one tile host for images, and the opener and resource
  policies `same-origin`. nginx hides its version and limits a request body to 4 MiB.
- The map loads only after the reader presses "Mostrar mapa" (deviation WEB-DATA-001).
- Spreadsheet and PDF imports have limits on size, rows, unpacked size, and pages.
- A CSV or XLSX export no longer starts a cell with a formula after a leading space or newline.
- Exports of shared data ask for confirmation and name the lines and fields.
- Dependabot waits 7 days before it proposes a release. `secrets-sast` runs in `ops.yml`.

### Added

- Lists that the API pages (the races and the ranking) are read to the end, and a repeated cursor or more than
  20 pages is an error. A read is repeated after a 503 with `Retry-After`.
- Prettier (`npm run format:check` runs in CI), property tests with fast-check for the vault
  queue, the choice of vault copy, and the CSV round trip, and a test of the app entry.
- Browser tests: a 320 px width, WCAG 2.2 AA with every impact, a keyboard flow, a headers test
  for each kind of path, and a fixture that fails on a console error, a page error, or a lost request.
- Live regions announce messages and page changes, and focus moves to the content on a new page.
- The season view, the statistics measure, and the discover filters are kept in the address.
  A sign-in that expired returns to the page that the reader was on.
- Labels for the audit action `merged` and the notice kind `race_merged`. An unknown value is shown
  as text and does not break the page.
- Epics SKW-009 and SKW-010 in the backlog.
- A scheduled mutation run, `mutation-node.yml`, with StrykerJS in the lockfile.
- Checks of the security headers of the page, the assets, and the service worker in the image smoke test.

### Fixed

- The service worker keeps the previous version cache until the new one is ready.
- A line that two athletes claim in a result list is flagged as not certain.
- The reminder for a locked vault that expires is removed: it could not be kept without the data.

### Changed

- The app needs skadi-api 1.1.0 or later. The contract files, the generated client, and the vectors of
  protocol 1.1 are the ones of that release, and the browser tests run against its image.
- The hosted checks move to nodedevops 1.10.0, commondevops v6.31.0, and containerdevops 6.26.0. The
  coverage floors and the complexity limit come from the pinned guardrails profile.
- The browser tests run on every pull request: Playwright, accessibility of the sign-in pages, and the
  installable-app checks. A second job searches the database, the logs, and the mail for the marked
  values of the tests.
- The pinned contract and the generated client are checked by `common-client-contract`. The local
  copies, `scripts/check-leaks.py` and `web/scripts/contract.mjs`, are removed.
- A tag now publishes the signed image, creates the release, and writes the image digests in the notes in
  one run, so nobody has to publish the release again by hand.
- The license check of the release and of the dependency review also denies the licenses that
  GPL-3.0-only cannot use.
- `SECURITY.md` links the private advisory form and names the disclosure time.

## [1.0.1] - 2026-12-20

### Changed

- The app is built with Vite 8 and uses React Router 8 and openapi-fetch 0.17. Nothing changes for
  the people who use it.

## [1.0.0] - 2026-12-19

Needs skadi-api 0.1.0 or later.

### Added

- Accounts, teams, invitations, and roles, on phones and computers, in light and dark.
- A vault with the data for race registrations, encrypted on the device with a passphrase or a
  passkey. It can be exported to a file or kept as an encrypted copy on the server.
- Sharing of chosen fields for one race, at sign-up or after a question of the team, with a
  fingerprint of the team key, revocation, and a signed log of every access.
- The season, the race pages with prices, map, height profile, and news, sign-up, votes, shared cars
  and lodging, and ratings.
- A ranking of the coming races with its breakdown, sliders to try other weights, and own criteria.
- Enrollments for admins: steps, costs, opening shared data on the device, and export to CSV and XLSX.
- Import of past races and of result lists from CSV, XLSX, PDF, or pasted text. Files are read on the
  device, and only the rows of the team are sent.
- Statistics, a budget, notices, push messages without content, and a private calendar address.
- An installable app that starts without a connection and never caches private answers.
