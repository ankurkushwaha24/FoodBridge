import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { updateOwnProfile } from '../services/foodbridgeService';
import { FIELD_LIMITS } from '../types/foodbridge';

export function ProfileSettingsView() {
  const { profile } = useAuth();
  const { toast } = useToast();

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [city, setCity] = useState(profile?.city || '');
  const [address, setAddress] = useState(profile?.address || '');
  const [businessName, setBusinessName] = useState(profile?.businessName || '');
  const [businessType, setBusinessType] = useState(profile?.businessType || 'Restaurant');
  const [organizationName, setOrganizationName] = useState(profile?.organizationName || '');
  const [volunteerAvailable, setVolunteerAvailable] = useState(
    Boolean(profile?.volunteerAvailable)
  );
  const [vehicleType, setVehicleType] = useState(profile?.vehicleType || '');
  const [saving, setSaving] = useState(false);

  if (!profile) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim() || !city.trim()) {
      toast('Name and city are required.', 'error');
      return;
    }
    setSaving(true);
    try {
      await updateOwnProfile(profile.uid, profile.role, {
        displayName,
        phone,
        city,
        address,
        businessName,
        businessType,
        organizationName,
        volunteerAvailable,
        vehicleType,
      });
      toast('Profile updated', 'success');
    } catch (error) {
      toast('Update failed', 'error', error instanceof Error ? error.message : '');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl">
      <div className="mb-6">
        <h2 className="text-xl font-bold text-slate-900">Account & Profile Settings</h2>
        <p className="mt-1 text-sm text-slate-600">
          Manage your operational details. Email and contact phone remain private to you and
          platform administrators.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
      >
        <div className="pb-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <div>
            Account: <span className="font-medium text-slate-900">{profile.email}</span>
          </div>
          <div>
            Role: <span className="font-semibold text-slate-900 capitalize">{profile.role}</span>
            {profile.role === 'ngo' && (
              <>
                <span className="mx-1.5">·</span>
                <span>
                  Verification:{' '}
                  <strong className="capitalize text-slate-900">
                    {profile.ngoVerificationStatus}
                  </strong>
                </span>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="pf-name" className="block text-xs font-medium text-slate-700 mb-1.5">
              Display Name *
            </label>
            <input
              id="pf-name"
              type="text"
              required
              maxLength={FIELD_LIMITS.displayName}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            />
          </div>

          <div>
            <label htmlFor="pf-city" className="block text-xs font-medium text-slate-700 mb-1.5">
              City *
            </label>
            <input
              id="pf-city"
              type="text"
              required
              maxLength={FIELD_LIMITS.city}
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            />
          </div>

          <div>
            <label htmlFor="pf-phone" className="block text-xs font-medium text-slate-700 mb-1.5">
              Phone (Private)
            </label>
            <input
              id="pf-phone"
              type="tel"
              maxLength={FIELD_LIMITS.phone}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            />
          </div>

          <div>
            <label htmlFor="pf-address" className="block text-xs font-medium text-slate-700 mb-1.5">
              Default Address
            </label>
            <input
              id="pf-address"
              type="text"
              maxLength={FIELD_LIMITS.address}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            />
          </div>
        </div>

        {profile.role === 'donor' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
            <div>
              <label htmlFor="pf-biz" className="block text-xs font-medium text-slate-700 mb-1.5">
                Business / Kitchen Name
              </label>
              <input
                id="pf-biz"
                type="text"
                maxLength={FIELD_LIMITS.businessName}
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
              />
            </div>
            <div>
              <label htmlFor="pf-bizt" className="block text-xs font-medium text-slate-700 mb-1.5">
                Business Type
              </label>
              <input
                id="pf-bizt"
                type="text"
                maxLength={FIELD_LIMITS.businessType}
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
              />
            </div>
          </div>
        )}

        {profile.role === 'ngo' && (
          <div className="pt-4 border-t border-slate-100">
            <label htmlFor="pf-org" className="block text-xs font-medium text-slate-700 mb-1.5">
              Organization Name
            </label>
            <input
              id="pf-org"
              type="text"
              maxLength={FIELD_LIMITS.organizationName}
              value={organizationName}
              onChange={(e) => setOrganizationName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            />
          </div>
        )}

        {profile.role === 'volunteer' && (
          <div className="pt-4 border-t border-slate-100 space-y-4">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={volunteerAvailable}
                onChange={(e) => setVolunteerAvailable(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-emerald-800 focus:ring-emerald-700"
              />
              <span className="text-sm text-slate-800 font-medium">
                Available for pickup assignments in {city || 'my city'}
              </span>
            </label>
            <div>
              <label htmlFor="pf-veh" className="block text-xs font-medium text-slate-700 mb-1.5">
                Vehicle / Transport Details
              </label>
              <input
                id="pf-veh"
                type="text"
                maxLength={FIELD_LIMITS.vehicleType}
                value={vehicleType}
                onChange={(e) => setVehicleType(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
              />
            </div>
          </div>
        )}

        <div className="pt-4 border-t border-slate-200 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 text-sm font-semibold text-white bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
