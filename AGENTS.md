# AGENTS.md

Guidance for coding agents working on this open-source library or framework. It replaces any
AGENTS.md in a parent directory. The repository's CONTRIBUTING guide, tool configuration and CI
are the source of truth: where they say something more specific than this file, follow them.

## Commands

- Use the pinned toolchain (`rust-toolchain.toml`) and the committed lockfile (`--locked`).
- The workflows in `.github/workflows` define the required checks. Run the ones your change
  affects, with the same flags. In a Rust workspace they are usually:

  ```sh
  cargo fmt --all --check
  cargo clippy --workspace --all-targets --all-features --locked -- -D warnings
  cargo test --workspace --all-features --locked
  RUSTDOCFLAGS="-D warnings" cargo doc --workspace --no-deps --locked
  ```

- Run the narrowest relevant test first, then widen to the crate and the workspace.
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

## Rust code

- Return `Result` for failures a caller can cause or handle. Panic only on bugs, and keep
  `unwrap` and `expect` off paths that input can reach.
- Library crates do not print and do not install a logger; they log through the `log` or
  `tracing` facade.
- Avoid `unsafe`. Where it is needed, each `unsafe` block has a `// SAFETY:` comment, each
  `unsafe fn` has a `# Safety` section, and every safe function stays sound for any input.

## Tests

- A behavior change comes with tests. A bug fix comes with a regression test that fails
  without the fix.
- Test observable behavior through the public API where practical, in the style of the
  neighboring tests.
- Keep tests deterministic: no network, no fixed sleeps, no reliance on test order or timing.
- Do not add trivial tests for coverage.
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
