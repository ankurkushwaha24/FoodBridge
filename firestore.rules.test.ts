/**
 * FoodBridge Security Rules Verification Suite (Phase 0 TDD Specification)
 * Verifies all "Dirty Dozen" adversarial payloads are rejected by firestore.rules.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  actor: {
    uid: string;
    email: string;
    email_verified: boolean;
    role: 'donor' | 'ngo' | 'volunteer' | 'admin';
  };
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
  enforcedByRule: string;
}

export const DIRTY_DOZEN_SECURITY_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Privilege Escalation: Self-register as admin',
    collection: 'users/attacker_1',
    operation: 'create',
    actor: { uid: 'attacker_1', email: 'evil@example.com', email_verified: true, role: 'donor' },
    payload: { uid: 'attacker_1', role: 'admin', isActive: true, ngoVerificationStatus: 'approved' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'users.create enforces role in [donor, ngo, volunteer] unless isBootstrappedAdmin()'
  },
  {
    id: 2,
    name: 'Shadow Role / Verification Escalation on Profile Update',
    collection: 'users/ngo_1',
    operation: 'update',
    actor: { uid: 'ngo_1', email: 'ngo@example.com', email_verified: true, role: 'ngo' },
    payload: { ngoVerificationStatus: 'approved', role: 'admin' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'users.update owner branch restricts affectedKeys().hasOnly(profileFields)'
  },
  {
    id: 3,
    name: 'PII Cross-User Read on /users',
    collection: 'users/donor_2',
    operation: 'get',
    actor: { uid: 'donor_1', email: 'donor1@example.com', email_verified: true, role: 'donor' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'users.get requires isOwner(userId) || isAdmin()'
  },
  {
    id: 4,
    name: 'Unverified Email Spoofing of Admin Account',
    collection: 'reports',
    operation: 'list',
    actor: { uid: 'spoof_1', email: 'ankurkush2008@gmail.com', email_verified: false, role: 'admin' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isAdmin() mandates request.auth.token.email_verified == true'
  },
  {
    id: 5,
    name: 'Unverified NGO Attempting Donation Claim',
    collection: 'donations/don_1',
    operation: 'update',
    actor: { uid: 'ngo_unverified', email: 'newngo@example.com', email_verified: true, role: 'ngo' },
    payload: { status: 'Requested', claimedByNgoId: 'ngo_unverified' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'donations.update NGO claim branch checks isVerifiedNgo()'
  },
  {
    id: 6,
    name: 'Claiming Expired Donation',
    collection: 'donations/don_expired',
    operation: 'update',
    actor: { uid: 'ngo_verified', email: 'verified@ngo.org', email_verified: true, role: 'ngo' },
    payload: { status: 'Requested', claimedByNgoId: 'ngo_verified' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'donations.update NGO claim branch enforces existing().expiresAt > request.time'
  },
  {
    id: 7,
    name: 'Orphaned Claim Without Atomic DonationRequest',
    collection: 'donations/don_2',
    operation: 'update',
    actor: { uid: 'ngo_verified', email: 'verified@ngo.org', email_verified: true, role: 'ngo' },
    payload: { status: 'Requested', claimedByNgoId: 'ngo_verified', activeRequestId: 'nonexistent_req' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'donations.update enforces existsAfter(/donationRequests/$(incoming().activeRequestId))'
  },
  {
    id: 8,
    name: 'State Shortcutting: Approved directly to Delivered',
    collection: 'donations/don_3',
    operation: 'update',
    actor: { uid: 'vol_1', email: 'vol@example.com', email_verified: true, role: 'volunteer' },
    payload: { status: 'Delivered' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'donations.update enforces step-by-step status transitions only'
  },
  {
    id: 9,
    name: 'Terminal State Mutation on Completed Donation',
    collection: 'donations/don_done',
    operation: 'update',
    actor: { uid: 'donor_1', email: 'donor1@example.com', email_verified: true, role: 'donor' },
    payload: { title: 'Tampered after completion', status: 'Available' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'donations.update terminal lock forbids updates once status in [Completed, Cancelled, Expired]'
  },
  {
    id: 10,
    name: 'Shadow Field Injection ("Ghost Field") on Donation Create',
    collection: 'donations/don_ghost',
    operation: 'create',
    actor: { uid: 'donor_1', email: 'donor1@example.com', email_verified: true, role: 'donor' },
    payload: { isFeatured: true, status: 'Available' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidDonation() enforces data.keys().hasOnly([...declaredKeys])'
  },
  {
    id: 11,
    name: 'Resource Poisoning: Oversized Allergens Array / Invalid Doc ID',
    collection: 'donations/' + 'x'.repeat(200),
    operation: 'create',
    actor: { uid: 'donor_1', email: 'donor1@example.com', email_verified: true, role: 'donor' },
    payload: { allergens: Array(50).fill('Nuts') },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidId(donationId) and data.allergens.size() <= 10'
  },
  {
    id: 12,
    name: 'Private Verification Dossier & Cross-User Notification Leak',
    collection: 'ngoVerifications/ngo_1',
    operation: 'get',
    actor: { uid: 'donor_1', email: 'donor1@example.com', email_verified: true, role: 'donor' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'ngoVerifications.get requires isOwner(ngoId) || isAdmin()'
  }
];
