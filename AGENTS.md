# AGENTS.md

Guidance for coding agents working on this open-source library or framework. It replaces any
AGENTS.md in a parent directory. The repository's CONTRIBUTING guide, tool configuration and CI
are the source of truth: where they say something more specific than this file, follow them.

## Commands

- Use Node.js 22 or later (`engines` in `package.json`) and the committed lockfile: install
  with `npm ci`.
- The workflows in `.github/workflows` define the required checks. Run the ones your change
  affects, with the same commands. CI runs:

  ```sh
  npm run typecheck
  npm run lint
  npm run build
  npm run test:consumer
  npm test
  npm run test:cluster
  ```

  `npm test` and `npm run test:cluster` start Redis or Valkey in Docker through testcontainers;
  `REDIS_IMAGE` selects the server image and `REDIS_CLIENT` the client library (`node-redis` or
  `ioredis`). `npm run format` applies the Biome formatting that `npm run lint` checks.
- Run the narrowest relevant test first (`npx vitest run test/<name>.test.ts`), then the whole
  suite.
- Treat every failure and warning as yours until you have reproduced it on the base branch.

## Changes

- Make one logical change. Leave unrelated renames, reformatting, refactors and fixes out, and
  report what you noticed instead.
- Read the surrounding code first and follow its patterns. Reuse an existing helper or test
  utility before writing a new one.
- Add nothing speculative: no abstraction, option, fallback or compatibility path without a
  demonstrated need.
- Formatting and style are whatever the project's formatter and linter enforce.
- Edit the generator, not generated files, then regenerate.
- When you finish, report what changed, what you verified and what you could not verify, and
  list every public item you added, changed or removed.

## Public API and versioning

- Versions follow [Semantic Versioning](https://semver.org/). For Rust, Cargo's
  [SemVer compatibility](https://doc.rust-lang.org/cargo/reference/semver.html) reference
  defines what is a breaking change.
- Keep new items private or `pub(crate)` unless users need them. Every public item, re-export
  and feature flag is a long-term commitment.
- Behavior is part of the API. A changed default, error condition, or serialized or printed
  output can break users even when no signature changes.
- Deprecate before removing: mark the item `#[deprecated]` with a note that names the
  replacement, and remove it only in a later breaking release.
- Feature flags are additive: enabling one never removes or changes existing functionality.
- The minimum supported Rust version (`rust-version`) is part of the contract. Do not use
  newer language or library features.
- Design public items by the
  [Rust API Guidelines](https://rust-lang.github.io/api-guidelines/checklist.html).

## TypeScript code

- `tsconfig.json` is strict. Exported functions and class members carry explicit types: Oxc
  generates the declarations and needs code compatible with `isolatedDeclarations`.
- Error messages live in `src/fenced-cache.errors.ts` (`FENCED_CACHE_ERRORS`). Do not build
  message strings elsewhere.
- The library does not print or log. It reports suppressed failures and cache outcomes through
  the `onError` and `onEvent` callbacks.
- The package has no runtime dependencies; `redis` is an optional peer dependency.

## Tests

- A behavior change comes with tests. A bug fix comes with a regression test that fails
  without the fix.
- Test observable behavior through the public API where practical, in the style of the
  neighboring tests.
- Keep tests deterministic: no network, no fixed sleeps, no reliance on test order or timing.
- Do not add trivial tests for coverage.
- Test each behavior once, at the level closest to it. Do not assert it again in another test
  file, layer, language binding or the package consumer check.
- Test what this project does, not the platform, a dependency or the CI configuration.
- Assert error kinds or codes, not message text, unless the text is the contract.
- A performance claim needs benchmark results from before and after the change.

## Documentation and changelog

- Public items have doc comments that state the contract, with `# Errors`, `# Panics` and
  `# Safety` sections where they apply. Doc examples compile and run as tests.
- Update the README, guides and examples that describe behavior you changed.
- Comments explain why, not what. Describe the code as it is: no change history, and nothing
  that refers to this conversation or to a review.
- A user-visible change gets an entry under `Unreleased` in `CHANGELOG.md`, in
  [Keep a Changelog](https://keepachangelog.com/) form (Added, Changed, Deprecated, Removed,
  Fixed, Security) and written for users. Internal changes get none.

## CI and process

- Do as much verification as well-maintained open-source projects in the same field do, and no
  more. CI is one workflow that builds, tests and lints each push and pull request. The release
  workflow checks that the tag matches the version, then builds and publishes.
- Do not add scheduled or maintenance workflows, gates on other workflows' results, post-publish
  checks, or matrix entries for platforms and versions that do not behave differently.
- Do not add consistency checkers, evidence records, measurement logs, progress tables, or
  checklist items for what CI already enforces. Git history and the CHANGELOG are the record.

## Dependencies and security

- A new dependency needs a clear benefit, a license compatible with the project's, and
  support for the MSRV. Change only the lockfile entries the task needs.
- Copy code from another project only when its license allows it, and keep its notice.
- Report a suspected vulnerability privately, as `SECURITY.md` describes, not in a public
  issue, pull request or commit message.
- In GitHub Actions, pin actions to a full commit SHA, declare minimal `permissions`, and keep
  untrusted input (titles, branch names) out of `run:` scripts. Do not check out pull-request
  code under `pull_request_target`.

## Git and pull requests

- Follow the commit message convention of the repository's history and CONTRIBUTING guide.
- Use the pull request template, link the issue it fixes, keep the description short and
  factual, and flag breaking changes.
- Leave changes in the working tree that are not yours as they are.
- Follow the project's policy on AI-assisted contributions. Where it has none, the user reviews
  every change and all text before it is posted, and the pull request discloses the AI
  assistance.

## Boundaries

Ask first:

- Breaking a released public API, or raising the MSRV.
- Adding a dependency.
- Changing CI workflows, release configuration or license files.
- A refactor larger than the task needs.

Never:

- Commit, push, tag, publish or change a version number unless asked.
- Open or comment on an issue or pull request without the user's review, or add
  `Signed-off-by` for them.
- Delete, skip or weaken a test, or suppress a lint, to make a check pass.
- Commit secrets, credentials or signing keys.
