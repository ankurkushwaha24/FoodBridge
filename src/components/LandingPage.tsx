import React, { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { ArrowRight, Clock, ShieldCheck, CheckCircle2, AlertTriangle, MapPin } from 'lucide-react';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { SafeImage } from './SafeImage';
import {
  formatDateTime,
  getStatusTone,
  getTimeRemainingLabel,
  isDonationExpired,
  type Donation,
} from '../types/foodbridge';

const HERO_IMG = '/src/assets/images/hero_food_rescue_1797198289877.jpg';
const MEALS_IMG = '/src/assets/images/category_cooked_meals_1797198290877.jpg';
const BAKERY_IMG = '/src/assets/images/category_bakery_produce_1797198291402.jpg';
const DELIVERY_IMG = '/src/assets/images/volunteer_delivery_hub_1797198291371.jpg';

interface LandingPageProps {
  onOpenPortal: () => void;
}

export function LandingPage({ onOpenPortal }: LandingPageProps) {
  const { firebaseUser, profile, signInWithGoogle } = useAuth();
  const { toast } = useToast();
  const [signingIn, setSigningIn] = useState(false);
  const [donations, setDonations] = useState<Donation[]>([]);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [feedFilter, setFeedFilter] = useState<'all' | 'Available' | 'Completed'>('all');

  useEffect(() => {
    let cancelled = false;
    async function loadPublicImpact() {
      setLoadingFeed(true);
      try {
        const q = query(
          collection(db, 'donations'),
          where('status', 'in', ['Available', 'Approved', 'Completed']),
          limit(60)
        );
        const snap = await getDocs(q);
        if (cancelled) return;
        const rows = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Donation, 'id'>) }))
          .sort((a, b) => {
            const ta = a.createdAt?.toMillis?.() || 0;
            const tb = b.createdAt?.toMillis?.() || 0;
            return tb - ta;
          });
        setDonations(rows);
      } catch (err) {
        console.warn('Public donations query warning:', err);
      } finally {
        if (!cancelled) setLoadingFeed(false);
      }
    }
    loadPublicImpact();
    return () => {
      cancelled = true;
    };
  }, []);

  const stats = useMemo(() => {
    const activeListings = donations.filter(
      (d) => d.status === 'Available' && !isDonationExpired(d)
    ).length;
    const completed = donations.filter((d) => d.status === 'Completed');
    const mealsRescued = completed.reduce((acc, d) => acc + (Number(d.estimatedMeals) || 0), 0);
    const activeMealsReady = donations
      .filter((d) => (d.status === 'Available' || d.status === 'Approved') && !isDonationExpired(d))
      .reduce((acc, d) => acc + (Number(d.estimatedMeals) || 0), 0);
    const cities = new Set(donations.map((d) => d.city.trim().toLowerCase()).filter(Boolean)).size;
    return {
      activeListings,
      completedCount: completed.length,
      mealsRescued,
      activeMealsReady,
      cities,
    };
  }, [donations]);

  const filteredDonations = useMemo(() => {
    const list = donations.filter((d) => {
      if (feedFilter === 'Available') return d.status === 'Available' && !isDonationExpired(d);
      if (feedFilter === 'Completed') return d.status === 'Completed';
      return !isDonationExpired(d) || d.status === 'Completed';
    });
    return list.slice(0, 6);
  }, [donations, feedFilter]);

  const handlePrimaryAction = async () => {
    if (firebaseUser) {
      onOpenPortal();
      return;
    }
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (error) {
      toast(
        'Sign-in did not complete',
        'error',
        error instanceof Error ? error.message : 'Please try signing in with Google again.'
      );
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            FoodBridge
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a
              href="#how-it-works"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#live-rescues"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Live Rescues
            </a>
            <a
              href="#impact"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Impact
            </a>
            <a
              href="#food-safety"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Food Safety
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handlePrimaryAction}
              disabled={signingIn}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {signingIn
                ? 'Signing In...'
                : firebaseUser
                  ? profile
                    ? 'Open Portal'
                    : 'Complete Setup'
                  : 'Sign In'}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split Section (items-stretch) */}
        <section className="bg-white border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-6 py-12 lg:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-between py-2">
                <div>
                  <p className="text-sm font-medium text-emerald-800 mb-4">
                    Surplus Food Coordination Network
                  </p>
                  <h1
                    className="font-bold tracking-tight text-slate-900 leading-[1.08] text-balance"
                    style={{ fontSize: 'clamp(2.25rem, 4vw, 3.6rem)' }}
                  >
                    Rescue Food. Reduce Waste. Feed Communities.
                  </h1>
                  <p className="mt-6 text-base text-slate-600 leading-relaxed max-w-xl">
                    FoodBridge connects restaurants, cafes, hostels, and event caterers with
                    admin-verified NGOs and local volunteers—coordinating atomic claim
                    reservations, time-bound pickup tracking, and live rescue analytics in one
                    role-based workspace.
                  </p>
                </div>

                <div className="mt-8 pt-6 border-t border-slate-200">
                  <div className="flex flex-wrap items-center gap-5">
                    <button
                      type="button"
                      onClick={handlePrimaryAction}
                      disabled={signingIn}
                      className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {firebaseUser ? 'Enter Your Role Portal' : 'Join with Google Account'}
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <a
                      href="#live-rescues"
                      className="text-sm font-medium text-slate-700 hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
                    >
                      Browse live listings
                    </a>
                  </div>
                  <p className="mt-4 text-xs text-slate-500">
                    Four dedicated portals: Donor · Verified NGO · Community Volunteer · Platform
                    Admin
                  </p>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="h-full min-h-[300px] lg:min-h-[420px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                  <SafeImage
                    src={HERO_IMG}
                    alt="Kitchen staff and food rescue volunteers packing surplus meals and artisan loaves into thermal transport crates"
                    className="w-full h-full object-cover"
                    fallbackLabel="Surplus Kitchen Rescue Operations"
                  />
                </div>
              </div>
            </div>

            {/* Full-Width 4-Column Live Impact Strip below Hero Split */}
            <div
              id="impact"
              className="mt-12 pt-8 border-t border-slate-200 grid grid-cols-2 lg:grid-cols-4 gap-8"
            >
              <div>
                <p className="text-xs font-medium text-slate-500">Meals Rescued (Completed)</p>
                <p className="mt-1.5 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
                  {loadingFeed ? '—' : stats.mealsRescued.toLocaleString()}
                </p>
                <p className="mt-1 text-xs text-slate-500">Verified NGO receipts on record</p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Available Surplus Listings</p>
                <p className="mt-1.5 text-3xl font-semibold text-emerald-800 font-mono tabular-nums">
                  {loadingFeed ? '—' : stats.activeListings.toLocaleString()}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {loadingFeed
                    ? 'Loading live database'
                    : `${stats.activeMealsReady.toLocaleString()} estimated meals ready`}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Completed Deliveries</p>
                <p className="mt-1.5 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
                  {loadingFeed ? '—' : stats.completedCount.toLocaleString()}
                </p>
                <p className="mt-1 text-xs text-slate-500">End-to-end tracked handoffs</p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Active Cities</p>
                <p className="mt-1.5 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
                  {loadingFeed ? '—' : Math.max(stats.cities, 0)}
                </p>
                <p className="mt-1 text-xs text-slate-500">Computed from live Firestore records</p>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works — Asymmetric Bento + Editorial Numbering */}
        <section id="how-it-works" className="max-w-7xl mx-auto px-6 py-16">
          <div className="max-w-2xl mb-10">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
              One Coordinated Lifecycle From Kitchen Counter to Community Table
            </h2>
            <p className="mt-3 text-base text-slate-600 leading-relaxed">
              Every surplus donation moves through an audited, concurrency-safe workflow designed
              to eliminate double-claims, missed pickups, and expired handoffs.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Step 01 + Visual */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
              <div className="p-6 sm:p-8 flex-1">
                <h3 className="text-lg font-semibold text-slate-900">
                  01. Donors List Surplus With Safety Controls
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Restaurants, cafes, hostels, and event teams publish surplus quantity,
                  preparation time, safe collection deadline, dietary category, allergen
                  disclosures, and storage guidance. Expired listings are automatically blocked from
                  claims.
                </p>
              </div>
              <div className="h-56 border-t border-slate-200">
                <SafeImage
                  src={MEALS_IMG}
                  alt="Prepared vegetarian grain bowls and curries sealed in catering trays for food rescue"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            {/* Step 02 + Visual */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
              <div className="p-6 sm:p-8 flex-1">
                <h3 className="text-lg font-semibold text-slate-900">
                  02. Admin-Verified NGOs Claim Atomically
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Organizations submit private registration dossiers for Admin review. Once
                  verified, transactional claims ensure only one NGO reserves a donation at a time.
                </p>
              </div>
              <div className="h-56 border-t border-slate-200">
                <SafeImage
                  src={BAKERY_IMG}
                  alt="Artisan sourdough bread loaves and fresh produce in wooden harvest crates"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            {/* Step 03 + Step 04 + Volunteer Hub Visual */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">
                  03. Volunteers Accept & Deliver Live
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Community drivers browse approved pickups, accept assignments atomically so no
                  two volunteers duplicate a trip, and update status from Assigned to Picked Up and
                  Delivered.
                </p>
              </div>
              <div className="pt-6 border-t border-slate-200">
                <h3 className="text-lg font-semibold text-slate-900">
                  04. Receipt Confirmation, Feedback & Oversight
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  NGOs confirm final receipt to close the rescue. Participants exchange
                  post-delivery ratings, while Admins oversee NGO verification, safety reports, and
                  live analytics charts.
                </p>
              </div>
            </div>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden min-h-[280px]">
              <SafeImage
                src={DELIVERY_IMG}
                alt="Community volunteer handing insulated food rescue boxes to a neighborhood kitchen coordinator"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </section>

        {/* Live Rescues Feed */}
        <section id="live-rescues" className="bg-white border-y border-slate-200">
          <div className="max-w-7xl mx-auto px-6 py-16">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
              <div>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                  Live Rescue Ledger
                </h2>
                <p className="mt-2 text-sm text-slate-600">
                  Real-time surplus food listings and completed community deliveries from the
                  database.
                </p>
              </div>

              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto">
                {(['all', 'Available', 'Completed'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setFeedFilter(tab)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      feedFilter === tab
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab === 'all' ? 'All Public' : tab}
                  </button>
                ))}
              </div>
            </div>

            {loadingFeed ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="border border-slate-200 rounded-xl p-6 bg-slate-50/50 animate-pulse h-48"
                  />
                ))}
              </div>
            ) : filteredDonations.length === 0 ? (
              <div className="border border-slate-200 rounded-xl p-10 text-center bg-slate-50">
                <p className="text-base font-semibold text-slate-900">
                  No surplus listings match this filter yet
                </p>
                <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto">
                  Sign in as a Donor to publish your first surplus food rescue, or sign in as an
                  Admin to load sample rescue records.
                </p>
                <button
                  type="button"
                  onClick={handlePrimaryAction}
                  className="mt-5 px-4 py-2 text-sm font-medium text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors cursor-pointer"
                >
                  {firebaseUser ? 'Open Your Portal' : 'Sign In to Get Started'}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredDonations.map((item) => {
                  const deadline = getTimeRemainingLabel(item.expiresAt);
                  return (
                    <article
                      key={item.id}
                      className="border border-slate-200 rounded-xl p-6 bg-white flex flex-col justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-3 text-xs">
                          <span className="font-mono text-slate-500">{item.donationCode}</span>
                          <span className={`font-semibold ${getStatusTone(item.status)}`}>
                            {item.status}
                          </span>
                        </div>

                        <h3 className="mt-2.5 text-base font-semibold text-slate-900 leading-snug">
                          {item.title}
                        </h3>

                        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                          <span>{item.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.dietaryType}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-slate-700 font-medium">
                            {item.quantity} {item.unit} (~{item.estimatedMeals} meals)
                          </span>
                        </div>

                        <p className="mt-3 text-sm text-slate-600 line-clamp-2 leading-relaxed">
                          {item.description || item.storageInstructions}
                        </p>
                      </div>

                      <div className="pt-4 border-t border-slate-100 space-y-1.5 text-xs text-slate-500">
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">
                            {item.donorName} · {item.city}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span
                            className={
                              item.status === 'Completed'
                                ? 'text-emerald-700'
                                : deadline.urgent
                                  ? 'text-amber-700 font-medium'
                                  : ''
                            }
                          >
                            {item.status === 'Completed'
                              ? `Delivered & confirmed · ${formatDateTime(item.updatedAt)}`
                              : `${deadline.label} (by ${formatDateTime(item.expiresAt)})`}
                          </span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Food Safety & Governance Notice */}
        <section id="food-safety" className="max-w-7xl mx-auto px-6 py-16">
          <div className="bg-white border border-slate-200 rounded-xl p-8 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5">
              <div className="flex items-center gap-2 text-emerald-800 text-sm font-semibold mb-2">
                <ShieldCheck className="w-4 h-4" />
                <span>Food Safety & Handling Controls</span>
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                Transparency Built Into Every Handoff
              </h2>
              <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                FoodBridge coordinates surplus food donations and volunteer logistics between
                participating donors and verified organizations. FoodBridge does not inspect,
                handle, or certify food as safe for consumption.
              </p>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 font-semibold text-slate-900">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>Mandatory Time Windows</span>
                </div>
                <p className="text-slate-600 leading-relaxed">
                  Every listing logs preparation timestamp and safe collection deadline. Expired
                  food is automatically locked from NGO claims.
                </p>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 font-semibold text-slate-900">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>Allergen & Storage Disclosures</span>
                </div>
                <p className="text-slate-600 leading-relaxed">
                  Donors declare dietary classification, common allergens, and holding temperature
                  or refrigeration guidance before publishing.
                </p>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 font-semibold text-slate-900">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>Private NGO Verification</span>
                </div>
                <p className="text-slate-600 leading-relaxed">
                  Registration certificates and verification dossiers are strictly accessible only
                  to the submitting NGO and platform administrators.
                </p>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 font-semibold text-slate-900">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>Direct Incident Reporting</span>
                </div>
                <p className="text-slate-600 leading-relaxed">
                  Any participant can flag food safety concerns, no-show pickups, or misleading
                  listings for immediate admin investigation.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="bg-white border-t border-slate-200">
        <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span
              className="text-sm font-bold text-slate-900"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              FoodBridge
            </span>
            <span aria-hidden="true">·</span>
            <span>Rescue Food. Reduce Waste. Feed Communities.</span>
          </div>
          <p>
            Coordination platform only — receiving NGOs and donors retain responsibility for local
            food-safety compliance.
          </p>
        </div>
      </footer>
    </div>
  );
}
