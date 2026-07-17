import * as React from 'react';
import { useState, useEffect, ReactNode } from 'react';
import { 
  auth, db, googleProvider, signInWithPopup, signOut, onAuthStateChanged, 
  doc, setDoc, getDoc, onSnapshot, serverTimestamp, handleFirestoreError, OperationType
} from './firebase';
import { User } from 'firebase/auth';
import { UserProfile, WhiteLabelConfig, Cafe } from './types';
import { cn } from './lib/utils';
import { Coffee, LogOut, AlertTriangle, RefreshCw } from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { motion, AnimatePresence } from 'motion/react';
import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';

// Decoupled portal components & constants
import { COLOR_THEMES, DEFAULT_WHITE_LABEL } from './constants';
import { PortalSwitcher } from './portals/PortalSwitcher';
import { CustomerPortalFlow } from './portals/CustomerPortal';
import { CafePortalFlow } from './portals/CafePortal';
import { SuperAdminPortalFlow } from './portals/AdminPortal';
import CafeStorefront from './components/CafeStorefront';
import { AdminModulesDashboard } from './components/AdminModulesDashboard';

// --- Error Boundary ---

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: any;
}

class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = { hasError: false, error: null };

  constructor(props: ErrorBoundaryProps) {
    super(props);
  }

  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      let errorMessage = "Something went wrong.";
      try {
        const parsed = JSON.parse(this.state.error.message);
        if (parsed.error && parsed.error.includes("Missing or insufficient permissions")) {
          errorMessage = "You don't have permission to access this data. Please check your account role.";
        }
      } catch (e) {
        errorMessage = this.state.error.message || errorMessage;
      }

      return (
        <div className="min-h-screen flex items-center justify-center bg-stone-50 p-4">
          <div className="max-w-md w-full bg-white p-8 rounded-3xl shadow-xl border border-red-100 text-center">
            <div className="w-16 h-16 bg-red-50 rounded-2xl flex items-center justify-center mx-auto mb-6">
              <AlertTriangle className="text-red-500 w-8 h-8" />
            </div>
            <h2 className="text-2xl font-serif font-bold text-stone-900 mb-2">Oops!</h2>
            <p className="text-stone-500 mb-8">{errorMessage}</p>
            <button 
              onClick={() => window.location.reload()}
              className="w-full flex items-center justify-center gap-2 bg-stone-900 text-white py-3 rounded-2xl font-bold hover:bg-stone-800 transition-all cursor-pointer"
            >
              <RefreshCw size={18} />
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// --- Login & Loading ---

import { Store, Users, ShieldCheck } from 'lucide-react';

const Login = () => {
  const handleLogin = () => {
    sessionStorage.setItem('preferred_signup_role', 'admin');
    signInWithPopup(auth, googleProvider);
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#fbfbfa] p-4 sm:p-8 relative overflow-hidden">
      {/* Background ambient light */}
      <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] rounded-full bg-amber-500/5 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full bg-stone-500/5 blur-[120px] pointer-events-none" />

      <motion.div 
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-md w-full text-center relative z-10 space-y-6"
      >
        <div className="w-16 h-16 bg-stone-950 rounded-2xl flex items-center justify-center mx-auto shadow-lg">
          <Coffee className="text-amber-400 w-8 h-8" />
        </div>

        <div className="space-y-2">
          <span className="bg-stone-900 text-white text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-md">
            ADMINISTRATOR HUB
          </span>
          <h1 className="text-4xl font-serif font-black text-stone-900 tracking-tight">
            Admin Modules
          </h1>
          <p className="text-stone-400 text-xs sm:text-sm max-w-sm mx-auto font-medium">
            Food App Store Rollout Engine & Enterprise Token Provisioner.
          </p>
        </div>

        <div className="bg-white p-8 rounded-[2rem] border border-stone-100 shadow-xl space-y-6 text-left">
          <h3 className="font-serif font-black text-stone-900 text-lg leading-none">Console Authentication</h3>
          <p className="text-[11.5px] leading-relaxed text-stone-500 font-medium">
            Authorization is restricted to registered platform administrators. Sign in to compile custom company white-label configurations, generate secure corporate dining tokens, and process orders.
          </p>

          <button
            onClick={handleLogin}
            className="w-full flex items-center justify-center gap-3 bg-stone-950 hover:bg-stone-850 text-white font-bold text-xs uppercase tracking-wider py-4 px-6 rounded-2xl active:scale-95 transition-all shadow-md cursor-pointer"
          >
            <img src="https://www.google.com/favicon.ico" alt="Google" className="w-4 h-4 rounded-full" />
            Sign in with Google credentials
          </button>
        </div>

        <div className="text-[10px] text-stone-400 uppercase tracking-widest font-black flex items-center justify-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          Verified Secure Operations Area
        </div>
      </motion.div>
    </div>
  );
};



