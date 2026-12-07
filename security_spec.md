# FRAME Security Specification

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every photographer (`request.auth.uid`) can only read, create, update, and delete their own `profiles`, `events`, `galleries`, `photos`, `capture_sessions`, `upload_queue`, and `gallery_analytics` records.
2. **Email Verification Gate**: All authenticated writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Public Gallery Exposure Boundary**: Unauthenticated guests can only read `galleries` where `isPublic == true && isPublished == true && isArchived == false`, and `photos` where `isGalleryPublic == true && uploadStatus == 'completed'`.
4. **Password Secret Isolation**: Password hashes for password-protected galleries are never stored in Firestore `galleries` documents; they are stored and verified server-side via scrypt + HMAC tokens.
5. **Immutable Audit Fields**: `id`, `photographerId`, and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must equal `request.time`.
6. **Parent Integrity**: Creating a `Gallery` verifies the referenced `Event` exists and belongs to the same `photographerId`. Creating a `Photo` or `UploadQueueItem` verifies the referenced `Gallery` exists and belongs to the same `photographerId`.

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read on `/profiles/{uid}` (PII leak).
2. Authenticated user A reading user B's `/profiles/{userB}` document.
3. Authenticated user A creating an `Event` with `photographerId: userB` (Identity spoofing).
4. Authenticated user updating `Event` with extra shadow field `{ isAdmin: true }` (Shadow update).
5. Authenticated user creating a `Gallery` referencing another user's `eventId` (Orphan/cross-tenant attach).
6. Unauthenticated list query on `/events` without public flag (Unauthorized scraping).
7. Unauthenticated read of a draft/unpublished gallery (`isPublished: false`).
8. Authenticated user updating `createdAt` on an existing `Photo` (Timestamp tampering).
9. Unverified email user attempting to create a `Profile` (`email_verified: false`).
10. Document ID poisoning with > 128 chars or invalid symbols (`../admin`).
11. Modifying `status` on an ended `CaptureSession` (`status: 'ended'` terminal lock).
12. Unauthenticated user attempting to delete or update `gallery_analytics`.
