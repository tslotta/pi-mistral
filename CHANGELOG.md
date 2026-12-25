# Changelog

## Unreleased

- Models: the list now comes from the account's live `vibe-code` catalog instead of five
  hardcoded IDs, so new models appear and retired ones disappear without an update.
- Models: the catalog is now actually fetched after a browser sign-in; the OAuth credential
  was ignored before, which left Pi's static catalog in use.
- Models: models the account's plan does not include (`requires`) are hidden, as are models
  without tool calling.
- Models: only the reasoning levels the catalog lists are offered, and the catalog temperature
  survives a restore from Pi's model cache.
- Development: tests for the catalog, run in CI.

## 0.1.3 - 2026-12-10

- Images: a request carries at most 8 images, the number Mistral documents and the
  number Vibe accepts per message. The newest images are kept and the older ones
  become `[Image]`, so a session that accumulates screenshots or `read` images no
  longer fails every turn with `Total number of images exceeds the maximum
allowed` — and compaction, which sends the same history, no longer fails with
  it either.
- Attribution: the request `metadata` now matches Vibe's `build_request_metadata`
  field for field and in the same order — `agent_entrypoint`, `agent_version`,
  `client_name`, `client_version`, `os`, `arch`, `os_version`, `version`,
  `terminal_emulator`, `session_id`, `user_plan`, `call_type`, `call_source`,
  `host_kind`. `arch` follows `platform.machine().lower()`, so Windows reports
  `amd64` and Linux `x86_64`. The fabricated `message_id` is gone: Vibe sends the
  client's own message id and omits the field when it has none.
- Models: the catalog's `parameters.temperature` is applied when it is set, and
  `parameters.reasoning` becomes the model's thinking levels, so `--thinking`
  sends `reasoning_effort` the way Vibe does.
- Version: the CLI version reported to Mistral is pinned to 3.2.2 when PyPI is
  unreachable.

## 0.1.2 - 2026-12-08

- Models: read the account's `vibe-code` catalog from the server, so context windows,
  compaction points, reasoning levels and vision match Vibe instead of Pi's static catalog.
- Requests: always send `temperature` and `parallel_tool_calls`, as the reference client does.

## 0.1.1 - 2026-12-08

- Sign-in: browser PKCE flow that matches the Vibe client, reported as a subscription.
- Sign-in: stop at the server's `expires_at`, poll every 3s, give up after 3 failures.
- Sign-in: `expired`/`denied`/`error` are final, never retried as transport errors.
- Version: latest Vibe CLI version from PyPI, pinned to 3.2.1 when the lookup fails.
- Requests: Vibe identity through `ClientIdentity`, plus the client's request metadata.
- Models: compact where Vibe compacts (400k), not at the model's full window.
- Development: `NOTICE`, `typecheck` script and a CI workflow.

## 0.1.0 - 2026-11-30

- Initial public release.

