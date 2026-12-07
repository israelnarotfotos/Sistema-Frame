import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleAuthProvider,
  handleFirestoreError,
  OperationType,
} from '@/src/lib/firebase';
import { Profile } from '@/src/types/frame';
import { seedDemoEventsIfEmpty } from '@/src/lib/demoSeed';

interface AuthContextValue {
  user: User | null;
  profile: Profile | null;
  authReady: boolean;
  signingIn: boolean;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  getToken: () => Promise<string | null>;
  updateProfileSettings: (updates: {
    fullName: string;
    studioName: string;
    defaultCameraModel: string;
  }) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const syncUserProfile = useCallback(async (firebaseUser: User) => {
    const profileRef = doc(db, 'profiles', firebaseUser.uid);
    let resolvedName = firebaseUser.displayName || 'Fotógrafo FRAME';
    let token: string | undefined;
    try {
      const snap = await getDoc(profileRef);
      token = await firebaseUser.getIdToken();

      if (!snap.exists()) {
        const newProfile = {
          id: firebaseUser.uid,
          fullName: resolvedName,
          email: firebaseUser.email || '',
          studioName: 'Estúdio FRAME',
          avatarUrl: firebaseUser.photoURL || '',
          defaultCameraModel: 'Canon EOS R8',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(profileRef, newProfile);
        setProfile({
          ...newProfile,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      } else {
        const data = snap.data() as Profile;
        setProfile(data);
        resolvedName = data.fullName || resolvedName;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `profiles/${firebaseUser.uid}`);
    }

    await seedDemoEventsIfEmpty(firebaseUser.uid, resolvedName, token);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        try {
          await syncUserProfile(firebaseUser);
        } catch (err) {
          console.error('Erro ao sincronizar perfil:', err);
        }
      } else {
        setProfile(null);
      }
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, [syncUserProfile]);

  const signInWithGoogle = useCallback(async () => {
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } finally {
      setSigningIn(false);
    }
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
    setProfile(null);
  }, []);

  const getToken = useCallback(async () => {
    if (!auth.currentUser) return null;
    return auth.currentUser.getIdToken();
  }, []);

  const updateProfileSettings = useCallback(
    async (updates: {
      fullName: string;
      studioName: string;
      defaultCameraModel: string;
    }) => {
      if (!user) return;
      const profileRef = doc(db, 'profiles', user.uid);
      try {
        await updateDoc(profileRef, {
          fullName: updates.fullName.trim().slice(0, 120),
          studioName: updates.studioName.trim().slice(0, 120),
          defaultCameraModel: updates.defaultCameraModel.trim().slice(0, 80),
          updatedAt: serverTimestamp(),
        });
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                ...updates,
                updatedAt: new Date(),
              }
            : prev
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `profiles/${user.uid}`);
      }
    },
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        signingIn,
        signInWithGoogle,
        logout,
        getToken,
        updateProfileSettings,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth deve ser utilizado dentro de AuthProvider.');
  }
  return ctx;
}
