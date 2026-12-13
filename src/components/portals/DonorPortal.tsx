import React, { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, limit, onSnapshot, query, where } from 'firebase/firestore';
import { Plus, Search, Check, X, Eye, UserCheck, ShieldAlert } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  acceptOrAssignVolunteerAtomically,
  cancelDonationAtomically,
  createDonationListing,
  decideDonationRequestAtomically,
  updateDonationListing,
} from '../../services/foodbridgeService';
import {
  COMMON_ALLERGENS,
  DIETARY_TYPES,
  DONATION_CATEGORIES,
  DONATION_UNITS,
  FIELD_LIMITS,
  formatDateTime,
  getStatusTone,
  getTimeRemainingLabel,
  isDonationExpired,
  type DietaryType,
  type Donation,
  type DonationCategory,
  type DonationRequest,
  type DonationUnit,
  type PublicProfile,
} from '../../types/foodbridge';

export type DonorTab = 'overview' | 'create' | 'requests' | 'profile';

interface DonorPortalProps {
  activeTab: DonorTab;
  onChangeTab: (tab: DonorTab) => void;
  onInspectDonation: (donation: Donation) => void;
  onLeaveFeedback: (donation: Donation) => void;
  onReportDonation: (donation: Donation) => void;
}

function toDatetimeLocalValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export function DonorPortal({
  activeTab,
  onChangeTab,
  onInspectDonation,
  onLeaveFeedback,
  onReportDonation,
}: DonorPortalProps) {
  const { profile, authReady } = useAuth();
  const { toast } = useToast();

  const [donations, setDonations] = useState<Donation[]>([]);
  const [requests, setRequests] = useState<DonationRequest[]>([]);
  const [volunteers, setVolunteers] = useState<PublicProfile[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [editingDonation, setEditingDonation] = useState<Donation | null>(null);
  const [assignModalDonation, setAssignModalDonation] = useState<Donation | null>(null);
  const [selectedVolunteerId, setSelectedVolunteerId] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Create/Edit form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<DonationCategory>('Cooked Meals');
  const [quantity, setQuantity] = useState(10);
  const [unit, setUnit] = useState<DonationUnit>('meals');
  const [estimatedMeals, setEstimatedMeals] = useState(25);
  const [dietaryType, setDietaryType] = useState<DietaryType>('Vegetarian');
  const [allergens, setAllergens] = useState<string[]>([]);
  const [storageInstructions, setStorageInstructions] = useState(
    'Keep sealed and refrigerate at 4C within 2 hours of pickup.'
  );
  const [preparedAtStr, setPreparedAtStr] = useState(() =>
    toDatetimeLocalValue(new Date(Date.now() - 30 * 60000))
  );
  const [expiresAtStr, setExpiresAtStr] = useState(() =>
    toDatetimeLocalValue(new Date(Date.now() + 4 * 3600000))
  );
  const [pickupAddress, setPickupAddress] = useState(profile?.address || '');
  const [city, setCity] = useState(profile?.city || '');
  const [safetyAcknowledged, setSafetyAcknowledged] = useState(false);
  const [submittingForm, setSubmittingForm] = useState(false);

  const uid = profile?.uid;

  useEffect(() => {
    if (!authReady || !uid) return;
    setLoading(true);
    const qDon = query(collection(db, 'donations'), where('donorId', '==', uid), limit(60));
    const unsubDon = onSnapshot(
      qDon,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Donation, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        setDonations(list);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'donations');
      }
    );

    const qReq = query(collection(db, 'donationRequests'), where('donorId', '==', uid), limit(60));
    const unsubReq = onSnapshot(
      qReq,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<DonationRequest, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        setRequests(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'donationRequests')
    );

    // Load available volunteers for direct assignment
    getDocs(
      query(
        collection(db, 'publicProfiles'),
        where('role', '==', 'volunteer'),
        where('volunteerAvailable', '==', true),
        where('isActive', '==', true),
        limit(30)
      )
    )
      .then((snap) => {
        setVolunteers(snap.docs.map((d) => d.data() as PublicProfile));
      })
      .catch((err) => console.warn('Volunteer list fetch skipped:', err));

    return () => {
      unsubDon();
      unsubReq();
    };
  }, [authReady, uid]);

  const kpis = useMemo(() => {
    const active = donations.filter(
      (d) => d.status === 'Available' && !isDonationExpired(d)
    ).length;
    const pendingRequests = requests.filter((r) => r.status === 'Pending').length;
    const completedMeals = donations
      .filter((d) => d.status === 'Completed')
      .reduce((sum, d) => sum + (Number(d.estimatedMeals) || 0), 0);
    return {
      total: donations.length,
      active,
      pendingRequests,
      completedMeals,
    };
  }, [donations, requests]);

  const filteredDonations = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    return donations.filter((d) => {
      if (statusFilter !== 'all' && d.status !== statusFilter) return false;
      if (!term) return true;
      return (
        d.title.toLowerCase().includes(term) ||
        d.donationCode.toLowerCase().includes(term) ||
        d.category.toLowerCase().includes(term) ||
        d.city.toLowerCase().includes(term)
      );
    });
  }, [donations, searchQuery, statusFilter]);

  const startCreateNew = () => {
    setEditingDonation(null);
    setTitle('');
    setDescription('');
    setCategory('Cooked Meals');
    setQuantity(10);
    setUnit('meals');
    setEstimatedMeals(25);
    setDietaryType('Vegetarian');
    setAllergens([]);
    setStorageInstructions('Keep sealed and refrigerate at 4C within 2 hours of pickup.');
    setPreparedAtStr(toDatetimeLocalValue(new Date(Date.now() - 30 * 60000)));
    setExpiresAtStr(toDatetimeLocalValue(new Date(Date.now() + 4 * 3600000)));
    setPickupAddress(profile?.address || '');
    setCity(profile?.city || '');
    setSafetyAcknowledged(false);
    onChangeTab('create');
  };

  const startEdit = (d: Donation) => {
    setEditingDonation(d);
    setTitle(d.title);
    setDescription(d.description);
    setCategory(d.category);
    setQuantity(d.quantity);
    setUnit(d.unit);
    setEstimatedMeals(d.estimatedMeals);
    setDietaryType(d.dietaryType);
    setAllergens(d.allergens || []);
    setStorageInstructions(d.storageInstructions);
    setPreparedAtStr(toDatetimeLocalValue(d.preparedAt.toDate()));
    setExpiresAtStr(toDatetimeLocalValue(d.expiresAt.toDate()));
    setPickupAddress(d.pickupAddress);
    setCity(d.city);
    setSafetyAcknowledged(true);
    onChangeTab('create');
  };

  const toggleAllergen = (item: string) => {
    setAllergens((prev) =>
      prev.includes(item)
        ? prev.filter((a) => a !== item)
        : prev.length < FIELD_LIMITS.maxAllergens
          ? [...prev, item]
          : prev
    );
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const preparedAt = new Date(preparedAtStr);
    const expiresAt = new Date(expiresAtStr);
    if (Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() <= Date.now()) {
      toast('Safe collection deadline must be in the future.', 'error');
      return;
    }

    setSubmittingForm(true);
    try {
      if (editingDonation) {
        await updateDonationListing(editingDonation.id, {
          title,
          description,
          category,
          quantity,
          unit,
          estimatedMeals,
          dietaryType,
          allergens,
          storageInstructions,
          expiresAt,
          pickupAddress,
          city,
        });
        toast('Donation updated', 'success', `${editingDonation.donationCode} changes saved.`);
      } else {
        await createDonationListing(profile, {
          title,
          description,
          category,
          quantity,
          unit,
          estimatedMeals,
          dietaryType,
          allergens,
          storageInstructions,
          preparedAt,
          expiresAt,
          pickupAddress,
          city,
          safetyAcknowledged,
        });
        toast('Surplus food published', 'success', 'Verified NGOs can now see and claim this listing.');
      }
      setEditingDonation(null);
      onChangeTab('overview');
    } catch (error) {
      toast('Could not save listing', 'error', error instanceof Error ? error.message : '');
    } finally {
      setSubmittingForm(false);
    }
  };

  const handleCancelDonation = async (d: Donation) => {
    setBusyId(d.id);
    try {
      await cancelDonationAtomically(d);
      toast('Donation cancelled', 'info', `${d.donationCode} has been withdrawn.`);
    } catch (error) {
      toast('Cancel failed', 'error', error instanceof Error ? error.message : '');
    } finally {
      setBusyId(null);
    }
  };

  const handleDecision = async (reqItem: DonationRequest, decision: 'Approved' | 'Rejected') => {
    setBusyId(reqItem.id);
    try {
      await decideDonationRequestAtomically({
        request: reqItem,
        decision,
        decisionNote:
          decision === 'Approved'
            ? 'Approved for pickup. Please coordinate volunteer dispatch.'
            : 'Unable to fulfill this claim request.',
      });
      toast(
        decision === 'Approved' ? 'Claim approved' : 'Claim declined',
        decision === 'Approved' ? 'success' : 'info',
        `${reqItem.ngoName} has been notified.`
      );
    } catch (error) {
      toast('Decision failed', 'error', error instanceof Error ? error.message : '');
    } finally {
      setBusyId(null);
    }
  };

  const handleAssignVolunteerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModalDonation || !selectedVolunteerId) return;
    const vol = volunteers.find((v) => v.uid === selectedVolunteerId);
    if (!vol) return;
    setBusyId(assignModalDonation.id);
    try {
      await acceptOrAssignVolunteerAtomically({
        donation: assignModalDonation,
        volunteerId: vol.uid,
        volunteerName: vol.displayName,
        notes: `Assigned by donor ${profile?.displayName || ''}.`,
      });
      toast('Volunteer assigned', 'success', `${vol.displayName} was dispatched for pickup.`);
      setAssignModalDonation(null);
      setSelectedVolunteerId('');
    } catch (error) {
      toast('Assignment failed', 'error', error instanceof Error ? error.message : '');
    } finally {
      setBusyId(null);
    }
  };

  if (activeTab === 'create') {
    return (
      <div className="max-w-3xl">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              {editingDonation
                ? `Edit Listing ${editingDonation.donationCode}`
                : 'Publish Surplus Food Listing'}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Include accurate preparation times, safe collection deadlines, and allergen disclosures.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingDonation(null);
              onChangeTab('overview');
            }}
            className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            Back to Listings
          </button>
        </div>

        <form
          onSubmit={handleFormSubmit}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="don-title" className="block text-xs font-medium text-slate-700 mb-1.5">
                Food Listing Title *
              </label>
              <input
                id="don-title"
                type="text"
                required
                minLength={3}
                maxLength={FIELD_LIMITS.title}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Warm Lentil Curry & Basmati Rice Trays"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
              />
            </div>

            <div>
              <label htmlFor="don-cat" className="block text-xs font-medium text-slate-700 mb-1.5">
                Category
              </label>
              <select
                id="don-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as DonationCategory)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {DONATION_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="don-diet" className="block text-xs font-medium text-slate-700 mb-1.5">
                Dietary Classification
              </label>
              <select
                id="don-diet"
                value={dietaryType}
                onChange={(e) => setDietaryType(e.target.value as DietaryType)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {DIETARY_TYPES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="don-qty" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Quantity *
                </label>
                <input
                  id="don-qty"
                  type="number"
                  min={1}
                  max={10000}
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="don-unit" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Unit
                </label>
                <select
                  id="don-unit"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value as DonationUnit)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {DONATION_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="don-meals" className="block text-xs font-medium text-slate-700 mb-1.5">
                Estimated Meal Servings *
              </label>
              <input
                id="don-meals"
                type="number"
                min={1}
                max={50000}
                required
                value={estimatedMeals}
                onChange={(e) => setEstimatedMeals(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="don-prep" className="block text-xs font-medium text-slate-700 mb-1.5">
                Prepared At *
              </label>
              <input
                id="don-prep"
                type="datetime-local"
                required
                disabled={Boolean(editingDonation)}
                value={preparedAtStr}
                onChange={(e) => setPreparedAtStr(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg disabled:bg-slate-100"
              />
            </div>

            <div>
              <label htmlFor="don-exp" className="block text-xs font-medium text-slate-700 mb-1.5">
                Safe Collection Deadline *
              </label>
              <input
                id="don-exp"
                type="datetime-local"
                required
                value={expiresAtStr}
                onChange={(e) => setExpiresAtStr(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="don-addr" className="block text-xs font-medium text-slate-700 mb-1.5">
                Pickup Address *
              </label>
              <input
                id="don-addr"
                type="text"
                required
                minLength={4}
                maxLength={FIELD_LIMITS.pickupAddress}
                value={pickupAddress}
                onChange={(e) => setPickupAddress(e.target.value)}
                placeholder="Loading bay, entrance, or kitchen address"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="don-city" className="block text-xs font-medium text-slate-700 mb-1.5">
                City *
              </label>
              <input
                id="don-city"
                type="text"
                required
                minLength={2}
                maxLength={FIELD_LIMITS.city}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="don-stor" className="block text-xs font-medium text-slate-700 mb-1.5">
                Storage & Handling Instructions *
              </label>
              <input
                id="don-stor"
                type="text"
                required
                minLength={2}
                maxLength={FIELD_LIMITS.storageInstructions}
                value={storageInstructions}
                onChange={(e) => setStorageInstructions(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="sm:col-span-2">
              <p className="block text-xs font-medium text-slate-700 mb-2">
                Allergen Disclosures (select all that apply)
              </p>
              <div className="flex flex-wrap gap-2">
                {COMMON_ALLERGENS.map((item) => {
                  const active = allergens.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => toggleAllergen(item)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-800 text-white border-emerald-800'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="don-desc" className="block text-xs font-medium text-slate-700 mb-1.5">
                Additional Notes & Packaging Details
              </label>
              <textarea
                id="don-desc"
                rows={3}
                maxLength={FIELD_LIMITS.description}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Container type, parking instructions, or dietary details..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {!editingDonation && (
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <p className="text-xs text-slate-600 leading-relaxed">
                  FoodBridge coordinates donations and does not certify food as safe. Donors must
                  only list fresh, uncontaminated surplus food held under safe temperatures.
                </p>
              </div>
              <label className="flex items-center gap-2.5 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  required
                  checked={safetyAcknowledged}
                  onChange={(e) => setSafetyAcknowledged(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-emerald-800"
                />
                <span className="text-xs font-semibold text-slate-900">
                  I confirm this surplus food is edible, properly stored, and accurately labeled.
                </span>
              </label>
            </div>
          )}

          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => {
                setEditingDonation(null);
                onChangeTab('overview');
              }}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingForm}
              className="px-5 py-2 text-sm font-semibold text-white bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {submittingForm
                ? 'Saving...'
                : editingDonation
                  ? 'Save Changes'
                  : 'Publish Surplus Donation'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  if (activeTab === 'requests') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Incoming NGO Claim Requests</h2>
          <p className="mt-1 text-sm text-slate-600">
            Approve a verified NGO claim to unlock volunteer pickup dispatch, or decline to return
            the listing to Available.
          </p>
        </div>

        {requests.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <p className="text-base font-semibold text-slate-900">No claim requests yet</p>
            <p className="mt-1 text-sm text-slate-600">
              When a verified NGO reserves one of your surplus listings, it will appear here in real
              time.
            </p>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-200">
            {requests.map((reqItem) => (
              <div
                key={reqItem.id}
                className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                    <span className="font-mono text-slate-500">{reqItem.donationCode}</span>
                    <span aria-hidden="true">·</span>
                    <span className={`font-semibold ${getStatusTone(reqItem.status)}`}>
                      {reqItem.status}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-slate-500 tabular-nums">
                      {formatDateTime(reqItem.createdAt)}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900">{reqItem.donationTitle}</p>
                  <p className="text-xs text-slate-600">
                    NGO: <strong className="text-slate-900">{reqItem.ngoName}</strong> · Dropoff:{' '}
                    {reqItem.dropoffAddress}
                  </p>
                  {reqItem.pickupNote && (
                    <p className="text-xs text-slate-500">Note: {reqItem.pickupNote}</p>
                  )}
                </div>

                {reqItem.status === 'Pending' ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === reqItem.id}
                      onClick={() => handleDecision(reqItem, 'Approved')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Approve Claim
                    </button>
                    <button
                      type="button"
                      disabled={busyId === reqItem.id}
                      onClick={() => handleDecision(reqItem, 'Rejected')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-700 bg-white border border-slate-300 hover:bg-red-50 disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      <X className="w-3.5 h-3.5" />
                      Decline
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 shrink-0">
                    {reqItem.decisionNote || `Status: ${reqItem.status}`}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Donor Operations</h2>
          <p className="mt-1 text-sm text-slate-600">
            Publish surplus edible food, approve NGO requests, and monitor pickups to completion.
          </p>
        </div>
        <button
          type="button"
          onClick={startCreateNew}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          List Surplus Food
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Listings', value: kpis.total },
          { label: 'Available Now', value: kpis.active, accent: true },
          { label: 'Pending NGO Claims', value: kpis.pendingRequests },
          { label: 'Meals Rescued', value: kpis.completedMeals },
        ].map((stat) => (
          <div key={stat.label} className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">{stat.label}</p>
            <p
              className={`mt-1.5 text-2xl font-bold font-mono tabular-nums ${
                stat.accent ? 'text-emerald-800' : 'text-slate-900'
              }`}
            >
              {stat.value.toLocaleString()}
            </p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by code, title, category, or city..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
          {['all', 'Available', 'Requested', 'Approved', 'Assigned', 'Completed'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === st
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st === 'all' ? 'All' : st}
            </button>
          ))}
        </div>
      </div>

      {/* Donations Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-11 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : filteredDonations.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-base font-semibold text-slate-900">No donations found</p>
            <p className="mt-1 text-sm text-slate-600">
              Publish a surplus food listing to connect with local verified NGOs.
            </p>
            <button
              type="button"
              onClick={startCreateNew}
              className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg cursor-pointer"
            >
              Create First Listing
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Code & Listing</th>
                  <th className="py-3 px-4">Yield</th>
                  <th className="py-3 px-4">Deadline</th>
                  <th className="py-3 px-4">Status & Custody</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDonations.map((d) => {
                  const deadline = getTimeRemainingLabel(d.expiresAt);
                  return (
                    <tr key={d.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <p className="font-mono text-xs text-slate-500">{d.donationCode}</p>
                        <p className="font-semibold text-slate-900">{d.title}</p>
                        <p className="text-xs text-slate-500">
                          {d.category} · {d.dietaryType} · {d.city}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-800 whitespace-nowrap">
                        {d.quantity} {d.unit}
                        <div className="text-slate-500">~{d.estimatedMeals} meals</div>
                      </td>
                      <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                        <p className="font-mono tabular-nums text-slate-800">
                          {formatDateTime(d.expiresAt)}
                        </p>
                        <p
                          className={
                            d.status === 'Completed'
                              ? 'text-emerald-700'
                              : deadline.expired
                                ? 'text-red-700 font-medium'
                                : deadline.urgent
                                  ? 'text-amber-700'
                                  : 'text-slate-500'
                          }
                        >
                          {d.status === 'Completed' ? 'Completed' : deadline.label}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <p className={`font-semibold ${getStatusTone(d.status)}`}>{d.status}</p>
                        {d.claimedByNgoName && (
                          <p className="text-slate-600 truncate max-w-[180px]">
                            NGO: {d.claimedByNgoName}
                          </p>
                        )}
                        {d.assignedVolunteerName && (
                          <p className="text-slate-500 truncate max-w-[180px]">
                            Vol: {d.assignedVolunteerName}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onInspectDonation(d)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Inspect
                          </button>
                          {d.status === 'Available' && (
                            <button
                              type="button"
                              onClick={() => startEdit(d)}
                              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
                            >
                              Edit
                            </button>
                          )}
                          {d.status === 'Approved' && volunteers.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setAssignModalDonation(d);
                                setSelectedVolunteerId(volunteers[0]?.uid || '');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-md cursor-pointer"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              Assign
                            </button>
                          )}
                          {(d.status === 'Available' || d.status === 'Requested') && (
                            <button
                              type="button"
                              disabled={busyId === d.id}
                              onClick={() => handleCancelDonation(d)}
                              className="px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                            >
                              Cancel
                            </button>
                          )}
                          {d.status === 'Completed' && (
                            <button
                              type="button"
                              onClick={() => onLeaveFeedback(d)}
                              className="px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
                            >
                              Rate
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onReportDonation(d)}
                            className="text-xs text-slate-400 hover:text-red-700 px-1 cursor-pointer"
                            title="Report issue"
                          >
                            Report
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Assign Volunteer Modal */}
      {assignModalDonation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6">
            <h3 className="text-lg font-bold text-slate-900">Assign Available Volunteer</h3>
            <p className="text-xs text-slate-600 mt-1">
              Dispatch an active volunteer for {assignModalDonation.donationCode} —{' '}
              {assignModalDonation.title}.
            </p>
            <form onSubmit={handleAssignVolunteerSubmit} className="mt-4 space-y-4">
              <div>
                <label htmlFor="assign-vol" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Select Volunteer
                </label>
                <select
                  id="assign-vol"
                  value={selectedVolunteerId}
                  onChange={(e) => setSelectedVolunteerId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {volunteers.map((v) => (
                    <option key={v.uid} value={v.uid}>
                      {v.displayName} ({v.city} · {v.vehicleType || 'Standard'})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAssignModalDonation(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === assignModalDonation.id}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg cursor-pointer"
                >
                  Confirm Dispatch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
