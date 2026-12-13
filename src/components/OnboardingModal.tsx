import React, { useState } from 'react';
import { Building2, HeartHandshake, Truck, Shield, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { registerUserProfile } from '../services/foodbridgeService';
import { FIELD_LIMITS, type UserRole } from '../types/foodbridge';

const ROLE_OPTIONS: {
  role: UserRole;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    role: 'donor',
    title: 'Food Donor',
    description: 'Restaurants, cafes, hostels, caterers, and food businesses posting edible surplus.',
    icon: Building2,
  },
  {
    role: 'ngo',
    title: 'NGO / Community Kitchen',
    description: 'Registered nonprofits and shelters claiming surplus food after admin verification.',
    icon: HeartHandshake,
  },
  {
    role: 'volunteer',
    title: 'Community Volunteer',
    description: 'Local drivers and riders coordinating timely pickups and verified handoffs.',
    icon: Truck,
  },
];

export function OnboardingModal() {
  const { firebaseUser, isBootstrappedAdmin, signOutUser } = useAuth();
  const { toast } = useToast();

  const [role, setRole] = useState<UserRole>(isBootstrappedAdmin ? 'admin' : 'donor');
  const [displayName, setDisplayName] = useState(firebaseUser?.displayName || '');
  const [city, setCity] = useState('Bengaluru');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [businessType, setBusinessType] = useState('Restaurant');
  const [organizationName, setOrganizationName] = useState('');
  const [vehicleType, setVehicleType] = useState('Two-Wheeler / Compact Car');
  const [submitting, setSubmitting] = useState(false);

  if (!firebaseUser) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim() || !city.trim()) {
      toast('Please fill in your name and city.', 'error');
      return;
    }
    if (role === 'donor' && !businessName.trim()) {
      toast('Please enter your restaurant or business name.', 'error');
      return;
    }
    if (role === 'ngo' && !organizationName.trim()) {
      toast('Please enter your NGO or community kitchen name.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await registerUserProfile({
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        photoURL: firebaseUser.photoURL || '',
        displayName,
        role,
        phone,
        city,
        address,
        businessName: role === 'donor' ? businessName : '',
        businessType: role === 'donor' ? businessType : '',
        organizationName: role === 'ngo' ? organizationName : '',
        vehicleType: role === 'volunteer' ? vehicleType : '',
      });
      toast('Account profile created', 'success', `Welcome to the FoodBridge ${role.toUpperCase()} portal.`);
    } catch (error) {
      toast(
        'Could not complete registration',
        'error',
        error instanceof Error ? error.message : 'Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 px-4 sm:px-6">
      <div className="max-w-2xl w-full mx-auto bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4 pb-6 border-b border-slate-200">
          <div>
            <p className="text-xs font-medium text-emerald-800">FoodBridge Account Setup</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">
              Choose Your Role on FoodBridge
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Signed in as <span className="font-medium text-slate-900">{firebaseUser.email}</span>.
              Public admin self-registration is disabled for platform security.
            </p>
          </div>
          <button
            type="button"
            onClick={() => signOutUser()}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-6">
          <div>
            <label className="block text-sm font-semibold text-slate-900 mb-3">
              Select Account Portal
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {ROLE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = role === opt.role;
                return (
                  <button
                    key={opt.role}
                    type="button"
                    onClick={() => setRole(opt.role)}
                    className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                      active
                        ? 'border-emerald-700 bg-emerald-50/50'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <Icon
                      className={`w-5 h-5 mb-2.5 ${active ? 'text-emerald-800' : 'text-slate-500'}`}
                    />
                    <p className="text-sm font-semibold text-slate-900">{opt.title}</p>
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">{opt.description}</p>
                  </button>
                );
              })}
            </div>

            {isBootstrappedAdmin && (
              <button
                type="button"
                onClick={() => setRole('admin')}
                className={`mt-3 w-full text-left p-4 rounded-xl border flex items-center gap-3 transition-colors cursor-pointer ${
                  role === 'admin'
                    ? 'border-emerald-700 bg-emerald-50/50'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <Shield
                  className={`w-5 h-5 shrink-0 ${role === 'admin' ? 'text-emerald-800' : 'text-slate-500'}`}
                />
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Platform Administrator (Verified Workspace Owner)
                  </p>
                  <p className="text-xs text-slate-600">
                    Manage NGO verifications, live Recharts analytics, user accounts, safety reports,
                    and test all role portals.
                  </p>
                </div>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ob-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                Full Name *
              </label>
              <input
                id="ob-name"
                type="text"
                required
                maxLength={FIELD_LIMITS.displayName}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
              />
            </div>

            <div>
              <label htmlFor="ob-city" className="block text-xs font-medium text-slate-700 mb-1.5">
                City *
              </label>
              <input
                id="ob-city"
                type="text"
                required
                maxLength={FIELD_LIMITS.city}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Bengaluru"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
              />
            </div>

            <div>
              <label htmlFor="ob-phone" className="block text-xs font-medium text-slate-700 mb-1.5">
                Contact Phone (Private)
              </label>
              <input
                id="ob-phone"
                type="tel"
                maxLength={FIELD_LIMITS.phone}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
              />
            </div>

            <div>
              <label htmlFor="ob-addr" className="block text-xs font-medium text-slate-700 mb-1.5">
                Default Pickup / Hub Address
              </label>
              <input
                id="ob-addr"
                type="text"
                maxLength={FIELD_LIMITS.address}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Street, neighborhood, landmark"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
              />
            </div>
          </div>

          {role === 'donor' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
              <div>
                <label htmlFor="ob-biz" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Business / Kitchen Name *
                </label>
                <input
                  id="ob-biz"
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.businessName}
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="e.g. Saffron Hearth Kitchen"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                />
              </div>
              <div>
                <label htmlFor="ob-biztype" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Business Type
                </label>
                <select
                  id="ob-biztype"
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                >
                  <option>Restaurant</option>
                  <option>Cafe / Bakery</option>
                  <option>Hostel / Mess</option>
                  <option>Event Organizer / Caterer</option>
                  <option>Grocery / Wholesale</option>
                </select>
              </div>
            </div>
          )}

          {role === 'ngo' && (
            <div className="pt-2 border-t border-slate-100 space-y-2">
              <label htmlFor="ob-org" className="block text-xs font-medium text-slate-700">
                NGO / Community Kitchen Name *
              </label>
              <input
                id="ob-org"
                type="text"
                required
                maxLength={FIELD_LIMITS.organizationName}
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                placeholder="e.g. Hope Table Community Kitchen"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
              />
              <p className="text-xs text-slate-500">
                After registration, upload your organization verification dossier inside the NGO
                Portal so an Admin can approve your account for claiming surplus food.
              </p>
            </div>
          )}

          {role === 'volunteer' && (
            <div className="pt-2 border-t border-slate-100">
              <label htmlFor="ob-veh" className="block text-xs font-medium text-slate-700 mb-1.5">
                Transport / Vehicle Type
              </label>
              <input
                id="ob-veh"
                type="text"
                maxLength={FIELD_LIMITS.vehicleType}
                value={vehicleType}
                onChange={(e) => setVehicleType(e.target.value)}
                placeholder="e.g. Hatchback Car with Thermal Crate"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
              />
            </div>
          )}

          <div className="pt-4 border-t border-slate-200 flex items-center justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 text-sm font-semibold text-white bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {submitting ? 'Creating Account...' : 'Create FoodBridge Account'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
