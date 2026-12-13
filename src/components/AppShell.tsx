import React, { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  BarChart3,
  Bell,
  ClipboardList,
  Compass,
  Flag,
  Globe,
  LogOut,
  Menu,
  Package,
  PlusCircle,
  Settings,
  ShieldCheck,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { DonorPortal, type DonorTab } from './portals/DonorPortal';
import { NgoPortal, type NgoTab } from './portals/NgoPortal';
import { VolunteerPortal, type VolunteerTab } from './portals/VolunteerPortal';
import { AdminPortal, type AdminTab } from './portals/AdminPortal';
import { DonationDetailDrawer } from './DonationDetailDrawer';
import { FeedbackModal, SafetyReportModal } from './FeedbackAndReportModals';
import { NotificationsDrawer } from './NotificationsDrawer';
import { ProfileSettingsView } from './ProfileSettingsView';
import type {
  AppNotification,
  Donation,
  ReportTargetType,
  UserRole,
} from '../types/foodbridge';

interface AppShellProps {
  onViewLanding: () => void;
}

interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ROLE_NAV: Record<UserRole, NavItem[]> = {
  donor: [
    { id: 'overview', label: 'My Donations', icon: Package },
    { id: 'create', label: 'List Surplus Food', icon: PlusCircle },
    { id: 'requests', label: 'Incoming Claims', icon: ClipboardList },
    { id: 'profile', label: 'Account Settings', icon: Settings },
  ],
  ngo: [
    { id: 'discover', label: 'Available Surplus', icon: Compass },
    { id: 'claims', label: 'Claims & Deliveries', icon: ClipboardList },
    { id: 'verification', label: 'NGO Verification', icon: ShieldCheck },
    { id: 'profile', label: 'Account Settings', icon: Settings },
  ],
  volunteer: [
    { id: 'tasks', label: 'Open Pickup Tasks', icon: Compass },
    { id: 'assignments', label: 'My Deliveries', icon: Truck },
    { id: 'profile', label: 'Account Settings', icon: Settings },
  ],
  admin: [
    { id: 'analytics', label: 'Live Analytics', icon: BarChart3 },
    { id: 'verifications', label: 'NGO Verifications', icon: ShieldCheck },
    { id: 'users', label: 'Users & Roles', icon: Users },
    { id: 'donations', label: 'All Donations', icon: Package },
    { id: 'moderation', label: 'Reports & Feedback', icon: Flag },
    { id: 'profile', label: 'Account Settings', icon: Settings },
  ],
};

function defaultTabForRole(role: UserRole): string {
  return ROLE_NAV[role][0].id;
}

export function AppShell({ onViewLanding }: AppShellProps) {
  const { profile, authReady, isBootstrappedAdmin, signOutUser, switchAdminDemoRole } = useAuth();
  const { toast } = useToast();

  const role: UserRole = profile?.role || 'donor';
  const [activeTab, setActiveTab] = useState<string>(() => defaultTabForRole(role));
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Real-time persistent notifications
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);

  // Shared drawers & modals
  const [inspectedDonation, setInspectedDonation] = useState<Donation | null>(null);
  const [feedbackDonation, setFeedbackDonation] = useState<Donation | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    targetType: ReportTargetType;
    targetId: string;
    targetLabel: string;
  } | null>(null);

  useEffect(() => {
    setActiveTab(defaultTabForRole(role));
  }, [role]);

  const uid = profile?.uid;

  useEffect(() => {
    if (!authReady || !uid) return;
    const q = query(collection(db, 'notifications'), where('recipientId', '==', uid), limit(40));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        setNotifications(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    );
    return unsub;
  }, [authReady, uid]);

  if (!profile) return null;

  const navItems = ROLE_NAV[role];
  const currentNavLabel = navItems.find((i) => i.id === activeTab)?.label || 'Overview';
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const handleRoleSwitch = async (nextRole: UserRole) => {
    try {
      await switchAdminDemoRole(nextRole);
      toast(`Switched to ${nextRole.toUpperCase()} portal`, 'info');
    } catch (error) {
      toast('Role switch failed', 'error', error instanceof Error ? error.message : '');
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="px-5 h-16 border-b border-slate-200 flex items-center justify-between">
        <button
          type="button"
          onClick={onViewLanding}
          className="text-lg font-bold tracking-tight text-slate-900 cursor-pointer"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          FoodBridge
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="px-5 py-4 border-b border-slate-200">
        <p className="text-xs font-semibold text-emerald-800 capitalize">{role} Portal</p>
        <p className="mt-0.5 text-sm font-semibold text-slate-900 truncate">
          {profile.organizationName || profile.businessName || profile.displayName}
        </p>
        <p className="text-xs text-slate-500 truncate">{profile.city}</p>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-emerald-50 text-emerald-900 font-semibold'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-emerald-800' : 'text-slate-400'}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Workspace Owner Role Switcher (Strict Admin Privilege Only) */}
      {isBootstrappedAdmin && (
        <div className="p-4 border-t border-slate-200 bg-slate-50">
          <label
            htmlFor="admin-role-switch"
            className="block text-[11px] font-semibold text-slate-500 mb-1.5"
          >
            Admin Portal Switcher
          </label>
          <select
            id="admin-role-switch"
            value={role}
            onChange={(e) => handleRoleSwitch(e.target.value as UserRole)}
            className="w-full px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-md"
          >
            <option value="admin">Admin Portal</option>
            <option value="donor">Donor Portal</option>
            <option value="ngo">NGO Portal (Verified)</option>
            <option value="volunteer">Volunteer Portal</option>
          </select>
        </div>
      )}

      <div className="p-3 border-t border-slate-200 space-y-1">
        <button
          type="button"
          onClick={onViewLanding}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 rounded-lg transition-colors cursor-pointer"
        >
          <Globe className="w-4 h-4 text-slate-400" />
          Public Impact Page
        </button>
        <button
          type="button"
          onClick={() => signOutUser()}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-red-50 hover:text-red-700 rounded-lg transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 text-slate-400" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 bg-white border-r border-slate-200 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex bg-slate-900/40">
          <div className="w-64 bg-white h-full border-r border-slate-200">{sidebarContent}</div>
          <div className="flex-1" onClick={() => setMobileNavOpen(false)} />
        </div>
      )}

      {/* Main Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Contextual Breadcrumb Header */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 capitalize hidden sm:inline">{role} Portal</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-semibold text-slate-900 truncate">{currentNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label="Open notifications"
              className="relative inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Bell className="w-4 h-4 text-slate-600" />
              <span className="hidden sm:inline">Alerts</span>
              {unreadCount > 0 && (
                <span className="font-mono tabular-nums font-semibold text-emerald-800">
                  ({unreadCount})
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Active Portal Body */}
        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {!profile.isActive ? (
            <div className="bg-white border border-red-200 rounded-xl p-8 max-w-xl">
              <h2 className="text-lg font-bold text-red-700">Account Suspended</h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Your FoodBridge account has been temporarily suspended by a platform administrator.
                Contact support if you believe this was in error.
              </p>
            </div>
          ) : activeTab === 'profile' ? (
            <ProfileSettingsView />
          ) : role === 'donor' ? (
            <DonorPortal
              activeTab={activeTab as DonorTab}
              onChangeTab={(t) => setActiveTab(t)}
              onInspectDonation={setInspectedDonation}
              onLeaveFeedback={setFeedbackDonation}
              onReportDonation={(d) =>
                setReportTarget({
                  targetType: 'donation',
                  targetId: d.id,
                  targetLabel: `${d.donationCode} — ${d.title}`,
                })
              }
            />
          ) : role === 'ngo' ? (
            <NgoPortal
              activeTab={activeTab as NgoTab}
              onChangeTab={(t) => setActiveTab(t)}
              onInspectDonation={setInspectedDonation}
              onLeaveFeedback={setFeedbackDonation}
              onReportDonation={(d) =>
                setReportTarget({
                  targetType: 'donation',
                  targetId: d.id,
                  targetLabel: `${d.donationCode} — ${d.title}`,
                })
              }
            />
          ) : role === 'volunteer' ? (
            <VolunteerPortal
              activeTab={activeTab as VolunteerTab}
              onChangeTab={(t) => setActiveTab(t)}
              onInspectDonation={setInspectedDonation}
              onReportTarget={setReportTarget}
            />
          ) : (
            <AdminPortal
              activeTab={activeTab as AdminTab}
              onInspectDonation={setInspectedDonation}
            />
          )}
        </main>
      </div>

      {/* Drawers & Modals */}
      <NotificationsDrawer
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        notifications={notifications}
      />

      <DonationDetailDrawer
        donation={inspectedDonation}
        onClose={() => setInspectedDonation(null)}
        onFeedback={(d) => {
          setInspectedDonation(null);
          setFeedbackDonation(d);
        }}
        onReport={(d) => {
          setInspectedDonation(null);
          setReportTarget({
            targetType: 'donation',
            targetId: d.id,
            targetLabel: `${d.donationCode} — ${d.title}`,
          });
        }}
      />

      <FeedbackModal donation={feedbackDonation} onClose={() => setFeedbackDonation(null)} />
      <SafetyReportModal target={reportTarget} onClose={() => setReportTarget(null)} />
    </div>
  );
}
