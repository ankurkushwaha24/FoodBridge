import React, { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { MapPin, Clock, Truck, CheckCircle2, Eye, PackageCheck } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  acceptOrAssignVolunteerAtomically,
  advanceVolunteerDeliveryStatus,
  updateOwnProfile,
} from '../../services/foodbridgeService';
import {
  formatDateTime,
  getStatusTone,
  getTimeRemainingLabel,
  type Donation,
  type VolunteerAssignment,
} from '../../types/foodbridge';

export type VolunteerTab = 'tasks' | 'assignments' | 'profile';

interface VolunteerPortalProps {
  activeTab: VolunteerTab;
  onChangeTab: (tab: VolunteerTab) => void;
  onInspectDonation: (donation: Donation) => void;
  onReportTarget: (target: { targetType: 'delivery'; targetId: string; targetLabel: string }) => void;
}

export function VolunteerPortal({
  activeTab,
  onChangeTab,
  onInspectDonation,
  onReportTarget,
}: VolunteerPortalProps) {
  const { profile, authReady } = useAuth();
  const { toast } = useToast();

  const [openTasks, setOpenTasks] = useState<Donation[]>([]);
  const [assignments, setAssignments] = useState<VolunteerAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [togglingAvail, setTogglingAvail] = useState(false);

  const uid = profile?.uid;

  useEffect(() => {
    if (!authReady || !uid) return;
    setLoading(true);

    const unsubOpen = onSnapshot(
      query(collection(db, 'donations'), where('status', '==', 'Approved'), limit(50)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Donation, 'id'>) }))
          .filter((d) => !d.assignedVolunteerId)
          .sort((a, b) => (a.expiresAt?.toMillis?.() || 0) - (b.expiresAt?.toMillis?.() || 0));
        setOpenTasks(list);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'donations');
      }
    );

    const unsubMy = onSnapshot(
      query(collection(db, 'volunteerAssignments'), where('volunteerId', '==', uid), limit(50)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<VolunteerAssignment, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        setAssignments(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'volunteerAssignments')
    );

    return () => {
      unsubOpen();
      unsubMy();
    };
  }, [authReady, uid]);

  const handleToggleAvailability = async () => {
    if (!profile) return;
    setTogglingAvail(true);
    try {
      await updateOwnProfile(profile.uid, profile.role, {
        displayName: profile.displayName,
        phone: profile.phone,
        city: profile.city,
        address: profile.address,
        businessName: profile.businessName,
        businessType: profile.businessType,
        organizationName: profile.organizationName,
        volunteerAvailable: !profile.volunteerAvailable,
        vehicleType: profile.vehicleType,
      });
      toast(
        !profile.volunteerAvailable ? 'Marked available for dispatch' : 'Marked off-duty',
        'info'
      );
    } catch (error) {
      toast('Could not update availability', 'error', error instanceof Error ? error.message : '');
    } finally {
      setTogglingAvail(false);
    }
  };

  const handleAcceptTask = async (d: Donation) => {
    if (!profile) return;
    setBusyId(d.id);
    try {
      await acceptOrAssignVolunteerAtomically({
        donation: d,
        volunteerId: profile.uid,
        volunteerName: profile.displayName,
        notes: `Accepted by volunteer (${profile.vehicleType || 'Standard transport'}).`,
      });
      toast(
        'Pickup task accepted atomically',
        'success',
        `${d.donationCode} added to your active delivery queue.`
      );
      onChangeTab('assignments');
    } catch (error) {
      toast('Task unavailable', 'error', error instanceof Error ? error.message : '');
    } finally {
      setBusyId(null);
    }
  };

  const handleAdvanceStatus = async (
    asg: VolunteerAssignment,
    nextStatus: 'Picked Up' | 'Delivered'
  ) => {
    setBusyId(asg.id);
    try {
      await advanceVolunteerDeliveryStatus({
        assignmentId: asg.id,
        donationId: asg.donationId,
        donationCode: asg.donationCode,
        donationTitle: asg.donationTitle,
        donorId: asg.donorId,
        ngoId: asg.ngoId,
        nextStatus,
        notes:
          nextStatus === 'Picked Up'
            ? `Collected sealed packages at ${formatDateTime(new Date())}.`
            : `Delivered to ${asg.ngoName} at ${formatDateTime(new Date())}.`,
      });
      toast(
        nextStatus === 'Picked Up' ? 'Pickup confirmed' : 'Delivery completed',
        'success',
        nextStatus === 'Picked Up'
          ? 'Donor and NGO notified that food is in transit.'
          : 'NGO notified to confirm final receipt.'
      );
    } catch (error) {
      toast('Status update failed', 'error', error instanceof Error ? error.message : '');
    } finally {
      setBusyId(null);
    }
  };

  const activeCount = assignments.filter(
    (a) => a.status === 'Assigned' || a.status === 'Picked Up'
  ).length;
  const deliveredCount = assignments.filter((a) => a.status === 'Delivered').length;

  return (
    <div className="space-y-6">
      {/* Volunteer Header + Availability Control */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            {activeTab === 'tasks' ? 'Available Pickup Tasks' : 'My Delivery Assignments'}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Atomic task acceptance prevents duplicate dispatch. Progress pickups step by step.
          </p>
        </div>

        <button
          type="button"
          disabled={togglingAvail}
          onClick={handleToggleAvailability}
          className={`px-4 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            profile?.volunteerAvailable
              ? 'bg-emerald-800 text-white border-emerald-800 hover:bg-emerald-900'
              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
          }`}
        >
          {profile?.volunteerAvailable ? 'Status: Available for Dispatch' : 'Status: Off-Duty'}
        </button>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Open Pickups Nearby</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-800">
            {openTasks.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Active Runs</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {activeCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Completed Deliveries</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {deliveredCount}
          </p>
        </div>
      </div>

      {activeTab === 'tasks' ? (
        loading ? (
          <div className="space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="h-32 bg-white border border-slate-200 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : openTasks.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
            <Truck className="w-7 h-7 text-slate-300 mx-auto mb-3" />
            <p className="text-base font-semibold text-slate-900">No approved pickups waiting</p>
            <p className="mt-1 text-sm text-slate-600">
              As soon as a donor approves an NGO claim, the pickup task appears here in real time.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {openTasks.map((d) => {
              const deadline = getTimeRemainingLabel(d.expiresAt);
              return (
                <div
                  key={d.id}
                  className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
                >
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs">
                      <span className="font-mono text-slate-500">{d.donationCode}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-emerald-700">Approved for Pickup</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-slate-700">
                        {d.quantity} {d.unit} (~{d.estimatedMeals} meals)
                      </span>
                    </div>

                    <h3 className="text-base font-bold text-slate-900">{d.title}</h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600">
                      <div className="flex items-start gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                        <span>
                          <strong className="text-slate-900">Pickup:</strong> {d.donorName},{' '}
                          {d.pickupAddress}
                        </span>
                      </div>
                      <div className="flex items-start gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                        <span>
                          <strong className="text-slate-900">Destination NGO:</strong>{' '}
                          {d.claimedByNgoName || 'Verified NGO'} ({d.city})
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        Collect by {formatDateTime(d.expiresAt)} ({deadline.label})
                      </span>
                      <span>Handling: {d.storageInstructions}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onInspectDonation(d)}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Details
                    </button>
                    <button
                      type="button"
                      disabled={busyId === d.id}
                      onClick={() => handleAcceptTask(d)}
                      className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {busyId === d.id ? 'Accepting...' : 'Accept Pickup Task'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : assignments.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <p className="text-base font-semibold text-slate-900">No delivery assignments yet</p>
          <p className="mt-1 text-sm text-slate-600">
            Accept an open pickup task to start coordinating food rescue deliveries.
          </p>
          <button
            type="button"
            onClick={() => onChangeTab('tasks')}
            className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg cursor-pointer"
          >
            Browse Open Pickups
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
          {assignments.map((asg) => (
            <div
              key={asg.id}
              className="p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 text-xs">
                  <span className="font-mono text-slate-500">{asg.donationCode}</span>
                  <span aria-hidden="true">·</span>
                  <span className={`font-semibold ${getStatusTone(asg.status)}`}>{asg.status}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-slate-500 tabular-nums">
                    Updated {formatDateTime(asg.updatedAt)}
                  </span>
                </div>
                <p className="text-base font-bold text-slate-900">{asg.donationTitle}</p>
                <p className="text-xs text-slate-600">
                  <strong className="text-slate-900">Pickup:</strong> {asg.donorName} —{' '}
                  {asg.pickupAddress}
                </p>
                <p className="text-xs text-slate-600">
                  <strong className="text-slate-900">Dropoff:</strong> {asg.ngoName} —{' '}
                  {asg.dropoffAddress}
                </p>
                {asg.notes && <p className="text-xs text-slate-500">Log: {asg.notes}</p>}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {asg.status === 'Assigned' && (
                  <button
                    type="button"
                    disabled={busyId === asg.id}
                    onClick={() => handleAdvanceStatus(asg, 'Picked Up')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <PackageCheck className="w-3.5 h-3.5" />
                    Confirm Picked Up
                  </button>
                )}
                {asg.status === 'Picked Up' && (
                  <button
                    type="button"
                    disabled={busyId === asg.id}
                    onClick={() => handleAdvanceStatus(asg, 'Delivered')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Mark Delivered
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onReportTarget({
                      targetType: 'delivery',
                      targetId: asg.id,
                      targetLabel: `Delivery ${asg.donationCode} — ${asg.donationTitle}`,
                    })
                  }
                  className="text-xs text-slate-400 hover:text-red-700 px-2 py-1 cursor-pointer"
                >
                  Report Issue
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