const Loading = () => (
  <div className="min-h-screen flex items-center justify-center bg-[#fdfcfb]">
    <div className="flex flex-col items-center gap-4">
      <div className="w-12 h-12 border-4 border-stone-210 border-t-stone-900 rounded-full animate-spin" />
      <p className="text-stone-550 font-medium animate-pulse">Brewing your experience...</p>
    </div>
  </div>
);

// --- Navbar ---

const Navbar = ({ user, profile, whiteLabel, onLogout, onGoHome }: { 
  user: User, 
  profile: UserProfile | null, 
  whiteLabel: WhiteLabelConfig,
  onLogout: () => void,
  onGoHome: () => void
}) => {
  const isSuperAdmin = profile?.role === 'admin' || profile?.uid === 'YvvwnGJoTab0bZg5YACGrhmq1U53' || profile?.uid === 'KrqBOrYSNZbKFkkgZ3t3Qsm2uH13' || user.uid === 'YvvwnGJoTab0bZg5YACGrhmq1U53' || user.uid === 'KrqBOrYSNZbKFkkgZ3t3Qsm2uH13' || user.email === 'rj.kobella@gmail.com' || user.email === 'christinakobella@gmail.com';
  const theme = COLOR_THEMES[whiteLabel.accentColor as keyof typeof COLOR_THEMES] || COLOR_THEMES.stone;
  const canSwitchPortals = !whiteLabel.singleCafeMode || isSuperAdmin || profile?.role === 'admin';

  return (
    <nav className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-stone-100 px-4 py-3 flex items-center justify-between">
      <div className="flex items-center gap-2 cursor-pointer" onClick={onGoHome}>
        <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center", theme.bg)}>
          <Coffee className="text-white w-5 h-5 animate-pulse" />
        </div>
        <span className="font-serif font-bold text-xl text-stone-900">{whiteLabel.appName || 'Cafe Express'}</span>
      </div>
      
      <div className="flex items-center gap-4">
        {canSwitchPortals && (
          <button 
            onClick={onGoHome}
            className={cn("text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer", theme.accentText)}
          >
            Portals
          </button>
        )}

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2">
            {user.photoURL ? (
              <img src={user.photoURL} alt={user.displayName || ''} className="w-8 h-8 rounded-full border border-stone-200" referrerPolicy="no-referrer" />
            ) : (
              <div className="w-8 h-8 bg-stone-100 rounded-full flex items-center justify-center text-stone-500 font-bold text-xs border border-stone-200">
                {user.displayName?.charAt(0) || user.email?.charAt(0) || 'U'}
              </div>
            )}
            <div className="hidden sm:flex flex-col items-start leading-tight">
              <span className="text-xs font-bold text-stone-900">{user.displayName || 'User'}</span>
              <span className={cn("text-[10px] uppercase font-bold tracking-tighter", theme.text)}>
                {isSuperAdmin ? 'Platform Admin' : profile?.role === 'cafeOwner' ? 'Cafe Owner' : profile?.role === 'staff' ? 'Barista Operator' : 'Customer'}
              </span>
            </div>
          </div>
          <button 
            onClick={onLogout}
            className="p-2 text-stone-400 hover:text-red-500 transition-colors cursor-pointer"
            title="Logout"
          >
            <LogOut size={18} />
          </button>
        </div>
      </div>
    </nav>
  );
};

