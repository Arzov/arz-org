# Specification — Multimedia in Team and Match Chats

Slug: `stg-205-multimedia-chats`
Central work: `Arzov/arz-org#205`

| Section | Owner | Status |
|---|---|---|
| §1 Intent | CEO | approved |
| §2 Delivery Plan | CEO | approved |
| §3 Evidence | CEO | approved |
| §4 Work Packages | CEO | approved |

## 1. Intent — WHAT/WHY

### Problem

Team and match chat supports text only. Players cannot share a photo, a voice note, or a document while coordinating their team or match.

### Decision Filter

Entertain: yes (media enriches football coordination) · Connect: yes (teams and match participants share context in their common chat) · Transcend: no (bounded coordination feature)

### Requirements

- R1: Team and match chat supports one attachment per message: `JPG`, `PNG`, `WebP`, a recorded `M4A` voice note, or `PDF`.
- R2: Maximum sizes are 10 MB for images, 25 MB and 5 minutes for audio, and 20 MB for PDFs. Video is excluded.
- R3: The chat composer records voice notes through a dedicated microphone control: tap to start, tap to stop, and cancel before send. Images and PDFs use the attachment menu. Images render a preview; voice notes have inline playback; PDFs open or download through the platform.
- R4: Attachments remain private in storage. Only current team members or current match participants may upload or obtain a signed download URL.
- R4a: LOC mock storage uses process-bound, expiring signed upload and download URLs for `chat-attachments/`; unsigned or altered chat attachment paths are rejected. Non-chat LOC storage behavior remains compatible with existing avatar and logo flows.
- R5: Attachment objects use the current 90-day chat-message retention policy. The storage lifecycle applies only to the `chat-attachments/` prefix and never to avatar or logo objects in the shared bucket.
- R5a: LOC mock storage deletes `chat-attachments/` objects older than 90 days and preserves other mock-storage paths.
- R6: The API rejects unsupported MIME types, files above the relevant limit, and messages with more than one attachment. The initial release does not scan content for malware.
- R7: Upload, authorization, unsupported-file, oversize, and download failures have visible, actionable app states.
- R8: Image and PDF attachments open in a branded in-app viewer using Streeling colors, typography, shapes, loading, retry, close, zoom, and PDF page-navigation states on Android and iOS. The header and bottom controls remain fixed on `Background`; image/PDF viewport content uses the full available width on `Surface`. Android attachment dialogs draw edge-to-edge behind system icon areas, with `Background` rendered behind those icons while the viewer is open.
- R9: While recording, the message input transforms into a dedicated recording bar with stop on the left, microphone-responsive vertical bars in the middle, and elapsed `mm:ss` on the right. The timer starts only after native recording begins and auto-stops at five minutes. After stop, a locally playable and cancellable voice draft appears above the restored message input until send; temporary playback files are deleted on completion, replacement, failure, or disposal.
- R10: Sent voice notes show play/pause, deterministic decorative waveform bars, and truthful elapsed/total playback progress. Waveform geometry is not represented as measured audio amplitude, and only one voice note plays per chat at a time. A sender's own played waveform progress is `Tertiary`; other messages use `Secondary`.
- R11: The enabled chat attachment clip uses `Tertiary`; disabled state uses `Placeholder`. Its image/PDF picker menu uses `Surface`.
- R12: Image and PDF viewers expose an accessible device-save action. Android saves to public Downloads on API 29+ without broad storage permission; iOS exports through Files. Save failures remain visible and signed URLs are not persisted.
- R13: The composer reply preview identifies a replied attachment: image thumbnail with image fallback and `Foto`; Body microphone plus `Mensaje de voz (mm:ss)` for audio; and Body document icon plus `Documento PDF` for PDFs.
- R14: A sent message's reply quote resolves the referenced message from the active chat list and renders the same attachment preview as the composer; when the source is unavailable, it retains the text fallback supplied by `ReplyTo`.
- R15: Team and Match composers align to the screen horizontal padding. A recorded-audio draft has bottom spacing before the input; the enabled focused input uses the back-button tertiary glow.
- R16: Team and Match composers retain the standard 24 dp screen horizontal inset, while the input's internal outlined-field padding is compacted to 4 dp; microphone artwork is offset 6 dp toward the attachment clip while its touch target remains unchanged.
- R17: When camera capture is available, the attachment menu offers `Tomar foto`; the captured JPEG follows the same pending-attachment/send flow as a selected image. Camera, image, and PDF menu icons use `Title` color; unavailable cameras do not show the camera option.
- R18: Team and Match list rows render the latest chat attachment with the shared reply labels/icons: image uses the image icon instead of a remote thumbnail, audio uses microphone plus duration, and PDF uses the document icon plus label. Text-only messages retain the sender and text preview.
- R19: Latest-message previews use Body typography with the sender name visible before `:` and the message/attachment preview continuing from the left after it. Team timestamps align with the team title; Match timestamps retain their existing placement.
- R20: Voice-note waveforms are interactive: tapping a vertical bar seeks playback to its proportional position, allowing forward and backward navigation for both sent voice notes and local voice drafts on supported platforms.
- R21: Reply audio and PDF icons use a compact 24 dp visual size. A waveform position selected before playback remains selected when Play is pressed, including before native audio preparation completes.
- R22: Tapping a sent-message reply quote in Team or Match chat scrolls to the referenced original message when it is present in the loaded chat history.
- R23: iOS LOC builds do not require, bundle, or initialize Firebase configuration and do not register for remote notifications; DEV and PRD builds require and bundle their local `GoogleService-Info.plist` configuration.
- R24: On iOS, photo, camera, and PDF actions present after the attachment menu dismisses; sent signed voice notes use bounded temporary local playback and remain replayable; PDF close, save, and page controls remain visible and usable within safe areas.
- R25: The iOS PDF header uses the same close/download semantics as the image viewer, including a Primary pressed close state and matching download symbol. Sent iOS voice notes reject non-audio HTTP error responses and enter playback only after the native player item is ready.
- R26: Sent iOS voice notes use the system download task to materialize a bounded temporary audio file before local playback. The shared control remains idle while download is pending, enters playing when the local native player receives the playback request, and exposes failure when playback makes no progress.

