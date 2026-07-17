import * as React from 'react';
import { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import { 
  db, collection, doc, setDoc, updateDoc, deleteDoc, onSnapshot, serverTimestamp, handleFirestoreError, OperationType 
} from '../firebase';
import { Cafe, Order, UserProfile, WhiteLabelConfig } from '../types';
import { COLOR_THEMES, PRESET_IMAGES } from '../constants';
import { cn } from '../lib/utils';
import { 
  Building, AppWindow, Coffee, RefreshCw, Plus, Check, Copy, ExternalLink, QrCode, Download, 
  Sparkles, Trash2, Settings, Users, ArrowRight, Clock, ShieldCheck, ChevronRight, HelpCircle, AlertTriangle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { toast } from 'sonner';

interface AdminModulesDashboardProps {
  user: User;
  profile: UserProfile | null;
  whiteLabel: WhiteLabelConfig;
  onLogout: () => void;
}

export const AdminModulesDashboard = ({ user, profile, whiteLabel, onLogout }: AdminModulesDashboardProps) => {
  const [companies, setCompanies] = useState<Cafe[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);

  // Active Selected Company for QR Detail Modal
  const [selectedCompanyForQR, setSelectedCompanyForQR] = useState<Cafe | null>(null);
  const [copiedTokenId, setCopiedTokenId] = useState<string | null>(null);

  // Form states for "Building Company & Token ID" card
  const [newCompanyName, setNewCompanyName] = useState('');
  const [newCompanyDesc, setNewCompanyDesc] = useState('');
  const [newCompanyColor, setNewCompanyColor] = useState('stone');
  const [newCompanyPrep, setNewCompanyPrep] = useState('10-15 mins');
  const [newCompanyHours, setNewCompanyHours] = useState('8:00 AM - 5:00 PM');
  const [newCompanyLocation, setNewCompanyLocation] = useState('Gate 3 Corporate Plaza');
  const [creatingCompany, setCreatingCompany] = useState(false);

  // Simulated Order states
  const [simTargetCafeId, setSimTargetCafeId] = useState('');
  const [simCustName, setSimCustName] = useState('');
  const [simItemName, setSimItemName] = useState('Classic Latte');
  const [simItemPrice, setSimItemPrice] = useState(5.50);
  const [injectingOrder, setInjectingOrder] = useState(false);

  // White-label settings overrider states
  const [wlSingleMode, setWlSingleMode] = useState(whiteLabel.singleCafeMode);
  const [wlDefaultId, setWlDefaultId] = useState(whiteLabel.defaultCafeId || '');
  const [wlAppName, setWlAppName] = useState(whiteLabel.appName || '');
  const [wlAccent, setWlAccent] = useState(whiteLabel.accentColor || 'stone');
  const [savingWl, setSavingWl] = useState(false);

  // Preset drinks for simulator
  const DRINK_PRESETS = [
    { name: 'Classic Espresso Latte', price: 5.50 },
    { name: 'Organic Cerro Verde Drip', price: 4.25 },
    { name: 'Imperial ceremonial Matcha', price: 6.50 },
    { name: 'Iced Madagascar Vanilla Latte', price: 6.00 },
    { name: 'Flaky Chocolate Croissant', price: 4.50 },
    { name: 'Avocado Toast with Chili Flakes', price: 8.75 }
  ];

  const CUSTOMER_PRESETS = [
    'Alice Henderson', 'Arthur Dent', 'Eleanor Vance', 'Bruce Wayne', 
    'Julian Bashir', 'Diana Prince', 'Lando Calrissian', 'Miles O\'Brien'
  ];

  // Sync WL values on loaded config
  useEffect(() => {
    setWlSingleMode(whiteLabel.singleCafeMode);
    setWlDefaultId(whiteLabel.defaultCafeId || '');
    setWlAppName(whiteLabel.appName || '');
    setWlAccent(whiteLabel.accentColor || 'stone');
  }, [whiteLabel]);

  // Load Real-time streams
  useEffect(() => {
    if (!profile) {
      return;
    }

    if (profile.role !== 'admin') {
      setLoading(false);
      return;
    }

    const unsubCompanies = onSnapshot(collection(db, 'cafes'), (snap) => {
      setCompanies(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Cafe)));
    });

    const unsubOrders = onSnapshot(collection(db, 'orders'), (snap) => {
      const list = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order));
      list.sort((a, b) => {
        const dateA = a.createdAt?.toDate?.() || new Date(0);
        const dateB = b.createdAt?.toDate?.() || new Date(0);
        return dateB.getTime() - dateA.getTime();
      });
      setOrders(list);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'orders');
    });

    const unsubUsers = onSnapshot(collection(db, 'users'), (snap) => {
      setUsers(snap.docs.map(doc => ({ uid: doc.id, ...doc.data() } as UserProfile)));
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'users');
    });

    return () => {
      unsubCompanies();
      unsubOrders();
      unsubUsers();
    };
  }, [profile]);

  // Quick Action Handler for Launch Link Clipboard copy
  const handleCopyLaunchUrl = (cafe: Cafe) => {
    const token = cafe.tenantToken || cafe.slug || cafe.id;
    const url = `${window.location.origin}/?tenant=${token}`;
    navigator.clipboard.writeText(url);
    setCopiedTokenId(cafe.id);
    toast.success(`Access Linkcopied for ${cafe.name}!`);
    setTimeout(() => setCopiedTokenId(null), 2000);
  };

  // Create Company + Token ID Generator
  const handleCreateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCompanyName.trim()) {
      toast.error('Please specify a company brand name');
      return;
    }
    setCreatingCompany(true);
    try {
      const cleanSlug = newCompanyName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const uniqueId = `cafe_comp_${Math.random().toString(36).substr(2, 6)}`;
      const randomTokenValue = `tok-${cleanSlug.substr(0, 10)}-${Math.floor(100 + Math.random() * 900)}`;

      const newCompanyData = {
        id: uniqueId,
        name: newCompanyName,
        description: newCompanyDesc || 'Enterprise dining partner and cafeteria outlet.',
        imageUrl: PRESET_IMAGES[companies.length % PRESET_IMAGES.length]?.url || PRESET_IMAGES[0].url,
        ownerUid: user.uid,
        openingHours: newCompanyHours,
        prepTime: newCompanyPrep,
        pickupLocation: newCompanyLocation,
        accentColor: newCompanyColor,
        slug: cleanSlug,
        tenantToken: randomTokenValue,
        rolloutStatus: 'draft', // Created as draft rollout to allow reviewing
        rolloutAppName: `${newCompanyName} Mobile`,
        createdAt: serverTimestamp()
      };

      await setDoc(doc(db, 'cafes', uniqueId), newCompanyData);
      
      toast.success(`Built Corporate Storefront: ${newCompanyName}!`, {
        description: `Secure Token ID allocated: ${randomTokenValue}`
      });

      // Reset Form fields
      setNewCompanyName('');
      setNewCompanyDesc('');
      setNewCompanyPrep('10-15 mins');
      setNewCompanyHours('8:00 AM - 5:00 PM');
      setNewCompanyLocation('Gate 3 Corporate Plaza');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cafes/new`);
    } finally {
      setCreatingCompany(false);
    }
  };

  // Simulate Order injector
  const handleInjectOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = simTargetCafeId || (companies.length > 0 ? companies[0].id : '');
    if (!targetId) {
      toast.error('Generate a company token first to inject simulated order tickets');
      return;
    }

    setInjectingOrder(true);
    try {
      const targetCompany = companies.find(c => c.id === targetId);
      const chosenCustomerName = simCustName.trim() || CUSTOMER_PRESETS[Math.floor(Math.random() * CUSTOMER_PRESETS.length)];
      const itemDetails = DRINK_PRESETS.find(d => d.name === simItemName) || DRINK_PRESETS[0];

      const simOrderId = `order_sim_${Math.random().toString(36).substr(2, 6)}`;

      const simulatedOrderPayload = {
        cafeId: targetId,
        cafeName: targetCompany?.name || 'Assigned Cafe',
        customerUid: `__simulated__${Math.random().toString(36).slice(2, 7)}`,
        customerName: chosenCustomerName,
        customerContact: `+1 (555) 019-${Math.floor(1000 + Math.random() * 9000)}`,
        items: [{
          id: `item_row_${Math.random().toString(36).substr(2, 4)}`,
          name: itemDetails.name,
          price: itemDetails.price,
          quantity: 1
        }],
        totalPrice: itemDetails.price,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };

      await setDoc(doc(db, 'orders', simOrderId), simulatedOrderPayload);
      toast.success(`Success! Order ticket injected into ${targetCompany?.name || 'Cafe'}`);
      setSimCustName('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `orders/sim`);
    } finally {
      setInjectingOrder(false);
    }
  };

  // Advance Order Status Queue
  const handleAdvanceOrderStatus = async (orderId: string, currentStatus: string) => {
    const pipeline: Record<string, string> = {
      'pending': 'preparing',
      'preparing': 'almost_ready',
      'almost_ready': 'ready',
      'ready': 'completed'
    };

    const nextStatus = pipeline[currentStatus];
    if (!nextStatus) return;

    try {
      await updateDoc(doc(db, 'orders', orderId), {
        status: nextStatus,
        updatedAt: serverTimestamp()
      });
      toast.success(`Ticket Status Advanced to: ${nextStatus.toUpperCase()}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `orders/${orderId}`);
    }
  };

  // Force Cancel order
  const handleCancelOrder = async (orderId: string) => {
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        status: 'cancelled',
        updatedAt: serverTimestamp()
      });
      toast.info('Simulated Order cancelled successfully.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `orders/${orderId}`);
    }
  };

  // Delete simulated order rows
  const handleDeleteOrderRow = async (orderId: string) => {
    try {
      await deleteDoc(doc(db, 'orders', orderId));
      toast.success('Cleaned simulated log record.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `orders/${orderId}`);
    }
  };

  // Approve App Store Rollout request
  const handleApproveRollout = async (cafeItem: Cafe) => {
    try {
      await updateDoc(doc(db, 'cafes', cafeItem.id), {
        rolloutStatus: 'approved',
        rolloutApprovedAt: serverTimestamp()
      });

      // Live update main white label bundle
      const compileOverride: WhiteLabelConfig = {
        singleCafeMode: true,
        defaultCafeId: cafeItem.id,
        appName: cafeItem.rolloutAppName || cafeItem.name,
        accentColor: (cafeItem.accentColor as any) || 'stone'
      };
      await setDoc(doc(db, 'settings', 'white_label'), compileOverride);
      toast.success(`App rollout approved! Compiled bundle: "${compileOverride.appName}" is live.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cafes/${cafeItem.id}`);
    }
  };

  // Decline Rollout
  const handleDeclineRollout = async (cafeId: string) => {
    try {
      await updateDoc(doc(db, 'cafes', cafeId), {
        rolloutStatus: 'rejected'
      });
      toast.info('Decline response published.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cafes/${cafeId}`);
    }
  };

  // System Core Override update
  const handleSystemConfigurationSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingWl(true);
    try {
      const payload: WhiteLabelConfig = {
        singleCafeMode: wlSingleMode,
        defaultCafeId: wlSingleMode ? wlDefaultId : null,
        appName: wlAppName || 'Admin Modules Portal',
        accentColor: wlAccent as any
      };
      await setDoc(doc(db, 'settings', 'white_label'), payload);
      toast.success('Global white-label setting override updated!');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/white_label');
    } finally {
      setSavingWl(false);
    }
  };

  // Statistics calculation variables
  const activeCompanies = companies.filter(c => c.ownerUid !== 'deleted');
  const pendingRolloutRequests = activeCompanies.filter(c => c.rolloutStatus === 'pending_approval' || (c.rolloutStatus && c.rolloutStatus !== 'approved' && c.rolloutStatus !== 'rejected'));
  const approvedRollouts = activeCompanies.filter(c => c.rolloutStatus === 'approved');
  const pendingOrders = orders.filter(o => o.status === 'pending' || o.status === 'preparing' || o.status === 'almost_ready' || o.status === 'ready');

  if (!profile) {
    return (
      <div className="min-h-[400px] flex flex-col items-center justify-center p-8 bg-white border border-stone-100 rounded-[2rem] shadow-xs">
        <RefreshCw className="animate-spin text-stone-400 w-10 h-10 mb-4" />
        <h3 className="text-lg font-serif font-black text-stone-900">Synchronizing Operation Area...</h3>
        <p className="text-xs text-stone-400 mt-1">Please wait while we verify security token clearance.</p>
      </div>
    );
  }

  if (profile.role !== 'admin') {
    return (
      <div className="min-h-[400px] flex flex-col items-center justify-center p-8 sm:p-12 bg-white border border-stone-100 rounded-[2rem] shadow-xs max-w-xl mx-auto text-center space-y-6">
        <div className="w-16 h-16 bg-red-50 text-red-500 rounded-2xl flex items-center justify-center mx-auto shadow-sm">
          <ShieldCheck size={32} />
        </div>
        <div className="space-y-2">
          <h3 className="text-2xl font-serif font-black text-stone-900">Admin Clearance Required</h3>
          <p className="text-xs text-stone-500 max-w-sm mx-auto leading-relaxed">
            Your current account credentials are not approved under the platform's administrator registry.
          </p>
        </div>
        <div className="pt-2">
          <button 
            onClick={onLogout}
            className="px-6 py-3.5 bg-stone-900 hover:bg-stone-850 text-white font-bold text-xs uppercase tracking-wider rounded-xl cursor-pointer shadow-md transition-all active:scale-95"
          >
            Switch Accounts & Re-auth
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 animate-fadeIn">
      {/* 1. Header Hero Panel */}
      <div className="bg-white border border-stone-100 rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative overflow-hidden shadow-xs">
        <div className="absolute top-[-20%] left-[-10%] w-[40%] h-[120%] bg-amber-500/5 rounded-full blur-3xl pointer-events-none" />
        
        <div className="relative z-10 space-y-1.5">
          <span className="bg-stone-900 text-white text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-md">
            ADMIN SYSTEM MASTER CONSOLE
          </span>
          <h1 className="text-3xl sm:text-4xl font-serif font-black text-stone-900 tracking-tight leading-none">
            Admin Modules Hub
          </h1>
          <p className="text-xs text-stone-500 max-w-xl font-medium">
            Food Order Logistics, Corporate Token Provisioning, and White-Label Native App Compilations.
          </p>
        </div>

        <div className="flex items-center gap-3 relative z-10 shrink-0">
          <div className="bg-stone-50 border border-stone-100 p-2 rounded-2xl flex items-center gap-2.5">
            <div className="w-9 h-9 bg-stone-900 rounded-xl flex items-center justify-center text-white font-black text-sm">
              {user.email?.charAt(0).toUpperCase() || 'A'}
            </div>
            <div className="text-left font-serif">
              <p className="text-xs font-black text-stone-900 max-w-[120px] truncate">{user.displayName || user.email}</p>
              <p className="text-[9px] text-stone-400 font-bold uppercase tracking-tight">Platform Admin</p>
            </div>
          </div>
          <button 
            onClick={onLogout}
            className="p-3 border border-red-100 hover:bg-red-50 text-red-500 rounded-2xl transition-all cursor-pointer shadow-3xs"
            title="Log out of console"
          >
            ×
          </button>
        </div>
      </div>

      {/* 2. Cockpit Live Statistical Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white p-5 rounded-3xl border border-stone-100 shadow-3xs flex items-center gap-4">
          <div className="w-12 h-12 bg-stone-905 text-[#F59E0B] rounded-2xl flex items-center justify-center shrink-0">
            <Building size={20} className="text-amber-500" />
          </div>
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-stone-400">Companies Built</p>
            <p className="text-2xl font-serif font-black text-stone-900 mt-0.5">{activeCompanies.length}</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-stone-100 shadow-3xs flex items-center gap-4">
          <div className="w-12 h-12 bg-stone-950 text-emerald-400 rounded-2xl flex items-center justify-center shrink-0">
            <AppWindow size={20} className="text-emerald-400" />
          </div>
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-stone-400">App Rollouts Deployed</p>
            <p className="text-2xl font-serif font-black text-stone-900 mt-0.5">{approvedRollouts.length}</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-stone-100 shadow-3xs flex items-center gap-4">
          <div className="w-12 h-12 bg-stone-950 text-indigo-400 rounded-2xl flex items-center justify-center shrink-0">
            <Coffee size={20} className="text-indigo-400" />
          </div>
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-stone-400">Total Order Tickets</p>
            <p className="text-2xl font-serif font-black text-stone-900 mt-0.5">{orders.length}</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-stone-100 shadow-3xs flex items-center gap-4">
          <div className="w-12 h-12 bg-stone-950 text-rose-400 rounded-2xl flex items-center justify-center shrink-0">
            <Clock size={20} className="text-rose-400 animate-pulse" />
          </div>
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-stone-400">Active Queue tickets</p>
            <p className="text-2xl font-serif font-black text-stone-900 mt-0.5">{pendingOrders.length}</p>
          </div>
        </div>
      </div>

      {/* 3. Primary Interactive Modules bento layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* MODULE A: Enterprise Company Builder & Token ID Generator */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-white rounded-[2rem] border border-stone-100 p-6 shadow-sm space-y-6">
            <div className="border-b border-stone-50 pb-4">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-ping" />
                <h2 className="text-xl font-serif font-black text-stone-900">Provision Company & Token IDs</h2>
              </div>
              <p className="text-xs text-stone-400 mt-1">Register enterprise tenants, generate secure QR launch tokens immediately.</p>
            </div>

            {/* Addition Form */}
            <form onSubmit={handleCreateCompany} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1 col-span-2">
                  <label className="text-[10px] font-black uppercase tracking-wider text-stone-400 ml-1">Company / Bistro Name</label>
                  <input 
                    type="text"
                    required
                    placeholder="e.g. Acme Micro-Bistro, Google Plaza #2"
                    value={newCompanyName}
                    onChange={(e) => setNewCompanyName(e.target.value)}
                    className="w-full text-xs font-semibold p-3.5 bg-stone-50 border-none rounded-2xl focus:ring-2 focus:ring-stone-900"
                  />
                </div>

                <div className="space-y-1 col-span-2">
                  <label className="text-[10px] font-black uppercase tracking-wider text-stone-400 ml-1">Corporate Tagline / Bio</label>
                  <input 
                    type="text"
                    placeholder="e.g. Corporate pantry offering bio snacks & local coffee."
                    value={newCompanyDesc}
                    onChange={(e) => setNewCompanyDesc(e.target.value)}
                    className="w-full text-xs font-semibold p-3.5 bg-stone-50 border-none rounded-2xl focus:ring-2 focus:ring-stone-900"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase tracking-wider text-stone-400 ml-1">Prep Time (Est)</label>
                  <input 
                    type="text"
                    placeholder="e.g. 5-10 mins"
                    value={newCompanyPrep}
                    onChange={(e) => setNewCompanyPrep(e.target.value)}
                    className="w-full text-xs font-semibold p-3.5 bg-stone-50 border-none rounded-2xl focus:ring-2 focus:ring-stone-900"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase tracking-wider text-stone-400 ml-1">Operating Hours</label>
                  <input 
                    type="text"
                    placeholder="e.g. 7 AM - 4 PM"
                    value={newCompanyHours}
                    onChange={(e) => setNewCompanyHours(e.target.value)}
                    className="w-full text-xs font-semibold p-3.5 bg-stone-50 border-none rounded-2xl focus:ring-2 focus:ring-stone-900"
                  />
                </div>

                <div className="space-y-1 col-span-2">
                  <label className="text-[10px] font-black uppercase tracking-wider text-stone-400 ml-1">Physical Pickup spot / Booth No.</label>
                  <input 
                    type="text"
                    placeholder="e.g. Lobby Stall A3, Near Coffee bar"
                    value={newCompanyLocation}
                    onChange={(e) => setNewCompanyLocation(e.target.value)}
                    className="w-full text-xs font-semibold p-3.5 bg-stone-50 border-none rounded-2xl focus:ring-2 focus:ring-stone-900"
                  />
                </div>

                <div className="col-span-2 space-y-1.5">
                  <label className="text-[10px] font-black uppercase tracking-wider text-stone-400 ml-1 block">Branding Color</label>
                  <div className="flex gap-2 p-1.5 bg-stone-50 rounded-2xl border border-stone-100 overflow-x-auto">
                    {Object.keys(COLOR_THEMES).map((themeKey) => (
                      <button
                        key={themeKey}
                        type="button"
                        onClick={() => setNewCompanyColor(themeKey)}
                        className={cn(
                          "px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase transition-all shrink-0 flex items-center gap-1.5 border border-transparent cursor-pointer",
                          newCompanyColor === themeKey ? "bg-white text-stone-900 border-stone-200/50 shadow-3xs" : "text-stone-400 hover:text-stone-700"
                        )}
                      >
                        <span className={cn("w-2.5 h-2.5 rounded-full inline-block", COLOR_THEMES[themeKey as keyof typeof COLOR_THEMES]?.bg)} />
                        {themeKey}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={creatingCompany}
                className="w-full bg-stone-950 hover:bg-stone-850 text-white font-bold text-xs uppercase tracking-wider py-4 rounded-2xl transition-all shadow-md cursor-pointer disabled:opacity-40"
              >
                {creatingCompany ? 'Compiling Security Token...' : 'Generate secure Token & build Company'}
              </button>
            </form>
          </div>

          {/* ACTIVE REGISTRY LIST PANEL */}
          <div className="bg-white rounded-[2rem] border border-stone-100 p-6 shadow-sm space-y-4">
            <div>
              <h3 className="font-serif font-black text-stone-900 text-lg">Active Corporate Registry</h3>
              <p className="text-xs text-stone-400 mt-1">Browse all companies instantly, check secure Token IDs, or launch independent URL gateways.</p>
            </div>

            {activeCompanies.length === 0 ? (
              <div className="bg-stone-50 p-6 text-center text-xs text-stone-400 font-medium rounded-2xl border border-dashed border-stone-200">
                No active corporate tenants loaded yet.
              </div>
            ) : (
              <div className="space-y-3.5 max-h-[450px] overflow-y-auto pr-1">
                {activeCompanies.map((cafe) => {
                  const launchUrl = `${window.location.origin}/?tenant=${cafe.tenantToken}`;
                  return (
                    <div key={cafe.id} className="p-4 bg-stone-50 rounded-2xl border border-stone-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                      <div className="min-w-0 flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl overflow-hidden bg-stone-200 shrink-0 border border-stone-100 shadow-3xs">
                          <img src={cafe.imageUrl || PRESET_IMAGES[0].url} className="w-full h-full object-cover" />
                        </div>
                        <div className="truncate">
                          <h4 className="font-bold text-stone-900 text-sm truncate leading-snug">{cafe.name}</h4>
                          <p className="text-[10px] text-stone-400 font-mono mt-1 font-semibold flex items-center gap-1 shrink-0">
                            <span>Token ID:</span>
                            <span className="bg-white px-1.5 py-0.5 rounded border text-stone-800 tracking-wider font-bold text-[9px] uppercase">{cafe.tenantToken}</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex gap-2 shrink-0 w-full sm:w-auto justify-end">
                        <button
                          onClick={() => handleCopyLaunchUrl(cafe)}
                          className="px-2.5 py-2 hover:bg-stone-100 text-stone-500 hover:text-stone-800 bg-white border border-stone-150 rounded-xl transition-all cursor-pointer shadow-3xs"
                          title="Copy secure client URL"
                        >
                          {copiedTokenId === cafe.id ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                        </button>
                        <button
                          onClick={() => setSelectedCompanyForQR(cafe)}
                          className="px-2.5 py-2 hover:bg-stone-100 text-stone-500 hover:text-stone-800 bg-white border border-stone-150 rounded-xl transition-all cursor-pointer shadow-3xs"
                          title="Generate physical QR Sticker"
                        >
                          <QrCode size={13} />
                        </button>
                        <a
                          href={launchUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3.5 py-2 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-[10px] font-bold uppercase tracking-wider transition-all shadow-3xs flex items-center gap-1 whitespace-nowrap"
                        >
                          <ExternalLink size={10} />
                          Launch
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* MODULE B: App Rollouts Review & Approvals */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-white rounded-[2rem] border border-stone-100 p-6 shadow-sm space-y-6">
            <div className="border-b border-stone-50 pb-4 flex justify-between items-center sm:gap-4 flex-wrap">
              <div>
                <h2 className="text-xl font-serif font-black text-stone-900">Custom App reviews & Rollouts</h2>
                <p className="text-xs text-stone-400 mt-1">Compile client applications, lock themes, and launch compiled builds inside app stores.</p>
              </div>
              <span className="bg-emerald-50 text-emerald-800 text-[8px] font-black uppercase tracking-widest px-2.5 py-1 rounded-md border border-emerald-150">
                Live App compiler active
              </span>
            </div>

            <div className="space-y-4">
              {activeCompanies.length === 0 ? (
                <div className="bg-stone-50 p-12 text-center text-xs text-stone-400 font-medium rounded-2xl border border-dashed border-stone-200">
                  No company submissions listed. Provision a company first.
                </div>
              ) : (
                <div className="space-y-4">
                  {activeCompanies.map((cafe) => (
                    <div key={cafe.id} className="p-4 bg-stone-50/70 rounded-2xl border border-stone-100 flex flex-col justify-between gap-4">
                      <div className="flex justify-between items-start">
                        <div className="flex gap-3 items-center truncate">
                          <div className="w-10 h-10 rounded-xl overflow-hidden bg-stone-200 border border-stone-100 shrink-0">
                            <img src={cafe.imageUrl || PRESET_IMAGES[0].url} className="w-full h-full object-cover" />
                          </div>
                          <div className="truncate">
                            <div className="flex items-center gap-1.5">
                              <h4 className="font-bold text-stone-950 text-sm truncate pr-2">{cafe.name}</h4>
                              <span className={cn(
                                "px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-widest border shrink-0",
                                cafe.rolloutStatus === 'approved' ? "bg-emerald-50 text-emerald-850 border-emerald-200" :
                                cafe.rolloutStatus === 'rejected' ? "bg-red-50 text-red-800 border-red-200" : "bg-amber-50 text-amber-800 border-amber-200"
                              )}>
                                {cafe.rolloutStatus || 'draft_compiled'}
                              </span>
                            </div>
                            <p className="text-[10px] text-stone-400 font-mono mt-0.5">Accent Color: {(cafe.accentColor || 'stone').toUpperCase()}</p>
                          </div>
                        </div>

                        {/* Direct rollout state approval triggers */}
                        <div className="flex gap-2">
                          {cafe.rolloutStatus !== 'approved' ? (
                            <button
                              onClick={() => handleApproveRollout(cafe)}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[9px] uppercase tracking-wider px-3 py-2 rounded-xl transition-all shadow-xs cursor-pointer"
                            >
                              Approve & Compile App
                            </button>
                          ) : (
                            <button
                              onClick={() => handleDeclineRollout(cafe.id)}
                              className="bg-white hover:bg-stone-100 text-stone-500 border border-stone-200 font-bold text-[9px] uppercase tracking-wider px-3 py-2 rounded-xl transition-all shadow-3xs cursor-pointer"
                            >
                              Suspend App
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Diagnostic Compilation visual box */}
                      <div className="bg-stone-900 rounded-xl p-3 text-[10px] font-mono text-stone-300 space-y-1">
                        <p className="text-emerald-400 font-semibold flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> COMPILATION RUN: BUNDLE_OK</p>
                        <p className="text-stone-400">Target config: SingleCafeLock={cafe.rolloutStatus === 'approved' ? 'TRUE' : 'FALSE'}</p>
                        <p className="text-stone-400 truncate">Gateway Landing Link: /?tenant={cafe.tenantToken}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

      </div>

      {/* MODULE C: Consolidated Food Ordering Control Panel & Live simulation */}
      <div className="bg-white rounded-[2rem] border border-stone-100 p-6 shadow-sm space-y-6">
        <div className="border-b border-stone-50 pb-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-serif font-black text-stone-900">Unified Order Logistics & Simulator</h2>
            <p className="text-xs text-stone-400 mt-1">Receive live order tickets, advance kitchen status, and test end-to-end flows with one-click simulated orders.</p>
          </div>
          
          {/* Order Simulation Form (Injects simulated order on-the-fly) */}
          <form onSubmit={handleInjectOrder} className="flex flex-wrap items-center gap-3 bg-stone-50 p-2 rounded-2xl border border-stone-100">
            <span className="text-[10px] uppercase font-black tracking-widest text-stone-400 ml-2">Inject simulated ticket</span>
            
            <select
              required
              value={simTargetCafeId}
              onChange={(e) => setSimTargetCafeId(e.target.value)}
              className="text-[11px] font-semibold bg-white border border-stone-150 rounded-xl px-2.5 py-1.5 max-w-[150px] focus:ring-1 focus:ring-stone-900"
            >
              <option value="">Select Company Store</option>
              {activeCompanies.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>

            <select
              value={simItemName}
              onChange={(e) => {
                setSimItemName(e.target.value);
                const pr = DRINK_PRESETS.find(d => d.name === e.target.value)?.price || 5.00;
                setSimItemPrice(pr);
              }}
              className="text-[11px] font-semibold bg-white border border-stone-150 rounded-xl px-2.5 py-1.5 focus:ring-1 focus:ring-stone-900 col-span-1"
            >
              {DRINK_PRESETS.map(d => (
                <option key={d.name} value={d.name}>{d.name} (${d.price.toFixed(2)})</option>
              ))}
            </select>

            <input 
              type="text"
              placeholder="Cust Name (Optional)"
              value={simCustName}
              onChange={(e) => setSimCustName(e.target.value)}
              className="text-[11px] font-semibold p-1.5 max-w-[120px] bg-white border border-stone-150 rounded-xl focus:ring-1 focus:ring-stone-900"
            />

            <button
              type="submit"
              disabled={injectingOrder || activeCompanies.length === 0}
              className="px-4 py-1.5 bg-stone-900 hover:bg-stone-800 text-white font-black text-[10px] uppercase tracking-wider rounded-xl transition-all shadow-sm disabled:opacity-40"
            >
              {injectingOrder ? 'Injecting...' : 'Place order'}
            </button>
          </form>
        </div>

        {/* Dynamic List grid for Orders */}
        {orders.length === 0 ? (
          <div className="bg-stone-50 p-12 text-center text-xs text-stone-400 font-medium rounded-2xl border border-dashed border-stone-200">
            No active food orders in logs yet. Select a company and a drink above to inject a simulated employee order!
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-h-[550px] overflow-y-auto pr-1">
            {orders.map((ord) => {
              const orderDateStr = ord.createdAt?.toDate?.() 
                ? ord.createdAt.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) 
                : new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

              return (
                <div key={ord.id} className="p-5 rounded-2xl bg-stone-50 border border-stone-100 flex flex-col justify-between relative group shadow-3xs hover:shadow-2xs transition-all">
                  <div className="space-y-3.5">
                    
                    {/* Header bar */}
                    <div className="flex justify-between items-start gap-4 pb-2 border-b border-stone-200/50">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <p className="font-serif font-black text-stone-900 text-sm leading-none">{ord.customerName}</p>
                          <span className="text-[7.5px] uppercase bg-stone-200 text-stone-600 px-1 py-0.5 rounded font-mono font-bold leading-none">SIMULATED</span>
                        </div>
                        <p className="text-[10px] text-stone-400 mt-1 font-semibold truncate max-w-[180px]">{ord.cafeName}</p>
                      </div>
                      <span className={cn(
                        "px-2 px-1.5 py-0.5 rounded-full text-[8.5px] font-black uppercase tracking-wider border text-center leading-none",
                        ord.status === 'completed' && "bg-emerald-50 text-emerald-800 border-emerald-200",
                        ord.status === 'cancelled' && "bg-red-50 text-red-800 border-red-200",
                        ord.status === 'pending' && "bg-amber-50 text-amber-800 border-amber-200 animate-pulse",
                        ord.status === 'preparing' && "bg-indigo-50 text-indigo-805 border-indigo-200",
                        ord.status === 'almost_ready' && "bg-pink-50 text-pink-800 border-pink-200"
                      )}>
                        {ord.status.replace('_', ' ')}
                      </span>
                    </div>

                    {/* Item list inside each order */}
                    <div className="text-xs space-y-1.5">
                      {ord.items.map((it) => (
                        <div key={it.id} className="flex justify-between items-center text-stone-700 font-medium">
                          <p className="font-semibold text-stone-900 truncate max-w-[200px]">{it.name} (x{it.quantity})</p>
                          <p className="font-mono text-[11px] text-stone-500 shrink-0">${(it.price * it.quantity).toFixed(2)}</p>
                        </div>
                      ))}
                    </div>

                    {/* Meta info & Total */}
                    <div className="flex justify-between items-center bg-white p-2.5 rounded-xl border border-stone-200/50 text-xs">
                      <div>
                        <p className="text-[9px] text-stone-400 font-bold uppercase">Time Recieved</p>
                        <p className="font-semibold text-stone-600 font-mono text-[10px] mt-0.5">{orderDateStr}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-[9px] text-stone-400 font-bold uppercase">Invoice total</p>
                        <p className="font-serif font-black text-stone-950 text-sm mt-0.5">${ord.totalPrice.toFixed(2)}</p>
                      </div>
                    </div>
                  </div>

                  {/* Actions bar for order progression */}
                  <div className="flex gap-2 border-t border-stone-200/50 pt-3.5 mt-4">
                    {ord.status !== 'completed' && ord.status !== 'cancelled' ? (
                      <>
                        <button
                          onClick={() => handleAdvanceOrderStatus(ord.id, ord.status)}
                          className="flex-1 bg-stone-900 hover:bg-stone-850 text-white font-black text-[9px] uppercase tracking-wider py-2 rounded-xl transition-all shadow-3xs cursor-pointer flex items-center justify-center gap-1"
                        >
                          Advance Status
                          <ArrowRight size={10} />
                        </button>
                        <button
                          onClick={() => handleCancelOrder(ord.id)}
                          className="px-3 border border-red-100 text-red-500 hover:bg-red-50 rounded-xl transition-all cursor-pointer text-[9px] font-black uppercase tracking-wider"
                          title="Void order ticket"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        onClick={() => handleDeleteOrderRow(ord.id)}
                        className="w-full flex items-center justify-center gap-1 border border-stone-200 hover:bg-stone-100 text-stone-400 hover:text-stone-700 font-black text-[9px] uppercase tracking-wider py-2 rounded-xl transition-all shadow-3xs shrink-0 cursor-pointer"
                      >
                        <Trash2 size={10} />
                        Clean log
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* MODULE D: Global settings White-Label overrides */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pb-16">
        
        {/* White label settings orchestrator */}
        <div className="lg:col-span-7 bg-white p-6 rounded-[2rem] border border-stone-100 shadow-sm space-y-6">
          <div>
            <h3 className="text-lg font-serif font-black text-stone-900">White-Label Custom compilation Override</h3>
            <p className="text-stone-400 text-xs">Configure platform rollout strategy globally to overrides and locks default mobile apps structures.</p>
          </div>

          <form onSubmit={handleSystemConfigurationSave} className="space-y-6">
            <div className="space-y-2">
              <label className="text-[10px] font-black text-stone-400 uppercase tracking-widest block">App compilation Mode</label>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div 
                  onClick={() => setWlSingleMode(false)}
                  className={cn(
                    "p-4 rounded-2xl cursor-pointer border-2 transition-all flex items-start gap-2.5",
                    !wlSingleMode ? "border-stone-950 bg-stone-50/50" : "border-stone-150 hover:border-stone-250"
                  )}
                >
                  <div className={cn("w-4 h-4 rounded-full border-2 flex items-center justify-center mt-0.5 shrink-0", !wlSingleMode ? "border-stone-900" : "border-stone-300")}>
                    {!wlSingleMode && <div className="w-2 h-2 rounded-full bg-stone-950" />}
                  </div>
                  <div>
                    <h4 className="font-bold text-xs text-stone-900">Multi-Tenant Store Index</h4>
                    <p className="text-[9px] text-stone-400 mt-0.5 leading-relaxed">Let users browse and order from any built company directly on a single landing.</p>
                  </div>
                </div>

                <div 
                  onClick={() => setWlSingleMode(true)}
                  className={cn(
                    "p-4 rounded-2xl cursor-pointer border-2 transition-all flex items-start gap-2.5",
                    wlSingleMode ? "border-stone-950 bg-stone-50/50" : "border-stone-155 hover:border-stone-250"
                  )}
                >
                  <div className={cn("w-4 h-4 rounded-full border-2 flex items-center justify-center mt-0.5 shrink-0", wlSingleMode ? "border-stone-900" : "border-stone-300")}>
                    {wlSingleMode && <div className="w-2 h-2 rounded-full bg-stone-950" />}
                  </div>
                  <div>
                    <h4 className="font-bold text-xs text-stone-900">Launch direct Single-App lock</h4>
                    <p className="text-[9px] text-stone-400 mt-0.5 leading-relaxed">Clients launching the app land directly in a single specified company storefront menu list.</p>
                  </div>
                </div>
              </div>
            </div>

            {wlSingleMode && (
              <div className="space-y-1">
                <label className="text-[10px] font-black text-stone-400 uppercase tracking-widest ml-1">Target Bound Store</label>
                <select
                  value={wlDefaultId}
                  onChange={(e) => setWlDefaultId(e.target.value)}
                  className="w-full text-xs font-semibold p-3.5 bg-stone-50 border-none rounded-2xl focus:ring-2 focus:ring-stone-900"
                >
                  <option value="">Select target company to lock</option>
                  {activeCompanies.map(c => (
                    <option key={c.id} value={c.id}>{c.name} ({c.tenantToken})</option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-[10px] font-black text-stone-404 uppercase tracking-widest ml-1">Global Dashboard / APP AppStore name</label>
              <input 
                type="text"
                value={wlAppName}
                onChange={(e) => setWlAppName(e.target.value)}
                className="w-full text-xs font-semibold p-3.5 bg-stone-50 border-none rounded-2xl focus:ring-2 focus:ring-stone-900"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-stone-404 uppercase tracking-widest ml-1 block">Branding Color override</label>
              <div className="flex flex-wrap gap-2.5 p-2 bg-stone-50 rounded-2xl border border-stone-100">
                {Object.entries(COLOR_THEMES).map(([colorKey, details]) => (
                  <button
                    key={colorKey}
                    type="button"
                    onClick={() => setWlAccent(colorKey as any)}
                    className={cn(
                      "cursor-pointer px-3 py-1.5 rounded-xl border text-[10px] font-bold transition-all flex items-center gap-2 select-none",
                      wlAccent === colorKey ? "bg-white border-stone-900 shadow-3xs" : "border-transparent bg-transparent text-stone-400 hover:text-stone-700"
                    )}
                  >
                    <span className={cn("w-2.5 h-2.5 rounded-full inline-block", details.bg)} />
                    {colorKey}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={savingWl || (wlSingleMode && !wlDefaultId)}
              className="w-full bg-stone-950 text-white font-bold py-3.5 rounded-2xl text-xs hover:bg-stone-850 transition-all uppercase tracking-wider shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
            >
              {savingWl ? <RefreshCw size={14} className="animate-spin" /> : 'Override compiler settings'}
            </button>
          </form>
        </div>

        {/* Informative system panel */}
        <div className="lg:col-span-5 bg-white p-6 rounded-[2rem] border border-stone-101 shadow-sm flex flex-col justify-between">
          <div className="space-y-4">
            <h4 className="text-xs font-black uppercase tracking-widest text-stone-400 leading-none">Compilation diagnostic tools</h4>
            <h5 className="font-serif font-black text-stone-900 text-base leading-none">Security token separation</h5>
            <p className="text-[11.5px] leading-relaxed text-stone-500">
              When you generate a unique Company token, the Cafe Express compiler provisions a digital segment key. Sharing the generated access link with local workers forces their mobile browser layout to dynamically skin itself specifically to that cafe's branding.
            </p>
            
            <div className="border-t border-stone-150 pt-4 space-y-3.5">
              <div className="flex gap-2.5 items-start text-xs text-stone-605">
                <span className="w-5 h-5 bg-stone-105 rounded-full flex items-center justify-center font-black text-[10px] shrink-0 text-stone-500">1</span>
                <div>
                  <p className="font-bold text-stone-900 leading-none">Generate QR Placard</p>
                  <p className="text-[10px] text-stone-400 mt-1 leading-relaxed">Download and put generator badges on counter points.</p>
                </div>
              </div>

              <div className="flex gap-2.5 items-start text-xs text-stone-605">
                <span className="w-5 h-5 bg-stone-105 rounded-full flex items-center justify-center font-black text-[10px] shrink-0 text-stone-500">2</span>
                <div>
                  <p className="font-bold text-stone-900 leading-none">Isolate billing credentials</p>
                  <p className="text-[10px] text-stone-400 mt-1 leading-relaxed">System-wide orders separate billing channels securely based on Token ID parameters.</p>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-yellow-50/50 border border-yellow-100 p-4 rounded-xl text-[10.5px] text-stone-600 mt-6 md:mt-2.5 flex gap-2">
            <HelpCircle size={15} className="shrink-0 text-amber-500 mt-0.5" />
            <p className="leading-relaxed">
              <strong>Super-user Access Warning:</strong> Modifications here directly re-skin compilation artifacts. Use single-app lock mode cautiously to prevent locking out general directory indexes.
            </p>
          </div>
        </div>
      </div>

      {/* QR MODAL DIALOG */}
      <AnimatePresence>
        {selectedCompanyForQR && (
          <div 
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/80 backdrop-blur-xs animate-fadeIn"
            onClick={() => setSelectedCompanyForQR(null)}
          >
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              className="bg-white rounded-[2rem] p-6 sm:p-8 max-w-md w-full border border-stone-200 shadow-2xl relative space-y-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-between items-start">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span className="text-[10px] font-black uppercase tracking-widest text-stone-400">Deployed White-Label Token</span>
                  </div>
                  <h3 className="text-xl font-serif font-black text-stone-900 mt-1">Digital Distribution Card</h3>
                </div>
                <button 
                  onClick={() => setSelectedCompanyForQR(null)}
                  className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-stone-100 text-stone-400 hover:text-stone-900 text-lg transition-all cursor-pointer font-black border border-stone-100"
                >
                  ×
                </button>
              </div>

              <div className="bg-stone-50 p-6 rounded-2xl border border-stone-150 flex flex-col items-center text-center space-y-4">
                <div className="p-3 bg-white rounded-2xl shadow-xs border border-stone-100/85 flex items-center justify-center">
                  <img 
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=250x250&margin=8&data=${encodeURIComponent(
                      `${window.location.origin}/?tenant=${selectedCompanyForQR.tenantToken || selectedCompanyForQR.slug || selectedCompanyForQR.id}`
                    )}`} 
                    alt="Distribution QR Code" 
                    className="w-44 h-44 block object-contain"
                  />
                </div>
                
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-stone-900 leading-none">COMPANY TOKEN ID: {selectedCompanyForQR.tenantToken}</h4>
                  <p className="text-[10.5px] leading-relaxed text-stone-500 mt-1.5 max-w-[240px]">
                    Place this QR sticker on receipts, brochures, or counters at <span className="font-bold text-stone-850">{selectedCompanyForQR.name}</span>.
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[9px] font-black text-stone-400 uppercase tracking-widest ml-1">Launch Gateway Link</label>
                  <div className="bg-stone-50 p-3 rounded-xl border border-stone-200 text-xs font-medium flex items-center justify-between gap-3">
                    <span className="truncate text-stone-700 font-mono select-all text-[11px]">{`${window.location.origin}/?tenant=${selectedCompanyForQR.tenantToken}`}</span>
                    <button 
                      onClick={() => handleCopyLaunchUrl(selectedCompanyForQR)}
                      className="px-3 py-2 bg-stone-900 hover:bg-stone-850 text-white text-[10px] font-bold uppercase tracking-wider rounded-lg shrink-0 flex items-center gap-1 cursor-pointer transition-all active:scale-95"
                    >
                      {copiedTokenId === selectedCompanyForQR.id ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <a 
                  href={`https://api.qrserver.com/v1/create-qr-code/?size=500x500&margin=12&data=${encodeURIComponent(
                    `${window.location.origin}/?tenant=${selectedCompanyForQR.tenantToken}`
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-2 bg-stone-50 hover:bg-stone-100 border border-stone-200 text-stone-700 font-bold text-xs uppercase py-3.5 rounded-xl transition-all cursor-pointer text-center"
                >
                  <Download size={13} />
                  QR Asset
                </a>
                <a 
                  href={`${window.location.origin}/?tenant=${selectedCompanyForQR.tenantToken}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-2 bg-stone-900 hover:bg-stone-850 text-white font-bold text-xs uppercase py-3.5 rounded-xl transition-all cursor-pointer text-center shadow-lg hover:shadow-xl"
                >
                  <ExternalLink size={13} />
                  Launch Store
                </a>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
