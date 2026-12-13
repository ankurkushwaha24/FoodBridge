import React from 'react';
import { X, Clock, MapPin, ShieldAlert, Flag, Star, CheckCircle2 } from 'lucide-react';
import {
  formatDateTime,
  getStatusTone,
  getTimeRemainingLabel,
  LIFECYCLE_STEPS,
  type Donation,
} from '../types/foodbridge';

interface DonationDetailDrawerProps {
  donation: Donation | null;
  onClose: () => void;
  onReport?: (donation: Donation) => void;
  onFeedback?: (donation: Donation) => void;
}

export function DonationDetailDrawer({
  donation,
  onClose,
  onReport,
  onFeedback,
}: DonationDetailDrawerProps) {
  if (!donation) return null;

  const deadline = getTimeRemainingLabel(donation.expiresAt);
  const currentIdx = LIFECYCLE_STEPS.indexOf(donation.status);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
      <div className="w-full max-w-xl bg-white h-full overflow-y-auto border-l border-slate-200 flex flex-col">
        <div className="px-6 py-5 border-b border-slate-200 flex items-start justify-between gap-4 sticky top-0 bg-white z-10">
          <div>
            <div className="flex items-center gap-2 text-xs">
              <span className="font-mono text-slate-500">{donation.donationCode}</span>
              <span aria-hidden="true">·</span>
              <span className={`font-semibold ${getStatusTone(donation.status)}`}>
                {donation.status}
              </span>
            </div>
            <h2 className="mt-1 text-lg font-bold text-slate-900">{donation.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close detail panel"
            className="p-2 text-slate-400 hover:text-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 flex-1 text-sm">
          {/* Lifecycle Progression */}
          <div>
            <p className="text-xs font-semibold text-slate-500 mb-3">Rescue Lifecycle</p>
            {donation.status === 'Cancelled' || donation.status === 'Expired' ? (
              <p className="text-sm font-semibold text-red-700">
                Terminated state: {donation.status}
              </p>
            ) : (
              <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {LIFECYCLE_STEPS.map((step, idx) => {
                  const done = currentIdx >= idx;
                  const active = currentIdx === idx;
                  return (
                    <li
                      key={step}
                      className={`px-3 py-2 rounded-lg border text-xs ${
                        active
                          ? 'border-emerald-700 bg-emerald-50 text-emerald-900 font-semibold'
                          : done
                            ? 'border-slate-200 bg-slate-50 text-slate-800 font-medium'
                            : 'border-slate-100 bg-white text-slate-400'
                      }`}
                    >
                      <span className="font-mono mr-1">{idx + 1}.</span>
                      {step}
                    </li>
                  );
                })}
              </ol>
            )}
          </div>

          {/* Quantity & Food Metadata */}
          <div className="pt-5 border-t border-slate-200 grid grid-cols-2 gap-4">
            <div>
              <p className="text-xs text-slate-500">Quantity & Yield</p>
              <p className="mt-0.5 font-semibold text-slate-900 font-mono tabular-nums">
                {donation.quantity} {donation.unit} (~{donation.estimatedMeals} meals)
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Category & Diet</p>
              <p className="mt-0.5 font-medium text-slate-900">
                {donation.category} · {donation.dietaryType}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Prepared At</p>
              <p className="mt-0.5 text-slate-800 font-mono tabular-nums">
                {formatDateTime(donation.preparedAt)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Safe Collection Deadline</p>
              <p
                className={`mt-0.5 font-mono tabular-nums font-medium ${
                  deadline.expired ? 'text-red-700' : deadline.urgent ? 'text-amber-700' : 'text-slate-800'
                }`}
              >
                {formatDateTime(donation.expiresAt)}
              </p>
              <p className="text-xs text-slate-500">{deadline.label}</p>
            </div>
          </div>

          {/* Description & Safety Controls */}
          <div className="pt-5 border-t border-slate-200 space-y-4">
            {donation.description && (
              <div>
                <p className="text-xs font-semibold text-slate-500 mb-1">Description</p>
                <p className="text-slate-700 leading-relaxed">{donation.description}</p>
              </div>
            )}

            <div>
              <p className="text-xs font-semibold text-slate-500 mb-1">Storage & Handling</p>
              <p className="text-slate-800">{donation.storageInstructions}</p>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-500 mb-1">Declared Allergens</p>
              <p className="text-slate-800">
                {donation.allergens.length > 0
                  ? donation.allergens.join(' · ')
                  : 'None declared by donor'}
              </p>
            </div>
          </div>

          {/* Pickup & Chain of Custody */}
          <div className="pt-5 border-t border-slate-200 space-y-3">
            <p className="text-xs font-semibold text-slate-500">Chain of Custody</p>
            <div className="space-y-2 text-sm">
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium text-slate-900">Donor: {donation.donorName}</p>
                  <p className="text-xs text-slate-600">
                    {donation.pickupAddress}, {donation.city}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 text-slate-700">
                <CheckCircle2 className="w-4 h-4 text-slate-400 shrink-0" />
                <span>
                  Claiming NGO:{' '}
                  <strong className="font-medium text-slate-900">
                    {donation.claimedByNgoName || 'Awaiting verified NGO claim'}
                  </strong>
                </span>
              </div>
              <div className="flex items-center gap-2 text-slate-700">
                <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                <span>
                  Assigned Volunteer:{' '}
                  <strong className="font-medium text-slate-900">
                    {donation.assignedVolunteerName || 'Not yet assigned'}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          {/* Food Safety Legal Disclaimer */}
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 flex items-start gap-3">
            <ShieldAlert className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
            <p className="text-xs text-slate-600 leading-relaxed">
              FoodBridge coordinates surplus food rescue logistics and does not inspect or certify
              food as safe. Inspect temperature, seals, and freshness upon pickup and receipt.
            </p>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          {onReport ? (
            <button
              type="button"
              onClick={() => onReport(donation)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 hover:text-red-800 cursor-pointer"
            >
              <Flag className="w-3.5 h-3.5" />
              Report Safety Issue
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            {onFeedback && donation.status === 'Completed' && (
              <button
                type="button"
                onClick={() => onFeedback(donation)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors cursor-pointer"
              >
                <Star className="w-3.5 h-3.5" />
                Leave Feedback
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
