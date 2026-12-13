import React, { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './components/LandingPage';
import { OnboardingModal } from './components/OnboardingModal';
import { AppShell } from './components/AppShell';

function FoodBridgeRouter() {
  const { firebaseUser, profile, authReady, profileLoading, needsOnboarding } = useAuth();
  const [showPublicLanding, setShowPublicLanding] = useState(false);

  // When a user signs out, reset to public view; when they sign in, enter onboarding or portal
  useEffect(() => {
    if (!firebaseUser) {
      setShowPublicLanding(false);
    }
  }, [firebaseUser]);

  if (!authReady || (firebaseUser && profileLoading)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center space-y-2">
          <p
            className="text-xl font-bold text-slate-900"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            FoodBridge
          </p>
          <p className="text-xs text-slate-500">Connecting to workspace...</p>
        </div>
      </div>
    );
  }

  if (!firebaseUser || showPublicLanding) {
    return <LandingPage onOpenPortal={() => setShowPublicLanding(false)} />;
  }

  if (needsOnboarding || !profile) {
    return <OnboardingModal />;
  }

  return <AppShell onViewLanding={() => setShowPublicLanding(true)} />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <FoodBridgeRouter />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
