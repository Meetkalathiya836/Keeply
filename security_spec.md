# KEEPly Firestore Security Specification

## 1. Data Invariants
1. **Strict Ownership**: A user can only read, list, create, update, or delete their own `/users/{userId}` document and `/users/{userId}/products/{productId}` subcollection documents.
2. **No PII Leakage**: Emails, phone numbers, and addresses are never stored in Firestore profile documents.
3. **Immutable Identity & Timestamps**: `userId`, `ownerId`, `id`, and `createdAt` can never be changed after creation. `createdAt` and `updatedAt` must match `request.time`.
4. **Verified Identity for Writes**: All write operations require `request.auth != null && request.auth.token.email_verified == true`.
5. **Strict Schema & Bounds**: Shadow/unknown fields are rejected on create (`hasOnly`) and update (`affectedKeys().hasOnly(...)`). All strings have explicit `.size()` limits, prices are bounded `[0, 10000000]`, warranty months `[0, 240]`, and IDs match `^[a-zA-Z0-9_\-]+$`.
6. **Parent Integrity**: Creating a product requires the parent `/users/{userId}` profile document to exist (or be created atomically in the same batch).
7. **Image URL Guard**: `imageUrl` only allows empty string or app-bundled `/src/assets/images/...` paths (no base64 blobs or arbitrary external URLs).

## 2. The Dirty Dozen Malicious Payloads (Must Return PERMISSION_DENIED)
1. **Cross-user Product Read**: User A reads `/users/userB/products/prod1`.
2. **Cross-user List Query**: User A lists `/users/userB/products`.
3. **Unauthenticated Write**: Anonymous request creates `/users/userA/products/prod1`.
4. **Unverified Email Write**: User A (`email_verified: false`) creates a product.
5. **Identity Spoofing on Create**: User A sets `ownerId: "userB"` inside `/users/userA/products/prod1`.
6. **Shadow Field Injection**: User A creates a product containing `{ ..., isAdmin: true }`.
7. **Owner Reassignment on Update**: User A updates `ownerId` to `"userB"`.
8. **Client-Forged Timestamp**: User A creates a product with `createdAt: Timestamp(2020-01-01)`.
9. **Negative Price / Overflow**: User A sets `price: -50` or `price: 999999999`.
10. **Invalid Category Enum**: User A sets `category: "Weapons"`.
11. **Oversized String / Resource Poisoning**: User A sets `notes` to a 5,000-character string or `productId` to a 200-char string with spaces.
12. **Immutable Field Mutation**: User A modifies `createdAt` or `id` on update.