// --- Core Application component ---

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAuthReady, setIsAuthReady] = useState(false);
  
  const [whiteLabel, setWhiteLabel] = useState<WhiteLabelConfig>(DEFAULT_WHITE_LABEL);

  const navigate = useNavigate();
  const location = useLocation();

  // Load white-label configuration snapshot from db
  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'settings', 'white_label'), (snapshot) => {
      if (snapshot.exists()) {
        setWhiteLabel(snapshot.data() as WhiteLabelConfig);
      } else {
        setWhiteLabel(DEFAULT_WHITE_LABEL);
      }
    }, (error) => {
      console.warn("White-label settings not loaded. Defaulting.", error);
    });
    return unsub;
  }, []);

  // Support dynamic brand locking via URL parameters, query parameters or custom rollout token
  useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    const token = searchParams.get('tenant') || searchParams.get('token') || searchParams.get('t') || searchParams.get('brand');
    
    if (token) {
      const canonicalToken = token.trim();
      const loadAndLockTenant = async () => {
        try {
          const { getDocs, collection, query } = await import('firebase/firestore');
          const snap = await getDocs(query(collection(db, 'cafes')));
          const matchingCafe = snap.docs.find(d => {
            const data = d.data();
            return d.id === canonicalToken || 
                   (data.slug && data.slug.toLowerCase() === canonicalToken.toLowerCase()) ||
                   (data.tenantToken && data.tenantToken.toLowerCase() === canonicalToken.toLowerCase());
          });
          
          if (matchingCafe) {
            const cafeObj = { id: matchingCafe.id, ...matchingCafe.data() } as Cafe;
            localStorage.setItem('tenant_lock_cafe_id', cafeObj.id);
            localStorage.setItem('tenant_lock_token', cafeObj.tenantToken || cafeObj.slug || cafeObj.id);
            localStorage.setItem('tenant_lock_name', cafeObj.name);
            
            toast.success(`Exclusive access configured for: ${cafeObj.name}!`, {
              description: "You have been locked to this brand store."
            });
            
            // Clean up tenant param from URL to keep address bar clean
            const newUrl = window.location.pathname;
            window.history.replaceState({}, '', newUrl);
            
            // If logged in, automatically sync their database assignedCafeId
            if (auth.currentUser) {
              const { doc, updateDoc } = await import('firebase/firestore');
              await updateDoc(doc(db, 'users', auth.currentUser.uid), {
                assignedCafeId: cafeObj.id
              });
            }
            
            // Direct Diner to Customer portal workspace to auto-open store
            navigate('/customer');
          } else {
            console.warn("No matching cafe found for tenant token:", canonicalToken);
          }
        } catch (err) {
          console.error("Failed to associate tenant token:", err);
        }
      };
      
      loadAndLockTenant();
    }
  }, [location, navigate]);

  useEffect(() => {
    let unsubProfile = () => {};
    
    const unsubscribeAuth = onAuthStateChanged(auth, async (u) => {
      unsubProfile(); // Clean up prior snapshot listeners if any
      
      if (u) {
        setUser(u);
        
        // Listen to User Profile changes in real-time
        unsubProfile = onSnapshot(doc(db, 'users', u.uid), async (snap) => {
          if (snap.exists()) {
            const currentProfile = snap.data() as UserProfile;
            const preferredRole = sessionStorage.getItem('preferred_signup_role');
            
            // Check if they should be a platform admin based on master emails or deliberate admin gateway request
            const isPlatformAdmin = u.email === 'rj.kobella@gmail.com' || u.email === 'christinakobella@gmail.com' || u.uid === 'YvvwnGJoTab0bZg5YACGrhmq1U53' || u.uid === 'KrqBOrYSNZbKFkkgZ3t3Qsm2uH13';
            
            if (isPlatformAdmin && currentProfile.role !== 'admin') {
              try {
                const updatedProfile = { ...currentProfile, role: 'admin' };
                await setDoc(doc(db, 'users', u.uid), updatedProfile, { merge: true });
                return; // Let snippet trigger snapshot run again
              } catch (err) {
                console.error("Failed to sync admin privilege elevation:", err);
              }
            } else if (!isPlatformAdmin && currentProfile.role === 'admin') {
              try {
                const updatedProfile = { ...currentProfile, role: 'customer' };
                await setDoc(doc(db, 'users', u.uid), updatedProfile, { merge: true });
                return; // Let snippet trigger snapshot run again
              } catch (err) {
                console.error("Failed to demote unauthorized admin profile:", err);
              }
            }

            // Sync with local tenant lock if role is customer
            const lockedCafeId = localStorage.getItem('tenant_lock_cafe_id');
            if (lockedCafeId && currentProfile.role === 'customer' && currentProfile.assignedCafeId !== lockedCafeId) {
              try {
                await setDoc(doc(db, 'users', u.uid), { assignedCafeId: lockedCafeId }, { merge: true });
                return;
              } catch (err) {
                console.error("Local tenant lock sync failed:", err);
              }
            }

            // If they clicked "Setup Vendor Account" but are registered as "customer", upgrade them to "cafeOwner"
            if (preferredRole === 'cafeOwner' && currentProfile.role === 'customer') {
              try {
                const updatedProfile = { ...currentProfile, role: 'cafeOwner' };
                await setDoc(doc(db, 'users', u.uid), updatedProfile, { merge: true });
                // The onSnapshot listener will trigger again with the updated role
              } catch (err) {
                console.error("Failed to upgrade customer to cafeOwner profile", err);
                setProfile(currentProfile);
                setLoading(false);
                setIsAuthReady(true);
              }
            } else {
              setProfile(currentProfile);
              setLoading(false);
              setIsAuthReady(true);
            }
          } else {
            // Document doesn't exist yet, construct the initial profile
            try {
              const isCustomAdmin = u.email === 'rj.kobella@gmail.com' || u.email === 'christinakobella@gmail.com' || u.uid === 'YvvwnGJoTab0bZg5YACGrhmq1U53' || u.uid === 'KrqBOrYSNZbKFkkgZ3t3Qsm2uH13';
              const preferredRole = sessionStorage.getItem('preferred_signup_role') || 'customer';
              const lockedCafeId = localStorage.getItem('tenant_lock_cafe_id') || null;

              const roleToAssign = isCustomAdmin ? 'admin' : (preferredRole === 'admin' ? 'customer' : preferredRole);

              const newProfile: UserProfile = {
                uid: u.uid,
                email: u.email || '',
                displayName: u.displayName || '',
                role: roleToAssign as any,
                assignedCafeId: roleToAssign === 'customer' ? lockedCafeId : null,
                createdAt: serverTimestamp(),
              };
              await setDoc(doc(db, 'users', u.uid), newProfile);
              // Profile state will be updated by the onSnapshot listener triggers automatically!
            } catch (err) {
              handleFirestoreError(err, OperationType.WRITE, `users/${u.uid}`);
              setLoading(false);
              setIsAuthReady(true);
            }
          }
        }, (error) => {
          handleFirestoreError(error, OperationType.GET, `users/${u.uid}`);
          setLoading(false);
          setIsAuthReady(true);
        });
      } else {
        setUser(null);
        setProfile(null);
        setLoading(false);
        setIsAuthReady(true);
      }
    });
    
    return () => {
      unsubscribeAuth();
      unsubProfile();
    };
  }, []);

  if (loading) return <Loading />;
  
  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[#fdfcfb] font-sans text-stone-900">
        <Toaster position="top-center" richColors />
        {!user ? (
          <Login />
        ) : (
          <>
            <Navbar 
              user={user} 
              profile={profile} 
              whiteLabel={whiteLabel}
              onLogout={() => signOut(auth)} 
              onGoHome={() => navigate('/')}
            />
            <main className="container mx-auto py-6">
              <AnimatePresence mode="wait">
                <Routes location={location} key={location.pathname}>
                  <Route path="/" element={
                    <motion.div 
                      key="admin-modules" 
                      initial={{ opacity: 0, scale: 0.99 }} 
                      animate={{ opacity: 1, scale: 1 }} 
                      exit={{ opacity: 0 }}
                    >
                      <AdminModulesDashboard user={user} profile={profile} whiteLabel={whiteLabel} onLogout={() => signOut(auth)} />
                    </motion.div>
                  } />
                  <Route path="/portals" element={
                    profile?.role === 'admin' ? (
                      <motion.div 
                        key="switcher" 
                        initial={{ opacity: 0, scale: 0.99 }} 
                        animate={{ opacity: 1, scale: 1 }} 
                        exit={{ opacity: 0 }}
                      >
                        <PortalSwitcher profile={profile} user={user} whiteLabel={whiteLabel} onSelectPortal={(p) => navigate(`/${p}`)} />
                      </motion.div>
                    ) : (
                      <Navigate to="/" replace />
                    )
                  } />
                  <Route path="/customer" element={
                    <motion.div 
                      key="customer" 
                      initial={{ opacity: 0, scale: 0.99 }} 
                      animate={{ opacity: 1, scale: 1 }} 
                      exit={{ opacity: 0 }}
                    >
                      <CustomerPortalFlow user={user} profile={profile} whiteLabel={whiteLabel} isAuthReady={isAuthReady} onBack={() => navigate('/')} />
                    </motion.div>
                  } />
                  <Route path="/cafe" element={
                    <motion.div 
                      key="cafe" 
                      initial={{ opacity: 0, scale: 0.99 }} 
                      animate={{ opacity: 1, scale: 1 }} 
                      exit={{ opacity: 0 }}
                    >
                      <CafePortalFlow user={user} profile={profile} whiteLabel={whiteLabel} isAuthReady={isAuthReady} onBack={() => navigate('/')} />
                    </motion.div>
                  } />
                  <Route path="/cafe/:slugOrId" element={
                    <motion.div 
                      key="storefront" 
                      initial={{ opacity: 0, scale: 0.99 }} 
                      animate={{ opacity: 1, scale: 1 }} 
                      exit={{ opacity: 0 }}
                    >
                      <CafeStorefront />
                    </motion.div>
                  } />
                  <Route path="/admin" element={
                    <motion.div 
                      key="admin" 
                      initial={{ opacity: 0, scale: 0.99 }} 
                      animate={{ opacity: 1, scale: 1 }} 
                      exit={{ opacity: 0 }}
                    >
                      <SuperAdminPortalFlow user={user} profile={profile} whiteLabel={whiteLabel} isAuthReady={isAuthReady} onBack={() => navigate('/')} />
                    </motion.div>
                  } />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </AnimatePresence>
            </main>
          </>
        )}
        <div className="h-16" />
      </div>
    </ErrorBoundary>
  );
}
