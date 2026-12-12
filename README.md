# Repora

**Repora** is a GitHub repository workspace developed by **Adinata**. It lets you upload files and folders, browse and edit repository contents, rename files and repositories, download archives, and manage public or private repositories from one interface.

## Features

- GitHub Personal Access Token connection with multiple saved accounts
- Upload individual files, complete folders, and ZIP archives into new or existing repositories (ZIP contents are extracted in the browser; matching paths are replaced)
- Resilient GitHub transfers with automatic retry/backoff, per-request timeout, rate-limit handling, and a minimum 1.1-second interval between Blob creations
- Live upload diagnostics: active file, completed/total files, transferred bytes, retry attempts, and current Git stage
- Resume a failed or manually paused upload from the last completed Blob during the same open page session
- Shared upload engine for new-repository and existing-repository transfers
- Public and private repository browsing
- Create, edit, rename, and download files; delete one or multiple files/folders at once
- Rename and delete repositories, including batch deletion
- Light and dark themes
- Activity history, PWA installation, and embedded PAT video tutorial

## Upload size and transfer design

Repora creates the repository through its small Netlify Function request, then sends file blobs directly from the browser to the GitHub REST API over HTTPS. File contents are not sent through Netlify Functions, so the Function payload ceiling does not apply to the file transfer.

Conservative client-side safeguards are applied before creating the repository: 25 MB maximum per file, 100 MB total extracted content per upload, 75 MB maximum per ZIP archive, and 250 files per upload. ZIP entry paths are checked for traversal, duplicates, path conflicts, and unusually high expansion ratios. GitHub's own file, repository, and API rate limits still apply. GitHub requests now use a 65-second timeout and up to four retries for transient network errors, timeouts, and retryable HTTP responses, with exponential backoff and `Retry-After` / rate-limit reset awareness. Blob creation is throttled to at least 1.1 seconds apart. Upload progress is weighted by transferred bytes and reports both the active file and file count.

If a transfer fails after one or more Blob uploads succeeded, Repora keeps the created repository and the completed Blob SHAs in an in-memory checkpoint. Use **Lanjutkan Upload** to continue from the first unfinished file without re-uploading completed Blobs. This checkpoint survives retries and pauses while the current page remains open; it is not persisted across a full page reload or browser restart because the browser's selected `File` objects are not stored in persistent storage. The app no longer automatically deletes a repository after an incomplete transfer, preventing loss of the destination needed for recovery.

## Development

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

Repora uses React, Vite, Express, and the GitHub REST API through Octokit. The GitHub Personal Access Token is stored in the user's browser local storage. Repository creation and other management actions are proxied through Repora's API; large upload file blobs are sent directly from the browser to GitHub using HTTPS and the connected token. Treat the browser profile as sensitive, keep the token private, and do not share devices while signed in.
