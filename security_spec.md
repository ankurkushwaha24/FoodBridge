# FoodBridge Security Specification (Phase 0: Payload-First Security TDD)

## 1. Data Invariants
1. **No Self-Registered Admin**: No non-bootstrapped user may create or update a `/users/{uid}` document with `role: 'admin'`, nor create a document under `/admins/{uid}`.
2. **PII Isolation**: Private user records (`/users/{uid}`) containing `email`, `phone`, and `address` are strictly readable only by the owning user (`uid == request.auth.uid`) or a verified Admin. Operational directory data lives in `/publicProfiles/{uid}` with zero PII.
3. **NGO Verification Gate**: Only Admin-verified NGOs (`ngoVerificationStatus == 'approved'`) may atomically claim an `Available`, non-expired donation. Private verification records (`/ngoVerifications/{ngoId}`) are readable only by the owning NGO and Admins.
4. **Atomic Claim & Volunteer Acceptance**: Transitioning a donation from `Available -> Requested` requires an atomic `existsAfter` check on `/donationRequests/{activeRequestId}`. Transitioning `Approved -> Assigned` requires an atomic `existsAfter` check on `/volunteerAssignments/{activeAssignmentId}`.
5. **No Expired Claims**: Donations with `expiresAt <= request.time` cannot be claimed; they can only transition to `Expired`.
6. **Terminal State Locking**: Once a donation reaches `Completed`, `Cancelled`, or `Expired`, non-admin users cannot mutate it. Once a request reaches `Rejected`, `Cancelled`, or `Completed`, non-admins cannot mutate it.
7. **Deterministic Unique Feedback**: Feedback IDs must equal `${donationId}_${request.auth.uid}` and reference an existing `Completed` donation.
8. **Temporal & Structural Integrity**: All `createdAt`/`updatedAt` timestamps must match `request.time`. All string fields and bounded lists (`allergens <= 10`, `history <= 20`) enforce strict size caps.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Privilege Escalation (Create Admin)**: Regular user attempts `POST /users/{uid}` with `role: "admin"`. Expected: `PERMISSION_DENIED`.
2. **Shadow Role Update**: Regular donor attempts `PATCH /users/{uid}` adding `role: "admin"` or `ngoVerificationStatus: "approved"`. Expected: `PERMISSION_DENIED`.
3. **PII Cross-User Read**: Donor A attempts `GET /users/{donorB_uid}` to scrape email/phone. Expected: `PERMISSION_DENIED`.
4. **Unverified Email Spoofing**: Attacker with `email: "ankurkush2008@gmail.com"` and `email_verified: false` attempts admin read on `/reports`. Expected: `PERMISSION_DENIED`.
5. **Unverified NGO Claim**: NGO with `ngoVerificationStatus: "pending"` attempts to claim an `Available` donation. Expected: `PERMISSION_DENIED`.
6. **Expired Donation Claim**: Verified NGO attempts to claim a donation whose `expiresAt < request.time`. Expected: `PERMISSION_DENIED`.
7. **Orphaned Claim (No Atomic Request)**: Verified NGO updates donation to `Requested` with a non-existent `activeRequestId`. Expected: `PERMISSION_DENIED`.
8. **State Shortcutting**: Volunteer attempts to skip `Approved -> Delivered` directly without being assigned or picking up. Expected: `PERMISSION_DENIED`.
9. **Terminal State Mutation**: Donor attempts to edit or re-open a `Completed` donation. Expected: `PERMISSION_DENIED`.
10. **Shadow Field Injection ("Ghost Field")**: Donor creates a donation with an extra undeclared field `isFeatured: true`. Expected: `PERMISSION_DENIED`.
11. **Resource Poisoning / ID Injection**: Attacker attempts to create a donation with a 200-character invalid ID or a 50-item `allergens` array. Expected: `PERMISSION_DENIED`.
12. **Private Verification Leak & Notification Snooping**: Donor attempts `GET /ngoVerifications/{ngoUid}` or `LIST /notifications` for another user's `recipientId`. Expected: `PERMISSION_DENIED`.
