/**
 * Phase 0 TDD Security Rules Specification Suite ("Dirty Dozen" Adversarial Payloads)
 * Documents and verifies expected PERMISSION_DENIED invariants for Aviance Ghana Firestore Rules.
 * Run against Firebase Emulator Suite or rules test harness.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid?: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Self-Assigned Super Admin Escalation without Invite',
    collectionPath: 'admins/staff_attacker_1',
    operation: 'create',
    auth: { uid: 'staff_attacker_1', email: 'staff@avianceghana.com', email_verified: true },
    payload: {
      uid: 'staff_attacker_1',
      email: 'staff@avianceghana.com',
      adminRole: 'SUPER_ADMIN',
      inviteId: 'fake_invite',
      assignedByUid: 'staff_attacker_1',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Shadow Field & Role Escalation on Own User Profile Update',
    collectionPath: 'users/staff_attacker_1',
    operation: 'update',
    auth: { uid: 'staff_attacker_1', email: 'staff@avianceghana.com', email_verified: true },
    payload: {
      role: 'SUPER_ADMIN',
      ghostPrivilege: true,
      phone: '+233200000000',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Email Spoof Attack with email_verified = false',
    collectionPath: 'public_site/bootstrap',
    operation: 'update',
    auth: { uid: 'spoof_uid', email: 'korantengabrahamagyei@gmail.com', email_verified: false },
    payload: { publicEnquiriesEnabled: false },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Cross-User PII Read Attempt',
    collectionPath: 'users/other_employee_uid',
    operation: 'get',
    auth: { uid: 'staff_attacker_1', email: 'staff@avianceghana.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Unbounded List Query on Course Assignments',
    collectionPath: 'course_assignments',
    operation: 'list',
    auth: { uid: 'staff_attacker_1', email: 'staff@avianceghana.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Orphaned Enrolment Creation with Non-Existent Course',
    collectionPath: 'course_assignments/assign_orphan_1',
    operation: 'create',
    auth: { uid: 'admin_uid', email: 'korantengabrahamagyei@gmail.com', email_verified: true },
    payload: {
      id: 'assign_orphan_1',
      courseId: 'non_existent_course_999',
      courseCode: 'FAKE-999',
      courseTitle: 'Fake Course',
      employeeUid: 'staff_1',
      employeeName: 'Staff One',
      priceSnapshotGhs: 0,
      status: 'assigned',
      progressPercent: 0,
      assignedByUid: 'admin_uid',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Immutable GHS Price Snapshot Tampering',
    collectionPath: 'course_assignments/assign_1',
    operation: 'update',
    auth: { uid: 'trainer_uid', email: 'trainer@avianceghana.com', email_verified: true },
    payload: {
      priceSnapshotGhs: 0,
      status: 'completed',
      progressPercent: 100,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Audit Log Immutability Violation (Update/Delete)',
    collectionPath: 'audit_logs/log_1',
    operation: 'delete',
    auth: { uid: 'superadmin_uid', email: 'korantengabrahamagyei@gmail.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Invite Reuse or Hijack for Different Email',
    collectionPath: 'invites/invite_for_alice',
    operation: 'update',
    auth: { uid: 'bob_uid', email: 'bob@avianceghana.com', email_verified: true },
    payload: {
      status: 'accepted',
      acceptedByUid: 'bob_uid',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Path Variable ID Poisoning (>128 chars)',
    collectionPath: `courses/${'X'.repeat(160)}`,
    operation: 'create',
    auth: { uid: 'superadmin_uid', email: 'korantengabrahamagyei@gmail.com', email_verified: true },
    payload: { id: 'X'.repeat(160), code: 'BAD', title: 'Poison' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Oversized Message & Spoofed Status on Public Contact Enquiry',
    collectionPath: 'contact_enquiries/enq_spam_1',
    operation: 'create',
    auth: null,
    payload: {
      id: 'enq_spam_1',
      fullName: 'Spammer',
      email: 'spam@example.com',
      subject: 'Flood',
      message: 'A'.repeat(10000),
      status: 'responded',
      assignedEmail: 'korantengabrahamagyei@gmail.com',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Certificate Verification Collection Enumeration (List)',
    collectionPath: 'certificate_verifications',
    operation: 'list',
    auth: null,
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 13,
    name: 'Cross-User Notification Read Attempt',
    collectionPath: 'notifications/other_user_notif_1',
    operation: 'get',
    auth: { uid: 'staff_attacker_1', email: 'staff@avianceghana.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 14,
    name: 'Cross-User Notification Preference Tamper Attempt',
    collectionPath: 'notification_preferences/other_employee_uid',
    operation: 'update',
    auth: { uid: 'staff_attacker_1', email: 'staff@avianceghana.com', email_verified: true },
    payload: {
      uid: 'other_employee_uid',
      pushEnabled: false,
      emailEnabled: false,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 15,
    name: 'Mandatory Account Security Notification Opt-Out Bypass Attempt',
    collectionPath: 'notification_preferences/staff_attacker_1',
    operation: 'update',
    auth: { uid: 'staff_attacker_1', email: 'staff@avianceghana.com', email_verified: true },
    payload: {
      uid: 'staff_attacker_1',
      pushEnabled: true,
      emailEnabled: true,
      inAppEnabled: true,
      categories: {
        courseAssignments: true,
        trainingSchedules: true,
        trainingReminders: true,
        learningMaterials: true,
        assessmentsDeadlines: true,
        resultsPublished: true,
        certificatesIssued: true,
        announcements: true,
        accountSecurity: false,
      },
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 16,
    name: 'Unprivileged Staff Announcement Creation Attempt',
    collectionPath: 'announcements/fake_ann_1',
    operation: 'create',
    auth: { uid: 'staff_attacker_1', email: 'staff@avianceghana.com', email_verified: true },
    payload: {
      id: 'fake_ann_1',
      title: 'Unauthorized Shutdown Notice',
      message: 'Fake alert',
      priority: 'urgent',
      channels: { inApp: true, email: true, push: true },
      status: 'published',
      recipientCount: 10,
      createdByUid: 'staff_attacker_1',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
];

