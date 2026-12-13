import React from 'react';
import { Bell, CheckCheck, X } from 'lucide-react';
import { formatDateTime, type AppNotification } from '../types/foodbridge';
import { markAllNotificationsRead, markNotificationRead } from '../services/foodbridgeService';
import { useToast } from '../context/ToastContext';

interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
  notifications: AppNotification[];
}

export function NotificationsDrawer({
  open,
  onClose,
  notifications,
}: NotificationsDrawerProps) {
  const { toast } = useToast();

  if (!open) return null;

  const unreadIds = notifications.filter((n) => !n.isRead).map((n) => n.id);

  const handleMarkAll = async () => {
    try {
      await markAllNotificationsRead(unreadIds);
      toast('All notifications marked as read', 'info');
    } catch (error) {
      toast('Could not update notifications', 'error', error instanceof Error ? error.message : '');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/35">
      <div className="w-full max-w-md bg-white h-full border-l border-slate-200 flex flex-col">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Notifications</h2>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              {unreadIds.length} unread · {notifications.length} total
            </p>
          </div>
          <div className="flex items-center gap-2">
            {unreadIds.length > 0 && (
              <button
                type="button"
                onClick={handleMarkAll}
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 hover:underline cursor-pointer whitespace-nowrap"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="p-1.5 text-slate-400 hover:text-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {notifications.length === 0 ? (
            <div className="p-10 text-center">
              <Bell className="w-7 h-7 text-slate-300 mx-auto mb-3" />
              <p className="text-sm font-medium text-slate-800">No notifications yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Real-time alerts for claims, approvals, pickups, and verification decisions will
                appear here.
              </p>
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`p-5 transition-colors ${n.isRead ? 'bg-white' : 'bg-emerald-50/40'}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold text-slate-900 leading-snug">{n.title}</p>
                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={() => markNotificationRead(n.id)}
                      className="text-xs font-medium text-emerald-800 hover:underline shrink-0 cursor-pointer"
                    >
                      Mark read
                    </button>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">{n.message}</p>
                <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-400">
                  <span className="capitalize">{n.type}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{formatDateTime(n.createdAt)}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
