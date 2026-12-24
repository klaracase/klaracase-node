# Changelog

All notable changes to this project are documented in this file. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- Synced SDK with API contract 0.126.0.
- Added HTTP 403 feature-module refusal codes (`feature_disabled_by_organization`, `plan_required`,
  `reseller_tenant_forbidden`, all non-retryable, mapped to `PermissionError`) to
  `KlaracaseErrorCode` and exposed optional `PermissionError.feature_module`.
- `client.decisions.search` (`GET /decisions/search`): added optional `spruchkoerper`, `area`, and
  `sort` (`"relevance" | "most_cited"`, exported as `SEARCH_SORTS` / `SearchSort`) filters; added
  optional `sort` on `DecisionSearchResponse` and optional `procedural_outcomes` /
  `procedural_outcome_note` (`ProceduralOutcome`, `ProceduralOutcomeDecidedBy`) on search results.
- `client.decisions.get` (`GET /decisions/{id}`): added optional `passages_for` (1–5 claim strings,
  serialized as `passages_for[]=...`), documented official reporter citations (`BVerfGE`,
  corroborated `BGHZ`/`BGHSt`/`BSGE`/`BAGE`/`BFHE`/`BVerwGE`/`BVerfGK`) on `id`, and added optional
  `passages_for` (`DecisionPassageClaimMatch`, `DecisionPassageMatch`), `passages_for_note`,
  `procedural_outcomes`, and `procedural_outcome_note` to `DecisionResponse`.
- `client.corpus.coverage` (`GET /corpus/coverage`): added optional folded facet parameters
  `facet_field`, `facet_type`, `facet_norm` (required when `facet_field === "cited_norms"`), and
  `facet_prefix` (preserving trailing spaces), with overloaded return types returning
  `CorpusFacetsResponse` when `facet_field` is set.
- `client.citationChecks.create` and `createFromFile` (`POST /citation-checks`): added optional
  `issue_seal` and `project_id` body fields, optional `verification_seal` (`VerificationSeal`) on
  `CitationCheckRun`, and optional `procedural_outcomes` / `procedural_outcome_note` on
  `MatchedDecision`.
- `client.researchRooms.create` (`POST /research-rooms`): added optional `project_id` body field.
- `@klaracase/sdk/tools` and `@klaracase/ai-sdk`: added `corpusCoverage` (alias `corpus_coverage`)
  tool and `corpusCoverageInput` schema, and wired all new 0.126.0 parameters across the existing
  tools (`searchDecisions`, `getDecision`, `createResearchRoom`, `checkCitations`).

- Synced SDK with API contract 0.125.0 (covering 0.123.0, 0.124.0, and 0.125.0).
- New `referenceValues` resource (`client.referenceValues.searchTatbestandskatalog(params)` and
  `client.referenceValues.getTatbestandskatalog(tbnr, options?)`) for the KBA Bundeseinheitlicher
  Tatbestandskatalog (BT-KAT-OWI), free of credits, with full TypeScript types, Zod schemas, JSON
  Schema files, and key manifests.
- `@klaracase/sdk/tools` and `@klaracase/ai-sdk`: added `lookupTatbestand` (alias
  `lookup_tatbestand`) tool and `lookupTatbestandInput` schema.
- Interstate treaty (Staatsvertrag) support on `client.norms.get`: added optional `treaty`
  disclosure block (`NormTreaty` and nested types) to `NormResponse`, added `edition_not_in_force`
  (HTTP 422, non-retryable) to `KlaracaseErrorCode`, and exposed `NotFoundError.detail_code`
  (`NormNotFoundDetailCode`, including `edition_unknown`, `treaty_copy_unavailable`, and
  `treaty_version_not_held`).
- Widened `CITED_STATUTES` with `FeV`, `StVZO`, `FZV`, `PflVG`, `BKatV`, and `KfzPflVV`, and raised
  `MAX_CITED_STATUTES` from 5 to 8.
- Documented `branch: "patent"` to cover both the Bundespatentgericht and the EPO Boards of Appeal.
- Marked `CoverageRange.sources` and `CoverageRange.note` as `@deprecated` (always empty since API
  0.125.0) while keeping their wire types (`string[]` and `string`).

