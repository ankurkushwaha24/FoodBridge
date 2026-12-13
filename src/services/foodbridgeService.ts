import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  clampStr,
  type DietaryType,
  type Donation,
  type DonationCategory,
  type DonationRequest,
  type DonationUnit,
  FIELD_LIMITS,
  generateDonationCode,
  type NGOVerification,
  type NotificationType,
  type ReportReason,
  type ReportStatus,
  type ReportTargetType,
  type UserProfile,
  type UserRole,
} from '../types/foodbridge';

function createRandomId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export async function sendNotification(params: {
  recipientId: string;
  title: string;
  message: string;
  type: NotificationType;
  relatedId?: string;
}): Promise<void> {
  const senderId = auth.currentUser?.uid;
  if (!senderId || !params.recipientId) return;
  const notifId = createRandomId('ntf');
  const path = `notifications/${notifId}`;
  try {
    await setDoc(doc(db, 'notifications', notifId), {
      recipientId: params.recipientId,
      senderId,
      title: clampStr(params.title, FIELD_LIMITS.notificationTitle) || 'Update',
      message: clampStr(params.message, FIELD_LIMITS.notificationMessage) || 'New platform activity.',
      type: params.type,
      relatedId: clampStr(params.relatedId || '', 128),
      isRead: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    // Non-blocking notification failure still logs structured error context
    console.warn('Notification dispatch failed:', error);
  }
}

export async function registerUserProfile(input: {
  uid: string;
  email: string;
  photoURL: string;
  displayName: string;
  role: UserRole;
  phone: string;
  city: string;
  address: string;
  businessName: string;
  businessType: string;
  organizationName: string;
  vehicleType: string;
}): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();

  const userRef = doc(db, 'users', input.uid);
  const pubRef = doc(db, 'publicProfiles', input.uid);

  const displayName = clampStr(input.displayName, FIELD_LIMITS.displayName) || 'FoodBridge User';
  const city = clampStr(input.city, FIELD_LIMITS.city) || 'Metro Area';
  const businessName = clampStr(input.businessName, FIELD_LIMITS.businessName);
  const organizationName = clampStr(input.organizationName, FIELD_LIMITS.organizationName);
  const orgOrBiz =
    input.role === 'ngo' ? organizationName : input.role === 'donor' ? businessName : '';

  batch.set(userRef, {
    uid: input.uid,
    email: clampStr(input.email, 200),
    displayName,
    photoURL: clampStr(input.photoURL, 500),
    role: input.role,
    phone: clampStr(input.phone, FIELD_LIMITS.phone),
    city,
    address: clampStr(input.address, FIELD_LIMITS.address),
    isActive: true,
    businessName,
    businessType: clampStr(input.businessType, FIELD_LIMITS.businessType),
    organizationName,
    ngoVerificationStatus: 'unverified',
    volunteerAvailable: input.role === 'volunteer',
    vehicleType: clampStr(input.vehicleType, FIELD_LIMITS.vehicleType),
    createdAt: now,
    updatedAt: now,
  });

  batch.set(pubRef, {
    uid: input.uid,
    displayName,
    role: input.role,
    city,
    organizationOrBusiness: clampStr(orgOrBiz, 140),
    ngoVerificationStatus: 'unverified',
    volunteerAvailable: input.role === 'volunteer',
    vehicleType: clampStr(input.vehicleType, FIELD_LIMITS.vehicleType),
    isActive: true,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${input.uid}`);
  }
}

export async function updateOwnProfile(
  uid: string,
  role: UserRole,
  updates: {
    displayName: string;
    phone: string;
    city: string;
    address: string;
    businessName: string;
    businessType: string;
    organizationName: string;
    volunteerAvailable: boolean;
    vehicleType: string;
  }
): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();

  const displayName = clampStr(updates.displayName, FIELD_LIMITS.displayName) || 'FoodBridge User';
  const city = clampStr(updates.city, FIELD_LIMITS.city) || 'Metro Area';
  const businessName = clampStr(updates.businessName, FIELD_LIMITS.businessName);
  const organizationName = clampStr(updates.organizationName, FIELD_LIMITS.organizationName);
  const orgOrBiz = role === 'ngo' ? organizationName : role === 'donor' ? businessName : '';

  batch.update(doc(db, 'users', uid), {
    displayName,
    phone: clampStr(updates.phone, FIELD_LIMITS.phone),
    city,
    address: clampStr(updates.address, FIELD_LIMITS.address),
    businessName,
    businessType: clampStr(updates.businessType, FIELD_LIMITS.businessType),
    organizationName,
    volunteerAvailable: Boolean(updates.volunteerAvailable),
    vehicleType: clampStr(updates.vehicleType, FIELD_LIMITS.vehicleType),
    updatedAt: now,
  });

  batch.update(doc(db, 'publicProfiles', uid), {
    displayName,
    city,
    organizationOrBusiness: clampStr(orgOrBiz, 140),
    volunteerAvailable: Boolean(updates.volunteerAvailable),
    vehicleType: clampStr(updates.vehicleType, FIELD_LIMITS.vehicleType),
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function createDonationListing(
  donor: UserProfile,
  input: {
    title: string;
    description: string;
    category: DonationCategory;
    quantity: number;
    unit: DonationUnit;
    estimatedMeals: number;
    dietaryType: DietaryType;
    allergens: string[];
    storageInstructions: string;
    preparedAt: Date;
    expiresAt: Date;
    pickupAddress: string;
    city: string;
    safetyAcknowledged: boolean;
  }
): Promise<string> {
  if (!input.safetyAcknowledged) {
    throw new Error('You must acknowledge the food safety handling guidelines before posting.');
  }
  if (input.expiresAt.getTime() <= Date.now()) {
    throw new Error('Safe collection deadline must be in the future.');
  }

  const donationId = createRandomId('don');
  const donationCode = generateDonationCode();
  const cleanAllergens = input.allergens
    .map((a) => clampStr(a, 50))
    .filter(Boolean)
    .slice(0, FIELD_LIMITS.maxAllergens);

  const donorLabel = donor.businessName || donor.displayName;

  try {
    await setDoc(doc(db, 'donations', donationId), {
      donationCode,
      donorId: donor.uid,
      donorName: clampStr(donorLabel, FIELD_LIMITS.displayName),
      title: clampStr(input.title, FIELD_LIMITS.title),
      description: clampStr(input.description, FIELD_LIMITS.description),
      category: input.category,
      quantity: Math.max(1, Math.min(10000, Number(input.quantity) || 1)),
      unit: input.unit,
      estimatedMeals: Math.max(1, Math.min(50000, Math.round(Number(input.estimatedMeals) || 1))),
      dietaryType: input.dietaryType,
      allergens: cleanAllergens,
      storageInstructions: clampStr(input.storageInstructions, FIELD_LIMITS.storageInstructions),
      preparedAt: Timestamp.fromDate(input.preparedAt),
      expiresAt: Timestamp.fromDate(input.expiresAt),
      pickupAddress: clampStr(input.pickupAddress, FIELD_LIMITS.pickupAddress),
      city: clampStr(input.city, FIELD_LIMITS.city),
      status: 'Available',
      claimedByNgoId: null,
      claimedByNgoName: null,
      activeRequestId: null,
      assignedVolunteerId: null,
      assignedVolunteerName: null,
      activeAssignmentId: null,
      safetyAcknowledged: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return donationId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `donations/${donationId}`);
  }
}

export async function updateDonationListing(
  donationId: string,
  input: {
    title: string;
    description: string;
    category: DonationCategory;
    quantity: number;
    unit: DonationUnit;
    estimatedMeals: number;
    dietaryType: DietaryType;
    allergens: string[];
    storageInstructions: string;
    expiresAt: Date;
    pickupAddress: string;
    city: string;
  }
): Promise<void> {
  const cleanAllergens = input.allergens
    .map((a) => clampStr(a, 50))
    .filter(Boolean)
    .slice(0, FIELD_LIMITS.maxAllergens);

  try {
    await updateDoc(doc(db, 'donations', donationId), {
      title: clampStr(input.title, FIELD_LIMITS.title),
      description: clampStr(input.description, FIELD_LIMITS.description),
      category: input.category,
      quantity: Math.max(1, Math.min(10000, Number(input.quantity) || 1)),
      unit: input.unit,
      estimatedMeals: Math.max(1, Math.min(50000, Math.round(Number(input.estimatedMeals) || 1))),
      dietaryType: input.dietaryType,
      allergens: cleanAllergens,
      storageInstructions: clampStr(input.storageInstructions, FIELD_LIMITS.storageInstructions),
      expiresAt: Timestamp.fromDate(input.expiresAt),
      pickupAddress: clampStr(input.pickupAddress, FIELD_LIMITS.pickupAddress),
      city: clampStr(input.city, FIELD_LIMITS.city),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `donations/${donationId}`);
  }
}

export async function cancelDonationAtomically(donation: Donation): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'donations', donation.id), {
    status: 'Cancelled',
    claimedByNgoId: null,
    claimedByNgoName: null,
    activeRequestId: null,
    updatedAt: serverTimestamp(),
  });

  if (donation.activeRequestId) {
    batch.update(doc(db, 'donationRequests', donation.activeRequestId), {
      status: 'Rejected',
      decisionNote: 'Donation was cancelled by the donor.',
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    if (donation.claimedByNgoId) {
      await sendNotification({
        recipientId: donation.claimedByNgoId,
        title: `Donation ${donation.donationCode} cancelled`,
        message: `${donation.donorName} cancelled "${donation.title}".`,
        type: 'donation',
        relatedId: donation.id,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `donations/${donation.id}`);
  }
}

export async function markDonationExpired(donationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'donations', donationId), {
      status: 'Expired',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `donations/${donationId}`);
  }
}

/**
 * Concurrency-Safe Atomic Claim Reservation (Firestore Transaction)
 * Prevents multiple NGOs from claiming the same donation and blocks expired listings.
 */
export async function claimDonationAtomically(params: {
  donationId: string;
  ngo: UserProfile;
  dropoffAddress: string;
  pickupNote: string;
}): Promise<string> {
  if (params.ngo.ngoVerificationStatus !== 'approved') {
    throw new Error('Your NGO account must be verified by an admin before claiming donations.');
  }

  const requestId = createRandomId('req');
  const donationRef = doc(db, 'donations', params.donationId);
  const requestRef = doc(db, 'donationRequests', requestId);
  const ngoLabel = clampStr(params.ngo.organizationName || params.ngo.displayName, FIELD_LIMITS.organizationName);

  let targetDonorId = '';
  let donationCode = '';
  let donationTitle = '';

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(donationRef);
      if (!snap.exists()) {
        throw new Error('Donation no longer exists.');
      }
      const data = snap.data() as Omit<Donation, 'id'>;
      const expiresMs = data.expiresAt.toDate().getTime();

      if (expiresMs <= Date.now()) {
        tx.update(donationRef, {
          status: 'Expired',
          updatedAt: serverTimestamp(),
        });
        throw new Error('This donation has passed its safe collection deadline and was marked Expired.');
      }

      if (data.status !== 'Available' || data.claimedByNgoId !== null) {
        throw new Error('This donation was just claimed by another NGO.');
      }

      targetDonorId = data.donorId;
      donationCode = data.donationCode;
      donationTitle = data.title;

      tx.set(requestRef, {
        donationId: params.donationId,
        donationCode: data.donationCode,
        donationTitle: clampStr(data.title, FIELD_LIMITS.title),
        donorId: data.donorId,
        donorName: clampStr(data.donorName, FIELD_LIMITS.displayName),
        ngoId: params.ngo.uid,
        ngoName: ngoLabel,
        dropoffAddress: clampStr(params.dropoffAddress, FIELD_LIMITS.address),
        pickupNote: clampStr(params.pickupNote, FIELD_LIMITS.pickupNote),
        status: 'Pending',
        decisionNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(donationRef, {
        status: 'Requested',
        claimedByNgoId: params.ngo.uid,
        claimedByNgoName: ngoLabel,
        activeRequestId: requestId,
        updatedAt: serverTimestamp(),
      });
    });

    if (targetDonorId) {
      await sendNotification({
        recipientId: targetDonorId,
        title: `New claim on ${donationCode}`,
        message: `${ngoLabel} requested "${donationTitle}". Review and approve in your Donor Portal.`,
        type: 'request',
        relatedId: params.donationId,
      });
    }
    return requestId;
  } catch (error) {
    if (error instanceof Error && (error.message.includes('claimed') || error.message.includes('deadline') || error.message.includes('verified'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `donations/${params.donationId}`);
  }
}

export async function cancelClaimRequestAtomically(reqItem: DonationRequest): Promise<void> {
  const donationRef = doc(db, 'donations', reqItem.donationId);
  const requestRef = doc(db, 'donationRequests', reqItem.id);

  try {
    await runTransaction(db, async (tx) => {
      const reqSnap = await tx.get(requestRef);
      if (!reqSnap.exists() || reqSnap.data().status !== 'Pending') {
        throw new Error('Only pending requests can be cancelled.');
      }

      tx.update(requestRef, {
        status: 'Cancelled',
        decisionNote: 'Cancelled by NGO.',
        updatedAt: serverTimestamp(),
      });

      tx.update(donationRef, {
        status: 'Available',
        claimedByNgoId: null,
        claimedByNgoName: null,
        activeRequestId: null,
        updatedAt: serverTimestamp(),
      });
    });

    await sendNotification({
      recipientId: reqItem.donorId,
      title: `Claim cancelled for ${reqItem.donationCode}`,
      message: `${reqItem.ngoName} withdrew their claim. "${reqItem.donationTitle}" is Available again.`,
      type: 'request',
      relatedId: reqItem.donationId,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('pending')) throw error;
    handleFirestoreError(error, OperationType.UPDATE, `donationRequests/${reqItem.id}`);
  }
}

export async function decideDonationRequestAtomically(params: {
  request: DonationRequest;
  decision: 'Approved' | 'Rejected';
  decisionNote: string;
}): Promise<void> {
  const donationRef = doc(db, 'donations', params.request.donationId);
  const requestRef = doc(db, 'donationRequests', params.request.id);
  const note = clampStr(params.decisionNote, FIELD_LIMITS.decisionNote);

  try {
    await runTransaction(db, async (tx) => {
      const reqSnap = await tx.get(requestRef);
      if (!reqSnap.exists() || reqSnap.data().status !== 'Pending') {
        throw new Error('Request is no longer pending.');
      }

      tx.update(requestRef, {
        status: params.decision,
        decisionNote: note,
        updatedAt: serverTimestamp(),
      });

      if (params.decision === 'Approved') {
        tx.update(donationRef, {
          status: 'Approved',
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(donationRef, {
          status: 'Available',
          claimedByNgoId: null,
          claimedByNgoName: null,
          activeRequestId: null,
          updatedAt: serverTimestamp(),
        });
      }
    });

    await sendNotification({
      recipientId: params.request.ngoId,
      title:
        params.decision === 'Approved'
          ? `Claim approved for ${params.request.donationCode}`
          : `Claim declined for ${params.request.donationCode}`,
      message:
        params.decision === 'Approved'
          ? `${params.request.donorName} approved your claim on "${params.request.donationTitle}". Ready for volunteer dispatch.`
          : `${params.request.donorName} declined your claim${note ? `: ${note}` : '.'}`,
      type: 'request',
      relatedId: params.request.donationId,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('pending')) throw error;
    handleFirestoreError(error, OperationType.UPDATE, `donationRequests/${params.request.id}`);
  }
}

/**
 * Concurrency-Safe Atomic Volunteer Acceptance / Assignment
 */
export async function acceptOrAssignVolunteerAtomically(params: {
  donation: Donation;
  volunteerId: string;
  volunteerName: string;
  dropoffAddress?: string;
  notes?: string;
}): Promise<string> {
  const assignmentId = createRandomId('asg');
  const donationRef = doc(db, 'donations', params.donation.id);
  const assignmentRef = doc(db, 'volunteerAssignments', assignmentId);

  let resolvedDropoff = params.dropoffAddress || params.donation.city;
  if (!params.dropoffAddress && params.donation.activeRequestId) {
    try {
      const reqSnap = await getDoc(doc(db, 'donationRequests', params.donation.activeRequestId));
      if (reqSnap.exists() && reqSnap.data().dropoffAddress) {
        resolvedDropoff = reqSnap.data().dropoffAddress;
      }
    } catch {
      // Volunteers cannot read private request if not party to it; fall back to NGO name + city
      resolvedDropoff = `${params.donation.claimedByNgoName || 'Verified NGO'}, ${params.donation.city}`;
    }
  }

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(donationRef);
      if (!snap.exists()) {
        throw new Error('Donation no longer exists.');
      }
      const data = snap.data() as Omit<Donation, 'id'>;
      if (data.status !== 'Approved' || data.assignedVolunteerId !== null) {
        throw new Error('Another volunteer has already accepted this pickup task.');
      }
      if (!data.claimedByNgoId || !data.activeRequestId) {
        throw new Error('Donation does not have an approved NGO claim.');
      }

      tx.set(assignmentRef, {
        donationId: params.donation.id,
        donationCode: data.donationCode,
        donationTitle: clampStr(data.title, FIELD_LIMITS.title),
        requestId: data.activeRequestId,
        donorId: data.donorId,
        donorName: clampStr(data.donorName, FIELD_LIMITS.displayName),
        ngoId: data.claimedByNgoId,
        ngoName: clampStr(data.claimedByNgoName || 'Verified NGO', FIELD_LIMITS.organizationName),
        volunteerId: params.volunteerId,
        volunteerName: clampStr(params.volunteerName, FIELD_LIMITS.displayName),
        pickupAddress: clampStr(data.pickupAddress, FIELD_LIMITS.pickupAddress),
        dropoffAddress: clampStr(resolvedDropoff, FIELD_LIMITS.address),
        city: clampStr(data.city, FIELD_LIMITS.city),
        status: 'Assigned',
        notes: clampStr(params.notes || 'Pickup task confirmed.', FIELD_LIMITS.assignmentNotes),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(donationRef, {
        status: 'Assigned',
        assignedVolunteerId: params.volunteerId,
        assignedVolunteerName: clampStr(params.volunteerName, FIELD_LIMITS.displayName),
        activeAssignmentId: assignmentId,
        updatedAt: serverTimestamp(),
      });
    });

    await sendNotification({
      recipientId: params.donation.donorId,
      title: `Volunteer assigned to ${params.donation.donationCode}`,
      message: `${params.volunteerName} is scheduled to pick up "${params.donation.title}".`,
      type: 'assignment',
      relatedId: params.donation.id,
    });
    if (params.donation.claimedByNgoId) {
      await sendNotification({
        recipientId: params.donation.claimedByNgoId,
        title: `Volunteer en route for ${params.donation.donationCode}`,
        message: `${params.volunteerName} accepted delivery for "${params.donation.title}".`,
        type: 'assignment',
        relatedId: params.donation.id,
      });
    }
    return assignmentId;
  } catch (error) {
    if (error instanceof Error && error.message.includes('volunteer')) throw error;
    handleFirestoreError(error, OperationType.WRITE, `volunteerAssignments/${assignmentId}`);
  }
}

export async function advanceVolunteerDeliveryStatus(params: {
  assignmentId: string;
  donationId: string;
  donationCode: string;
  donationTitle: string;
  donorId: string;
  ngoId: string;
  nextStatus: 'Picked Up' | 'Delivered';
  notes: string;
}): Promise<void> {
  const assignmentRef = doc(db, 'volunteerAssignments', params.assignmentId);
  const donationRef = doc(db, 'donations', params.donationId);

  try {
    await runTransaction(db, async (tx) => {
      const asgSnap = await tx.get(assignmentRef);
      if (!asgSnap.exists()) throw new Error('Assignment not found.');
      const cur = asgSnap.data().status as string;
      if (params.nextStatus === 'Picked Up' && cur !== 'Assigned') {
        throw new Error('Task must be Assigned before marking Picked Up.');
      }
      if (params.nextStatus === 'Delivered' && cur !== 'Picked Up') {
        throw new Error('Task must be Picked Up before marking Delivered.');
      }

      tx.update(assignmentRef, {
        status: params.nextStatus,
        notes: clampStr(params.notes, FIELD_LIMITS.assignmentNotes),
        updatedAt: serverTimestamp(),
      });

      tx.update(donationRef, {
        status: params.nextStatus,
        updatedAt: serverTimestamp(),
      });
    });

    const msg =
      params.nextStatus === 'Picked Up'
        ? `"${params.donationTitle}" (${params.donationCode}) has been picked up and is in transit.`
        : `"${params.donationTitle}" (${params.donationCode}) was delivered. Please confirm receipt in your NGO Portal.`;

    await sendNotification({
      recipientId: params.ngoId,
      title: `Delivery ${params.nextStatus}: ${params.donationCode}`,
      message: msg,
      type: 'assignment',
      relatedId: params.donationId,
    });
    await sendNotification({
      recipientId: params.donorId,
      title: `Delivery ${params.nextStatus}: ${params.donationCode}`,
      message: msg,
      type: 'assignment',
      relatedId: params.donationId,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('Task must be')) throw error;
    handleFirestoreError(error, OperationType.UPDATE, `volunteerAssignments/${params.assignmentId}`);
  }
}

export async function confirmReceiptAtomically(donation: Donation): Promise<void> {
  const donationRef = doc(db, 'donations', donation.id);
  const requestRef = donation.activeRequestId
    ? doc(db, 'donationRequests', donation.activeRequestId)
    : null;

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(donationRef);
      if (!snap.exists() || snap.data().status !== 'Delivered') {
        throw new Error('Donation must be marked Delivered before confirming receipt.');
      }
      tx.update(donationRef, {
        status: 'Completed',
        updatedAt: serverTimestamp(),
      });
      if (requestRef) {
        tx.update(requestRef, {
          status: 'Completed',
          updatedAt: serverTimestamp(),
        });
      }
    });

    await sendNotification({
      recipientId: donation.donorId,
      title: `Rescue completed: ${donation.donationCode}`,
      message: `${donation.claimedByNgoName} confirmed safe receipt of "${donation.title}". Thank you for rescuing ${donation.estimatedMeals} meals!`,
      type: 'donation',
      relatedId: donation.id,
    });
    if (donation.assignedVolunteerId) {
      await sendNotification({
        recipientId: donation.assignedVolunteerId,
        title: `Receipt confirmed: ${donation.donationCode}`,
        message: `${donation.claimedByNgoName} confirmed receipt of your delivery.`,
        type: 'assignment',
        relatedId: donation.id,
      });
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('Delivered')) throw error;
    handleFirestoreError(error, OperationType.UPDATE, `donations/${donation.id}`);
  }
}

export async function submitNgoVerificationDossier(
  user: UserProfile,
  existingVerification: NGOVerification | null,
  input: {
    organizationName: string;
    registrationNumber: string;
    address: string;
    city: string;
    contactPerson: string;
    documentName: string;
    documentType: string;
    documentSizeBytes: number;
    documentRefUrl: string;
  }
): Promise<void> {
  const batch = writeBatch(db);
  const verRef = doc(db, 'ngoVerifications', user.uid);
  const userRef = doc(db, 'users', user.uid);
  const pubRef = doc(db, 'publicProfiles', user.uid);

  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const historyEntry = existingVerification
    ? `${stamp} UTC — Resubmitted verification dossier (${clampStr(input.documentName, 60)})`
    : `${stamp} UTC — Submitted initial verification dossier (${clampStr(input.documentName, 60)})`;

  const nextHistory = [...(existingVerification?.history || []), historyEntry].slice(
    -FIELD_LIMITS.maxHistory
  );

  const payload = {
    ngoId: user.uid,
    organizationName: clampStr(input.organizationName, FIELD_LIMITS.organizationName),
    registrationNumber: clampStr(input.registrationNumber, FIELD_LIMITS.registrationNumber),
    address: clampStr(input.address, FIELD_LIMITS.address),
    city: clampStr(input.city, FIELD_LIMITS.city),
    contactPerson: clampStr(input.contactPerson, FIELD_LIMITS.contactPerson),
    documentName: clampStr(input.documentName, FIELD_LIMITS.documentName),
    documentType: clampStr(input.documentType || 'application/pdf', FIELD_LIMITS.documentType),
    documentSizeBytes: Math.max(0, Math.min(25000000, Math.round(input.documentSizeBytes || 0))),
    documentRefUrl: clampStr(input.documentRefUrl, FIELD_LIMITS.documentRefUrl),
    status: 'pending' as const,
    reviewNote: '',
    reviewedBy: null,
    history: nextHistory,
    updatedAt: serverTimestamp(),
  };

  if (existingVerification) {
    batch.update(verRef, payload);
  } else {
    batch.set(verRef, {
      ...payload,
      createdAt: serverTimestamp(),
    });
  }

  batch.update(userRef, {
    ngoVerificationStatus: 'pending',
    organizationName: payload.organizationName,
    city: payload.city,
    address: payload.address,
    updatedAt: serverTimestamp(),
  });

  batch.update(pubRef, {
    ngoVerificationStatus: 'pending',
    organizationOrBusiness: payload.organizationName,
    city: payload.city,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `ngoVerifications/${user.uid}`);
  }
}

export async function reviewNgoVerificationAdmin(params: {
  verification: NGOVerification;
  adminUid: string;
  decision: 'approved' | 'rejected';
  reviewNote: string;
}): Promise<void> {
  const batch = writeBatch(db);
  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const note = clampStr(params.reviewNote, FIELD_LIMITS.reviewNote);
  const historyEntry = `${stamp} UTC — Admin ${params.decision} dossier${note ? `: ${note.slice(0, 90)}` : ''}`;
  const nextHistory = [...(params.verification.history || []), historyEntry].slice(
    -FIELD_LIMITS.maxHistory
  );

  batch.update(doc(db, 'ngoVerifications', params.verification.ngoId), {
    status: params.decision,
    reviewNote: note,
    reviewedBy: params.adminUid,
    history: nextHistory,
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', params.verification.ngoId), {
    ngoVerificationStatus: params.decision,
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'publicProfiles', params.verification.ngoId), {
    ngoVerificationStatus: params.decision,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    await sendNotification({
      recipientId: params.verification.ngoId,
      title:
        params.decision === 'approved'
          ? 'NGO Verification Approved'
          : 'NGO Verification Needs Revision',
      message:
        params.decision === 'approved'
          ? `${params.verification.organizationName} is now verified and can claim surplus food donations.`
          : `Your verification dossier was rejected${note ? `: ${note}` : '. Please update and resubmit.'}`,
      type: 'verification',
      relatedId: params.verification.ngoId,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `ngoVerifications/${params.verification.ngoId}`);
  }
}

export async function toggleUserAccountStatusAdmin(uid: string, nextActive: boolean): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', uid), {
    isActive: nextActive,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'publicProfiles', uid), {
    isActive: nextActive,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function submitPostCompletionFeedback(params: {
  donation: Donation;
  reviewer: UserProfile;
  targetUserId: string;
  targetUserName: string;
  rating: number;
  comment: string;
}): Promise<void> {
  const feedbackId = `${params.donation.id}_${params.reviewer.uid}`;
  try {
    await setDoc(doc(db, 'feedback', feedbackId), {
      donationId: params.donation.id,
      donationCode: params.donation.donationCode,
      reviewerId: params.reviewer.uid,
      reviewerName: clampStr(params.reviewer.displayName, FIELD_LIMITS.displayName),
      reviewerRole: params.reviewer.role,
      targetUserId: params.targetUserId,
      targetUserName: clampStr(params.targetUserName, FIELD_LIMITS.displayName),
      rating: Math.max(1, Math.min(5, Math.round(params.rating))),
      comment: clampStr(params.comment, FIELD_LIMITS.feedbackComment),
      isFlagged: false,
      moderationNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `feedback/${feedbackId}`);
  }
}

export async function moderateFeedbackAdmin(
  feedbackId: string,
  isFlagged: boolean,
  moderationNote: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'feedback', feedbackId), {
      isFlagged,
      moderationNote: clampStr(moderationNote, FIELD_LIMITS.moderationNote),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `feedback/${feedbackId}`);
  }
}

export async function submitSafetyReport(params: {
  reporter: UserProfile;
  targetType: ReportTargetType;
  targetId: string;
  targetLabel: string;
  reason: ReportReason;
  details: string;
}): Promise<void> {
  const reportId = createRandomId('rep');
  try {
    await setDoc(doc(db, 'reports', reportId), {
      reporterId: params.reporter.uid,
      reporterName: clampStr(params.reporter.displayName, FIELD_LIMITS.displayName),
      targetType: params.targetType,
      targetId: clampStr(params.targetId, 128),
      targetLabel: clampStr(params.targetLabel, 160),
      reason: params.reason,
      details: clampStr(params.details, FIELD_LIMITS.reportDetails),
      status: 'open',
      adminNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reports/${reportId}`);
  }
}

export async function updateReportStatusAdmin(
  reportId: string,
  status: ReportStatus,
  adminNote: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'reports', reportId), {
      status,
      adminNote: clampStr(adminNote, FIELD_LIMITS.reportAdminNote),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reports/${reportId}`);
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), {
      isRead: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function markAllNotificationsRead(notificationIds: string[]): Promise<void> {
  if (notificationIds.length === 0) return;
  const batch = writeBatch(db);
  for (const id of notificationIds.slice(0, 50)) {
    batch.update(doc(db, 'notifications', id), { isRead: true });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifications');
  }
}

/**
 * Guarded, Admin-Triggered Demo Seeding (<= 8 realistic records).
 * Never runs automatically on mount; only runs when Admin clicks "Seed Sample Data".
 */
export async function seedSampleRescueData(adminUser: UserProfile): Promise<number> {
  // Check if sample records already exist
  const existingCheck = await getDocs(
    query(collection(db, 'donations'), where('donationCode', '==', 'FB-2026-DEMO1'), limit(1))
  );
  if (!existingCheck.empty) {
    return 0;
  }

  const batch = writeBatch(db);
  const nowMs = Date.now();
  const hr = 3600 * 1000;

  const sampleDonations = [
    {
      id: 'don_demo_01',
      donationCode: 'FB-2026-DEMO1',
      donorId: adminUser.uid,
      donorName: 'Saffron Hearth Kitchen',
      title: 'Warm Lentil Curry & Basmati Rice Trays',
      description: 'Freshly prepared buffet surplus from corporate lunch service, sealed in insulated hotel pans.',
      category: 'Cooked Meals',
      quantity: 6,
      unit: 'trays',
      estimatedMeals: 75,
      dietaryType: 'Vegetarian',
      allergens: ['Dairy'],
      storageInstructions: 'Keep hot above 60C or refrigerate within 90 minutes.',
      preparedAt: Timestamp.fromDate(new Date(nowMs - 1.5 * hr)),
      expiresAt: Timestamp.fromDate(new Date(nowMs + 4.5 * hr)),
      pickupAddress: '48 Residency Road, Kitchen Loading Bay B',
      city: 'Bengaluru',
      status: 'Available',
      claimedByNgoId: null,
      claimedByNgoName: null,
      activeRequestId: null,
      assignedVolunteerId: null,
      assignedVolunteerName: null,
      activeAssignmentId: null,
    },
    {
      id: 'don_demo_02',
      donationCode: 'FB-2026-DEMO2',
      donorId: adminUser.uid,
      donorName: 'Hearthstone Artisan Bakery',
      title: 'Day-End Sourdough Loaves & Whole-Wheat Rolls',
      description: 'Unsold morning bake in food-grade parchment bags. Ideal for breakfast shelter service.',
      category: 'Bakery & Bread',
      quantity: 32,
      unit: 'kg',
      estimatedMeals: 90,
      dietaryType: 'Vegan',
      allergens: ['Gluten / Wheat', 'Sesame'],
      storageInstructions: 'Store cool and dry; consume within 24 hours.',
      preparedAt: Timestamp.fromDate(new Date(nowMs - 4 * hr)),
      expiresAt: Timestamp.fromDate(new Date(nowMs + 14 * hr)),
      pickupAddress: '112 Indiranagar 100ft Rd, Rear Counter',
      city: 'Bengaluru',
      status: 'Available',
      claimedByNgoId: null,
      claimedByNgoName: null,
      activeRequestId: null,
      assignedVolunteerId: null,
      assignedVolunteerName: null,
      activeAssignmentId: null,
    },
    {
      id: 'don_demo_03',
      donationCode: 'FB-2026-DEMO3',
      donorId: adminUser.uid,
      donorName: 'Northside Hostel Mess',
      title: 'Packed Chickpea Grain Bowls & Flatbreads',
      description: 'Individually portioned compostable bowls prepared for evening conference attendees who cancelled.',
      category: 'Catering Surplus',
      quantity: 45,
      unit: 'meals',
      estimatedMeals: 45,
      dietaryType: 'Vegan',
      allergens: ['Gluten / Wheat'],
      storageInstructions: 'Refrigerate at 4C; reheat thoroughly before serving.',
      preparedAt: Timestamp.fromDate(new Date(nowMs - 2 * hr)),
      expiresAt: Timestamp.fromDate(new Date(nowMs + 5 * hr)),
      pickupAddress: 'Campus Block C Dining Hall, Koramangala',
      city: 'Bengaluru',
      status: 'Approved',
      claimedByNgoId: 'ngo_demo_hope',
      claimedByNgoName: 'Hope Table Community Kitchen',
      activeRequestId: 'req_demo_03',
      assignedVolunteerId: null,
      assignedVolunteerName: null,
      activeAssignmentId: null,
    },
    {
      id: 'don_demo_04',
      donationCode: 'FB-2026-DEMO4',
      donorId: adminUser.uid,
      donorName: 'GreenGrocer Wholesale Co.',
      title: 'Grade-B Organic Carrots, Spinach & Tomatoes',
      description: 'Cosmetically imperfect farm crates sorted this morning, crisp and ready for community soup kitchens.',
      category: 'Fresh Produce',
      quantity: 8,
      unit: 'boxes',
      estimatedMeals: 140,
      dietaryType: 'Vegan',
      allergens: [],
      storageInstructions: 'Keep chilled below 8C; wash before preparation.',
      preparedAt: Timestamp.fromDate(new Date(nowMs - 6 * hr)),
      expiresAt: Timestamp.fromDate(new Date(nowMs + 36 * hr)),
      pickupAddress: '19 Yeshwantpur Produce Depot, Gate 3',
      city: 'Bengaluru',
      status: 'Completed',
      claimedByNgoId: 'ngo_demo_hope',
      claimedByNgoName: 'Hope Table Community Kitchen',
      activeRequestId: 'req_demo_04',
      assignedVolunteerId: 'vol_demo_ravi',
      assignedVolunteerName: 'Ravi Verma',
      activeAssignmentId: 'asg_demo_04',
    },
    {
      id: 'don_demo_05',
      donationCode: 'FB-2026-DEMO5',
      donorId: adminUser.uid,
      donorName: 'Cedar Bistro & Cafe',
      title: 'Roasted Vegetable Pasta & Herb Focaccia',
      description: 'End-of-brunch catering surplus packaged in sealed foil trays with prep time labels.',
      category: 'Cooked Meals',
      quantity: 5,
      unit: 'trays',
      estimatedMeals: 60,
      dietaryType: 'Vegetarian',
      allergens: ['Gluten / Wheat', 'Dairy'],
      storageInstructions: 'Keep chilled at 4C and serve within 6 hours.',
      preparedAt: Timestamp.fromDate(new Date(nowMs - 10 * hr)),
      expiresAt: Timestamp.fromDate(new Date(nowMs - 2 * hr)),
      pickupAddress: '74 Church Street, Side Alley Entrance',
      city: 'Bengaluru',
      status: 'Completed',
      claimedByNgoId: 'ngo_demo_annam',
      claimedByNgoName: 'Annam Relief Foundation',
      activeRequestId: 'req_demo_05',
      assignedVolunteerId: 'vol_demo_ravi',
      assignedVolunteerName: 'Ravi Verma',
      activeAssignmentId: 'asg_demo_05',
    },
    {
      id: 'don_demo_06',
      donationCode: 'FB-2026-DEMO6',
      donorId: adminUser.uid,
      donorName: 'Metro Event Caterers',
      title: 'Sealed Milk Cartons & Yogurt Cups',
      description: 'Unopened chilled dairy packs from summit hospitality lounge, 5 days before best-by date.',
      category: 'Dairy & Beverages',
      quantity: 28,
      unit: 'liters',
      estimatedMeals: 110,
      dietaryType: 'Vegetarian',
      allergens: ['Dairy'],
      storageInstructions: 'Strict cold-chain transport required (2C-4C).',
      preparedAt: Timestamp.fromDate(new Date(nowMs - 3 * hr)),
      expiresAt: Timestamp.fromDate(new Date(nowMs + 18 * hr)),
      pickupAddress: 'BIEC Hospitality Gate 2, Tumkur Road',
      city: 'Bengaluru',
      status: 'Available',
      claimedByNgoId: null,
      claimedByNgoName: null,
      activeRequestId: null,
      assignedVolunteerId: null,
      assignedVolunteerName: null,
      activeAssignmentId: null,
    },
  ];

  for (const item of sampleDonations) {
    const { id, ...fields } = item;
    batch.set(doc(db, 'donations', id), {
      ...fields,
      safetyAcknowledged: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // Seed one pending NGO verification dossier for Admin review demonstration
  batch.set(doc(db, 'ngoVerifications', 'ngo_demo_pending'), {
    ngoId: 'ngo_demo_pending',
    organizationName: 'Seva Nourish Collective',
    registrationNumber: 'NGO-KA-2021-88412',
    address: '214 Jayanagar 4th Block, Community Wing',
    city: 'Bengaluru',
    contactPerson: 'Meera Nair',
    documentName: 'Seva_Nourish_80G_Registration_Certificate.pdf',
    documentType: 'application/pdf',
    documentSizeBytes: 1420800,
    documentRefUrl: 'https://ngo-registry.example.org/verify/NGO-KA-2021-88412',
    status: 'pending',
    reviewNote: '',
    reviewedBy: null,
    history: ['2026-12-13 09:15 UTC — Submitted initial verification dossier (Seva_Nourish_80G_Registration_Certificate.pdf)'],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Seed matching NGO user profile so Admin approval syncs seamlessly
  batch.set(doc(db, 'users', 'ngo_demo_pending'), {
    uid: 'ngo_demo_pending',
    email: 'meera@sevanourish.org',
    displayName: 'Meera Nair',
    photoURL: '',
    role: 'ngo',
    phone: '+91 98450 11223',
    city: 'Bengaluru',
    address: '214 Jayanagar 4th Block, Community Wing',
    isActive: true,
    businessName: '',
    businessType: '',
    organizationName: 'Seva Nourish Collective',
    ngoVerificationStatus: 'pending',
    volunteerAvailable: false,
    vehicleType: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'publicProfiles', 'ngo_demo_pending'), {
    uid: 'ngo_demo_pending',
    displayName: 'Meera Nair',
    role: 'ngo',
    city: 'Bengaluru',
    organizationOrBusiness: 'Seva Nourish Collective',
    ngoVerificationStatus: 'pending',
    volunteerAvailable: false,
    vehicleType: '',
    isActive: true,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return sampleDonations.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'donations');
  }
}
