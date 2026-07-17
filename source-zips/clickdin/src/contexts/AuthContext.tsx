import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, User, signInWithPopup, signInWithRedirect, getRedirectResult, GoogleAuthProvider, signOut as firebaseSignOut, signInWithCredential } from 'firebase/auth';
import { collection, deleteDoc, deleteField, doc, getDoc, getDocs, serverTimestamp, setDoc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { handleFirestoreError } from '../lib/error';
import { getCurrentNativePlatform, getNativeNotificationPermissionStatus, getNativePushState, isNativeIOSWrapper, isNativeMacWrapper, isNativeWrapper, openNativeBrowserGoogleSignIn, signInWithNativeGoogle, signOutFromNativeGoogle, subscribeToNativePushState, supportsNativeGoogleSignIn } from '../lib/nativeBridge';
import { requestNotificationPermission } from '../lib/notifications';
import { OperationType } from '../types';

interface AuthContextType {
  currentUser: User | null;
  loading: boolean;
  signInWithGoogle: (options?: { forceAccountPicker?: boolean }) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  isPro: boolean;
  subscriptionActive: boolean;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export const useAuth = () => useContext(AuthContext);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isPro, setIsPro] = useState<boolean>(false);
  const [subscriptionActive, setSubscriptionActive] = useState<boolean>(false);

  const getFcmTokenDocId = (token: string) => (
    token.includes('/') ? encodeURIComponent(token) : token
  );

  const ensureUserProfile = async (user: User) => {
    console.log("Checking user in Firestore", user.uid);
    const userRef = doc(db, 'users', user.uid);
    const docSnap = await getDoc(userRef);
    const needsProfileSetup = !docSnap.exists() || !docSnap.data()?.email;
    if (needsProfileSetup) {
      console.log("User doc needs setup/updated, creating/updating:", user.uid);
      const nameParts = (user.displayName || 'Unknown').split(' ');
      const firstName = nameParts[0];
      const lastName = nameParts.slice(1).join(' ');

      await setDoc(userRef, {
        displayName: user.displayName || 'Unknown',
        firstName: firstName,
        lastName: lastName,
        email: user.email || '',
        photoURL: user.photoURL || '',
      }, { merge: true });
      console.log("User successfully created/merged in Firestore!");
    } else {
      console.log("User already exists with full profile in Firestore");
    }
  };

  useEffect(() => {
    if (!currentUser) return;

    const userRef = doc(db, 'users', currentUser.uid);
    setDoc(userRef, { status: 'online', lastActive: new Date() }, { merge: true })
      .catch(e => console.error("Error setting status online:", e));

    const handleVisibilityChange = () => {
      const isVisible = document.visibilityState === 'visible';
      setDoc(userRef, { 
        status: isVisible ? 'online' : 'offline', 
        lastActive: new Date() 
      }, { merge: true })
        .catch(e => console.error("Error setting status visibility change:", e));
    };

    const handleBeforeUnload = () => {
      setDoc(userRef, { status: 'offline', lastActive: new Date() }, { merge: true })
        .catch(e => console.error("Error setting status offline beforeunload:", e));
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', handleBeforeUnload);

    // Heartbeat every 2 minutes while active
    const heartbeatInterval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        setDoc(userRef, { 
          status: 'online', 
          lastActive: new Date() 
        }, { merge: true })
          .catch(e => console.error("Heartbeat update error:", e));
      }
    }, 120000);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      clearInterval(heartbeatInterval);
      // Only set status to offline if the user is still logged in as this user (avoids permission errors on sign out)
      if (auth.currentUser && auth.currentUser.uid === currentUser.uid) {
        setDoc(userRef, { status: 'offline', lastActive: new Date() }, { merge: true })
          .catch(e => console.error("Error setting status offline on cleanup:", e));
      }
    };
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser || !isNativeIOSWrapper()) return;

    const promptKey = `clickin_ios_notification_prompted:${currentUser.uid}`;
    if (sessionStorage.getItem(promptKey) === 'true') {
      return;
    }

    if (getNativeNotificationPermissionStatus() !== 'default') {
      return;
    }

    const timer = window.setTimeout(() => {
      sessionStorage.setItem(promptKey, 'true');
      requestNotificationPermission().catch((error) => {
        console.error('Failed to request iOS notification permission:', error);
      });
    }, 10000);

    return () => {
      window.clearTimeout(timer);
    };
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser) return;

    const userRef = doc(db, 'users', currentUser.uid);
    let wrapperReadyInterval: number | null = null;

    const persistNativePushState = async (state: {
      token: string;
      permission: NotificationPermission;
      apnsToken?: string | null;
      apnsEnvironment?: 'development' | 'production' | null;
    }): Promise<boolean> => {
      const platform = getCurrentNativePlatform() || 'android';
      console.log('Persisting native push state:', { ...state, platform, userId: currentUser.uid });

      const fcmTokensCollectionRef = collection(userRef, 'fcmTokens');
      const currentTokenDocId = getFcmTokenDocId(state.token);

      try {
        const fcmTokensRef = doc(fcmTokensCollectionRef, currentTokenDocId);
        await setDoc(fcmTokensRef, {
          token: state.token,
          permission: state.permission,
          platform,
          apnsToken: platform === 'ios' ? state.apnsToken || deleteField() : deleteField(),
          apnsEnvironment: platform === 'ios' ? state.apnsEnvironment || deleteField() : deleteField(),
          updatedAt: serverTimestamp(),
        }, { merge: true });

        const existingTokenDocs = await getDocs(fcmTokensCollectionRef);
        await Promise.all(existingTokenDocs.docs.map(async (tokenDoc) => {
          if (tokenDoc.id === currentTokenDocId) {
            return;
          }

          const tokenPlatform = tokenDoc.get('platform');
          if (tokenPlatform === platform || tokenDoc.id === '_placeholder') {
            await deleteDoc(tokenDoc.ref).catch(() => undefined);
          }
        }));

        await setDoc(userRef, {
          pushTokens: deleteField(),
          pushPermission: deleteField(),
        }, { merge: true });
        console.log('Native push token synced to Firestore subcollection:', { userId: currentUser.uid, token: state.token, platform, apnsToken: state.apnsToken || null });
        return true;
      } catch (error) {
        console.error('Failed to sync native push state:', error);
        return false;
      }
    };

    const syncNativePushState = async (): Promise<boolean> => {
      const nativeState = getNativePushState();
      const token = nativeState.token;
      console.log('Native push state sync requested:', { ...nativeState, userId: currentUser.uid });

      if (nativeState.platform === 'mac') {
        console.log('Skipping Firestore sync for macOS native wrapper push state.');
        return true;
      }

      if (!token) {
        console.log('Skipping Firestore sync because native FCM token is empty.');
        return false;
      }

      return persistNativePushState({
        token,
        permission: nativeState.permission,
        apnsToken: nativeState.apnsToken || null,
        apnsEnvironment: nativeState.apnsEnvironment || null,
      });
    };

    const maybeSyncWrapper = async () => {
      if (!isNativeWrapper()) {
        return;
      }

      const synced = await syncNativePushState();
      if (synced && wrapperReadyInterval !== null) {
        window.clearInterval(wrapperReadyInterval);
        wrapperReadyInterval = null;
      }
    };

    maybeSyncWrapper().catch((error) => {
      console.error('Failed initial native push state sync:', error);
    });

    wrapperReadyInterval = window.setInterval(() => {
      maybeSyncWrapper().catch((error) => {
        console.error('Failed wrapper-ready retry sync:', error);
      });
    }, 500);

    const unsubscribe = subscribeToNativePushState(async (state) => {
      console.log('Native push state event received:', state);
      if (state.platform === 'mac') {
        return;
      }

      if (!state.token) {
        console.log('Native push event ignored because token is empty.');
        return;
      }

      try {
        await persistNativePushState({
          token: state.token,
          permission: state.permission,
          apnsToken: state.apnsToken || null,
          apnsEnvironment: state.apnsEnvironment || null,
        });
        console.log('Updated Firestore push token from native event:', { userId: currentUser.uid, token: state.token });
      } catch (error) {
        console.error('Failed to persist updated native push state:', error);
      }
    });

    return () => {
      if (wrapperReadyInterval !== null) {
        window.clearInterval(wrapperReadyInterval);
      }
      unsubscribe();
    };
  }, [currentUser]);

  useEffect(() => {
    let isMounted = true;
    
    const redirectPromise = getRedirectResult(auth).catch((error) => {
      console.error("Redirect sign-in error:", error);
      sessionStorage.setItem('auth_redirect_error', error.message || "Failed to sign in via redirect. Your browser may be blocking third-party cookies or the domain is unauthorized.");
    });

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        // Ensure user doc exists first before setting currentUser to avoid race conditions on pages like PaymentSuccess
        try {
          await ensureUserProfile(user);
          const userRef = doc(db, 'users', user.uid);
          const docSnap = await getDoc(userRef);
          if (docSnap.exists() && isMounted) {
            const data = docSnap.data();
            setIsPro(!!data.isPro);
            setSubscriptionActive(!!data.subscriptionActive);
          }
        } catch (error) {
          console.error("Failed to verify/create user profile:", error);
          handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
        }
        if (isMounted) {
          setCurrentUser(user);
          setLoading(false);
        }
      } else {
        await redirectPromise;
        if (isMounted) {
          if (!auth.currentUser) {
            setCurrentUser(null);
          } else {
            setCurrentUser(auth.currentUser);
          }
          setIsPro(false);
          setSubscriptionActive(false);
          setLoading(false);
        }
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  // Real-time onSnapshot listener for reactivity (e.g. after successful payment)
  useEffect(() => {
    if (!currentUser) {
      setIsPro(false);
      setSubscriptionActive(false);
      return;
    }

    const userRef = doc(db, 'users', currentUser.uid);
    const unsubscribe = onSnapshot(userRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setIsPro(!!data.isPro);
        setSubscriptionActive(!!data.subscriptionActive);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `users/${currentUser.uid}`);
    });

    return () => unsubscribe();
  }, [currentUser]);

  const signInWithGoogle = async (options?: { forceAccountPicker?: boolean }) => {
    try {
      let user: User;

      if (isNativeMacWrapper()) {
        const opened = openNativeBrowserGoogleSignIn();
        if (!opened) {
          throw new Error('Unable to open browser for Google sign-in.');
        }
        return;
      }

      if (supportsNativeGoogleSignIn()) {
        const nativeResult = await signInWithNativeGoogle({
          forceAccountPicker: options?.forceAccountPicker,
        });
        if (!nativeResult.idToken) {
          throw new Error('Native Google sign-in did not return an ID token.');
        }

        const credential = GoogleAuthProvider.credential(nativeResult.idToken);
        const result = await signInWithCredential(auth, credential);
        user = result.user;
      } else {
        const provider = new GoogleAuthProvider();
        
        try {
          const result = await signInWithPopup(auth, provider);
          user = result.user;
        } catch (popupError: any) {
           throw popupError;
        }
      }

      // Real devices can lag firing onAuthStateChanged after the native
      // Google flow returns. Update local auth state immediately once
      // Firebase accepts the credential so the wrapper exits /login.
      await ensureUserProfile(user);
      const userRef = doc(db, 'users', user.uid);
      const docSnap = await getDoc(userRef);
      if (docSnap.exists()) {
        const data = docSnap.data();
        setIsPro(!!data.isPro);
        setSubscriptionActive(!!data.subscriptionActive);
      }
      setCurrentUser(user);
    } catch (error) {
      console.error('Login failed:', error);
      throw error;
    }
  };

  const signOut = async () => {
    if (currentUser) {
      try {
        const userRef = doc(db, 'users', currentUser.uid);
        await setDoc(userRef, { status: 'offline', lastActive: new Date() }, { merge: true });
      } catch (e) {
        console.warn("Could not set status offline before signing out:", e);
      }
    }
    await firebaseSignOut(auth);
    if (isNativeWrapper()) {
      signOutFromNativeGoogle();
    }
  };

  const refreshProfile = async () => {
    if (auth.currentUser) {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      setCurrentUser(auth.currentUser);
      const userRef = doc(db, 'users', auth.currentUser.uid);
      const docSnap = await getDoc(userRef);
      if (docSnap.exists()) {
        const data = docSnap.data();
        setIsPro(!!data.isPro);
        setSubscriptionActive(!!data.subscriptionActive);
      }
    }
  };

  return (
    <AuthContext.Provider value={{ currentUser, loading, signInWithGoogle, signOut, refreshProfile, isPro, subscriptionActive }}>
      {!loading && children}
    </AuthContext.Provider>
  );
};
