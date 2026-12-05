# Grocery Buddy ZA — Firestore Security Specification

## 1. Data Invariants
1. **Default Deny**: Every document path not explicitly matched is denied for both reads and writes.
2. **Verified Identity**: All authenticated user writes and private reads require `request.auth != null && request.auth.token.email_verified == true`.
3. **PII Isolation**: User profile documents (`/users/{userId}`) containing `email`, `displayName`, and `photoURL` are readable and writable ONLY by `request.auth.uid == userId`; collection `list` on `/users` is strictly disabled (`allow list: if false`).
4. **Parent-Child Ownership Binding**: Every saved shopping list (`/users/{userId}/lists/{listId}`) and workspace state (`/users/{userId}/workspace/state`) must verify `ownerUid == userId == request.auth.uid`, valid bounded IDs (`^[a-zA-Z0-9_-]{1,64}$`), and bounded arrays.
5. **No Client Timestamp Spoofing**: All `createdAt` (on create) and `updatedAt` (on create/update) fields must equal `request.time`. `createdAt` and `ownerUid` / `uid` / `code` are immutable after creation.
6. **Non-Enumerable Family Lists**: Shared lists at `/familyLists/{code}` forbid `list` queries (`allow list: if false`) and allow exact-code `get` only to verified signed-in users. Collaborators cannot alter `ownerUid`, `code`, or `createdAt`.
7. **Zero Unbounded Arrays or JSON Strings**: All arrays (`ownedCards`, `needs`, `checkedIds`, `customItems`, `pantryItems`, `watchedItems`, `spendingHistory`) have strict upper `.size()` bounds and first-element type validation.
8. **Product Price-Drop Push Alerts Isolation**: Per-product push alert documents (`/users/{userId}/priceAlerts/{alertId}`) bind `ownerUid == userId == request.auth.uid`, enforce valid positive `targetPrice` and `currentPrice` (`> 0 && <= 100000`), constrain optional `pushEndpoint` (`<= 512` chars), and lock `productId`, `id`, `ownerUid`, and `createdAt` against mutation on updates.

## 2. The "Dirty Dozen" Attack Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Profile Read**: Unauthenticated `get(/users/uidA)` -> DENIED.
2. **Cross-User Profile PII Read**: Signed-in `uidB` attempts `get(/users/uidA)` -> DENIED.
3. **User Enumeration**: Signed-in `uidB` attempts `list(/users)` -> DENIED.
4. **Ghost / Shadow Field Injection**: `uidA` creates `/users/uidA` with extra `{ isAdmin: true }` -> DENIED (`hasOnly`).
5. **Unverified Email Token Write**: Signed-in user with `email_verified: false` writes `/users/uidA/lists/list1` -> DENIED.
6. **UID Spoofing on List Create**: `uidB` creates `/users/uidA/lists/list1` or sets `ownerUid: "uidA"` -> DENIED.
7. **Client Timestamp Forgery**: `uidA` creates `/users/uidA/lists/list1` with `createdAt: "2020-01-01T00:00:00Z"` instead of `serverTimestamp()` -> DENIED.
8. **Immutable Owner Mutation**: `uidA` updates `/users/uidA/lists/list1` changing `ownerUid` or `createdAt` -> DENIED.
9. **Denial-of-Wallet Document ID Poisoning**: `uidA` writes `/users/uidA/lists/` with a 500-char or `..` invalid ID -> DENIED (`isValidId`).
10. **Array Overflow Exhaustion**: `uidA` writes `needs` with 200 items (`> 80`) or `ownedCards` with 20 entries (`> 4`) -> DENIED.
11. **Family List Enumeration**: Signed-in `uidB` attempts `list(/familyLists)` to scrape household codes -> DENIED.
12. **Family List Ownership Hijack**: Collaborator `uidB` updates `/familyLists/FAM-4A9C` changing `ownerUid` or `code` -> DENIED.
13. **Price Alert Target Spoofing / Cross-User Write**: `uidB` attempts `create`/`list` on `/users/uidA/priceAlerts` or `uidA` writes `targetPrice <= 0` -> DENIED.

## 3. Red Team Audit Summary
- **Identity Spoofing**: Blocked by `ownerUid == request.auth.uid` and `uid == request.auth.uid` plus immutable owner checks on `update`.
- **Shadow Update / Ghost Fields**: Blocked by `hasAll` + `hasOnly` in validation helpers and `affectedKeys().hasOnly(...)` per update branch.
- **Email Spoofing**: Blocked by `request.auth.token.email_verified == true`.
- **PII Blanket Leakage**: Blocked by owner-only `get` and disabled `list` on `/users`, and owner-only `priceAlerts`.
- **Query Scraping**: Blocked by `resource.data.ownerUid == request.auth.uid` on `/users/{userId}/lists` and `/users/{userId}/priceAlerts`, and disabled `list` on `/users` and `/familyLists`.

