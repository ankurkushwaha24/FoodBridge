import React, { useState } from 'react';
import { Star, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  submitPostCompletionFeedback,
  submitSafetyReport,
} from '../services/foodbridgeService';
import {
  FIELD_LIMITS,
  REPORT_REASONS,
  type Donation,
  type ReportReason,
  type ReportTargetType,
} from '../types/foodbridge';

export function FeedbackModal({
  donation,
  onClose,
}: {
  donation: Donation | null;
  onClose: () => void;
}) {
  const { profile } = useAuth();
  const { toast } = useToast();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!donation || !profile) return null;

  const targetUserId =
    profile.uid === donation.donorId
      ? donation.claimedByNgoId || donation.assignedVolunteerId || donation.donorId
      : donation.donorId;
  const targetUserName =
    profile.uid === donation.donorId
      ? donation.claimedByNgoName || donation.assignedVolunteerName || donation.donorName
      : donation.donorName;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await submitPostCompletionFeedback({
        donation,
        reviewer: profile,
        targetUserId,
        targetUserName,
        rating,
        comment,
      });
      toast('Feedback submitted', 'success', `Rated rescue ${donation.donationCode} (${rating}/5).`);
      onClose();
    } catch (error) {
      toast(
        'Could not save feedback',
        'error',
        error instanceof Error
          ? error.message.includes('permission')
            ? 'You may have already submitted feedback for this completed donation.'
            : error.message
          : 'Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <p className="text-xs font-mono text-slate-500">{donation.donationCode}</p>
            <h3 className="text-lg font-bold text-slate-900">Post-Delivery Feedback</h3>
            <p className="text-xs text-slate-600 mt-0.5">Reviewing handoff with {targetUserName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close feedback modal"
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-2">Rating</label>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  aria-label={`Rate ${n} out of 5`}
                  className="p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <Star
                    className={`w-6 h-6 ${
                      n <= rating ? 'fill-amber-500 text-amber-500' : 'text-slate-300'
                    }`}
                  />
                </button>
              ))}
              <span className="ml-2 text-xs font-mono text-slate-600 tabular-nums">
                {rating} / 5
              </span>
            </div>
          </div>

          <div>
            <label htmlFor="fb-comment" className="block text-xs font-medium text-slate-700 mb-1.5">
              Comments (packaging, punctuality, food quality)
            </label>
            <textarea
              id="fb-comment"
              rows={3}
              maxLength={FIELD_LIMITS.feedbackComment}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share concise notes from this rescue handoff..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            />
          </div>

          <div className="pt-3 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 rounded-lg cursor-pointer"
            >
              {submitting ? 'Submitting...' : 'Submit Feedback'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function SafetyReportModal({
  target,
  onClose,
}: {
  target: { targetType: ReportTargetType; targetId: string; targetLabel: string } | null;
  onClose: () => void;
}) {
  const { profile } = useAuth();
  const { toast } = useToast();
  const [reason, setReason] = useState<ReportReason>('Food Safety Concern');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!target || !profile) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (details.trim().length < 5) {
      toast('Please describe the incident (at least 5 characters).', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await submitSafetyReport({
        reporter: profile,
        targetType: target.targetType,
        targetId: target.targetId,
        targetLabel: target.targetLabel,
        reason,
        details,
      });
      toast('Report filed with Admins', 'success', 'Our moderation team will review this issue.');
      onClose();
    } catch (error) {
      toast(
        'Failed to submit report',
        'error',
        error instanceof Error ? error.message : 'Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <p className="text-xs font-medium text-red-700">Safety & Trust Report</p>
            <h3 className="text-lg font-bold text-slate-900">Report an Issue</h3>
            <p className="text-xs text-slate-600 mt-0.5 truncate max-w-xs">{target.targetLabel}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report modal"
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="rep-reason" className="block text-xs font-medium text-slate-700 mb-1.5">
              Issue Category
            </label>
            <select
              id="rep-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value as ReportReason)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            >
              {REPORT_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="rep-details" className="block text-xs font-medium text-slate-700 mb-1.5">
              Incident Details *
            </label>
            <textarea
              id="rep-details"
              rows={4}
              required
              minLength={5}
              maxLength={FIELD_LIMITS.reportDetails}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Include relevant observations, temperature/packaging issues, or timeline details..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            />
          </div>

          <div className="pt-3 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-60 rounded-lg cursor-pointer"
            >
              {submitting ? 'Filing...' : 'Submit Report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
