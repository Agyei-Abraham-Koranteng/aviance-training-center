# Aviance Ghana Training & Development — Firestore Security Specification (Phase 0 TDD)

## 1. Core Data Invariants
1. **Strict RBAC Source of Truth**: Privileged roles (`SUPER_ADMIN`, `TRAINING_ADMIN`, `MANAGEMENT`, `TRAINER`) MUST be backed by server-enforced documents in `/admins/{uid}`, `/management/{uid}`, or `/trainers_acl/{uid}` plus verified Google email (`request.auth.token.email_verified == true`). Self-registration without an administrator-created `/invites/{inviteId}` is strictly denied.
2. **Email Spoofing Prevention**: Every email comparison (`korantengabrahamagyei@gmail.com` or invite email matching) MUST require `request.auth.token.email_verified == true`.
3. **PII Isolation**: User profiles (`/users/{uid}` containing `email`, `phone`, `emergencyContact`) are readable only by the owner (`request.auth.uid == uid`) or verified Admins (`/admins/{request.auth.uid}`). Public enquiries (`/contact_enquiries/{enquiryId}`) are readable only by Admins.
4. **Immutable Audit & Cost Ledger**: `/audit_logs/{logId}` and `/training_cost_records/{costId}` strictly deny all client updates and deletes (`allow update, delete: if false;`).
5. **Immutable Enrolment Price Snapshots**: Once created, `/course_assignments/{assignmentId}.priceSnapshotGhs` and `.courseId` and `.employeeUid` cannot be modified.
6. **Atomic Invite Consumption & Certificate Publishing**:
   - Accepting an invite MUST atomically update `/invites/{inviteId}.status` from `'pending'` to `'accepted'` (`getAfter(...)`) while creating `/users/{uid}` (and any role ACL doc).
   - Issuing a certificate in `/certificates/{certId}` MUST atomically create `/certificate_verifications/{verificationCode}` (`existsAfter(...)`).
7. **Zero Query-Delegated Security**: No `allow list` rule may contain `get()` or `exists()`, and every `allow list` rule MUST constrain `resource.data` directly against `request.auth.uid`, `request.auth.token.email`, or published status.
8. **No Open Blanket Reads/Writes**: No `allow read: if true;` or `allow write: if true;` anywhere.
9. **Notification & Preference Privacy**: `/notifications/{id}` and `/notification_preferences/{uid}` are strictly owner-isolated; admins cannot read another user's private notifications or modify another user's notification preferences, and mandatory `accountSecurity` alerts cannot be disabled (`data.accountSecurity == true`).

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Self-Assigned Admin Escalation**: Regular user writes `/admins/{ownUid}` with `adminRole: 'SUPER_ADMIN'` and no valid pending invite.
2. **Shadow Field Injection on User Profile Update**: Staff user updates `/users/{ownUid}` adding `role: 'SUPER_ADMIN'` or `isVerified: true`.
3. **Unverified Email Admin Spoof**: Caller with `email: 'korantengabrahamagyei@gmail.com'` and `email_verified: false` attempts to read `/admins/{uid}` or write `/public_site/bootstrap`.
4. **Cross-User PII Read**: Staff user A attempts `get` on `/users/{staffB_Uid}`.
5. **Blanket Query Scraping on Assignments**: Staff user runs unbounded `list` on `/course_assignments` without filtering `employeeUid == ownUid`.
6. **Orphaned Enrolment Creation**: Admin/user attempts to create `/course_assignments/{id}` referencing a non-existent `courseId`.
7. **Price Snapshot Tampering**: Trainer or user attempts to update `priceSnapshotGhs` on `/course_assignments/{id}`.
8. **Audit Log Tampering / Deletion**: Even Super Admin attempts `update` or `delete` on `/audit_logs/{logId}`.
9. **Invite Reuse / Hijack**: User attempts to reuse an already `'accepted'` invite or an invite issued for a different email address.
10. **ID Poisoning Attack**: User attempts `create` with a 200-char or invalid-character document ID containing `/` or spaces.
11. **Oversized String ("Denial of Wallet")**: Unauthenticated visitor submits `/contact_enquiries/{id}` with a 20,000-character `message` or invalid `status: 'responded'`.
12. **Certificate Verification Enumeration**: Unauthenticated or Staff user attempts `list` query on `/certificate_verifications` to dump recipient names.