- Synced SDK with API contract 0.122.0.
- New `guidance` resource (`client.guidance.get(reference, options?)`) to read German administrative guidance texts (BMF letters and guideline sections such as EStR, UStAE) with optional `section` and `max_chars` query parameters.
- New `researchRooms` resource (`client.researchRooms.create(params)`) to preview and create research rooms via `POST /research-rooms`.
- `client.search` (`GET /search`): added `types` filter (`laws`, `decisions`, `guidance`) serialized as `types[]=...`, and added typed `sections.guidance` to `CrossTypeSearchResponse`.
- `client.norms.get` (`GET /norms/{reference}`): added optional `as_of` query parameter to read norm text as held on that day.
- `client.corpus.facets` (`GET /corpus/facets/{field}`): added `issuer`, `guidance_kind`, and `subject_area` to `FACET_FIELDS`.
- `@klaracase/sdk/tools` and `@klaracase/ai-sdk`: added `getGuidance` and `createResearchRoom` tools, updated tool client and argument interfaces.
- New and updated JSON Schema files in `packages/sdk/schemas/`.

- `@klaracase/sdk` 0.1.0: REST client for the Klaracase API v1 with all twelve operations.
- `@klaracase/ai-sdk` 0.1.0: Vercel AI SDK tools over the core client.
- Runtime detector that never throws: Deno, Bun, Vercel Edge, Cloudflare Workers, Node, browser,
  else `unknown`. The client now builds on hosts without `process`.
- Option `dangerouslyAllowBrowser`. Without it, the constructor throws `ConfigurationError` (code
  `client_validation`) when `window` and `document` exist.
- CI lanes for Bun and for the Vercel Edge runtime (vitest `edge-runtime` environment).
- `ConfigurationError.code`.
- Complete typed response model for all twelve operations, derived from the example bodies. No
  response type has an index signature any more. `getExtra(body, key)` reads an undeclared key.
- `ResponseMeta.headers` (the response `Headers`).
- `CITATION_VERDICTS` and `isKnownVerdict()`.
- Request enums are strict unions (`mode`, `branch`, `document_type`, `cited_statutes`,
  `direction`, `depth`, facet `type`). Response enums stay open.
- Every input type accepts `undefined` for optional keys (`exactOptionalPropertyTypes` safe).
  A second tsconfig compiles the sources, the tests and the README examples with that flag.
- Type tests that assign every example and conformance body to its response type, and a key
  manifest test that fails when a body carries a key the type does not declare.

- `KlaracaseError.is(error)` and `ConfigurationError.is(error)`, based on `Symbol.for` brands, for
  apps that load both the ESM and the CJS build.
- `ServerError` (5xx except 503, extends `ApiError`).
- `headers` on every error that came with an answer.
- Typed problem extras on every error: `candidates`, `successor`, `unit`, `cap`, `resets_at`, plus
  `retryable` and `retryAfterSeconds`.

- Options `defaultHeaders` (client), `headers` (per request), `logLevel` and `logger`, with the
  `KLARACASE_LOG` environment fallback. Retries log at `debug`, deprecations at `warn`. The token,
  the headers and the query string are never logged.
- `client.withOptions(partial)` returns a new client that shares nothing mutable.

- `decisions.searchAll` and `decisions.citationsAll`: async iterators over pages. `maxPages` is
  required, and capped at 10 and 20.
- Helpers `groupByVerdict(run)`, `assertComplete(run)` and `excerpt(text, finding)`, and the new
  `CitationCheckIncompleteError` (code `citation_check_incomplete`, fields `run_status` and `run`).
- `citationCheckDocuments.upload(file, options?)` takes a `Blob`, `File`, `Uint8Array` or
  `ArrayBuffer` and reads name and media type from a `File`. The old object form still works.
- `citationChecks.createFromFile(file, { wait, reference_date })`: upload, wait and check.

- `@klaracase/sdk/schemas`: zod/mini schemas (loose objects) for every request input and response
  body. `zod` ^4.1 is an optional peer dependency. Type tests keep the inferred types equal to the
  SDK types, and a parse test runs over every example and conformance body.
- JSON Schema files for every schema in `packages/sdk/schemas/`, generated by the build and
  committed. A test fails when they drift from the source.
