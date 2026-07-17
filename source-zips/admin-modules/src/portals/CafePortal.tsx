import * as React from 'react';
import { useState, useEffect } from 'react';
import { 
  db, handleFirestoreError, OperationType, collection, query, orderBy, onSnapshot, addDoc, updateDoc, doc, getDoc, getDocs, setDoc, deleteDoc, serverTimestamp, Timestamp, where 
} from '../firebase';
import { User } from 'firebase/auth';
import { MenuItem, Order, OrderStatus, UserProfile, Cafe, WhiteLabelConfig } from '../types';
import { COLOR_THEMES, PRESET_IMAGES, CATEGORIES } from '../constants';
import { cn } from '../lib/utils';
import { 
  Coffee, Clock, Plus, Timer, Package, CheckCircle, CheckCircle2, 
  Building, ArrowLeft, ChevronRight, RefreshCw, Trash2, Edit, Save, 
  UserPlus, Mail, ShieldAlert, Key, Globe, Eye, MapPin, CreditCard, Bell, UserCheck, QrCode, Store
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { formatDistanceToNow } from 'date-fns';
import { toast } from 'sonner';

// Helper custom slugifier
const slugify = (text: string) => 
  text.toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '');

export const CafePortalFlow = ({ user, profile, whiteLabel, isAuthReady, onBack }: {
  user: User,
  profile: UserProfile | null,
  whiteLabel: WhiteLabelConfig,
  isAuthReady: boolean,
  onBack: () => void
}) => {
  const [cafes, setCafes] = useState<Cafe[]>([]);
  const [selectedCafe, setSelectedCafe] = useState<Cafe | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [hasEnteredKDS, setHasEnteredKDS] = useState(false);
  
  // New cafe fields
  const [newCafe, setNewCafe] = useState({ 
    name: '', 
    description: '', 
    imageIdx: 0,
    openingHours: '8:00 AM - 4:00 PM',
    prepTime: '10-15 mins',
    pickupLocation: 'Stall #12, Market Square',
    paymentSettings: 'Pay on pickup at counter',
    notificationSettings: 'In-app and audio flash notifications enabled',
    accentColor: 'stone'
  });
  
  const [loading, setLoading] = useState(true);
  const [checkingStaff, setCheckingStaff] = useState(true);
  const [userRole, setUserRole] = useState<'admin' | 'cafeOwner' | 'staff' | 'customer'>('customer');
  const [staffCafeId, setStaffCafeId] = useState<string | null>(null);

  const isSuperAdmin = (profile?.role === 'admin' || user.email === 'rj.kobella@gmail.com' || user.email === 'christinakobella@gmail.com' || user.uid === 'YvvwnGJoTab0bZg5YACGrhmq1U53' || user.uid === 'KrqBOrYSNZbKFkkgZ3t3Qsm2uH13') && (
    user.email === 'rj.kobella@gmail.com' || 
    user.email === 'christinakobella@gmail.com' || 
    user.uid === 'YvvwnGJoTab0bZg5YACGrhmq1U53' || 
    user.uid === 'KrqBOrYSNZbKFkkgZ3t3Qsm2uH13'
  );

  // Load cafes with secure multi-tenant filtering
  useEffect(() => {
    if (!isAuthReady || checkingStaff) return;
    
    let unsub = () => {};
    setLoading(true);

    if (isSuperAdmin) {
      // Super admins can oversee all partner cafe cards
      unsub = onSnapshot(collection(db, 'cafes'), (snap) => {
        const list = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Cafe));
        setCafes(list);
        setLoading(false);
      }, (error) => {
        handleFirestoreError(error, OperationType.GET, 'cafes');
      });
    } else {
      // Standard vendors can only query their own specific company cafe data
      const targetCafeId = staffCafeId || profile?.cafeId;
      if (targetCafeId) {
        unsub = onSnapshot(doc(db, 'cafes', targetCafeId), (snap) => {
          if (snap.exists()) {
            const cafeObj = { id: snap.id, ...snap.data() } as Cafe;
            setCafes([cafeObj]);
            // Auto-select for smooth UI loading
            setSelectedCafe(cafeObj);
          } else {
            setCafes([]);
          }
          setLoading(false);
        }, (error) => {
          handleFirestoreError(error, OperationType.GET, `cafes/${targetCafeId}`);
        });
      } else {
        // No cafe registered yet for this vendor
        setCafes([]);
        setLoading(false);
      }
    }
    return () => unsub();
  }, [isAuthReady, isSuperAdmin, checkingStaff, staffCafeId, profile?.cafeId]);

  // Check custom staff assignments
  useEffect(() => {
    if (!isAuthReady || !user.email) {
      setCheckingStaff(false);
      return;
    }

    const findStaffAssociation = async () => {
      setCheckingStaff(true);
      try {
        const cafesSnap = await getDocs(collection(db, 'cafes'));
        for (const cDoc of cafesSnap.docs) {
          const sRef = doc(db, 'cafes', cDoc.id, 'staff', user.email.toLowerCase().trim());
          const sSnap = await getDoc(sRef);
          if (sSnap.exists()) {
            setStaffCafeId(cDoc.id);
            setUserRole('staff');
            setCheckingStaff(false);
            return;
          }
        }
        
        // If profile explicitly states owner/admin, sync it
        if (profile) {
          setUserRole(profile.role);
          if (profile.cafeId) {
            setStaffCafeId(profile.cafeId);
          }
        }
      } catch (err) {
        console.error("Checking staff assignments error:", err);
      } finally {
        setCheckingStaff(false);
      }
    };

    findStaffAssociation();
  }, [isAuthReady, user.email, profile]);

  // Auto-select Cafe for claimed Owner or Staff members
  useEffect(() => {
    if (cafes.length > 0) {
      if (staffCafeId) {
        const target = cafes.find(c => c.id === staffCafeId);
        if (target) {
          setSelectedCafe(target);
        }
      } else if (profile?.role === 'cafeOwner' && profile?.cafeId) {
        const target = cafes.find(c => c.id === profile.cafeId);
        if (target) {
          setSelectedCafe(target);
        }
      }
    }
  }, [cafes, staffCafeId, profile]);

  // Auto-enter KDS dashboard when cafe is loaded for standard merchant users
  useEffect(() => {
    if (selectedCafe && !isSuperAdmin) {
      setHasEnteredKDS(true);
    }
  }, [selectedCafe, isSuperAdmin]);

  const handleRegisterCafe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCafe.name || !newCafe.description) {
      toast.error("Please fill Cafe Name and Bio fields");
      return;
    }
    try {
      const baseSlug = slugify(newCafe.name);
      const randSuff = Math.random().toString(36).slice(2, 6);
      const uniqueSlug = `${baseSlug}-${randSuff}`;
      const randToken = 'tok-' + Math.random().toString(36).slice(2, 7).toUpperCase();

      const cafeDoc = {
        name: newCafe.name,
        description: newCafe.description,
        slug: uniqueSlug,
        imageUrl: PRESET_IMAGES[newCafe.imageIdx].url,
        logo: '',
        ownerUid: user.uid,
        openingHours: newCafe.openingHours,
        prepTime: newCafe.prepTime,
        pickupLocation: newCafe.pickupLocation,
        paymentSettings: newCafe.paymentSettings,
        notificationSettings: newCafe.notificationSettings,
        accentColor: newCafe.accentColor,
        tenantToken: randToken,
        createdAt: serverTimestamp()
      };
      
      const docRef = await addDoc(collection(db, 'cafes'), cafeDoc);
      
      // Update User Profile document to promote them as a Cafe Owner
      await setDoc(doc(db, 'users', user.uid), {
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || '',
        role: 'cafeOwner',
        cafeId: docRef.id,
        createdAt: serverTimestamp()
      }, { merge: true });

      toast.success("Successfully registered your brand cafe and promoted account to owner!");
      
      // Select the new cafe to load its dashboard instantly
      setSelectedCafe({ id: docRef.id, ...cafeDoc } as Cafe);
      setShowAddForm(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'cafes');
    }
  };

  // Is current user authorized to manage cafe settings?
  const currentRole = isSuperAdmin ? 'admin' : userRole;
  const canModifyBrandSettings = currentRole === 'admin' || currentRole === 'cafeOwner';

  const isNewVendor = profile?.role === 'cafeOwner' && !profile?.cafeId;

  // Onboarding setup form toggle helper
  useEffect(() => {
    // Check if the user specifically requested registration signup from the home card 2
    const flowIntent = sessionStorage.getItem('vendor_flow_intent');
    if (flowIntent === 'signup') {
      setShowAddForm(true);
    } else {
      setShowAddForm(false);
    }
    // Clear the action intent once examined
    sessionStorage.removeItem('vendor_flow_intent');
  }, []);

  // Render function for the single Cafe Vendor Portal card gateway (second screenshot)
  const renderGatewayCard = () => {
    const hasCafe = !!(profile?.cafeId || staffCafeId || selectedCafe);
    return (
      <div className="min-h-[70vh] flex items-center justify-center py-6 animate-fadeIn">
        <motion.div 
          initial={{ opacity: 0, scale: 0.98, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          className="bg-white p-10 rounded-[2.5rem] border border-stone-200/80 shadow-xs max-w-sm w-full text-left space-y-8 relative"
        >
          {/* Circular Store Icon */}
          <div className="w-16 h-16 bg-stone-900 text-white rounded-[1.25rem] flex items-center justify-center shadow-md pointer-events-none">
            <Store size={26} />
          </div>

          {/* Body Text */}
          <div className="space-y-3">
            <h3 className="text-2xl font-serif font-black text-stone-900 tracking-tight leading-snug">
              Cafe Vendor Portal
            </h3>
            <p className="text-stone-500 text-xs leading-relaxed font-sans font-medium">
              Register/list your unique micro-bistro, add custom menu items, set prices, and fulfill live incoming order tickets instantly.
            </p>
          </div>

          {/* Action Link/Button */}
          {hasCafe ? (
            <button 
              onClick={() => setHasEnteredKDS(true)}
              className="w-full flex items-center justify-between group bg-stone-900 hover:bg-stone-850 text-white font-bold text-xs uppercase tracking-widest py-4 px-6 rounded-2xl active:scale-95 transition-all shadow-md cursor-pointer mt-4"
            >
              <span className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                Enter Cafe KDS
              </span>
              <ChevronRight size={14} className="group-hover:translate-x-1 transition-transform" />
            </button>
          ) : (
            <button 
              onClick={() => setShowAddForm(true)}
              className="w-full flex items-center justify-between group bg-stone-900 hover:bg-stone-850 text-white font-bold text-xs uppercase tracking-widest py-4 px-6 rounded-2xl active:scale-95 transition-all shadow-md cursor-pointer mt-4"
            >
              <span>Setup New Vendor Account</span>
              <ChevronRight size={14} className="group-hover:translate-x-1 transition-transform" />
            </button>
          )}
        </motion.div>
      </div>
    );
  };

  const isPageLoading = loading || checkingStaff;

  if (isPageLoading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-4 animate-fadeIn">
        <div className="w-12 h-12 border-4 border-stone-200 border-t-stone-900 rounded-full animate-spin" />
        <p className="text-stone-550 font-medium text-xs uppercase tracking-widest animate-pulse">Brewing cafe vendor workspace...</p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto p-4">
      {(!isSuperAdmin && !hasEnteredKDS && (!selectedCafe || !showAddForm)) ? (
        renderGatewayCard()
      ) : (selectedCafe && (isSuperAdmin || hasEnteredKDS)) ? (
        <CafeManagerDashboard 
          cafe={selectedCafe} 
          isAuthReady={isAuthReady} 
          userRole={currentRole}
          canManageSettings={canModifyBrandSettings}
          onGoBack={() => {
            if (isSuperAdmin) {
              setSelectedCafe(null);
            } else {
              setHasEnteredKDS(false);
            }
          }} 
        />
      ) : (isNewVendor || !isSuperAdmin) ? (
        /* Dedicated Full-Screen Onboarding Setup Wizard */
        <div className="max-w-3xl mx-auto space-y-8 py-4 animate-fadeIn">
          <button 
            onClick={() => setShowAddForm(false)}
            className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-stone-500 hover:text-stone-900 transition-colors mb-2 cursor-pointer"
          >
            <ArrowLeft size={14} />
            Back to Gateway
          </button>
          <div className="text-center border-b border-stone-100 pb-6 mb-4">
            <div className="w-16 h-16 bg-stone-900 rounded-3xl flex items-center justify-center mx-auto mb-4 shadow-lg rotate-3">
              <Coffee className="text-white w-8 h-8 pointer-events-none animate-pulse" />
            </div>
            <h2 className="text-3xl font-serif font-black text-stone-900 tracking-tight text-stone-950">Create Your Company Account</h2>
            <p className="text-stone-500 text-sm mt-2 max-w-md mx-auto leading-relaxed">
              Complete your brand ordering page details below to launch your multi-tenant cafe software profile.
            </p>
          </div>

          <div className="bg-white rounded-3xl p-8 border border-stone-100 shadow-xl overflow-hidden">
            <div className="mb-6">
              <h3 className="text-xl font-serif font-bold text-stone-900">List Your Company Brand</h3>
              <p className="text-stone-400 text-xs">Submit configurations to establish your exclusive storefront URL and custom card parameters in absolute privacy.</p>
            </div>
            <form onSubmit={handleRegisterCafe} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">Cafe Brand Name</label>
                  <input 
                    type="text" 
                    required
                    placeholder="e.g. Sourdough Hearth" 
                    className="w-full p-3 rounded-2xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-950 text-xs font-semibold text-stone-700 hover:bg-stone-100/50 transition-colors"
                    value={newCafe.name}
                    onChange={e => setNewCafe({ ...newCafe, name: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">Description / Tagline</label>
                  <input 
                    type="text" 
                    required
                    placeholder="e.g. Hearth baked slices & hand-poured artisan blends" 
                    className="w-full p-3 rounded-2xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-950 text-xs font-semibold text-stone-700 hover:bg-stone-100/50 transition-colors"
                    value={newCafe.description}
                    onChange={e => setNewCafe({ ...newCafe, description: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">Opening Hours</label>
                  <input 
                    type="text" 
                    placeholder="e.g. 7:00 AM - 5:00 PM" 
                    className="w-full p-3 rounded-2xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-950 text-xs font-semibold text-stone-700 hover:bg-stone-100/50 transition-colors"
                    value={newCafe.openingHours}
                    onChange={e => setNewCafe({ ...newCafe, openingHours: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">Estimated Prep Time</label>
                  <input 
                    type="text" 
                    placeholder="e.g. 10-15 mins" 
                    className="w-full p-3 rounded-2xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-950 text-xs font-semibold text-stone-700 hover:bg-stone-100/50 transition-colors"
                    value={newCafe.prepTime}
                    onChange={e => setNewCafe({ ...newCafe, prepTime: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">Pickup Location Details</label>
                  <input 
                    type="text" 
                    placeholder="e.g. Stall #14, Market Square" 
                    className="w-full p-3 rounded-2xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-950 text-xs font-semibold text-stone-700 hover:bg-stone-100/50 transition-colors"
                    value={newCafe.pickupLocation}
                    onChange={e => setNewCafe({ ...newCafe, pickupLocation: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">Accent Theme Color</label>
                  <select 
                    className="w-full p-3 rounded-2xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-950 text-xs font-semibold text-stone-700 select-arrow"
                    value={newCafe.accentColor}
                    onChange={e => setNewCafe({ ...newCafe, accentColor: e.target.value })}
                  >
                    <option value="stone">Elegant Charcoal (Stone)</option>
                    <option value="amber">Warm Coffee (Amber)</option>
                    <option value="emerald">Organic Tea (Emerald)</option>
                    <option value="rose">Artisan Baker (Rose)</option>
                    <option value="indigo">Tech Bistro (Indigo)</option>
                    <option value="violet">Cosmic Dining (Violet)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">Billing Policy</label>
                  <input 
                    type="text" 
                    placeholder="e.g. Pay on pickup with cash/card" 
                    className="w-full p-3 rounded-2xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-950 text-xs font-semibold text-stone-700 hover:bg-stone-100/50 transition-colors"
                    value={newCafe.paymentSettings}
                    onChange={e => setNewCafe({...newCafe, paymentSettings: e.target.value})}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-bold text-stone-400 uppercase ml-2 block">Choose Artistic Banner Photography Preset</label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {PRESET_IMAGES.map((preset, idx) => (
                    <div 
                      key={idx}
                      onClick={() => setNewCafe({ ...newCafe, imageIdx: idx })}
                      className={cn(
                        "cursor-pointer rounded-2xl border-2 overflow-hidden h-20 transition-all relative group shadow-xs",
                        newCafe.imageIdx === idx ? "border-stone-950 scale-95 shadow-md" : "border-stone-100 opacity-60"
                      )}
                    >
                      <img src={preset.url} alt={preset.name} className="w-full h-full object-cover" />
                      <div className="absolute inset-x-0 bottom-0 bg-black/60 p-1 text-[8px] text-center text-white truncate font-medium">
                        {preset.name}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <button 
                type="submit" 
                className="w-full bg-stone-900 text-white font-bold py-4 rounded-2xl text-xs hover:bg-stone-850 transition-all uppercase tracking-wider shadow-lg flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99] transition-transform"
              >
                <Plus size={16} />
                Launch My Cafe Storefront Page
              </button>
            </form>
          </div>
        </div>
      ) : (
        /* Choose claimed cafe block / Registration Panel */
        <div className="space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-100 pb-6 mb-4">
            <div className="flex items-center gap-3">
              <button 
                onClick={onBack}
                className="p-2 border border-stone-200 hover:bg-stone-50 rounded-xl transition-colors cursor-pointer"
              >
                <ArrowLeft size={16} />
              </button>
              <div>
                <h2 className="text-2xl font-serif font-black text-stone-900">Cafe Vendor Hub</h2>
                <p className="text-stone-500 text-xs">Claim your micro-merchant workspace or open your staff ticket monitor screen.</p>
              </div>
            </div>
            
            {/* Standard users can register new white-label cards */}
            {!profile?.cafeId && (
              <button 
                onClick={() => setShowAddForm(!showAddForm)}
                className="bg-stone-900 hover:bg-stone-850 text-white text-xs font-bold uppercase tracking-wider py-3.5 px-6 rounded-2xl transition-all shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus size={14} />
                {showAddForm ? 'Hide Setup Form' : 'Register New Cafe Card'}
              </button>
            )}
          </div>

          <AnimatePresence>
            {showAddForm && (
              <motion.div 
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="bg-white rounded-3xl p-6 border border-stone-100 shadow-lg overflow-hidden"
              >
                <div className="mb-6">
                  <h3 className="text-lg font-serif font-bold text-stone-900">List Your Company Brand</h3>
                  <p className="text-stone-400 text-xs text-stone-505">Submit configurations to establish your exclusive storefront URL and custom card parameters.</p>
                </div>
                <form onSubmit={handleRegisterCafe} className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">Cafe Brand Name</label>
                      <input 
                        type="text" 
                        required
                        placeholder="e.g. Sourdough Hearth" 
                        className="w-full p-3 rounded-2xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-950 text-xs font-semibold text-stone-700"
                        value={newCafe.name}
                        onChange={e => setNewCafe({ ...newCafe, name: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">Description / Tagline</label>
                      <input 
                        type="text" 
                        required
                        placeholder="e.g. Hearth baked slices & hand-poured artisan blends" 
                        className="w-full p-3 rounded-2xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-950 text-xs font-semibold text-stone-700"
                        value={newCafe.description}
                        onChange={e => setNewCafe({ ...newCafe, description: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">Opening Hours</label>
                      <input 
                        type="text" 
                        placeholder="e.g. 7:00 AM - 5:00 PM" 
                        className="w-full p-3 rounded-2xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-950 text-xs font-semibold text-stone-700"
                        value={newCafe.openingHours}
                        onChange={e => setNewCafe({ ...newCafe, openingHours: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">Estimated Prep Time</label>
                      <input 
                        type="text" 
                        placeholder="e.g. 10-15 mins" 
                        className="w-full p-3 rounded-2xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-950 text-xs font-semibold text-stone-700"
                        value={newCafe.prepTime}
                        onChange={e => setNewCafe({ ...newCafe, prepTime: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">Pickup Location Details</label>
                      <input 
                        type="text" 
                        placeholder="e.g. Stall #14, Market Square" 
                        className="w-full p-3 rounded-2xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-950 text-xs font-semibold text-stone-700"
                        value={newCafe.pickupLocation}
                        onChange={e => setNewCafe({ ...newCafe, pickupLocation: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">Accent Theme Color</label>
                      <select 
                        className="w-full p-3 rounded-2xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-950 text-xs font-semibold text-stone-700 select-arrow"
                        value={newCafe.accentColor}
                        onChange={e => setNewCafe({ ...newCafe, accentColor: e.target.value })}
                      >
                        <option value="stone">Elegant Charcoal (Stone)</option>
                        <option value="amber">Warm Coffee (Amber)</option>
                        <option value="emerald">Organic Tea (Emerald)</option>
                        <option value="rose">Artisan Baker (Rose)</option>
                        <option value="indigo">Tech Bistro (Indigo)</option>
                        <option value="violet">Cosmic Dining (Violet)</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">Billing Policy</label>
                      <input 
                        type="text" 
                        placeholder="e.g. Pay on pickup with cash/card" 
                        className="w-full p-3 rounded-2xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-950 text-xs font-semibold text-stone-700"
                        value={newCafe.paymentSettings}
                        onChange={e => setNewCafe({...newCafe, paymentSettings: e.target.value})}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-stone-400 uppercase ml-2 block">Choose Artistic Banner Photography Preset</label>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                      {PRESET_IMAGES.map((preset, idx) => (
                        <div 
                          key={idx}
                          onClick={() => setNewCafe({ ...newCafe, imageIdx: idx })}
                          className={cn(
                            "cursor-pointer rounded-2xl border-2 overflow-hidden h-20 transition-all relative group shadow-xs",
                            newCafe.imageIdx === idx ? "border-stone-950 scale-95 shadow-md" : "border-stone-100 opacity-60"
                          )}
                        >
                          <img src={preset.url} alt={preset.name} className="w-full h-full object-cover" />
                          <div className="absolute inset-x-0 bottom-0 bg-black/60 p-1 text-[8px] text-center text-white truncate font-medium">
                            {preset.name}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <button 
                    type="submit" 
                    className="w-full bg-stone-900 text-white font-bold py-4 rounded-2xl text-xs hover:bg-stone-850 transition-all uppercase tracking-wider shadow-lg flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Plus size={16} />
                    Launch My Cafe Storefront Page
                  </button>
                </form>
              </motion.div>
            )}
          </AnimatePresence>

          {loading ? (
            <div className="flex justify-center items-center py-12">
              <div className="w-10 h-10 border-4 border-stone-200 border-t-stone-900 rounded-full animate-spin" />
            </div>
          ) : (
            <div className="space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-widest text-stone-400 px-2">Active Partner Cafes</h3>
              
              {cafes.length === 0 ? (
                <div className="bg-stone-50 border border-dashed border-stone-200 rounded-3xl p-16 text-center">
                  <Building size={48} className="mx-auto text-stone-300 mb-2" />
                  <p className="text-stone-400 font-medium text-sm">No cafes listed on the marketplace.</p>
                  <p className="text-stone-400 text-xs mt-1">Claim your white-label ordering space by using the setup form above!</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
                  {cafes.map(cafe => {
                    const isOwner = cafe.ownerUid === user.uid;
                    const isStaff = cafe.id === staffCafeId;
                    const canManage = isOwner || isStaff || isSuperAdmin;
                    
                    return (
                      <div 
                        key={cafe.id}
                        className={cn(
                          "bg-white rounded-3xl border border-stone-100 shadow-sm overflow-hidden flex flex-col justify-between group h-full",
                          (isOwner || isStaff) && "ring-2 ring-stone-900/10 shadow-md"
                        )}
                      >
                        <div className="h-36 bg-stone-100 overflow-hidden relative">
                          <img src={cafe.imageUrl || PRESET_IMAGES[0].url} alt={cafe.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                          <div className={cn(
                            "absolute top-3 left-3 text-[8px] uppercase tracking-widest font-black px-2 py-1 rounded-md text-white shadow-xs",
                            isOwner && "bg-amber-605 text-stone-950 bg-amber-400",
                            isStaff && "bg-blue-600",
                            (!isOwner && !isStaff) && "bg-stone-900/70"
                          )}>
                            {isOwner ? 'Owner' : isStaff ? 'My Staff CafeId' : 'Partner Cafe'}
                          </div>
                        </div>
                        <div className="p-5 flex-1 flex flex-col justify-between">
                          <div>
                            <h4 className="font-serif font-black text-base text-stone-900">{cafe.name}</h4>
                            <p className="text-stone-400 text-xs mb-4 line-clamp-2 leading-relaxed">{cafe.description}</p>
                          </div>
                          
                          {canManage ? (
                            <button 
                              onClick={() => setSelectedCafe(cafe)}
                              className="w-full bg-stone-950 text-white hover:bg-stone-850 py-3 rounded-xl font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1 group cursor-pointer"
                            >
                              Manage Live Dashboard
                              <ChevronRight size={13} className="group-hover:translate-x-0.5 transition-transform" />
                            </button>
                          ) : (
                            <div className="bg-stone-50 p-2 text-center rounded-xl text-stone-400 text-[10px] font-bold uppercase tracking-wider">
                              Merchant Access Retained
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const CafeManagerDashboard = ({ cafe, isAuthReady, userRole, canManageSettings, onGoBack }: {
  cafe: Cafe,
  isAuthReady: boolean,
  userRole: string,
  canManageSettings: boolean,
  onGoBack: () => void
}) => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Tab control
  const [activeTab, setActiveTab] = useState<'orders' | 'menu' | 'settings'>('orders');
  
  // Menu Item setup state
  const [newItem, setNewItem] = useState({ name: '', price: '', category: 'Coffee', description: '' });
  
  // Branded Config update states
  const [editBrand, setEditBrand] = useState({
    name: cafe.name || '',
    description: cafe.description || '',
    slug: cafe.slug || '',
    logo: cafe.logo || '',
    imageUrl: cafe.imageUrl || PRESET_IMAGES[0].url,
    openingHours: cafe.openingHours || '8:00 AM - 4:00 PM',
    prepTime: cafe.prepTime || '10-15 mins',
    pickupLocation: cafe.pickupLocation || '',
    paymentSettings: cafe.paymentSettings || '',
    notificationSettings: cafe.notificationSettings || '',
    accentColor: cafe.accentColor || 'stone',
    tenantToken: cafe.tenantToken || 'tok-' + Math.random().toString(36).slice(2, 7).toUpperCase()
  });

  // Staff registry
  const [staffList, setStaffList] = useState<string[]>([]);
  const [newStaffEmail, setNewStaffEmail] = useState('');

  useEffect(() => {
    if (!isAuthReady) return;

    // Secure query: Only fetch orders belonging to this specific cafe!
    const qOrders = query(collection(db, 'orders'), where('cafeId', '==', cafe.id));
    const unsubOrders = onSnapshot(qOrders, (snapshot) => {
      const ordersData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order));

      ordersData.sort((a, b) => {
        const dateA = a.createdAt?.toDate?.() || new Date(0);
        const dateB = b.createdAt?.toDate?.() || new Date(0);
        return dateB.getTime() - dateA.getTime();
      });
      setOrders(ordersData);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'orders');
    });

    // Listen to menu items for this specific cafe
    const qMenu = query(collection(db, 'cafes', cafe.id, 'menuItems'), orderBy('category', 'asc'));
    const unsubMenu = onSnapshot(qMenu, (snapshot) => {
      const menuData = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() } as MenuItem));
      setMenu(menuData);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `cafes/${cafe.id}/menuItems`);
    });

    // Listen to registered staff roster for this cafe
    const unsubStaff = onSnapshot(collection(db, 'cafes', cafe.id, 'staff'), (snap) => {
      setStaffList(snap.docs.map(doc => doc.id));
    });

    return () => {
      unsubOrders();
      unsubMenu();
      unsubStaff();
    };
  }, [isAuthReady, cafe.id]);

  const updateStatus = async (orderId: string, newStatus: OrderStatus) => {
    try {
      const updates: any = { status: newStatus, updatedAt: serverTimestamp() };
      if (newStatus === 'preparing') {
        const est = new Date();
        est.setMinutes(est.getMinutes() + 12);
        updates.estimatedReadyAt = Timestamp.fromDate(est);
      }
      await updateDoc(doc(db, 'orders', orderId), updates);
      toast.success(`Ticket status updated to ${newStatus}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `orders/${orderId}`);
    }
  };

  const toggleAvailability = async (itemId: string, current: boolean) => {
    try {
      await updateDoc(doc(db, 'cafes', cafe.id, 'menuItems', itemId), { available: !current });
      toast.success('Inventory availability toggled');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cafes/${cafe.id}/menuItems/${itemId}`);
    }
  };

  const deleteMenuItem = async (itemId: string) => {
    try {
      await updateDoc(doc(db, 'cafes', cafe.id, 'menuItems', itemId), { available: false, deleted: true });
      toast.success('Food option soft deleted');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cafes/${cafe.id}/menuItems/${itemId}`);
    }
  };

  const clearMenu = async () => {
    if (!confirm("Are you sure you want to flush all inventory indexes? This cannot be undone.")) return;
    try {
      const snapshot = await getDocs(query(collection(db, 'cafes', cafe.id, 'menuItems')));
      for (const d of snapshot.docs) {
        await updateDoc(doc(db, 'cafes', cafe.id, 'menuItems', d.id), { available: false, deleted: true });
      }
      toast.success('All items deleted successfully');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cafes/${cafe.id}/menuItems`);
    }
  };

  const addItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItem.name || !newItem.price) return;
    try {
      const itemData = {
        cafeId: cafe.id,
        name: newItem.name,
        price: parseFloat(newItem.price),
        category: newItem.category,
        description: newItem.description,
        available: true,
        deleted: false
      };
      await addDoc(collection(db, 'cafes', cafe.id, 'menuItems'), itemData);
      setNewItem({ name: '', price: '', category: 'Coffee', description: '' });
      toast.success(`Created item option: "${itemData.name}"`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cafes/${cafe.id}/menuItems`);
    }
  };

  const handleSaveWhiteLabel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editBrand.name) return;
    try {
      const slugValue = slugify(editBrand.slug || editBrand.name);
      const payload = {
        name: editBrand.name,
        description: editBrand.description,
        slug: slugValue,
        logo: editBrand.logo,
        imageUrl: editBrand.imageUrl,
        openingHours: editBrand.openingHours,
        prepTime: editBrand.prepTime,
        pickupLocation: editBrand.pickupLocation,
        paymentSettings: editBrand.paymentSettings,
        notificationSettings: editBrand.notificationSettings,
        accentColor: editBrand.accentColor,
        tenantToken: (editBrand.tenantToken || '').trim()
      };

      await updateDoc(doc(db, 'cafes', cafe.id), payload);
      toast.success("Cafe branding and white-label layout committed successfully!");
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cafes/${cafe.id}`);
    }
  };

  const handleRequestRollout = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateDoc(doc(db, 'cafes', cafe.id), {
        rolloutStatus: 'pending_approval',
        rolloutAppName: editBrand.name,
        rolloutRequestedAt: serverTimestamp()
      });
      toast.success("App Store compilation and rollout request submitted successfully!");
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cafes/${cafe.id}`);
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = newStaffEmail.toLowerCase().trim();
    if (!email) return;

    try {
      await setDoc(doc(db, 'cafes', cafe.id, 'staff', email), {
        email: email,
        assignedAt: serverTimestamp()
      });
      setNewStaffEmail('');
      toast.success(`Assigned ${email} as staff operator. They may now securely claim other order tickets.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cafes/${cafe.id}/staff`);
    }
  };

  const handleRevokeStaff = async (email: string) => {
    if (!confirm(`Are you sure you want to revoke operational credentials for ${email}?`)) return;
    try {
      await deleteDoc(doc(db, 'cafes', cafe.id, 'staff', email));
      toast.success(`Operational clearance revoked for ${email}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cafes/${cafe.id}/staff/${email}`);
    }
  };

  const seedMenu = async () => {
    const initialMenu = [
      { name: 'House Espresso', price: 3.50, category: 'Coffee', available: true, description: 'Rich and bold double shot crafted with organic beans.' },
      { name: 'Organic Caffè Latte', price: 4.50, category: 'Coffee', available: true, description: 'Double espresso with smooth velvet steamed oat milk.' },
      { name: 'Heirloom Cappuccino', price: 4.25, category: 'Coffee', available: true, description: 'Balanced cloud-like foam with our classic blend.' },
      { name: 'Vanilla Cold Brew', price: 4.75, category: 'Coffee', available: true, description: 'Slow steeped for 16-hours topped with real vanilla syrup.' },
      { name: 'Stone Matcha Latte', price: 5.25, category: 'Tea', available: true, description: 'Ceremonial Japanese matcha hand whisked with almond milk.' },
      { name: 'Spiced Chai Latte', price: 4.75, category: 'Tea', available: true, description: 'Warm organic masala chai spices topped with steamed milk.' },
      { name: 'Sourdough Avocado Toast', price: 12.00, category: 'Breakfast', available: true, description: 'Artisan sourdough slice thick spread with seasoned avocado and sesame crunch.' },
      { name: 'Bacon & Egg Breakfast Burrito', price: 10.50, category: 'Breakfast', available: true, description: 'Scrambled eggs, smoked cheddar, bacon, avocado inside warm flour tortilla.' },
      { name: 'Fresh Butter Croissant', price: 3.75, category: 'Pastries', available: true, description: 'Baked with layered premium french butter.' }
    ];
    try {
      for (const item of initialMenu) {
        const itemData = {
          ...item,
          cafeId: cafe.id,
          deleted: false
        };
        await addDoc(collection(db, 'cafes', cafe.id, 'menuItems'), itemData);
      }
      toast.success("Pre-seeded default menu cards successfully!");
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cafes/${cafe.id}/menuItems`);
    }
  };

  const activeOrders = orders.filter(o => o.status !== 'completed' && o.status !== 'cancelled');
  const pastOrders = orders.filter(o => o.status === 'completed' || o.status === 'cancelled');

  const theme = COLOR_THEMES[editBrand.accentColor as keyof typeof COLOR_THEMES] || COLOR_THEMES.stone;

  return (
    <div className="space-y-6 pb-12">
      {/* Banner info */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-stone-100 pb-6">
        <div className="flex items-center gap-3">
          <button 
            onClick={onGoBack}
            className="p-2 border border-stone-200 hover:bg-stone-50 rounded-xl transition-colors cursor-pointer"
          >
            <ArrowLeft size={16} />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-xl font-serif font-black text-stone-900">{cafe.name}</h3>
              <span className={cn("text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-md", theme.bg, "text-white")}>
                {userRole === 'staff' ? 'Barista Operator' : 'Store Administrator'}
              </span>
            </div>
            <p className="text-stone-400 text-xs">White-Label Control Deck • Active Store ID: <code className="bg-stone-50 text-[10px] p-1 font-bold rounded text-stone-850">#{cafe.id}</code></p>
          </div>
        </div>

        {/* Tab switchers */}
        <div className="flex bg-stone-100 p-1 rounded-xl shrink-0">
          <button 
            onClick={() => setActiveTab('orders')}
            className={cn(
              "px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer",
              activeTab === 'orders' ? "bg-white text-stone-900 shadow-sm animate-pulse" : "text-stone-500 hover:text-stone-700"
            )}
          >
            Tickets KDS ({activeOrders.length})
          </button>
          
          {canManageSettings && (
            <>
              <button 
                onClick={() => setActiveTab('menu')}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer",
                  activeTab === 'menu' ? "bg-white text-stone-900 shadow-sm" : "text-stone-500 hover:text-stone-700"
                )}
              >
                Food Catalog
              </button>
              <button 
                onClick={() => setActiveTab('settings')}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer",
                  activeTab === 'settings' ? "bg-white text-stone-900 shadow-sm" : "text-stone-500 hover:text-stone-700"
                )}
              >
                Branding & Setup
              </button>
            </>
          )}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 gap-4">
            <div className="w-8 h-8 border-4 border-stone-200 border-t-stone-900 rounded-full animate-spin" />
            <p className="text-stone-400 text-xs">Synchronizing transactional databases...</p>
          </div>
        ) : activeTab === 'orders' ? (
          /* Real-time Order fulfillment ticket terminal */
          <motion.div 
            key="orders-tab"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="grid gap-8"
          >
            <section>
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Clock className="text-stone-900" size={18} />
                  <h3 className="text-xs font-bold text-stone-900 uppercase tracking-widest pl-1">Kitchen Incoming Tickets ({activeOrders.length})</h3>
                </div>
                
                {/* Public link showcase */}
                <a 
                  href={`/cafe/${cafe.slug || cafe.id}`} 
                  target="_blank" 
                  rel="noreferrer"
                  className={cn("text-[10px] uppercase font-bold tracking-widest flex items-center gap-1.5 border border-stone-200 px-3 py-1.5 rounded-xl bg-white shadow-xs cursor-pointer", theme.text)}
                >
                  <Globe size={12} />
                  Open Public storefront
                </a>
              </div>
              
              {activeOrders.length === 0 ? (
                <div className="bg-stone-50 rounded-3xl p-16 text-center border border-dashed border-stone-200">
                  <Package className="mx-auto text-stone-300 mb-2" size={44} />
                  <p className="text-stone-400 text-sm font-semibold">Tension is clear. No active tickets currently in preparation.</p>
                  <p className="text-stone-400 text-xs mt-1">Keep this counter tab open to hear status alerts instantly.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {activeOrders.map(order => (
                    <motion.div 
                      key={order.id}
                      layout
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="bg-white rounded-3xl p-5 shadow-sm border border-stone-100 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex justify-between items-start mb-4">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-extrabold text-stone-950 font-mono text-sm leading-none">#{order.id.slice(-6).toUpperCase()}</span>
                              <span className="text-stone-300">•</span>
                              <span className="text-stone-900 font-bold text-sm leading-none">{order.customerName}</span>
                            </div>
                            <span className="text-[9px] text-stone-400 font-bold block mt-1">
                              Received {order.createdAt?.toDate ? formatDistanceToNow(order.createdAt.toDate(), { addSuffix: true }) : 'Just now'}
                            </span>
                            {order.customerContact && (
                              <span className="text-[10px] text-stone-500 font-medium font-mono bg-stone-50 px-1.5 py-0.5 rounded inline-block mt-1">
                                {order.customerContact}
                              </span>
                            )}
                          </div>
                          
                          <div className={cn(
                            "px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider",
                            order.status === 'pending' && "bg-amber-50 text-amber-700 border border-amber-100",
                            order.status === 'preparing' && "bg-blue-50 text-blue-700 border border-blue-100",
                            order.status === 'almost_ready' && "bg-indigo-50 text-indigo-700 border border-indigo-100 animate-pulse",
                            order.status === 'ready' && "bg-green-100 text-green-700 border border-green-200 animate-bounce"
                          )}>
                            {order.status.replace('_', ' ')}
                          </div>
                        </div>

                        {/* Ordered line items */}
                        <div className="space-y-2 mb-6 border-t border-stone-50 pt-3">
                          {order.items.map((item, idx) => (
                            <div key={idx} className="flex justify-between text-xs">
                              <span className="text-stone-700 font-medium">
                                <span className={cn("font-black mr-2 text-xs", theme.text)}>{item.quantity}x</span>
                                {item.name}
                              </span>
                              <span className="text-stone-400 font-mono">${(item.price * item.quantity).toFixed(2)}</span>
                            </div>
                          ))}
                          <div className="pt-2 border-t border-stone-50 flex justify-between font-black text-stone-950 text-xs">
                            <span className="uppercase tracking-wider text-[10px] text-stone-400">Invoice Total</span>
                            <span>${order.totalPrice.toFixed(2)}</span>
                          </div>
                        </div>
                      </div>

                      {/* Ticket controls */}
                      <div className="flex flex-wrap gap-2 pt-2 border-t border-stone-50">
                        {order.status === 'pending' && (
                          <button 
                            onClick={() => updateStatus(order.id, 'preparing')}
                            className={cn("flex-1 text-white text-xs py-2.5 rounded-xl font-bold transition-all cursor-pointer shadow-xs", theme.bg)}
                          >
                            Accept Ticket & Start
                          </button>
                        )}
                        {order.status === 'preparing' && (
                          <button 
                            onClick={() => updateStatus(order.id, 'almost_ready')}
                            className="flex-1 bg-indigo-650 hover:bg-indigo-700 text-white text-xs py-2.5 rounded-xl font-bold transition-all cursor-pointer shadow-xs"
                          >
                            Mark "Almost Ready"
                          </button>
                        )}
                        {order.status === 'almost_ready' && (
                          <button 
                            onClick={() => updateStatus(order.id, 'ready')}
                            className="flex-1 bg-green-600 hover:bg-green-700 text-white text-xs py-2.5 rounded-xl font-bold transition-all cursor-pointer shadow-xs"
                          >
                            Alert "Ready for Cabinet"
                          </button>
                        )}
                        {order.status === 'ready' && (
                          <button 
                            onClick={() => updateStatus(order.id, 'completed')}
                            className="flex-1 bg-stone-105 hover:bg-stone-200 text-stone-900 border border-stone-200 text-xs py-2.5 rounded-xl font-bold transition-all cursor-pointer"
                          >
                            Complete Pickup & Close
                          </button>
                        )}
                        <button 
                          onClick={() => updateStatus(order.id, 'cancelled')}
                          className="px-3 py-2 text-stone-400 hover:text-red-500 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Decline
                        </button>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </section>

            {/* Past orders dashboard history */}
            {pastOrders.length > 0 && (
              <section className="opacity-80 pt-4 border-t border-stone-100">
                <div className="flex items-center gap-2 mb-3">
                  <CheckCircle className="text-stone-400" size={16} />
                  <h4 className="text-[10px] font-bold text-stone-400 uppercase tracking-widest pl-1">Closed History Log (Last 6)</h4>
                </div>
                <div className="grid gap-2">
                  {pastOrders.slice(0, 6).map(order => (
                    <div key={order.id} className="bg-stone-50 rounded-2xl p-3 flex justify-between items-center text-xs border border-stone-100">
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-stone-400">ID: #{order.id.slice(-6).toUpperCase()}</span>
                        <span className="text-stone-700 font-bold">{order.customerName}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-stone-900 font-black mr-2">${order.totalPrice.toFixed(2)}</span>
                        <span className={cn(
                          "text-[9px] font-black uppercase px-2 py-0.5 rounded-md border",
                          order.status === 'completed' ? "bg-stone-100 text-stone-500 border-stone-200" : "bg-red-50 text-red-700 border-red-200"
                        )}>
                          {order.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </motion.div>
        ) : activeTab === 'menu' ? (
          /* Menu catalogs options listing */
          <motion.div 
            key="menu-tab"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="space-y-8"
          >
            <section className="bg-white p-6 rounded-3xl border border-stone-100 shadow-sm">
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h4 className="text-base font-serif font-black text-stone-950">Add Menu Item</h4>
                  <p className="text-xs text-stone-400 text-stone-505">Populate price metrics, categorizations, and recipes.</p>
                </div>
                <button 
                  onClick={seedMenu}
                  className="text-[10px] flex items-center gap-1 text-stone-400 hover:text-stone-905 border border-stone-100 px-3 py-1.5 rounded-xl bg-stone-50 transition-colors font-bold uppercase tracking-wider cursor-pointer shadow-xs"
                >
                  <RefreshCw size={11} />
                  Seed Artisan Presets
                </button>
              </div>

              <form onSubmit={addItem} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">Item Name</label>
                  <input 
                    type="text" 
                    required
                    placeholder="e.g. Sourdough Cranberry Muffin" 
                    className="w-full p-3 rounded-2xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-900 text-xs font-semibold text-stone-700"
                    value={newItem.name}
                    onChange={e => setNewItem({...newItem, name: e.target.value})}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">Target Price ($)</label>
                  <input 
                    type="number" 
                    step="0.01"
                    required
                    placeholder="e.g. 4.75" 
                    className="w-full p-3 rounded-2xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-900 text-xs font-semibold text-stone-700"
                    value={newItem.price}
                    onChange={e => setNewItem({...newItem, price: e.target.value})}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">Category Assignment</label>
                  <select 
                    className="w-full p-3 rounded-2xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-900 text-xs font-semibold text-stone-700 select-arrow"
                    value={newItem.category}
                    onChange={e => setNewItem({...newItem, category: e.target.value})}
                  >
                    {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">Food Description / Recipe Notes</label>
                  <input 
                    type="text" 
                    placeholder="Describe allergen details, size or ingredients..." 
                    className="w-full p-3 rounded-2xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-900 text-xs font-semibold text-stone-700"
                    value={newItem.description}
                    onChange={e => setNewItem({...newItem, description: e.target.value})}
                  />
                </div>
                <button type="submit" className="sm:col-span-2 bg-stone-950 hover:bg-stone-850 text-white text-xs font-bold uppercase tracking-wider py-3.5 rounded-2xl transition-all shadow-md flex items-center justify-center gap-1.5 mt-2 cursor-pointer">
                  <Plus size={16} />
                  Commit to Live Catalog
                </button>
              </form>
            </section>

            <section>
              <div className="flex justify-between items-center mb-4 border-b border-stone-50 pb-2">
                <h4 className="text-[10px] font-bold text-stone-400 uppercase tracking-widest pl-1">Listed Options ({menu.filter(i => !i.deleted).length})</h4>
                <button 
                  onClick={clearMenu}
                  className="text-xs text-red-500 hover:text-red-700 font-bold uppercase tracking-wider transition-colors cursor-pointer"
                >
                  Flush Entire Catalog
                </button>
              </div>

              <div className="grid gap-4">
                {CATEGORIES.map(category => {
                  const items = menu.filter(i => i.category === category && !i.deleted);
                  if (items.length === 0) return null;
                  return (
                    <div key={category} className="space-y-2">
                      <h5 className="text-[10px] font-bold text-stone-400 uppercase tracking-widest ml-2 px-1 mt-4">{category}</h5>
                      <div className="grid grid-cols-1 gap-2">
                        {items.map(item => (
                          <div key={item.id} className="bg-white p-4 rounded-2xl border border-stone-100 shadow-xs flex items-center justify-between group">
                            <div className="flex-1 pr-4">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-stone-900 text-sm">{item.name}</span>
                                <span className={cn("font-black text-xs", theme.text)}>${item.price.toFixed(2)}</span>
                              </div>
                              <p className="text-stone-400 text-xs truncate max-w-sm sm:max-w-xl mt-0.5">{item.description || 'No direct description notes.'}</p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button 
                                onClick={() => toggleAvailability(item.id, item.available)}
                                className={cn(
                                  "px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider transition-all border cursor-pointer",
                                  item.available 
                                    ? "bg-green-50 text-green-700 border-green-200" 
                                    : "bg-red-50 text-red-700 border-red-200"
                                )}
                              >
                                {item.available ? 'In Stock' : 'Sold Out'}
                              </button>
                              <button 
                                onClick={() => deleteMenuItem(item.id)}
                                className="p-2 text-stone-300 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100 cursor-pointer"
                                title="Remove item"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </motion.div>
        ) : (
          /* Brand-customization setup and operational guidelines (Settings tab) */
          <motion.div 
            key="settings-tab"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="grid grid-cols-1 lg:grid-cols-3 gap-8"
          >
            {/* Left/Middle Column edit branding configurations form */}
            <div className="lg:col-span-2 space-y-6">
              <form onSubmit={handleSaveWhiteLabel} className="bg-white p-6 rounded-3xl border border-stone-100 shadow-md space-y-6">
                <div>
                  <h4 className="text-base font-serif font-black text-stone-950">Storefront Theme & Branding</h4>
                  <p className="text-xs text-stone-400 text-stone-505">Modify direct customer layout aesthetics in real-time.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">Cafe Brand Name</label>
                    <input 
                      type="text" 
                      required
                      placeholder="e.g. Sourdough Hearth" 
                      className="w-full p-3 rounded-2xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-900 text-xs font-semibold text-stone-700"
                      value={editBrand.name}
                      onChange={e => setEditBrand({...editBrand, name: e.target.value})}
                    />
                  </div>
                  
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">URL friendly SEO Slug</label>
                    <div className="relative">
                      <span className="absolute left-3 top-3.5 text-[10px] font-mono text-stone-400">/cafe/</span>
                      <input 
                        type="text" 
                        required
                        placeholder="sourdough-hearth" 
                        className="w-full pl-14 p-3 rounded-2xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-905 text-xs font-semibold text-stone-700"
                        value={editBrand.slug}
                        onChange={e => setEditBrand({...editBrand, slug: e.target.value})}
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">Tagline bio / Short Intro</label>
                  <input 
                    type="text" 
                    required
                    placeholder="Merchant info intro shown on customer portal cards..." 
                    className="w-full p-3 rounded-2xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-900 text-xs font-semibold text-stone-700"
                    value={editBrand.description}
                    onChange={e => setEditBrand({...editBrand, description: e.target.value})}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">Logo Graphic Link (Web URL)</label>
                    <input 
                      type="url" 
                      placeholder="https://myphoto.com/logo.jpg" 
                      className="w-full p-3 rounded-2xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-950 text-xs font-semibold text-stone-700"
                      value={editBrand.logo}
                      onChange={e => setEditBrand({...editBrand, logo: e.target.value})}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">Banner Backdrop Graphic Link (or defaults)</label>
                    <input 
                      type="url" 
                      placeholder="https://unsplash.com/photos/...jpg" 
                      className="w-full p-3 rounded-2xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-950 text-xs font-semibold text-stone-700"
                      value={editBrand.imageUrl}
                      onChange={e => setEditBrand({...editBrand, imageUrl: e.target.value})}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">Opening Hours</label>
                    <input 
                      type="text" 
                      placeholder="e.g. 8:00 AM - 5:00 PM" 
                      className="w-full p-3 rounded-2xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-950 text-xs font-semibold text-stone-700"
                      value={editBrand.openingHours}
                      onChange={e => setEditBrand({...editBrand, openingHours: e.target.value})}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">Average preparation time</label>
                    <input 
                      type="text" 
                      placeholder="e.g. 10-15 mins" 
                      className="w-full p-3 rounded-2xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-950 text-xs font-semibold text-stone-700"
                      value={editBrand.prepTime}
                      onChange={e => setEditBrand({...editBrand, prepTime: e.target.value})}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">Est pickup counter description</label>
                    <input 
                      type="text" 
                      placeholder="e.g. Row G Stall #22" 
                      className="w-full p-3 rounded-2xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-950 text-xs font-semibold text-stone-700"
                      value={editBrand.pickupLocation}
                      onChange={e => setEditBrand({...editBrand, pickupLocation: e.target.value})}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">Accent Theme Color select</label>
                    <select 
                      className="w-full p-3 rounded-2xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-950 text-xs font-semibold text-stone-700 select-arrow"
                      value={editBrand.accentColor}
                      onChange={e => setEditBrand({...editBrand, accentColor: e.target.value})}
                    >
                      <option value="stone">Elegant Charcoal (Stone)</option>
                      <option value="amber">Warm Coffee (Amber)</option>
                      <option value="emerald">Organic Tea (Emerald)</option>
                      <option value="rose">Artisan Baker (Rose)</option>
                      <option value="indigo">Tech Bistro (Indigo)</option>
                      <option value="violet">Cosmic Dining (Violet)</option>
                    </select>
                  </div>
                  
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">Billing policy notes</label>
                    <input 
                      type="text" 
                      placeholder="e.g. Pay with cash/Venmo at counter" 
                      className="w-full p-3 rounded-2xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-950 text-xs font-semibold text-stone-700"
                      value={editBrand.paymentSettings}
                      onChange={e => setEditBrand({...editBrand, paymentSettings: e.target.value})}
                    />
                  </div>
                </div>

                {/* Special Tenant Association Wizard */}
                <div className="border-t border-stone-100 pt-6 space-y-4">
                  <div className="flex items-center gap-2">
                    <QrCode className="text-stone-900 animate-pulse" size={18} />
                    <h5 className="font-serif font-black text-stone-950 text-sm">Enrollment QR Code & Tenant Token</h5>
                  </div>
                  <p className="text-stone-400 text-xs leading-normal">
                    Securely rollout your white-label web-app for this specific company location. When diners download or launch the web-app using the custom token/QR link, the interface will automatically and permanently lock onto your storefront. This completely hides competitors and guarantees secure, dedicated client transactions.
                  </p>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                    <div className="space-y-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">App Store Rollout Tenant Token</label>
                        <input 
                          type="text" 
                          required
                          placeholder="e.g. SOURDOUGH" 
                          className="w-full p-3 rounded-2xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-950 text-xs font-semibold text-stone-700"
                          value={editBrand.tenantToken}
                          onChange={e => setEditBrand({...editBrand, tenantToken: e.target.value.replace(/\s+/g, '-').toUpperCase()})}
                        />
                      </div>
                      
                      <div className="space-y-1 bg-stone-50 p-3 rounded-2xl border border-stone-100">
                        <span className="text-[9px] uppercase font-bold text-stone-400">Direct Rollout Link</span>
                        <div className="flex items-center justify-between gap-2 mt-1">
                          <span className="font-mono text-[10px] font-semibold text-stone-605 truncate select-all">
                            {window.location.origin}/?tenant={editBrand.tenantToken}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(`${window.location.origin}/?tenant=${editBrand.tenantToken}`);
                              toast.success("Rollout link copied onto clipboard!");
                            }}
                            className="bg-stone-900 hover:bg-stone-850 text-white rounded-lg px-2.5 py-1.5 text-[9px] font-bold uppercase cursor-pointer shrink-0 transition-colors"
                          >
                            Copy Link
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-center justify-center p-4 bg-stone-50 rounded-2xl border border-stone-100 space-y-2">
                      <div className="bg-white p-2 rounded-xl border border-stone-200">
                        <img 
                          src={`https://api.qrserver.com/v1/create-qr-code/?size=130x130&margin=8&data=${encodeURIComponent(window.location.origin + '/?tenant=' + editBrand.tenantToken)}`}
                          alt="Tenant Rollout QR Code" 
                          className="w-28 h-28 mix-blend-multiply"
                        />
                      </div>
                      <p className="text-[10px] font-bold text-stone-500 text-center uppercase tracking-wider">Scannable App Store QR Code</p>
                    </div>
                  </div>
                </div>

                <button 
                  type="submit" 
                  className={cn("w-full text-white font-bold py-3.5 rounded-2xl text-xs hover:bg-stone-850 transition-all uppercase tracking-wider shadow-lg flex items-center justify-center gap-2 cursor-pointer", theme.bg)}
                >
                  <Save size={16} />
                  Save White-Label Theme Settings
                </button>
              </form>
            </div>

            {/* Right column: secure operational staff add by email section! */}
            <div className="space-y-6">
              <div className="bg-white p-6 rounded-3xl border border-stone-101 shadow-md space-y-4">
                <div className="flex items-center gap-2">
                  <UserPlus className="text-stone-900" size={18} />
                  <h4 className="font-serif font-black text-stone-950 text-sm">Staff Team roster</h4>
                </div>
                <p className="text-stone-400 text-xs leading-normal text-stone-505">
                  Register baristas and counter attendants by email. Assigned staff can access and transition tickets but cannot adjust menu catalog pricing or brand themes.
                </p>

                {/* List registered barista staff */}
                <div className="space-y-2 max-h-36 overflow-y-auto pr-1 no-scrollbar pt-2">
                  {staffList.length === 0 ? (
                    <p className="text-[10px] text-stone-300 italic font-semibold">No assigned staff operators yet.</p>
                  ) : (
                    staffList.map(email => (
                      <div key={email} className="flex justify-between items-center bg-stone-50 p-2 rounded-xl border border-stone-100 text-xs font-medium">
                        <span className="truncate text-stone-700 flex items-center gap-1">
                          <UserCheck className="text-stone-400 shrink-0" size={13} />
                          {email}
                        </span>
                        <button 
                          onClick={() => handleRevokeStaff(email)}
                          className="p-1 hover:text-red-605 text-stone-400 transition-colors cursor-pointer"
                          title="Revoke operator"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={handleAddStaff} className="space-y-2 pt-2 border-t border-stone-50">
                  <div className="relative">
                    <Mail className="absolute left-3 top-3 text-stone-400" size={14} />
                    <input 
                      type="email" 
                      required
                      placeholder="barista@gmail.com" 
                      className="w-full pl-9 p-2.5 rounded-xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-910 text-xs font-semibold text-stone-700"
                      value={newStaffEmail}
                      onChange={e => setNewStaffEmail(e.target.value)}
                    />
                  </div>
                  <button 
                    type="submit" 
                    className="w-full bg-stone-900 text-white font-bold py-2 rounded-xl text-[10px] hover:bg-stone-850 duration-150 uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Plus size={12} />
                    Assign Operational Clearance
                  </button>
                </form>
              </div>

              {/* App Store Rollout Controller */}
              <div className="bg-white p-6 rounded-3xl border border-stone-101 shadow-md space-y-4">
                <div className="flex items-center gap-2">
                  <Package className="text-stone-900 animate-pulse shrink-0" size={18} />
                  <h4 className="font-serif font-black text-stone-950 text-sm">App Store Rollout System</h4>
                </div>
                <p className="text-stone-400 text-xs leading-normal">
                  Publish a dedicated version of your app specifically for your company onto the App Store. Once compiled and approved by the App Hierarchy admin, the App Store will automatically display only your company's branding and menu layout.
                </p>

                <div className="mt-2 pt-2 border-t border-stone-50 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-stone-400 font-bold uppercase tracking-wider">Rollout Status</span>
                    <span className={cn(
                      "px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider border",
                      cafe.rolloutStatus === 'approved' && "bg-emerald-100 text-emerald-800 border-emerald-200",
                      cafe.rolloutStatus === 'pending_approval' && "bg-amber-100 text-amber-800 border-amber-200 animate-pulse",
                      cafe.rolloutStatus === 'rejected' && "bg-red-100 text-red-800 border-red-200",
                      (!cafe.rolloutStatus || cafe.rolloutStatus === 'draft') && "bg-stone-50 text-stone-600 border-stone-200"
                    )}>
                      {cafe.rolloutStatus || 'Unsubmitted'}
                    </span>
                  </div>

                  {cafe.rolloutStatus === 'approved' && (
                    <div className="p-3 bg-emerald-50 text-emerald-800 rounded-2xl text-[11px] leading-relaxed font-semibold border border-emerald-100">
                      🚀 <b>Deploy Successful!</b> Your company's dedicated package has been approved by the administrators and compiled live onto the App Store.
                    </div>
                  )}

                  {cafe.rolloutStatus === 'pending_approval' && (
                    <div className="p-3 bg-amber-50 text-amber-800 rounded-2xl text-[11px] leading-relaxed font-semibold border border-amber-100">
                      ⌛ <b>Compilation Queued.</b> Your rollout package is currently pending admin compliance sign-off and compilation.
                    </div>
                  )}

                  {cafe.rolloutStatus === 'rejected' && (
                    <div className="p-3 bg-red-50 text-red-800 rounded-2xl text-[11px] leading-relaxed font-semibold border border-red-100">
                      ❌ <b>Compilation Declined.</b> Please check your custom branding details and resubmit the request.
                    </div>
                  )}

                  {(!cafe.rolloutStatus || cafe.rolloutStatus === 'draft' || cafe.rolloutStatus === 'rejected') && (
                    <button
                      onClick={handleRequestRollout}
                      className="w-full bg-stone-900 hover:bg-stone-850 text-white font-bold py-2.5 rounded-xl text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer shadow-sm transition-all"
                    >
                      🚀 Request App Store Rollout
                    </button>
                  )}
                </div>
              </div>

              {/* White label storefront live status showcase box */}
              <div className="bg-stone-50/50 p-6 border border-stone-100 rounded-3xl space-y-4">
                <span className="text-[10px] uppercase font-black tracking-widest text-stone-400 block">White-label URL active</span>
                
                <div className="p-3 bg-white border border-stone-100 rounded-2xl flex items-center gap-3">
                  <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center text-white font-mono font-bold", theme.bg)}>
                    <Globe size={18} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[10px] text-stone-400 uppercase font-black tracking-tighter">Your Storefront link</p>
                    <a 
                      href={`/cafe/${cafe.slug || cafe.id}`} 
                      target="_blank" 
                      rel="noreferrer"
                      className="font-semibold text-xs text-stone-900 block truncate underline"
                    >
                      /cafe/{cafe.slug || cafe.id}
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
