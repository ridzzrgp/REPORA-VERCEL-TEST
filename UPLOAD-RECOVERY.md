# Repora upload recovery and diagnostics

## What changed

- New-repository uploads and uploads into an existing repository now use the same transfer engine.
- GitHub requests have a 65-second timeout and up to four automatic retries for transient network failures, timeouts, HTTP 408/425/429, short secondary-rate-limit windows, and common 5xx responses.
- Retry delays use exponential backoff. `Retry-After` and GitHub rate-limit reset headers are considered; Repora will not silently sleep for a very long rate-limit window.
- Blob creation is sequential and throttled to at least 1.1 seconds between calls.
- Progress reports both completed files and bytes, the current file path, the Git stage, and retry attempts.
- A checkpoint retains successful Blob SHAs, so a paused/failed transfer can resume at the first incomplete file.
- An incomplete new repository is kept. Repora no longer deletes the destination automatically after a transfer error.
- Git tree creation is split into chunks. Branch publication is checked before retrying an update so an already-published commit is not needlessly pushed again.

## Resuming

Use **Lanjutkan Upload** after a retryable failure or after pressing **Jeda upload**. The checkpoint and selected `File` objects live in the current page's memory. Keep that page open until the upload finishes. A full reload, closing the tab, or restarting the browser clears the in-memory checkpoint; the upload must then be prepared again. The app does not persist file contents or tokens into a new upload-resume database.

For new-repository uploads, an error may leave the newly created repository visible on GitHub with no completed commit yet. This is intentional: it preserves the target so the same in-page upload session can resume. If the session is discarded, Repora does not delete that repository; inspect it manually before retrying with a new repository name.

## Common errors

| Error | Meaning | Recommended action |
|---|---|---|
| `NETWORK_ERROR` / `fetch failed` | Browser could not complete a connection to GitHub | Check connection, DNS, VPN/content blocker, then resume |
| `TIMEOUT` | GitHub did not return a response within 65 seconds | Check connection quality, then resume |
| HTTP 401 | Token is invalid or expired | Reconnect the GitHub account |
| HTTP 403 / `RATE_LIMIT` | Permission or API rate limit | Check token repository permissions; for a rate limit, wait until the displayed recovery time and resume |
| HTTP 404 | Repository, branch, or resource was not found | Verify repository access and selected branch |
| HTTP 409 / 422 during publish | Branch changed or GitHub rejected the update | Refresh repository contents and retry after reconciling the branch |
| HTTP 5xx | GitHub or an upstream service temporarily failed | Repora retries automatically; resume if retries are exhausted |

## Existing limits

- 25 MiB per file
- 100 MiB total extracted content per upload
- 75 MiB per ZIP archive
- 250 files per upload
- ZIP expansion ratio maximum: 200×

These are Repora client-side guardrails; GitHub's current API and repository limits still apply.

## Token safety note

This version preserves the existing account architecture: the GitHub Personal Access Token remains in browser `localStorage` and is used by the browser for direct GitHub Blob requests. Treat the browser profile as sensitive, use a fine-grained token with only the repository permissions Repora needs, and remove the token from Repora on shared devices. Moving token custody to an HttpOnly server session requires a separate authentication/backend architecture change and is intentionally not simulated by this upload patch.
