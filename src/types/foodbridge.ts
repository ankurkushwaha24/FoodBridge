import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'donor' | 'ngo' | 'volunteer' | 'admin';
export type NgoVerificationStatus = 'unverified' | 'pending' | 'approved' | 'rejected';

export type DonationCategory =
  | 'Cooked Meals'
  | 'Bakery & Bread'
  | 'Fresh Produce'
  | 'Packaged Goods'
  | 'Dairy & Beverages'
  | 'Catering Surplus';

export type DonationUnit = 'meals' | 'kg' | 'trays' | 'boxes' | 'liters';
export type DietaryType = 'Vegetarian' | 'Vegan' | 'Non-Vegetarian' | 'Mixed';

export type DonationStatus =
  | 'Available'
  | 'Requested'
  | 'Approved'
  | 'Assigned'
  | 'Picked Up'
  | 'Delivered'
  | 'Completed'
  | 'Expired'
  | 'Cancelled';

export type RequestStatus = 'Pending' | 'Approved' | 'Rejected' | 'Cancelled' | 'Completed';
export type AssignmentStatus = 'Assigned' | 'Picked Up' | 'Delivered' | 'Cancelled';
export type NotificationType = 'donation' | 'request' | 'assignment' | 'verification' | 'report' | 'system';
export type ReportTargetType = 'donation' | 'user' | 'delivery';
export type ReportReason =
  | 'Food Safety Concern'
  | 'No-Show Pickup'
  | 'Misleading Listing'
  | 'Inappropriate Conduct'
  | 'Other';
export type ReportStatus = 'open' | 'investigating' | 'resolved' | 'dismissed';

export const DONATION_CATEGORIES: DonationCategory[] = [
  'Cooked Meals',
  'Bakery & Bread',
  'Fresh Produce',
  'Packaged Goods',
  'Dairy & Beverages',
  'Catering Surplus',
];

export const DONATION_UNITS: DonationUnit[] = ['meals', 'kg', 'trays', 'boxes', 'liters'];
export const DIETARY_TYPES: DietaryType[] = ['Vegetarian', 'Vegan', 'Non-Vegetarian', 'Mixed'];
export const COMMON_ALLERGENS = [
  'Dairy',
  'Gluten / Wheat',
  'Peanuts',
  'Tree Nuts',
  'Soy',
  'Eggs',
  'Sesame',
  'Shellfish',
];

export const REPORT_REASONS: ReportReason[] = [
  'Food Safety Concern',
  'No-Show Pickup',
  'Misleading Listing',
  'Inappropriate Conduct',
  'Other',
];

export const LIFECYCLE_STEPS: DonationStatus[] = [
  'Available',
  'Requested',
  'Approved',
  'Assigned',
  'Picked Up',
  'Delivered',
  'Completed',
];

// Synchronized verbatim with firebase-blueprint.json maxLength & pattern constraints
export const FIELD_LIMITS = {
  displayName: 120,
  phone: 30,
  city: 80,
  address: 250,
  businessName: 120,
  businessType: 60,
  organizationName: 140,
  vehicleType: 60,
  title: 140,
  description: 1000,
  storageInstructions: 300,
  pickupAddress: 250,
  pickupNote: 400,
  decisionNote: 400,
  assignmentNotes: 400,
  registrationNumber: 80,
  contactPerson: 120,
  documentName: 160,
  documentType: 80,
  documentRefUrl: 400,
  reviewNote: 500,
  notificationTitle: 140,
  notificationMessage: 400,
  feedbackComment: 600,
  moderationNote: 300,
  reportDetails: 1000,
  reportAdminNote: 500,
  maxAllergens: 10,
  maxHistory: 20,
} as const;

export const DONATION_CODE_REGEX = /^FB-[0-9]{4}-[A-Z0-9]{4,8}$/;
export const BOOTSTRAPPED_ADMIN_EMAIL = 'ankurkush2008@gmail.com';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  role: UserRole;
  phone: string;
  city: string;
  address: string;
  isActive: boolean;
  businessName: string;
  businessType: string;
  organizationName: string;
  ngoVerificationStatus: NgoVerificationStatus;
  volunteerAvailable: boolean;
  vehicleType: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface PublicProfile {
  uid: string;
  displayName: string;
  role: UserRole;
  city: string;
  organizationOrBusiness: string;
  ngoVerificationStatus: NgoVerificationStatus;
  volunteerAvailable: boolean;
  vehicleType: string;
  isActive: boolean;
  updatedAt: Timestamp | null;
}

