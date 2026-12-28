# SaukiData Security Specification

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`savedNumbers`, `transactions`, `customPrices`) belongs exclusively to `userId == request.auth.uid`.
2. Users cannot read, list, create, update, or delete another user's profile, email, phone numbers, pricing, or wallet history.
3. `ownerId` / `uid` and `createdAt` fields are immutable on update and must equal `request.auth.uid` and `request.time` respectively on create.
4. Transaction receipts (`transactions`) are strictly append-only (updates and deletes denied to prevent ledger tampering).
5. All wallet balances, fees, and prices are bounded numbers (`>= 0`, reasonable max caps), and all string fields enforce explicit `size()` limits.
6. Phone numbers must match the 11-digit Nigerian format `^0[7-9][0-1][0-9]{8}$`.
7. Standard writes require `request.auth.token.email_verified == true`.
8. Document IDs match `^[a-zA-Z0-9_\-]+$` with max length 128.

## 2. Adversarial Payloads Covered ("Dirty Dozen")
1. Cross-user profile read (`GET /users/victimUid` as `attackerUid`) -> Denied.
2. Shadow field injection on profile create (`isAdmin: true`) -> Denied by `hasOnly`.
3. Identity spoofing on savedNumber create (`ownerId: "victimUid"`) -> Denied.
4. Negative wallet balance (`walletBalance: -500`) -> Denied.
5. Client-forged timestamp (`createdAt: 2020-01-01`) -> Denied by `== request.time`.
6. Modifying immutable transaction receipt (`UPDATE /users/uid/transactions/tx1`) -> Denied.
7. Deleting immutable transaction receipt (`DELETE /users/uid/transactions/tx1`) -> Denied.
8. Invalid Nigerian phone format (`phone: "12345"`) -> Denied by regex.
9. Oversized string poisoning (`label: "A".repeat(500)`) -> Denied by `size() <= 50`.
10. Unverified email spoofing (`email_verified: false`) -> Denied.
11. Malformed doc ID (`savedNumbers/bad$id!`) -> Denied by `isValidId`.
12. Cross-user list query on `savedNumbers` -> Denied by path wildcard check.