### Done When

- [ ] AC1: An authorized current member can send one valid image, audio file, or PDF in a team or match chat, and recipients see the attachment in history and real-time updates.
- [ ] AC2: An unauthorized user cannot upload, send, list, or download an attachment for a team or match chat.
- [ ] AC3: The API rejects unsupported MIME types, oversize files, and more than one attachment with a client-visible error.
- [ ] AC4: Images preview, audio plays inline, and PDFs open or download through the supported platform behavior.
- [ ] AC5: Attachment objects are private, use signed access, and expire with the 90-day chat retention policy.
- [ ] AC6: API and app behavior tests cover accepted attachments, authorization, policy failures, mapping, reconciliation, and presentation states.
- [ ] AC7: Image/PDF viewers, recording states, generated waveform geometry, and voice-note playback progress follow the shared Streeling UI contract and expose accessible 48 dp controls.

### Not Included

- Video upload, playback, encoding, thumbnails, or transcoding.
- Malware scanning, content moderation automation, reporting workflow, or a multi-attachment message.
- Public attachment URLs, attachment sharing outside chat membership, deployment, release, or publication.
- Persisted audio-amplitude samples or server-backed true waveform metadata.

## 2. Delivery Plan — HOW

### Approach

API: add an attachment value object and `FILE` message type; provide authorized signed-upload and signed-download endpoints through the existing `BaseStorage` port. Persist attachment metadata with each team or match message and expose it in REST history and WebSocket frames. Enforce membership or participation at upload, send, history, and download boundaries. Store only private object keys and metadata; clients never receive a permanent object URL. Object keys are `chat-attachments/{team|match}/{chatId}/{attachmentId}/{sanitizedFileName}` and do not contain user identifiers.

