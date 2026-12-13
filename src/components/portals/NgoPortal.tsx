import React, { useEffect, useMemo, useState } from 'react';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  Search,
  ShieldCheck,
  Clock,
  MapPin,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Eye,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  cancelClaimRequestAtomically,
  claimDonationAtomically,
  confirmReceiptAtomically,
  markDonationExpired,
  submitNgoVerificationDossier,
} from '../../services/foodbridgeService';
import {
  DIETARY_TYPES,
  DONATION_CATEGORIES,
  FIELD_LIMITS,
  formatDateTime,
  getStatusTone,
  getTimeRemainingLabel,
  isDonationExpired,
  type Donation,
  type DonationRequest,
  type NGOVerification,
} from '../../types/foodbridge';

export type NgoTab = 'discover' | 'claims' | 'verification' | 'profile';

interface NgoPortalProps {
  activeTab: NgoTab;
  onChangeTab: (tab: NgoTab) => void;
  onInspectDonation: (donation: Donation) => void;
  onLeaveFeedback: (donation: Donation) => void;
  onReportDonation: (donation: Donation) => void;
}

export function NgoPortal({
  activeTab,
  onChangeTab,
  onInspectDonation,
  onLeaveFeedback,
  onReportDonation,
}: NgoPortalProps) {
  const { profile, authReady } = useAuth();
  const { toast } = useToast();

  const [availableDonations, setAvailableDonations] = useState<Donation[]>([]);
  const [claimedDonations, setClaimedDonations] = useState<Donation[]>([]);
  const [myRequests, setMyRequests] = useState<DonationRequest[]>([]);
  const [verification, setVerification] = useState<NGOVerification | null>(null);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [dietFilter, setDietFilter] = useState('all');

  // Claim modal state
  const [claimTarget, setClaimTarget] = useState<Donation | null>(null);
  const [dropoffAddress, setDropoffAddress] = useState(profile?.address || '');
  const [pickupNote, setPickupNote] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Verification form state
  const [orgName, setOrgName] = useState(profile?.organizationName || '');
  const [regNumber, setRegNumber] = useState('');
  const [orgAddress, setOrgAddress] = useState(profile?.address || '');
  const [orgCity, setOrgCity] = useState(profile?.city || '');
  const [contactPerson, setContactPerson] = useState(profile?.displayName || '');
  const [docName, setDocName] = useState('');
  const [docType, setDocType] = useState('application/pdf');
  const [docSize, setDocSize] = useState(0);
  const [docRefUrl, setDocRefUrl] = useState('');
  const [submittingVer, setSubmittingVer] = useState(false);

  const uid = profile?.uid;
  const isVerified = profile?.ngoVerificationStatus === 'approved';

  useEffect(() => {
    if (!authReady || !uid) return;
    setLoading(true);

    const unsubAvail = onSnapshot(
      query(collection(db, 'donations'), where('status', '==', 'Available'), limit(60)),
      (snap) => {
        const rows = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Donation, 'id'>) }))
          .sort((a, b) => (a.expiresAt?.toMillis?.() || 0) - (b.expiresAt?.toMillis?.() || 0));
        setAvailableDonations(rows);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'donations');
      }
    );

    const unsubClaimed = onSnapshot(
      query(collection(db, 'donations'), where('claimedByNgoId', '==', uid), limit(50)),
      (snap) => {
        const rows = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Donation, 'id'>) }))
          .sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0));
        setClaimedDonations(rows);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'donations')
    );

    const unsubReq = onSnapshot(
      query(collection(db, 'donationRequests'), where('ngoId', '==', uid), limit(50)),
      (snap) => {
        const rows = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<DonationRequest, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        setMyRequests(rows);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'donationRequests')
    );

    const unsubVer = onSnapshot(
      doc(db, 'ngoVerifications', uid),
      (snap) => {
        if (snap.exists()) {
          const v = { id: snap.id, ...(snap.data() as Omit<NGOVerification, 'id'>) };
          setVerification(v);
          setOrgName(v.organizationName);
          setRegNumber(v.registrationNumber);
          setOrgAddress(v.address);
          setOrgCity(v.city);
          setContactPerson(v.contactPerson);
          setDocName(v.documentName);
          setDocType(v.documentType);
          setDocSize(v.documentSizeBytes);
          setDocRefUrl(v.documentRefUrl);
        } else {
          setVerification(null);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `ngoVerifications/${uid}`)
    );

    return () => {
      unsubAvail();
      unsubClaimed();
      unsubReq();
      unsubVer();
    };
  }, [authReady, uid]);

  const filteredAvailable = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    return availableDonations.filter((d) => {
      if (categoryFilter !== 'all' && d.category !== categoryFilter) return false;
      if (dietFilter !== 'all' && d.dietaryType !== dietFilter) return false;
      if (!term) return true;
      return (
        d.title.toLowerCase().includes(term) ||
        d.donorName.toLowerCase().includes(term) ||
        d.city.toLowerCase().includes(term) ||
        d.donationCode.toLowerCase().includes(term)
      );
    });
  }, [availableDonations, categoryFilter, dietFilter, searchQuery]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocName(file.name);
    setDocType(file.type || 'application/pdf');
    setDocSize(file.size);
  };

  const handleSubmitVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (!docName.trim()) {
      toast('Please attach or enter your registration document filename.', 'error');
      return;
    }
    setSubmittingVer(true);
    try {
      await submitNgoVerificationDossier(profile, verification, {
        organizationName: orgName,
        registrationNumber: regNumber,
        address: orgAddress,
        city: orgCity,
        contactPerson,
        documentName: docName,
        documentType: docType,
        documentSizeBytes: docSize,
        documentRefUrl: docRefUrl,
      });
      toast(
        'Verification dossier submitted',
        'success',
        'Platform administrators will review your private registration records.'
      );
    } catch (error) {
      toast('Submission failed', 'error', error instanceof Error ? error.message : '');
    } finally {
      setSubmittingVer(false);
    }
  };

  const handleAtomicClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!claimTarget || !profile) return;
    if (dropoffAddress.trim().length < 4) {
      toast('Please enter a valid dropoff address for volunteer delivery.', 'error');
      return;
    }
    setBusyId(claimTarget.id);
    try {
      await claimDonationAtomically({
        donationId: claimTarget.id,
        ngo: profile,
        dropoffAddress,
        pickupNote,
      });
      toast(
        'Claim reserved atomically',
        'success',
        `${claimTarget.donationCode} is now reserved awaiting donor approval.`
      );
      setClaimTarget(null);
      setPickupNote('');
      onChangeTab('claims');
    } catch (error) {
      toast('Claim blocked', 'error', error instanceof Error ? error.message : '');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelRequest = async (reqItem: DonationRequest) => {
    setBusyId(reqItem.id);
    try {
      await cancelClaimRequestAtomically(reqItem);
      toast('Claim withdrawn', 'info', `${reqItem.donationCode} returned to Available.`);
    } catch (error) {
      toast('Could not cancel claim', 'error', error instanceof Error ? error.message : '');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReceipt = async (d: Donation) => {
    setBusyId(d.id);
    try {
      await confirmReceiptAtomically(d);
      toast(
        'Receipt confirmed',
        'success',
        `${d.donationCode} marked Completed (${d.estimatedMeals} meals rescued).`
      );
    } catch (error) {
      toast('Confirmation failed', 'error', error instanceof Error ? error.message : '');
    } finally {
      setBusyId(null);
    }
  };

  if (activeTab === 'verification') {
    const canSubmit = !verification || verification.status === 'rejected';
    return (
      <div className="max-w-3xl space-y-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900">NGO Verification Dossier</h2>
          <p className="mt-1 text-sm text-slate-600">
            Verification records are stored privately and accessible only to your organization and
            platform administrators.
          </p>
        </div>

        {/* Status Summary */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            {isVerified ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            ) : (
              <ShieldCheck className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            )}
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Verification Status:{' '}
                <span className={`capitalize ${getStatusTone(profile?.ngoVerificationStatus || '')}`}>
                  {profile?.ngoVerificationStatus || 'unverified'}
                </span>
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                {isVerified
                  ? 'Your organization is approved to reserve and claim surplus food listings.'
                  : profile?.ngoVerificationStatus === 'pending'
                    ? 'Your dossier is currently in the Admin review queue.'
                    : profile?.ngoVerificationStatus === 'rejected'
                      ? `Revision needed: ${verification?.reviewNote || 'Please update registration details and resubmit.'}`
                      : 'Submit your nonprofit registration details below to unlock atomic donation claims.'}
              </p>
            </div>
          </div>
        </div>

        <form
          onSubmit={handleSubmitVerification}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ver-org" className="block text-xs font-medium text-slate-700 mb-1.5">
                Legal Organization Name *
              </label>
              <input
                id="ver-org"
                type="text"
                required
                disabled={!canSubmit}
                maxLength={FIELD_LIMITS.organizationName}
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
              />
            </div>

            <div>
              <label htmlFor="ver-reg" className="block text-xs font-medium text-slate-700 mb-1.5">
                Charity / NGO Registration Number *
              </label>
              <input
                id="ver-reg"
                type="text"
                required
                disabled={!canSubmit}
                minLength={3}
                maxLength={FIELD_LIMITS.registrationNumber}
                value={regNumber}
                onChange={(e) => setRegNumber(e.target.value)}
                placeholder="e.g. NGO-KA-2023-44291"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg disabled:bg-slate-50"
              />
            </div>

            <div>
              <label htmlFor="ver-contact" className="block text-xs font-medium text-slate-700 mb-1.5">
                Authorized Contact Person *
              </label>
              <input
                id="ver-contact"
                type="text"
                required
                disabled={!canSubmit}
                maxLength={FIELD_LIMITS.contactPerson}
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
              />
            </div>

            <div>
              <label htmlFor="ver-city" className="block text-xs font-medium text-slate-700 mb-1.5">
                City *
              </label>
              <input
                id="ver-city"
                type="text"
                required
                disabled={!canSubmit}
                maxLength={FIELD_LIMITS.city}
                value={orgCity}
                onChange={(e) => setOrgCity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="ver-addr" className="block text-xs font-medium text-slate-700 mb-1.5">
                Registered Kitchen / Center Address *
              </label>
              <input
                id="ver-addr"
                type="text"
                required
                disabled={!canSubmit}
                minLength={4}
                maxLength={FIELD_LIMITS.address}
                value={orgAddress}
                onChange={(e) => setOrgAddress(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Registration Certificate File (PDF / Image Metadata) *
              </label>
              {canSubmit && (
                <label className="flex items-center justify-center gap-2 px-4 py-4 border border-dashed border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer text-xs text-slate-600 mb-2">
                  <Upload className="w-4 h-4 text-slate-400" />
                  <span>
                    {docName
                      ? `Selected: ${docName} (${Math.max(1, Math.round(docSize / 1024))} KB)`
                      : 'Choose registration certificate PDF or image'}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              )}
              <input
                type="text"
                disabled={!canSubmit}
                maxLength={FIELD_LIMITS.documentName}
                value={docName}
                onChange={(e) => setDocName(e.target.value)}
                placeholder="Or enter official certificate filename (e.g. 80G_Trust_Deed.pdf)"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg disabled:bg-slate-50"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="ver-url" className="block text-xs font-medium text-slate-700 mb-1.5">
                Public Registry Verification Link (Optional)
              </label>
              <input
                id="ver-url"
                type="url"
                disabled={!canSubmit}
                maxLength={FIELD_LIMITS.documentRefUrl}
                value={docRefUrl}
                onChange={(e) => setDocRefUrl(e.target.value)}
                placeholder="https://registry.example.org/charity/..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
              />
            </div>
          </div>

          {canSubmit && (
            <div className="pt-4 border-t border-slate-200 flex justify-end">
              <button
                type="submit"
                disabled={submittingVer}
                className="px-5 py-2 text-sm font-semibold text-white bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {submittingVer
                  ? 'Submitting...'
                  : verification
                    ? 'Resubmit Dossier for Review'
                    : 'Submit Verification Dossier'}
              </button>
            </div>
          )}
        </form>

        {verification && verification.history.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">Audit History</h3>
            <ul className="space-y-2 text-xs text-slate-600 font-mono">
              {verification.history.map((entry, idx) => (
                <li key={idx} className="pb-2 border-b border-slate-100 last:border-0 last:pb-0">
                  {entry}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  }

  if (activeTab === 'claims') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900">My Claims & Incoming Deliveries</h2>
          <p className="mt-1 text-sm text-slate-600">
            Track donor approvals, volunteer pickups, and confirm safe receipt once food arrives.
          </p>
        </div>

        {claimedDonations.length === 0 && myRequests.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <p className="text-base font-semibold text-slate-900">No active claims yet</p>
            <p className="mt-1 text-sm text-slate-600">
              Browse available surplus donations to make your first atomic reservation.
            </p>
            <button
              type="button"
              onClick={() => onChangeTab('discover')}
              className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg cursor-pointer"
            >
              Browse Available Surplus
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {claimedDonations.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-200">
                {claimedDonations.map((d) => {
                  const linkedReq = myRequests.find((r) => r.id === d.activeRequestId);
                  return (
                    <div
                      key={d.id}
                      className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 text-xs">
                          <span className="font-mono text-slate-500">{d.donationCode}</span>
                          <span aria-hidden="true">·</span>
                          <span className={`font-semibold ${getStatusTone(d.status)}`}>
                            {d.status}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-slate-600">
                            {d.quantity} {d.unit} (~{d.estimatedMeals} meals)
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900">{d.title}</p>
                        <p className="text-xs text-slate-600">
                          Donor: {d.donorName} · Pickup: {d.pickupAddress}
                          {d.assignedVolunteerName ? ` · Volunteer: ${d.assignedVolunteerName}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onInspectDonation(d)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Details
                        </button>
                        {d.status === 'Requested' && linkedReq && (
                          <button
                            type="button"
                            disabled={busyId === linkedReq.id}
                            onClick={() => handleCancelRequest(linkedReq)}
                            className="px-3 py-1.5 text-xs font-medium text-red-700 border border-slate-200 hover:bg-red-50 rounded-md cursor-pointer"
                          >
                            Cancel Claim
                          </button>
                        )}
                        {d.status === 'Delivered' && (
                          <button
                            type="button"
                            disabled={busyId === d.id}
                            onClick={() => handleConfirmReceipt(d)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-md cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Confirm Receipt
                          </button>
                        )}
                        {d.status === 'Completed' && (
                          <button
                            type="button"
                            onClick={() => onLeaveFeedback(d)}
                            className="px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
                          >
                            Leave Feedback
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onReportDonation(d)}
                          className="text-xs text-slate-400 hover:text-red-700 px-1.5 cursor-pointer"
                        >
                          Report
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {myRequests.filter((r) => r.status === 'Rejected' || r.status === 'Cancelled').length >
              0 && (
              <div>
                <h3 className="text-sm font-semibold text-slate-700 mb-2">Past Request History</h3>
                <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                  {myRequests
                    .filter((r) => r.status === 'Rejected' || r.status === 'Cancelled')
                    .map((r) => (
                      <div key={r.id} className="p-4 flex items-center justify-between text-xs">
                        <div>
                          <span className="font-mono text-slate-500 mr-2">{r.donationCode}</span>
                          <span className="font-medium text-slate-800">{r.donationTitle}</span>
                          {r.decisionNote && (
                            <span className="text-slate-500 ml-2">— {r.decisionNote}</span>
                          )}
                        </div>
                        <span className={`font-semibold ${getStatusTone(r.status)}`}>
                          {r.status}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Discover Available Surplus</h2>
          <p className="mt-1 text-sm text-slate-600">
            Atomic reservations ensure only one verified NGO claims a donation at a time.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onChangeTab('verification')}
          className="text-xs font-semibold text-emerald-800 hover:underline self-start sm:self-auto cursor-pointer"
        >
          Verification Status: <span className="capitalize">{profile?.ngoVerificationStatus}</span>
        </button>
      </div>

      {!isVerified && (
        <div className="bg-white border border-amber-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Admin Verification Required to Claim Food
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                You can browse available listings now. Submit your private NGO verification dossier
                to unlock atomic claim reservations.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onChangeTab('verification')}
            className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            {profile?.ngoVerificationStatus === 'pending'
              ? 'View Pending Dossier'
              : 'Submit Verification'}
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by food title, donor kitchen, city, or code..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
        >
          <option value="all">All Categories</option>
          {DONATION_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={dietFilter}
          onChange={(e) => setDietFilter(e.target.value)}
          className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
        >
          <option value="all">All Dietary Types</option>
          {DIETARY_TYPES.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </div>

      {/* Listings Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-48 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : filteredAvailable.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <p className="text-base font-semibold text-slate-900">
            No available surplus listings match your filters
          </p>
          <p className="mt-1 text-sm text-slate-600">
            New donations appear automatically in real time as local kitchens publish surplus food.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredAvailable.map((d) => {
            const expired = isDonationExpired(d);
            const deadline = getTimeRemainingLabel(d.expiresAt);
            return (
              <article
                key={d.id}
                className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-slate-500">{d.donationCode}</span>
                    <span
                      className={`font-semibold ${expired ? 'text-red-700' : 'text-emerald-700'}`}
                    >
                      {expired ? 'Expired' : 'Available'}
                    </span>
                  </div>
                  <h3 className="mt-2 text-base font-bold text-slate-900">{d.title}</h3>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    <span>{d.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{d.dietaryType}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-slate-800 font-medium">
                      {d.quantity} {d.unit} (~{d.estimatedMeals} meals)
                    </span>
                  </div>
                  <p className="mt-3 text-sm text-slate-600 line-clamp-2">
                    {d.description || d.storageInstructions}
                  </p>
                  {d.allergens.length > 0 && (
                    <p className="mt-2 text-xs text-amber-800">
                      Allergens: {d.allergens.join(' · ')}
                    </p>
                  )}
                </div>

                <div className="pt-4 border-t border-slate-100 space-y-3">
                  <div className="space-y-1 text-xs text-slate-600">
                    <div className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">
                        {d.donorName} · {d.pickupAddress}, {d.city}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className={expired ? 'text-red-700 font-medium' : deadline.urgent ? 'text-amber-700 font-medium' : ''}>
                        {deadline.label} (collect by {formatDateTime(d.expiresAt)})
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onInspectDonation(d)}
                      className="text-xs font-medium text-slate-600 hover:text-slate-900 hover:underline cursor-pointer"
                    >
                      Inspect Safety Details
                    </button>

                    {expired ? (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await markDonationExpired(d.id);
                            toast('Marked expired', 'info');
                          } catch (err) {
                            toast('Error', 'error', err instanceof Error ? err.message : '');
                          }
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
                      >
                        Mark Expired
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!isVerified}
                        onClick={() => {
                          setClaimTarget(d);
                          setDropoffAddress(profile?.address || `${profile?.organizationName}, ${profile?.city}`);
                        }}
                        className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
                      >
                        {isVerified ? 'Claim Donation' : 'Verification Required'}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Atomic Claim Modal */}
      {claimTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6">
            <p className="text-xs font-mono text-slate-500">{claimTarget.donationCode}</p>
            <h3 className="text-lg font-bold text-slate-900 mt-0.5">
              Reserve Surplus Donation
            </h3>
            <p className="text-xs text-slate-600 mt-1">
              {claimTarget.title} (~{claimTarget.estimatedMeals} meals) from {claimTarget.donorName}.
            </p>

            <form onSubmit={handleAtomicClaim} className="mt-4 space-y-4">
              <div>
                <label htmlFor="cl-drop" className="block text-xs font-medium text-slate-700 mb-1.5">
                  NGO Dropoff / Community Kitchen Address *
                </label>
                <input
                  id="cl-drop"
                  type="text"
                  required
                  minLength={4}
                  maxLength={FIELD_LIMITS.address}
                  value={dropoffAddress}
                  onChange={(e) => setDropoffAddress(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="cl-note" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Pickup Coordination Note
                </label>
                <textarea
                  id="cl-note"
                  rows={3}
                  maxLength={FIELD_LIMITS.pickupNote}
                  value={pickupNote}
                  onChange={(e) => setPickupNote(e.target.value)}
                  placeholder="Preferred pickup window, container requirements, or gate instructions..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setClaimTarget(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === claimTarget.id}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {busyId === claimTarget.id ? 'Reserving...' : 'Confirm Atomic Claim'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
