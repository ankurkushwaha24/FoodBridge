import React, { useEffect, useMemo, useState } from 'react';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Check,
  X,
  Eye,
  Database,
  ExternalLink,
  Flag,
  ShieldCheck,
  UserCheck,
  UserX,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  moderateFeedbackAdmin,
  reviewNgoVerificationAdmin,
  seedSampleRescueData,
  toggleUserAccountStatusAdmin,
  updateReportStatusAdmin,
} from '../../services/foodbridgeService';
import {
  formatDateTime,
  getStatusTone,
  type Donation,
  type FeedbackRecord,
  type NGOVerification,
  type ReportStatus,
  type SafetyReport,
  type UserProfile,
} from '../../types/foodbridge';

export type AdminTab =
  | 'analytics'
  | 'verifications'
  | 'users'
  | 'donations'
  | 'moderation'
  | 'profile';

interface AdminPortalProps {
  activeTab: AdminTab;
  onInspectDonation: (donation: Donation) => void;
}

const CHART_COLORS = ['#166534', '#0f766e', '#1e40af', '#b45309', '#475569', '#991b1b'];

export function AdminPortal({ activeTab, onInspectDonation }: AdminPortalProps) {
  const { profile, authReady } = useAuth();
  const { toast } = useToast();

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [donations, setDonations] = useState<Donation[]>([]);
  const [verifications, setVerifications] = useState<NGOVerification[]>([]);
  const [reports, setReports] = useState<SafetyReport[]>([]);
  const [feedbackList, setFeedbackList] = useState<FeedbackRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [reportNotes, setReportNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    if (!authReady || !profile) return;
    setLoading(true);

    const u1 = onSnapshot(
      query(collection(db, 'donations'), limit(100)),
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

    const u2 = onSnapshot(
      query(collection(db, 'users'), limit(100)),
      (snap) => {
        setUsers(snap.docs.map((d) => d.data() as UserProfile));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'users')
    );

    const u3 = onSnapshot(
      query(collection(db, 'ngoVerifications'), limit(60)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<NGOVerification, 'id'>) }))
          .sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0));
        setVerifications(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'ngoVerifications')
    );

    const u4 = onSnapshot(
      query(collection(db, 'reports'), limit(60)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SafetyReport, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        setReports(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'reports')
    );

    const u5 = onSnapshot(
      query(collection(db, 'feedback'), limit(60)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<FeedbackRecord, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        setFeedbackList(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'feedback')
    );

    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
    };
  }, [authReady, profile]);

  const analytics = useMemo(() => {
    const statusMap: Record<string, number> = {};
    const categoryMealsMap: Record<string, number> = {};
    let totalMeals = 0;
    let completedMeals = 0;

    for (const d of donations) {
      statusMap[d.status] = (statusMap[d.status] || 0) + 1;
      const meals = Number(d.estimatedMeals) || 0;
      totalMeals += meals;
      if (d.status === 'Completed') completedMeals += meals;
      categoryMealsMap[d.category] = (categoryMealsMap[d.category] || 0) + meals;
    }

    const roleMap: Record<string, number> = { donor: 0, ngo: 0, volunteer: 0, admin: 0 };
    for (const u of users) {
      roleMap[u.role] = (roleMap[u.role] || 0) + 1;
    }

    return {
      totalDonations: donations.length,
      completedDonations: statusMap['Completed'] || 0,
      completedMeals,
      totalMeals,
      pendingVerifications: verifications.filter((v) => v.status === 'pending').length,
      openReports: reports.filter((r) => r.status === 'open' || r.status === 'investigating')
        .length,
      statusChartData: Object.entries(statusMap).map(([name, count]) => ({ name, count })),
      categoryChartData: Object.entries(categoryMealsMap).map(([category, meals]) => ({
        category: category.replace(' & ', '/'),
        meals,
      })),
      roleChartData: Object.entries(roleMap)
        .filter(([, value]) => value > 0)
        .map(([name, value]) => ({ name: name.toUpperCase(), value })),
    };
  }, [donations, users, verifications, reports]);

  const handleSeedDemo = async () => {
    if (!profile) return;
    setSeeding(true);
    try {
      const count = await seedSampleRescueData(profile);
      if (count === 0) {
        toast('Sample records already loaded', 'info', 'Demo rescue records exist in Firestore.');
      } else {
        toast(
          `Loaded ${count} sample rescues`,
          'success',
          'Live analytics, public feed, and NGO verification queue updated.'
        );
      }
    } catch (error) {
      toast('Could not load sample data', 'error', error instanceof Error ? error.message : '');
    } finally {
      setSeeding(false);
    }
  };

  const handleVerificationDecision = async (
    ver: NGOVerification,
    decision: 'approved' | 'rejected'
  ) => {
    if (!profile) return;
    const note = (reviewNotes[ver.ngoId] || '').trim();
    if (decision === 'rejected' && note.length < 3) {
      toast('Please include a brief reason when rejecting a verification dossier.', 'error');
      return;
    }
    setBusyId(ver.ngoId);
    try {
      await reviewNgoVerificationAdmin({
        verification: ver,
        adminUid: profile.uid,
        decision,
        reviewNote: note || 'Registration certificate verified.',
      });
      toast(
        decision === 'approved' ? 'NGO approved' : 'NGO dossier rejected',
        decision === 'approved' ? 'success' : 'info',
        `${ver.organizationName} has been notified.`
      );
    } catch (error) {
      toast('Review action failed', 'error', error instanceof Error ? error.message : '');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleUserStatus = async (u: UserProfile) => {
    if (u.uid === profile?.uid) {
      toast('You cannot suspend your own administrator account.', 'error');
      return;
    }
    setBusyId(u.uid);
    try {
      await toggleUserAccountStatusAdmin(u.uid, !u.isActive);
      toast(
        !u.isActive ? 'User account reactivated' : 'User account suspended',
        'info',
        u.displayName
      );
    } catch (error) {
      toast('Failed to update user status', 'error', error instanceof Error ? error.message : '');
    } finally {
      setBusyId(null);
    }
  };

  const handleReportUpdate = async (rep: SafetyReport, status: ReportStatus) => {
    setBusyId(rep.id);
    try {
      await updateReportStatusAdmin(rep.id, status, reportNotes[rep.id] ?? rep.adminNote);
      toast('Report updated', 'success', `Status set to ${status}.`);
    } catch (error) {
      toast('Failed to update report', 'error', error instanceof Error ? error.message : '');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleFeedbackFlag = async (fb: FeedbackRecord) => {
    setBusyId(fb.id);
    try {
      await moderateFeedbackAdmin(
        fb.id,
        !fb.isFlagged,
        !fb.isFlagged ? 'Flagged by moderator during review.' : 'Cleared by moderator.'
      );
      toast(!fb.isFlagged ? 'Feedback flagged' : 'Feedback restored', 'info');
    } catch (error) {
      toast('Moderation failed', 'error', error instanceof Error ? error.message : '');
    } finally {
      setBusyId(null);
    }
  };

  if (activeTab === 'verifications') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900">NGO Verification Queue</h2>
          <p className="mt-1 text-sm text-slate-600">
            Review private NGO registration certificates and audit history before granting atomic
            claim permissions.
          </p>
        </div>

        {verifications.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
            <ShieldCheck className="w-7 h-7 text-slate-300 mx-auto mb-3" />
            <p className="text-base font-semibold text-slate-900">No verification dossiers yet</p>
            <p className="mt-1 text-sm text-slate-600">
              Submitted NGO registration applications will appear here for review.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {verifications.map((ver) => (
              <div key={ver.id} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs">
                      <span className={`font-semibold capitalize ${getStatusTone(ver.status)}`}>
                        {ver.status}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-slate-600">{ver.registrationNumber}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-500">{ver.city}</span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900">{ver.organizationName}</h3>
                    <p className="text-xs text-slate-600">
                      Contact: {ver.contactPerson} · Address: {ver.address}
                    </p>
                    <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-slate-600">
                      <span>
                        Document: {ver.documentName} (
                        {Math.max(1, Math.round(ver.documentSizeBytes / 1024))} KB)
                      </span>
                      {ver.documentRefUrl && (
                        <a
                          href={ver.documentRefUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-emerald-800 hover:underline font-sans font-medium"
                        >
                          Registry Reference
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>

                  {ver.status === 'pending' && (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                      <input
                        type="text"
                        value={reviewNotes[ver.ngoId] || ''}
                        onChange={(e) =>
                          setReviewNotes((prev) => ({ ...prev, [ver.ngoId]: e.target.value }))
                        }
                        placeholder="Review note (required to reject)"
                        className="px-3 py-2 text-xs border border-slate-300 rounded-lg w-full sm:w-56"
                      />
                      <button
                        type="button"
                        disabled={busyId === ver.ngoId}
                        onClick={() => handleVerificationDecision(ver, 'approved')}
                        className="inline-flex items-center justify-center gap-1 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busyId === ver.ngoId}
                        onClick={() => handleVerificationDecision(ver, 'rejected')}
                        className="inline-flex items-center justify-center gap-1 px-3.5 py-2 text-xs font-medium text-red-700 border border-slate-300 hover:bg-red-50 rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        <X className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </div>
                  )}
                </div>

                {ver.history.length > 0 && (
                  <div className="pt-3 border-t border-slate-100">
                    <p className="text-xs font-semibold text-slate-500 mb-1.5">Audit Trail</p>
                    <ul className="space-y-1 text-xs font-mono text-slate-500">
                      {ver.history.map((h, i) => (
                        <li key={i}>{h}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (activeTab === 'users') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Platform Users & Roles</h2>
          <p className="mt-1 text-sm text-slate-600">
            Manage account status across Donors, NGOs, Volunteers, and Administrators.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Organization / City</th>
                  <th className="py-3 px-4">Account State</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.uid} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-slate-900">{u.displayName}</p>
                      <p className="text-xs text-slate-500 font-mono">{u.email}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs capitalize font-medium text-slate-800">
                      {u.role}
                      {u.role === 'ngo' && (
                        <div className={`text-[11px] ${getStatusTone(u.ngoVerificationStatus)}`}>
                          NGO: {u.ngoVerificationStatus}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600">
                      {u.organizationName || u.businessName || '—'} · {u.city}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-semibold">
                      <span className={u.isActive ? 'text-emerald-700' : 'text-red-700'}>
                        {u.isActive ? 'Active' : 'Suspended'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {u.uid !== profile?.uid ? (
                        <button
                          type="button"
                          disabled={busyId === u.uid}
                          onClick={() => handleToggleUserStatus(u)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
                        >
                          {u.isActive ? (
                            <>
                              <UserX className="w-3.5 h-3.5 text-red-700" />
                              Suspend
                            </>
                          ) : (
                            <>
                              <UserCheck className="w-3.5 h-3.5 text-emerald-700" />
                              Reactivate
                            </>
                          )}
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">Current Admin</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === 'donations') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900">All Platform Donations</h2>
          <p className="mt-1 text-sm text-slate-600">
            Full audit ledger of surplus food listings, NGO claims, and volunteer handoffs.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Code & Food</th>
                  <th className="py-3 px-4">Donor</th>
                  <th className="py-3 px-4">NGO / Volunteer</th>
                  <th className="py-3 px-4">Meals</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {donations.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <p className="font-mono text-xs text-slate-500">{d.donationCode}</p>
                      <p className="font-semibold text-slate-900">{d.title}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">
                      {d.donorName}
                      <div className="text-slate-500">{d.city}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      <div>NGO: {d.claimedByNgoName || '—'}</div>
                      <div>Vol: {d.assignedVolunteerName || '—'}</div>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-800">
                      {d.estimatedMeals}
                    </td>
                    <td className={`py-3 px-4 text-xs font-semibold ${getStatusTone(d.status)}`}>
                      {d.status}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onInspectDonation(d)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === 'moderation') {
    return (
      <div className="space-y-8">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Safety Reports & Feedback Moderation</h2>
          <p className="mt-1 text-sm text-slate-600">
            Investigate user-filed food safety reports and moderate post-completion feedback.
          </p>
        </div>

        {/* Reports Section */}
        <div className="space-y-3">
          <h3 className="text-base font-bold text-slate-900">
            Safety & Abuse Reports ({reports.length})
          </h3>
          {reports.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
              No safety or abuse reports filed.
            </div>
          ) : (
            <div className="space-y-3">
              {reports.map((rep) => (
                <div key={rep.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-x-2 text-xs">
                        <span className={`font-semibold capitalize ${getStatusTone(rep.status)}`}>
                          {rep.status}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-slate-900">{rep.reason}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-slate-500">
                          {formatDateTime(rep.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-semibold text-slate-900">{rep.targetLabel}</p>
                      <p className="mt-1 text-xs text-slate-600 leading-relaxed">{rep.details}</p>
                      <p className="mt-1 text-xs text-slate-500">Reported by {rep.reporterName}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <input
                        type="text"
                        value={reportNotes[rep.id] ?? rep.adminNote}
                        onChange={(e) =>
                          setReportNotes((prev) => ({ ...prev, [rep.id]: e.target.value }))
                        }
                        placeholder="Resolution note..."
                        className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg w-48"
                      />
                      {(['investigating', 'resolved', 'dismissed'] as ReportStatus[]).map((st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={busyId === rep.id || rep.status === st}
                          onClick={() => handleReportUpdate(rep, st)}
                          className="px-2.5 py-1.5 text-xs font-medium capitalize border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Feedback Moderation */}
        <div className="space-y-3">
          <h3 className="text-base font-bold text-slate-900">
            Post-Completion Feedback ({feedbackList.length})
          </h3>
          {feedbackList.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
              No post-delivery feedback records yet.
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
              {feedbackList.map((fb) => (
                <div
                  key={fb.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono text-slate-500">{fb.donationCode}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-amber-700 tabular-nums">
                        {fb.rating}/5
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={fb.isFlagged ? 'text-red-700 font-semibold' : 'text-emerald-700'}>
                        {fb.isFlagged ? 'Flagged (Hidden)' : 'Visible'}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-800">
                      {fb.comment || 'No written comment.'}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      By {fb.reviewerName} ({fb.reviewerRole}) for {fb.targetUserName}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === fb.id}
                    onClick={() => handleToggleFeedbackFlag(fb)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-md hover:bg-slate-50 shrink-0 cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    {fb.isFlagged ? 'Unflag' : 'Flag Review'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Default: Analytics Dashboard with Recharts
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Platform Impact & Live Analytics</h2>
          <p className="mt-1 text-sm text-slate-600">
            Real-time metrics and Recharts aggregations computed directly from Firestore collections.
          </p>
        </div>

        <button
          type="button"
          disabled={seeding}
          onClick={handleSeedDemo}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
        >
          <Database className="w-3.5 h-3.5 text-emerald-800" />
          {seeding ? 'Loading Sample Records...' : 'Load Sample Rescue Data'}
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Meals Tracked</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-800">
            {analytics.totalMeals.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {analytics.completedMeals.toLocaleString()} completed
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Donations</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {analytics.totalDonations}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {analytics.completedDonations} verified receipts
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Pending NGO Reviews</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-amber-700">
            {analytics.pendingVerifications}
          </p>
          <p className="mt-1 text-xs text-slate-500">Awaiting admin approval</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Open Safety Reports</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-red-700">
            {analytics.openReports}
          </p>
          <p className="mt-1 text-xs text-slate-500">{users.length} registered accounts</p>
        </div>
      </div>

      {/* Recharts Visualizations */}
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
          <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
            <h3 className="text-sm font-bold text-slate-900">Estimated Meals by Food Category</h3>
            <p className="text-xs text-slate-500 mb-4">
              Aggregated meal servings across all surplus donations
            </p>
            <div className="h-64 w-full">
              {analytics.categoryChartData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">
                  No donation records yet — click "Load Sample Rescue Data" to populate charts.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={analytics.categoryChartData}
                    margin={{ top: 8, right: 12, left: -10, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip />
                    <Bar dataKey="meals" fill="#166534" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
            <h3 className="text-sm font-bold text-slate-900">Donations by Lifecycle Status</h3>
            <p className="text-xs text-slate-500 mb-4">Distribution of active and closed rescues</p>
            <div className="h-64 w-full">
              {analytics.statusChartData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">
                  No lifecycle data available yet.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={analytics.statusChartData}
                      dataKey="count"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={80}
                      label={({ name, value }) => `${name} (${value})`}
                    >
                      {analytics.statusChartData.map((_, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