Retention: existing Mongo TTL indexes delete `team_messages` and `match_messages` 90 days after `createdAt`. Add a GCS lifecycle rule scoped to `chat-attachments/` that deletes objects at age 90 days. Direct uploads are signed for 15 minutes, so an accepted message and its object have effectively the same retention window; abandoned uploads expire under the same prefix rule.

App: extend shared chat models and REST/WebSocket mapping for attachment metadata. Add a common attachment composer and bubble renderer used by team and match chat: a clip opens image/PDF selection; a microphone records one voice note through platform recorder adapters; image preview, inline audio control, and native in-app PDF viewing are rendered in bubbles. The composer transforms into a recording bar after native recording starts. Voice messages use deterministic decorative waveform geometry and native playback position for truthful progress; playback is coordinated per chat. Preserve existing optimistic `clientMessageId` reconciliation and show upload, recording, viewing, failure, cancellation, and retry states.

### Artifacts and External Actions

| Artifact/action | Location/provider | Branch or authorization |
|---|---|---|
| API attachment contract, policy, storage, authorization, persistence, tests | `Arzov/stg-api` | `feat/stg-205-multimedia-chats` → `dev` |
| App attachment composer, mapping, rendering, tests | `Arzov/stg-app` | `feat/stg-205-multimedia-chats` → `dev` |
| GCS lifecycle rule for `chat-attachments/` | `Arzov/stg-infra` | `feat/stg-205-chat-attachment-retention` → `dev` |
| Approved specification and coordinator fan-in | `Arzov/arz-org` | `stg/205-multimedia-chats` → `main` |

### Dependencies and Risks

| Dependency/risk | Mitigation or evidence |
|---|---|
| Existing chat send and history paths lack membership checks | Add API authorization tests before production implementation |
| Object lifecycle is independent from Mongo TTL | Use the existing storage lifecycle mechanism or add a documented equivalent before production completion |
| Team and match screens duplicate composer code | Extract a shared attachment boundary before adding media behavior |
| No persisted amplitude samples exist in API metadata | Use live native metering only while recording; sent-note waveform geometry remains deterministic and is not described as measured voice levels |
| Native PDF and playback behavior differs by platform | Keep shared state/presentation contracts and validate Android/iOS adapters separately |
| No malware scanning in initial release | Strict MIME, size, and count policy; record residual risk for human acceptance |

## 3. Evidence — PROOF

| ID | Covers | Evidence method | Source/path | Validation |
|---|---|---|---|---|
| E1 | AC1-AC3, AC5 | API behavior tests with fake storage and repositories | `Arzov/stg-api/src/test/**` | V2 |
| E2 | AC2 | API route authorization tests | `Arzov/stg-api/src/test/**` | V2 |
| E3 | AC1, AC3-AC4, AC6 | App common behavior tests with fake API/platform seams | `Arzov/stg-app/composeApp/src/commonTest/**` | V2 |
| E4 | AC1-AC6 | Human-run repository suites | `stg-api` and `stg-app` README commands | V3 |

### Technology Tests

Executable applicability: yes