export interface Donation {
  id: string;
  donationCode: string;
  donorId: string;
  donorName: string;
  title: string;
  description: string;
  category: DonationCategory;
  quantity: number;
  unit: DonationUnit;
  estimatedMeals: number;
  dietaryType: DietaryType;
  allergens: string[];
  storageInstructions: string;
  preparedAt: Timestamp;
  expiresAt: Timestamp;
  pickupAddress: string;
  city: string;
  status: DonationStatus;
  claimedByNgoId: string | null;
  claimedByNgoName: string | null;
  activeRequestId: string | null;
  assignedVolunteerId: string | null;
  assignedVolunteerName: string | null;
  activeAssignmentId: string | null;
  safetyAcknowledged: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface DonationRequest {
  id: string;
  donationId: string;
  donationCode: string;
  donationTitle: string;
  donorId: string;
  donorName: string;
  ngoId: string;
  ngoName: string;
  dropoffAddress: string;
  pickupNote: string;
  status: RequestStatus;
  decisionNote: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface VolunteerAssignment {
  id: string;
  donationId: string;
  donationCode: string;
  donationTitle: string;
  requestId: string;
  donorId: string;
  donorName: string;
  ngoId: string;
  ngoName: string;
  volunteerId: string;
  volunteerName: string;
  pickupAddress: string;
  dropoffAddress: string;
  city: string;
  status: AssignmentStatus;
  notes: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface NGOVerification {
  id: string;
  ngoId: string;
  organizationName: string;
  registrationNumber: string;
  address: string;
  city: string;
  contactPerson: string;
  documentName: string;
  documentType: string;
  documentSizeBytes: number;
  documentRefUrl: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewNote: string;
  reviewedBy: string | null;
  history: string[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface AppNotification {
  id: string;
  recipientId: string;
  senderId: string;
  title: string;
  message: string;
  type: NotificationType;
  relatedId: string;
  isRead: boolean;
  createdAt: Timestamp;
}

export interface FeedbackRecord {
  id: string;
  donationId: string;
  donationCode: string;
  reviewerId: string;
  reviewerName: string;
  reviewerRole: UserRole;
  targetUserId: string;
  targetUserName: string;
  rating: number;
  comment: string;
  isFlagged: boolean;
  moderationNote: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface SafetyReport {
  id: string;
  reporterId: string;
  reporterName: string;
  targetType: ReportTargetType;
  targetId: string;
  targetLabel: string;
  reason: ReportReason;
  details: string;
  status: ReportStatus;
  adminNote: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export function clampStr(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function generateDonationCode(): string {
  const year = new Date().getFullYear();
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 5; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `FB-${year}-${suffix}`;
}

export function toDate(ts: Timestamp | Date | null | undefined): Date | null {
  if (!ts) return null;
  if (ts instanceof Date) return ts;
  if (typeof ts.toDate === 'function') return ts.toDate();
  return null;
}

export function formatDateTime(ts: Timestamp | Date | null | undefined): string {
  const date = toDate(ts);
  if (!date) return '—';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function getTimeRemainingLabel(expiresAt: Timestamp | Date | null | undefined): {
  label: string;
  expired: boolean;
  urgent: boolean;
} {
  const date = toDate(expiresAt);
  if (!date) return { label: 'Unknown deadline', expired: false, urgent: false };
  const diffMs = date.getTime() - Date.now();
  if (diffMs <= 0) {
    return { label: 'Collection window expired', expired: true, urgent: true };
  }
  const totalMinutes = Math.floor(diffMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    return { label: `${days}d ${hours % 24}h left`, expired: false, urgent: false };
  }
  if (hours > 0) {
    return { label: `${hours}h ${minutes}m left`, expired: false, urgent: hours < 2 };
  }
  return { label: `${Math.max(1, minutes)}m left`, expired: false, urgent: true };
}

export function isDonationExpired(donation: Pick<Donation, 'expiresAt' | 'status'>): boolean {
  if (donation.status === 'Expired') return true;
  const date = toDate(donation.expiresAt);
  if (!date) return false;
  return date.getTime() <= Date.now();
}

export function getStatusTone(status: string): string {
  switch (status) {
    case 'Available':
    case 'Completed':
    case 'Approved':
    case 'approved':
    case 'Delivered':
    case 'resolved':
      return 'text-emerald-700';
    case 'Requested':
    case 'Pending':
    case 'pending':
    case 'Assigned':
    case 'Picked Up':
    case 'investigating':
      return 'text-amber-700';
    case 'Expired':
    case 'Cancelled':
    case 'Rejected':
    case 'rejected':
    case 'open':
      return 'text-red-700';
    default:
      return 'text-slate-600';
  }
}