- `@klaracase/sdk/tools`: `tools` (name, description, JSON Schema) and `callTool(client, name, args,
{ maxChars, budget })`. No runtime dependency.
- Request enum lists as values: `BRANCHES`, `SEARCH_MODES`, `DOCUMENT_TYPES`, `CITED_STATUTES`,
  `CITATION_DIRECTIONS`, `DECISION_SECTIONS`, `FACET_FIELDS`, `MAX_CITED_STATUTES`.
- Whole-input types such as `SearchDecisionsInput` and `GetDecisionInput`.

- API release 0.96.0, additive: `Credits.api_budget` (`cents`, `rate_cents_per_credit`,
  `credits_at_rate`, all integers), absent when the organization has no budget and may not load
  one, never `null`. The type `ApiBudget` and its zod and JSON Schema twins. Unknown keys are kept.
- `InsufficientCreditsError.reason` (open: `api_budget_empty`, `api_budget_not_available`, and the
  reserved `plan_credits_exhausted`) and `InsufficientCreditsError.topUpUrl`. The README says the
  URL is for a human admin and an agent must never open it.
- `InsufficientCreditsError.apiBudget`, the optional `api_budget` member of the 402 problem as an
  `ApiBudget`, `undefined` when the problem has none.
- `TokenLimitReachedError` for the 402 code `token_limit_reached`, with `unit`, `cap`, `spent`,
  `resets_at`, `resetsAt` (a `Date`) and `settingsUrl`. It extends `InsufficientCreditsError`, so
  existing handlers still catch it. `cost` and `balance` are `null` on it.
- `callTool` and the retry policy treat `token_limit_reached` like `insufficient_credits`: never
  retried, returned once for the agent to report to its user.
- README section "Credits, API budget and limits". The conformance pack has 106 cases (four new),
  and the drift guards cover the new body.

- `api.md`, the API reference, generated with typedoc from the JSDoc. Every exported class,
  function, interface, type alias and variable must have JSDoc, and `pnpm docs:api` fails when one
  has none. `pnpm docs:check` fails when `api.md` is out of date.
- `pnpm check-package` runs `publint --strict` and `attw` (Are the Types Wrong?) on both packages.
  CI and the release workflow run it.
- `publishConfig` with `access: public` and `provenance: true` on both packages.
- `examples/` with three programs that run offline against a mock of the API: `quickstart.mjs`,
  `citation-check.mjs` and `agent-tools.mjs`. CI runs them after the build.
- README sections for requirements and runtimes, the browser and proxy pattern, pagination, errors,
  logging, schemas and validation, tools for agents, advanced use and semantic versioning (the 0.x
  policy).

### Docs

- Docs: credit period wording. Credits renew per credit period: the UTC calendar month for free organizations, the paid billing period for subscribers. Unused credits do not roll over. The docs said "calendar month" for every organization.

### Changed

- Documentation correction: paging the same query within a credit period costs no extra credits, so
  `maxPages` is a runaway guard, not a price cap. A changed query, filter or mode is a new charge.
  Check `credits` on each response. This applies to `searchAll` and `citationsAll`.

- `@klaracase/ai-sdk` is a thin wrapper over `@klaracase/sdk/tools`. Its input schemas are now
  `zod/mini` schemas from `@klaracase/sdk/schemas`, its peer dependency on zod is `^4.1.8`, and a
  failure from the API comes back as `{ error: { code, detail, retry_after_seconds } }` instead of
  being thrown. The AI SDK `abortSignal` reaches the client. `cited_statutes` takes at most 5 items.
  `getDecision` asks for at most 4000 characters unless `maxChars` says otherwise.
- The token is held in an ES private field, so it does not show up when a client is inspected.
- `sleep` and `now` are marked `@internal` and are not in the published type files.

- Every error class sets `name` with an explicit string, so a minifier cannot rename it.

- `corpus.coverage` `branches[].count` and `courts[].count` are `Count` objects, not numbers.
- `corpus.facets` has the optional key `norm`. `decisions.get` has the optional `returned_range`.
- `SearchMode`, `Branch`, `DocumentType` and `CitedStatute` are strict unions. Use `Open<...>` for a
  response value.

### Not done yet

- TODO: a Deno lane. No Deno binary was available when the lanes were added.
- TODO: a Cloudflare Workers (workerd) lane through `@cloudflare/vitest-pool-workers`.
