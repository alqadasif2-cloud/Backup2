# Security Specification (Payload-First TDD)

## 1. Data Invariants
1. All backup documents (`meta/state`, `files/{fileId}`, `updates/{updateId}`) contain PII (phone numbers, SMS bodies, call history, contacts) and MUST be strictly isolated to the authenticated owner (`request.auth.uid == uid` and `data.uid == request.auth.uid`).
2. Write operations require a valid Firebase Auth session (`request.auth != null`) matching the owner UID, supporting both Google Sign-In and Email/Password (`username@backup.app`).
3. Every document write enforces exact required and allowed field sets (`hasAll` + `hasOnly`), strict types, bounded string lengths, and server-verified timestamps (`request.time`).
4. `files` and `updates` are append-only (`allow update: if false`), preventing retroactive tampering of synced logs.
5. All `list` queries enforce `resource.data.uid == request.auth.uid` at the rule layer.

## 2. Adversarial Payloads ("Dirty Dozen")
1. Unauthenticated read on `/users/userA/meta/state` -> `PERMISSION_DENIED`
2. Cross-user read by `userB` on `/users/userA/updates/upd1` -> `PERMISSION_DENIED`
3. Unverified email user writing to `/users/userA/meta/state` -> `PERMISSION_DENIED`
4. Identity spoofing (`uid: "userA"` while authenticated as `userB`) -> `PERMISSION_DENIED`
5. Shadow field injection (`{ ...validState, isAdmin: true }`) -> `PERMISSION_DENIED`
6. Oversized document ID (`fileId` > 128 chars or invalid characters) -> `PERMISSION_DENIED`
7. Invalid section value (`section: "photos"`) -> `PERMISSION_DENIED`
8. Empty or oversized `line` (> 4096 chars) in `/users/userA/updates/upd1` -> `PERMISSION_DENIED`
9. Client-forged `createdAt` timestamp (not equal to `request.time`) -> `PERMISSION_DENIED`
10. Mutating `uid` or extra keys during `meta/state` update -> `PERMISSION_DENIED`
11. Attempting `update` on immutable `/users/userA/updates/upd1` -> `PERMISSION_DENIED`
12. `parts` map containing extra undocumented keys or negative chunk counts -> `PERMISSION_DENIED`
