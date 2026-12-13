import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, onSnapshot, updateDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  type UserProfile,
  type UserRole,
} from '../types/foodbridge';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  profileLoading: boolean;
  needsOnboarding: boolean;
  isBootstrappedAdmin: boolean;
  isAdmin: boolean;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  switchAdminDemoRole: (nextRole: UserRole) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setProfile(null);
        setProfileLoading(false);
      }
    });
    return unsub;
  }, []);

  const uid = firebaseUser?.uid;

  useEffect(() => {
    if (!authReady || !uid) return;
    setProfileLoading(true);
    const userRef = doc(db, 'users', uid);
    const unsub = onSnapshot(
      userRef,
      (snap) => {
        if (snap.exists()) {
          setProfile(snap.data() as UserProfile);
        } else {
          setProfile(null);
        }
        setProfileLoading(false);
      },
      (error) => {
        setProfileLoading(false);
        handleFirestoreError(error, OperationType.GET, `users/${uid}`);
      }
    );
    return unsub;
  }, [authReady, uid]);

  const isBootstrappedAdmin = Boolean(
    firebaseUser?.emailVerified &&
      firebaseUser?.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  );

  const isAdmin = isBootstrappedAdmin || profile?.role === 'admin';
  const needsOnboarding = Boolean(authReady && firebaseUser && !profileLoading && !profile);

  const signInWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
  }, []);

  /**
   * Allows the bootstrapped admin to test Donor, NGO (auto-verified), Volunteer, or Admin portals cleanly.
   * Strictly blocked by Firestore security rules for any non-admin account.
   */
  const switchAdminDemoRole = useCallback(
    async (nextRole: UserRole) => {
      if (!firebaseUser || !isBootstrappedAdmin) return;
      const batch = writeBatch(db);
      const ngoStatus = nextRole === 'ngo' ? 'approved' : profile?.ngoVerificationStatus || 'unverified';
      batch.update(doc(db, 'users', firebaseUser.uid), {
        role: nextRole,
        ngoVerificationStatus: ngoStatus,
        volunteerAvailable: nextRole === 'volunteer' ? true : Boolean(profile?.volunteerAvailable),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'publicProfiles', firebaseUser.uid), {
        role: nextRole,
        ngoVerificationStatus: ngoStatus,
        volunteerAvailable: nextRole === 'volunteer' ? true : Boolean(profile?.volunteerAvailable),
        updatedAt: serverTimestamp(),
      });
      try {
        await batch.commit();
      } catch (error) {
        // Fallback if publicProfile doc wasn't created yet
        await updateDoc(doc(db, 'users', firebaseUser.uid), {
          role: nextRole,
          ngoVerificationStatus: ngoStatus,
          updatedAt: serverTimestamp(),
        });
        console.warn('Public profile role sync warning:', error);
      }
    },
    [firebaseUser, isBootstrappedAdmin, profile]
  );

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        authReady,
        profileLoading,
        needsOnboarding,
        isBootstrappedAdmin,
        isAdmin,
        signInWithGoogle,
        signOutUser,
        switchAdminDemoRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