| Test ID | Type | Test path | Expected Red | Mock/fake boundaries |
|---|---|---|---|---|
| TT1 | acceptance | `stg-api/src/test/kotlin/com/arzov/streeling/core/shared/ChatAttachmentPolicyTest.kt` | Attachment policy and file type do not exist | No external boundary |
| TT2 | authorization | `stg-api/src/test/kotlin/com/arzov/streeling/core/shared/ChatAttachmentAccessPolicyTest.kt` | Access policy and membership enforcement do not exist | No external boundary |
| TT3 | acceptance | `stg-app/composeApp/src/commonTest/kotlin/com/arzov/streeling/core/shared/ChatAttachmentMappingTest.kt` | Attachment mapping and presentation state do not exist | No external boundary |
| TT4 | regression | `stg-api/src/test/kotlin/com/arzov/streeling/infra/shared/mongo/ChatAttachmentDocumentTest.kt` | Attachment persistence mapping does not exist | No external boundary |
| TT5 | regression | `stg-api/src/test/kotlin/com/arzov/streeling/infra/shared/storage/MockStorageTest.kt` | LOC attachment cleanup does not exist | Temporary local directory and fixed clock |
| TT6 | acceptance | `stg-app/composeApp/src/commonTest/kotlin/com/arzov/streeling/core/shared/ChatAttachmentDraftsTest.kt` | Voice-note and selected-file draft validation does not exist | No external boundary |
| TT7 | regression | `stg-api/src/test/kotlin/com/arzov/streeling/core/shared/vo/ChatAttachmentMessageContentTest.kt` | Attachment-only message content is rejected by the text value object | No external boundary |
| TT8 | acceptance | `stg-app/composeApp/src/commonTest/kotlin/com/arzov/streeling/ui/shared/media/AttachmentViewerStateTest.kt` | Viewer loading, retry, zoom, paging, and dismissal states are not modeled | No external boundary |
| TT9 | acceptance | `stg-app/composeApp/src/commonTest/kotlin/com/arzov/streeling/ui/shared/components/VoiceRecordingStateTest.kt` | Recording permission, elapsed time, stop, cancel, and finalizing states are not modeled | No external boundary |
| TT10 | acceptance | `stg-app/composeApp/src/commonTest/kotlin/com/arzov/streeling/ui/shared/components/VoiceNoteUiContractTest.kt` | Waveform geometry, duration formatting, and progress bars are not defined | No external boundary |
| TT11 | acceptance | `stg-app/composeApp/src/commonTest/kotlin/com/arzov/streeling/ui/shared/components/VoiceNotePlaybackStateTest.kt` | Playback position, completion, failure, and single-active-note behavior are not modeled | Fake player boundary |

## 4. Work Packages — STEPS

| ID | Executor | Depends on | Deliverable or exact paths | Envelope |
|---|---|---|---|---|
| W1 | CEO | none | Write `TT1`-`TT3` in the API and app worktrees | Test paths frozen before production |
| W2 | org-worker | W1 | API attachment policy, storage authorization, persistence, DTO/WS mapping | No external storage mutation; tests frozen |
| W3 | org-worker | W1, W2 contract | App composer, picker, upload state, mapping, bubble rendering | No deployment; tests frozen |
| W4 | org-worker | W2 API contract | `stg-infra`: GCS lifecycle rule scoped to `chat-attachments/` | No infrastructure apply; PR `Arzov/stg-infra#19` |
| W5 | CEO | W2, W3, W4 | Serialized central fan-in, evidence, review recommendation | Central route only |

## Current Fan-in — 2026-09-22

- App package: V1 static review found the image-refresh retry, recording cancellation, 48 dp media controls, and iOS PDF safe-area layout repaired. PR `Arzov/stg-app#43`, HEAD `fc695b56cfb587deb1dac54bd6cf30b46ee1e4b6`. Android/iOS builds, tests, and device checks remain unverified.
- API package: V1 static review found LOC chat URL signing, path containment, uploaded MIME metadata, cleanup, identifier validation, and the one-attachment contract repaired. PR `Arzov/stg-api#47`, HEAD `4426c3cc24ff9e0dd8d0f1acee0d18dae5f12457`. Kotlin tests and runtime route checks remain unverified.
- Infrastructure package: V1 static review found the Google provider floor raised to `>= 4.31.0` while preserving the 90-day `chat-attachments/` lifecycle rule. PR `Arzov/stg-infra#19`, HEAD `88cb3b2e40502dfc7370c089821338e389bcfc3e`. Terraform validation and provider plan remain unverified.
- Central coordination: PR `Arzov/arz-org#227`; prior fan-in receipt HEAD `57ca44e28f1214c8345275c5859e8e5aa7b2fe22` is followed by this specification receipt commit.
- Human evidence gate: `V2 unverified` and `V3 unverified`; no merge, deploy, apply, release, or publication has been performed.
