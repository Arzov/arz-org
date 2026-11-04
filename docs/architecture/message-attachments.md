# Message Attachments

## Ownership and Storage

| Data | Location |
|---|---|
| Bytes | Docker API service, `/data/chat-attachments/<uuid>`, persistent API data volume |
| Metadata and links | PostgreSQL `chat_attachment` and `chat_message_attachment`, additive migration `0006_chat_attachments` |
| Message retry identity | Nullable `chat_message.client_message_id` and request fingerprint; excluded from public message DTO |
| Runtime copies | Private run `attachments/input/<attachmentId>/<name>`, recreated each run |

- Attachments are not artifacts, have no project/global visibility, and never appear in Artifacts.
- Staging is private to the authenticated user and organization. Sending atomically links files to the user message and assigns them to that chat. Same-chat resends can reference the original bytes; cross-chat references are rejected.
- Chat deletion removes its attachment metadata/links transactionally and unlinks bytes after commit. Existing artifacts survive unchanged.
- Backups must include PostgreSQL and `/data` together. Recreating containers preserves the existing persistent volume.

## Composer and Message UX

- Both new-chat and existing-chat composers accept picker files and clipboard file items/screenshots. Ordinary pasted text remains text.
- Draft files show a raster thumbnail or file icon, name, size and removal control. Attachment-only sends are allowed with a connected runtime/model.
- Draft files remain local until Send. A failed upload keeps its draft and supports retry; successful partial uploads retain server IDs. A failed first message keeps the created chat ID, text, files and submission key for retry.
- A send freezes its draft. Hook-held IDs prevent unmount/discard from deleting uploads while a message request may be binding them. Late UI responses cannot switch a disposed chat.
- Persisted message cards show authenticated image thumbnails or document/text cards with download. No raw HTML, SVG document execution or iframe rendering.

## Limits and Cleanup

- 10 MiB/file, eight files and 25 MiB/message; 200 files and 200 MiB/user/organization.
- Unbound uploads expire after 24 hours. Startup and subsequent uploads expire metadata and unlink stale bytes; startup reconciliation also removes orphan UUID files. Bound files never expire automatically.
- Draft DELETE refuses bound files. All upload/read/preview/download/discard/bind operations enforce owner and active organization, plus chat ownership when bound.
- Byte storage uses generated UUID keys, exclusive temporary writes, regular/no-follow reads and SHA-256 verification. Paths never come from the browser.
- Provider image/file limits may be lower than storage limits. Staging success is not proof of model interpretation.

## Agent Inputs

- Rehydrate all bound chat inputs for stable tool paths; current attachments plus unseen-history attachment IDs determine the bounded direct transport inputs. Manifest entries retain message association.
- UTF-8 text excerpts enter user context as untrusted data, capped at 24,000 characters/file and 48,000 combined; omitted content remains available in the staged files. Native transport omission due to count/byte budgets is stated explicitly.
- Claude Code: JSONL user message containing text and base64 PNG/JPEG/GIF/WebP image blocks when present; text-only behavior stays unchanged.
- Codex: repeated `--image` paths on fresh turns and after `resume` for resumed turns.
- OpenCode: `--file` before the prompt delimiter for supported raster images/PDF. Other documents remain staged files for suitable readers; arbitrary binary documents are not mislabelled as images.
- Model support remains provider-dependent. No automatic model switch, OCR, office conversion, or claimed PDF/DOCX interpretation. The UI and system instructions disclose this boundary.
- Native CLI flags were verified with installed `--help` under isolated homes; live provider/model inference was not performed by this implementation.

## Retry and History

- An optional UUID client message key is checked before active-run rejection. Identical accepted retries return the original run without another message or execution; changed text/IDs/model/agent/effort/project intent with the same key returns conflict.
- Omitted project means preserve; explicit null means clear, and those fingerprints remain distinct.
- Runtime switching and local-event continuation carry unseen attachment references. User messages expose optional nonempty attachment metadata arrays, never file bytes or server paths.
- Legacy SQLite transfer retains its strict source-schema checks while initializing the two PostgreSQL-only nullable retry fields to null; new attachment records are not exported into legacy fixtures.
