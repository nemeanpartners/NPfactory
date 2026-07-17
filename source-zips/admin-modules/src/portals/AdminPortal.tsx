import * as React from 'react';
import { useState, useEffect } from 'react';
import { 
  db, handleFirestoreError, OperationType, collection, doc, setDoc, updateDoc, onSnapshot, serverTimestamp 
} from '../firebase';
import { User } from 'firebase/auth';
import { MenuItem, Order, UserProfile, Cafe, WhiteLabelConfig } from '../types';
import { COLOR_THEMES, PRESET_IMAGES } from '../constants';
import { cn } from '../lib/utils';
import { 
  Building, Users, BarChart3, ArrowLeft, Edit, Trash2, AlertTriangle, Coffee, ChevronRight, CheckCircle2,
  ExternalLink, Copy, Check, QrCode, Download, Sparkles, Monitor, HelpCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { toast } from 'sonner';

export const SuperAdminPortalFlow = ({ user, profile, whiteLabel, isAuthReady, onBack }: {
  user: User,
  profile: UserProfile | null,
  whiteLabel: WhiteLabelConfig,
  isAuthReady: boolean,
  onBack: () => void
}) => {
  const [cafes, setCafes] = useState<Cafe[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingCafe, setEditingCafe] = useState<Cafe | null>(null);
  const [selectedCafeForDetails, setSelectedCafeForDetails] = useState<Cafe | null>(null);
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);

  const handleCopyLink = (cafeItem: Cafe) => {
    const token = cafeItem.tenantToken || cafeItem.slug || cafeItem.id;
    const url = `${window.location.origin}/?tenant=${token}`;
    navigator.clipboard.writeText(url);
    setCopiedLinkId(cafeItem.id);
    toast.success("Launch link copied to clipboard!");
    setTimeout(() => {
      setCopiedLinkId(null);
    }, 2000);
  };

  // White-label settings states
  const [adminTab, setAdminTab] = useState<'oversight' | 'rollouts' | 'whitelabel'>('oversight');
  const [wlSingleMode, setWlSingleMode] = useState(whiteLabel.singleCafeMode);
  const [wlDefaultId, setWlDefaultId] = useState(whiteLabel.defaultCafeId || '');
  const [wlAppName, setWlAppName] = useState(whiteLabel.appName || '');
  const [wlAccent, setWlAccent] = useState(whiteLabel.accentColor || 'stone');
  const [savingWl, setSavingWl] = useState(false);

  // Sync state if config changes
  useEffect(() => {
    setWlSingleMode(whiteLabel.singleCafeMode);
    setWlDefaultId(whiteLabel.defaultCafeId || '');
    setWlAppName(whiteLabel.appName || '');
    setWlAccent(whiteLabel.accentColor || 'stone');
  }, [whiteLabel]);

  const handleSaveWhiteLabel = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingWl(true);
    try {
      const newSettings: WhiteLabelConfig = {
        singleCafeMode: wlSingleMode,
        defaultCafeId: wlSingleMode ? wlDefaultId : null,
        appName: wlAppName || 'Cafe Express',
        accentColor: wlAccent as any
      };
      await setDoc(doc(db, 'settings', 'white_label'), newSettings);
      toast.success("White-Label rollout config written to Firebase successfully!");
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/white_label');
    } finally {
      setSavingWl(false);
    }
  };

  useEffect(() => {
    if (!isAuthReady) return;

    // Load active cafes
    const unsubCafes = onSnapshot(collection(db, 'cafes'), (snap) => {
      setCafes(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Cafe)));
    });

    // Load all user profiles
    const unsubUsers = onSnapshot(collection(db, 'users'), (snap) => {
      setUsers(snap.docs.map(doc => {
        const data = doc.data();
        return {
          uid: doc.id,
          email: data.email || '',
          displayName: data.displayName || '',
          role: data.role || 'customer',
          createdAt: data.createdAt
        } as UserProfile;
      }));
      setLoading(false);
    });

    // Load global orders
    const unsubOrders = onSnapshot(collection(db, 'orders'), (snap) => {
      const list = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order));
      list.sort((a, b) => {
        const dateA = a.createdAt?.toDate?.() || new Date(0);
        const dateB = b.createdAt?.toDate?.() || new Date(0);
        return dateB.getTime() - dateA.getTime();
      });
      setOrders(list);
    });

    return () => {
      unsubCafes();
      unsubUsers();
      unsubOrders();
    };
  }, [isAuthReady]);

  const toggleUserRole = async (targetUser: UserProfile) => {
    if (targetUser.uid === 'YvvwnGJoTab0bZg5YACGrhmq1U53' || targetUser.uid === 'KrqBOrYSNZbKFkkgZ3t3Qsm2uH13' || targetUser.email === 'rj.kobella@gmail.com' || targetUser.email === 'christinakobella@gmail.com') {
      toast.error("Security constraints prevent demoting bootstrap platform operators.");
      return;
    }
    const nextRole = targetUser.role === 'admin' ? 'customer' : 'admin';
    try {
      await updateDoc(doc(db, 'users', targetUser.uid), { role: nextRole });
      toast.success(`Registered ${targetUser.displayName || targetUser.email} as ${nextRole}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${targetUser.uid}`);
    }
  };

  const handleUpdateCafe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCafe) return;
    try {
      await updateDoc(doc(db, 'cafes', editingCafe.id), {
        name: editingCafe.name,
        description: editingCafe.description,
        imageUrl: editingCafe.imageUrl
      });
      setEditingCafe(null);
      toast.success("Successfully updated cafe card details.");
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cafes/${editingCafe.id}`);
    }
  };

  const deleteCafe = async (cafeId: string) => {
    if (!confirm("Are you sure you want to remove this cafe partnership? This soft-deletes its presence on the customer marketplace.")) return;
    try {
      await updateDoc(doc(db, 'cafes', cafeId), { name: `[DELETED] ${cafes.find(c => c.id === cafeId)?.name}`, ownerUid: 'deleted' });
      toast.success("Cafe deactivated and hidden from vendor/customer portals.");
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cafes/${cafeId}`);
    }
  };

  const handleApproveRollout = async (cafeItem: Cafe) => {
    try {
      // 1. Update the cafe's status to 'approved'
      await updateDoc(doc(db, 'cafes', cafeItem.id), {
        rolloutStatus: 'approved',
        rolloutApprovedAt: serverTimestamp()
      });
      
      // 2. Compile this app live onto the appstore (i.e. update the global white-label settings matching this cafe's properties!)
      const newSettings: WhiteLabelConfig = {
        singleCafeMode: true,
        defaultCafeId: cafeItem.id,
        appName: cafeItem.rolloutAppName || cafeItem.name,
        accentColor: (cafeItem.accentColor as any) || 'stone'
      };
      await setDoc(doc(db, 'settings', 'white_label'), newSettings);
      
      toast.success(`App approved! Compiled and rolled out "${newSettings.appName}" live onto the App Store.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cafes/${cafeItem.id}`);
    }
  };

  const handleRejectRollout = async (cafeId: string) => {
    try {
      await updateDoc(doc(db, 'cafes', cafeId), {
        rolloutStatus: 'rejected'
      });
      toast.info("Rollout submission declined.");
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cafes/${cafeId}`);
    }
  };

  const activeCafes = cafes.filter(c => c.ownerUid !== 'deleted');

  return (
    <div className="max-w-4xl mx-auto p-4 space-y-8 pb-16">
      {/* Back header */}
      <div className="flex items-center gap-4 border-b border-stone-100 pb-6">
        <button 
          onClick={onBack}
          className="p-2 border border-stone-200 hover:bg-stone-50 rounded-xl transition-colors cursor-pointer"
        >
          <ArrowLeft size={16} />
        </button>
        <div>
          <h2 className="text-2xl font-serif font-bold text-stone-900">Platforms Control Console</h2>
          <p className="text-stone-505 text-xs">Super Admin Workspace • System oversight and role adjustments.</p>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center items-center py-24">
          <div className="w-8 h-8 border-4 border-stone-201 border-t-stone-900 rounded-full animate-spin" />
        </div>
      ) : (
        <div className="space-y-8">
          {/* Statistics Grid - now strictly isolated on its own */}
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div className="bg-white p-5 rounded-3xl border border-stone-101 shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 bg-stone-900 text-amber-404 rounded-2xl flex items-center justify-center">
                <Building size={20} />
              </div>
              <div>
                <p className="text-[10px] text-stone-400 font-bold uppercase tracking-wider">Active Cafes</p>
                <p className="text-2xl font-serif font-bold text-stone-950">{activeCafes.length}</p>
              </div>
            </div>
            
            <div className="bg-white p-5 rounded-3xl border border-stone-101 shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 bg-amber-500 text-white rounded-2xl flex items-center justify-center">
                <Users size={20} />
              </div>
              <div>
                <p className="text-[10px] text-stone-430 font-bold uppercase tracking-wider">Users Accounts</p>
                <p className="text-2xl font-serif font-bold text-stone-950">{users.length}</p>
              </div>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-stone-101 shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 bg-indigo-650 text-white rounded-2xl flex items-center justify-center">
                <BarChart3 size={20} />
              </div>
              <div>
                <p className="text-[10px] text-stone-430 font-bold uppercase tracking-wider">Total Orders</p>
                <p className="text-2xl font-serif font-bold text-stone-955">{orders.length}</p>
              </div>
            </div>
          </section>

          {/* Tab Switcher - sits outside the grid layout perfectly */}
          <div className="flex bg-stone-100 p-1.5 rounded-2xl gap-1 overflow-x-auto no-scrollbar">
            <button 
              onClick={() => setAdminTab('oversight')}
              className={cn(
                "flex-1 shrink-0 px-4 py-3 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap",
                adminTab === 'oversight' ? "bg-white text-stone-900 shadow-sm" : "text-stone-500 hover:text-stone-701"
              )}
            >
              Platform Oversight & Users
            </button>
            <button 
              onClick={() => setAdminTab('rollouts')}
              className={cn(
                "flex-1 shrink-0 px-4 py-3 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap relative",
                adminTab === 'rollouts' ? "bg-white text-stone-900 shadow-sm" : "text-stone-500 hover:text-stone-701"
              )}
            >
              App Store Rollouts
              {activeCafes.some(c => c.rolloutStatus === 'pending_approval') && (
                <span className="absolute top-2.5 right-2 w-2 h-2 rounded-full bg-amber-500 animate-ping" />
              )}
            </button>
            <button 
              onClick={() => setAdminTab('whitelabel')}
              className={cn(
                "flex-1 shrink-0 px-4 py-3 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap",
                adminTab === 'whitelabel' ? "bg-white text-stone-900 shadow-sm" : "text-stone-500 hover:text-stone-701"
              )}
            >
              Global White-Label Override
            </button>
          </div>

          {/* Active Tab Workspace rendering */}
          <AnimatePresence mode="wait">
            {adminTab === 'oversight' ? (
              <motion.div 
                key="oversight-tab"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="space-y-8"
              >
                {/* Edit Cafe Modal/Block */}
                <AnimatePresence>
                  {editingCafe && (
                    <motion.div 
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0 }}
                      className="bg-white rounded-3xl p-6 border border-amber-300 shadow-md space-y-4"
                    >
                      <div className="flex justify-between items-center">
                        <h4 className="font-serif font-bold text-stone-950 text-base">Edit Details for "{editingCafe.name}"</h4>
                        <button onClick={() => setEditingCafe(null)} className="text-xs text-stone-400 hover:text-stone-950 cursor-pointer">Cancel</button>
                      </div>
                      <form onSubmit={handleUpdateCafe} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">Cafe Brand Name</label>
                          <input 
                            type="text" 
                            className="w-full p-3 rounded-xl bg-stone-50 border-none text-xs font-semibold focus:ring-2 focus:ring-stone-950"
                            value={editingCafe.name}
                            onChange={e => setEditingCafe({ ...editingCafe, name: e.target.value })}
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-stone-400 uppercase ml-2">Tagline Description</label>
                          <input 
                            type="text" 
                            className="w-full p-3 rounded-xl bg-stone-50 border-none text-xs font-semibold focus:ring-2 focus:ring-stone-950"
                            value={editingCafe.description}
                            onChange={e => setEditingCafe({ ...editingCafe, description: e.target.value })}
                          />
                        </div>
                        <div className="sm:col-span-2 space-y-1">
                          <button type="submit" className="w-full bg-stone-955 hover:bg-stone-850 text-white font-bold text-xs py-3 rounded-xl transition-all cursor-pointer">
                            Save Changes
                          </button>
                        </div>
                      </form>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Grid section for Cafes Oversight */}
                <section className="bg-white p-6 rounded-3xl border border-stone-100 shadow-sm space-y-4">
                  <div className="pb-2 border-b border-stone-50">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-stone-800">Operational Cafe Cards ({activeCafes.length})</h3>
                    <p className="text-xs text-stone-400">View registered cafes on the system, edit store details, or remove records.</p>
                  </div>
                  {activeCafes.length === 0 ? (
                    <div className="bg-stone-50 p-6 text-center text-xs text-stone-400 font-medium rounded-2xl border border-dashed border-stone-200">
                      No cafes listed yet.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {activeCafes.map(cafe => (
                        <div key={cafe.id} className="p-4 bg-stone-50 rounded-2xl flex items-center justify-between border border-stone-100">
                          <div className="truncate pr-4 flex items-center gap-3">
                            <div className="w-10 h-10 rounded-lg overflow-hidden bg-stone-200 shrink-0 shadow-xs border border-stone-200">
                              <img src={cafe.imageUrl || PRESET_IMAGES[0].url} className="w-full h-full object-cover" />
                            </div>
                            <div className="truncate">
                              <h4 className="font-bold text-stone-900 text-sm truncate">{cafe.name}</h4>
                              <p className="text-[10px] text-stone-440 truncate">Owner ID: {cafe.ownerUid}</p>
                            </div>
                          </div>
                          <div className="flex gap-2 shrink-0">
                            <button 
                              onClick={() => setEditingCafe(cafe)}
                              className="p-2 border border-stone-200 text-stone-500 hover:text-stone-900 rounded-xl transition-colors bg-white shadow-xs cursor-pointer"
                              title="Edit Cafe Details"
                            >
                              <Edit size={14} />
                            </button>
                            <button 
                              onClick={() => deleteCafe(cafe.id)}
                              className="p-2 border border-red-100 text-red-500 hover:bg-red-50 rounded-xl transition-colors bg-white shadow-xs cursor-pointer"
                              title="Deactivate Cafe Card"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* User role adjustments collection */}
                <section className="bg-white p-6 rounded-3xl border border-stone-100 shadow-sm space-y-4">
                  <div className="pb-2 border-b border-stone-50">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-stone-800">System User Credentials ({users.length})</h3>
                    <p className="text-xs text-stone-400">Click a security badge to toggle roles between general Customer and Admin Operator.</p>
                  </div>
                  <div className="grid grid-cols-1 gap-2 max-h-[350px] overflow-y-auto pr-1">
                    {users.map(u => (
                      <div key={u.uid} className="p-3.5 bg-stone-50/70 rounded-2xl flex items-center justify-between text-xs border border-stone-100/80 hover:bg-stone-50 transition-colors">
                        <div>
                          <p className="font-bold text-stone-900">{u.displayName || 'Guest User'}</p>
                          <p className="text-stone-400 text-[10px] font-mono leading-none mt-1">{u.email || u.uid}</p>
                        </div>
                        <button 
                          onClick={() => toggleUserRole(u)}
                          className={cn(
                            "px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-wider border transition-all cursor-pointer",
                            u.role === 'admin' 
                              ? "bg-amber-100 text-amber-800 border-amber-200 shadow-xs" 
                              : "bg-white text-stone-500 border-stone-200 hover:bg-stone-105"
                          )}
                        >
                          {u.role}
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              </motion.div>
            ) : adminTab === 'rollouts' ? (
              <motion.div 
                key="rollouts-tab"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="w-full space-y-8"
              >
                {/* 1. Submissions Queue */}
                <div className="bg-white p-6 rounded-3xl border border-stone-105 shadow-sm">
                  <div className="pb-4 border-b border-stone-100">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-stone-850">Merchant App Store Submissions Queue</h3>
                    <p className="text-xs text-stone-400">Review, approve, or decline custom company app compilations submitted by partner micro-bistros.</p>
                  </div>

                  <div className="mt-6 space-y-4">
                    {activeCafes.filter(c => c.rolloutStatus && c.rolloutStatus !== 'draft').length === 0 ? (
                      <div className="bg-stone-50 p-12 text-center text-xs text-stone-400 font-medium rounded-2xl border border-dashed border-stone-200">
                        No app rollout submissions received on the platform yet.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-4">
                        {activeCafes.filter(c => c.rolloutStatus && c.rolloutStatus !== 'draft').map(cafeItem => (
                          <div key={cafeItem.id} className="p-5 bg-stone-50 rounded-2xl border border-stone-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                            <div className="flex items-center gap-4 min-w-0">
                              <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-stone-200 border border-stone-100">
                                <img src={cafeItem.imageUrl || PRESET_IMAGES[0].url} className="w-full h-full object-cover" />
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <h4 className="font-bold text-stone-900 text-sm truncate">{cafeItem.name}</h4>
                                  <span className={cn(
                                    "px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider border",
                                    cafeItem.rolloutStatus === 'approved' && "bg-emerald-100 text-emerald-800 border-emerald-250",
                                    cafeItem.rolloutStatus === 'pending_approval' && "bg-amber-100 text-amber-805 border-amber-250 animate-pulse",
                                    cafeItem.rolloutStatus === 'rejected' && "bg-red-105 text-red-800 border-red-250"
                                  )}>
                                    {cafeItem.rolloutStatus}
                                  </span>
                                </div>
                                <p className="text-xs text-stone-400 mt-1">Requested Brand Name: <span className="font-bold text-stone-800">{cafeItem.rolloutAppName || cafeItem.name}</span></p>
                                <p className="text-[10px] text-stone-400 font-medium flex items-center gap-1.5 mt-0.5">
                                  <span>Theme Accent: </span>
                                  <span className={cn("w-2 h-2 rounded-full", COLOR_THEMES[cafeItem.accentColor as keyof typeof COLOR_THEMES]?.bg || 'bg-stone-900')} />
                                  <span className="font-semibold text-stone-650 uppercase">{(cafeItem.accentColor || 'stone')}</span>
                                </p>
                              </div>
                            </div>

                            <div className="flex gap-2 shrink-0 w-full sm:w-auto">
                              {cafeItem.rolloutStatus === 'pending_approval' && (
                                <>
                                  <button
                                    onClick={() => handleApproveRollout(cafeItem)}
                                    className="flex-1 sm:flex-none bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] uppercase tracking-wider px-3.5 py-2.5 rounded-xl transition-all cursor-pointer shadow-sm whitespace-nowrap"
                                  >
                                    Approve & Lock
                                  </button>
                                  <button
                                    onClick={() => handleRejectRollout(cafeItem.id)}
                                    className="flex-1 sm:flex-none border border-red-200 text-red-600 hover:bg-red-50 bg-white font-bold text-[10px] uppercase tracking-wider px-3.5 py-2.5 rounded-xl transition-all cursor-pointer shadow-xs whitespace-nowrap"
                                  >
                                    Decline
                                  </button>
                                </>
                              )}
                              
                              {cafeItem.rolloutStatus === 'approved' && (
                                <button
                                  onClick={() => setSelectedCafeForDetails(cafeItem)}
                                  className="w-full sm:w-auto flex items-center justify-center gap-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold text-[10px] uppercase tracking-wider px-4 py-2.5 rounded-xl transition-all cursor-pointer shadow-3xs whitespace-nowrap"
                                >
                                  <Sparkles size={11} className="text-emerald-600 animate-pulse" />
                                  Diagnostic Assets & QR
                                </button>
                              )}

                              {cafeItem.rolloutStatus === 'rejected' && (
                                <button
                                  onClick={() => handleApproveRollout(cafeItem)}
                                  className="w-full sm:w-auto bg-stone-900 hover:bg-stone-850 text-white font-bold text-[10px] uppercase tracking-wider px-3.5 py-2.5 rounded-xl transition-all cursor-pointer shadow-xs whitespace-nowrap"
                                >
                                  Re-Compile App
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* 2. Interactive Rollout Distribution Dashboard */}
                <div className="bg-white p-6 rounded-3xl border border-stone-105 shadow-sm space-y-6">
                  <div className="pb-4 border-b border-stone-100 flex justify-between items-center">
                    <div>
                      <h3 className="text-sm font-bold uppercase tracking-wider text-stone-850">Live White-Label Portal Registry</h3>
                      <p className="text-xs text-stone-400">Distribution dashboard for all compiled, locked mobile-web partner channels.</p>
                    </div>
                    <span className="hidden sm:inline-flex bg-emerald-50 text-emerald-800 text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-md border border-emerald-150 shadow-3xs">
                      Universal Router Active
                    </span>
                  </div>

                  {activeCafes.filter(c => c.rolloutStatus === 'approved').length === 0 ? (
                    <div className="bg-stone-50 p-12 text-center text-xs text-stone-400 font-medium rounded-2xl border border-dashed border-stone-200">
                      No compiled rollouts found in the database. Approve a partner submission above or configure custom overrides below to live-compile its white-label app!
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {activeCafes.filter(c => c.rolloutStatus === 'approved').map(cafeItem => {
                        const tokenStr = cafeItem.tenantToken || cafeItem.slug || cafeItem.id;
                        const launchUrl = `${window.location.origin}/?tenant=${tokenStr}`;
                        
                        return (
                          <div 
                            key={cafeItem.id} 
                            className="bg-stone-50/60 hover:bg-stone-50 p-5 rounded-2xl border border-stone-100 flex flex-col justify-between transition-all duration-200 group hover:shadow-xs relative"
                          >
                            <div>
                              {/* Header info */}
                              <div className="flex items-start justify-between gap-3 pb-3 border-b border-stone-200/50 mb-4">
                                <div className="flex items-center gap-3 truncate">
                                  <div className="w-10 h-10 rounded-xl overflow-hidden shrink-0 border border-stone-200">
                                    <img src={cafeItem.imageUrl || PRESET_IMAGES[0].url} className="w-full h-full object-cover" />
                                  </div>
                                  <div className="truncate">
                                    <h4 className="font-bold text-stone-900 text-sm truncate leading-snug">{cafeItem.rolloutAppName || cafeItem.name}</h4>
                                    <p className="text-[10px] text-stone-400 font-mono truncate leading-none mt-1">Tenant: {tokenStr}</p>
                                  </div>
                                </div>
                                <div className="bg-emerald-100 text-emerald-850 border border-emerald-250 text-[8px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full shrink-0">
                                  LIVE GATEWAY
                                </div>
                              </div>

                              {/* URL & Link Details */}
                              <div className="space-y-3 mb-4">
                                <div className="bg-white p-2.5 rounded-xl border border-stone-200/60 text-[11px] font-medium text-stone-600 flex items-center justify-between gap-2 overflow-hidden">
                                  <span className="truncate pr-2 font-mono select-all text-stone-700">{launchUrl}</span>
                                  <button 
                                    onClick={() => handleCopyLink(cafeItem)}
                                    className="p-1.5 hover:bg-stone-100 rounded-lg text-stone-400 hover:text-stone-900 transition-colors shrink-0"
                                    title="Copy Distribution Link"
                                  >
                                    {copiedLinkId === cafeItem.id ? (
                                      <Check size={14} className="text-emerald-600 animate-pulse" />
                                    ) : (
                                      <Copy size={14} />
                                    )}
                                  </button>
                                </div>

                                <div className="flex items-center gap-2">
                                  <span className="text-[10px] text-stone-400 font-bold uppercase">Accent Color:</span>
                                  <span className={cn("w-2 h-2 rounded-full", COLOR_THEMES[cafeItem.accentColor as keyof typeof COLOR_THEMES]?.bg || 'bg-stone-900')} />
                                  <span className="text-[10px] text-stone-540 font-bold uppercase">{(cafeItem.accentColor || 'stone')} Theme</span>
                                </div>
                              </div>
                            </div>

                            {/* Actions bar / buttons */}
                            <div className="grid grid-cols-2 gap-2 mt-2 pt-3 border-t border-stone-150">
                              <button
                                onClick={() => setSelectedCafeForDetails(cafeItem)}
                                className="flex items-center justify-center gap-1.5 border border-stone-200 hover:bg-white text-stone-700 font-bold text-[10px] uppercase tracking-wider py-2 rounded-xl transition-all cursor-pointer shadow-3xs"
                              >
                                <QrCode size={12} />
                                View QR Code
                              </button>
                              <a
                                href={launchUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="flex items-center justify-center gap-1.5 bg-stone-900 hover:bg-stone-850 text-white font-bold text-[10px] uppercase tracking-wider py-2 rounded-xl transition-all cursor-pointer shadow-sm text-center"
                              >
                                <ExternalLink size={11} />
                                Launch App
                              </a>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </motion.div>
            ) : (
              /* White Label Rollout configuration workspace */
              <motion.div 
                key="whitelabel-tab"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="grid grid-cols-1 lg:grid-cols-12 gap-8"
              >
                {/* Settings Configuration form */}
                <div className="lg:col-span-7 bg-white p-6 rounded-3xl border border-stone-101 shadow-sm space-y-6">
                  <div>
                    <h3 className="text-lg font-serif font-bold text-stone-900">White-Label Custom Brand Settings</h3>
                    <p className="text-stone-505 text-xs">Configure how this application compiles and renders to clients downloading it from app stores.</p>
                  </div>

                  <form onSubmit={handleSaveWhiteLabel} className="space-y-6">
                    {/* Single Cafe Mode Selector Cards */}
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">Rollout Strategy</label>
                      <div className="grid grid-cols-1 gap-3">
                        {/* Marketplace mode card */}
                        <div 
                          onClick={() => setWlSingleMode(false)}
                          className={cn(
                            "p-4 rounded-2xl cursor-pointer border-2 transition-all flex items-start gap-3",
                            !wlSingleMode 
                              ? "border-stone-950 bg-stone-50/50 ring-2 ring-stone-950/5" 
                              : "border-stone-100 hover:border-stone-200"
                          )}
                        >
                          <div className={cn("w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5", !wlSingleMode ? "border-stone-950" : "border-stone-300")}>
                            {!wlSingleMode && <div className="w-2.5 h-2.5 rounded-full bg-stone-950" />}
                          </div>
                          <div>
                            <p className="font-bold text-stone-900 text-xs">Unified Coffee Marketplace (Uber Eats-style)</p>
                            <p className="text-stone-400 text-[10px] mt-0.5 leading-relaxed">Let customers search and order from a dynamic directory grid of all partner cafés in the region. Great for localized marketplaces.</p>
                          </div>
                        </div>

                        {/* Single Cafe white label card */}
                        <div 
                          onClick={() => setWlSingleMode(true)}
                          className={cn(
                            "p-4 rounded-2xl cursor-pointer border-2 transition-all flex items-start gap-3",
                            wlSingleMode 
                              ? "border-stone-950 bg-stone-50/50 ring-2 ring-stone-950/5" 
                              : "border-stone-100 hover:border-stone-200"
                          )}
                        >
                          <div className={cn("w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5", wlSingleMode ? "border-stone-950" : "border-stone-300")}>
                            {wlSingleMode && <div className="w-2.5 h-2.5 rounded-full bg-stone-950" />}
                          </div>
                          <div>
                            <p className="font-bold text-stone-900 text-xs">Direct Single-Café Direct Rollout</p>
                            <p className="text-stone-400 text-[10px] mt-0.5 leading-relaxed">Completely locks the application. Users download this app and enter directly to your café's menu list, bypassing any other store's presence.</p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Target Cafe selector (only shows if Single Cafe Mode) */}
                    {wlSingleMode && (
                      <motion.div 
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        className="space-y-2"
                      >
                        <label className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">Target Bound Cafe Card</label>
                        
                        {activeCafes.length === 0 ? (
                          <div className="bg-amber-50 border border-amber-100 p-4 rounded-2xl text-amber-800 text-xs flex items-center gap-3">
                            <AlertTriangle size={16} />
                            <span>No active cafes are registered on the platform. Please register a cafe card first!</span>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-48 overflow-y-auto p-1 font-semibold">
                            {activeCafes.map(cafe => (
                              <div 
                                key={cafe.id}
                                onClick={() => setWlDefaultId(cafe.id)}
                                className={cn(
                                  "cursor-pointer p-3 rounded-xl border flex items-center gap-2.5 transition-all select-none",
                                  wlDefaultId === cafe.id 
                                    ? "bg-stone-50 border-stone-900 ring-2 ring-stone-950/10" 
                                    : "bg-stone-50/50 border-stone-150 hover:border-stone-300"
                                )}
                              >
                                <div className="w-8 h-8 rounded-lg overflow-hidden bg-stone-200 shrink-0">
                                  <img src={cafe.imageUrl || PRESET_IMAGES[0].url} className="w-full h-full object-cover" />
                                </div>
                                <div className="truncate">
                                  <p className="font-bold text-xs text-stone-900 truncate">{cafe.name}</p>
                                  <p className="text-[9px] text-stone-400 truncate">Select as Binding Cafe</p>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </motion.div>
                    )}

                    {/* Custom App Branding Name */}
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-stone-404 uppercase tracking-wider ml-2">App Branding Title</label>
                      <input 
                        type="text" 
                        placeholder="e.g. Sourdough Hearth, Grind & Co" 
                        value={wlAppName}
                        onChange={e => setWlAppName(e.target.value)}
                        className="w-full p-3 rounded-2xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-900 text-xs font-semibold"
                      />
                    </div>

                    {/* Dynamic Color skin dots list */}
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold text-stone-350 uppercase tracking-wider ml-2 block">Primary Branding Theme Color</label>
                      <div className="flex flex-wrap gap-2.5 p-2 bg-stone-50 rounded-2xl border border-stone-100">
                        {Object.entries(COLOR_THEMES).map(([key, value]) => (
                          <div 
                            key={key}
                            onClick={() => setWlAccent(key as any)}
                            className={cn(
                              "cursor-pointer px-3 py-2 rounded-xl border text-[10px] font-bold transition-all flex items-center gap-2 select-none",
                              wlAccent === key 
                                ? "bg-white border-stone-900 shadow-sm" 
                                : "border-transparent bg-transparent text-stone-450 hover:text-stone-700"
                            )}
                            title={value.name}
                          >
                            <span className={cn("w-3 h-3 rounded-full shrink-0 shadow-xs", value.bg)} />
                            <span>{value.name.split(' ')[1] || value.name}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Save config button */}
                    <button 
                      type="submit" 
                      disabled={savingWl || (wlSingleMode && !wlDefaultId)}
                      className="w-full bg-stone-950 text-white font-bold py-3.5 rounded-2xl text-xs hover:bg-stone-850 transition-all uppercase tracking-wider shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
                    >
                      {savingWl ? (
                        <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <CheckCircle2 size={16} />
                      )}
                      Save Rollout Settings
                    </button>
                  </form>
                </div>

                {/* Simulated Mobile Mock App Preview */}
                <div className="lg:col-span-5 flex flex-col items-center justify-start py-4">
                  <div className="text-center mb-5">
                    <p className="text-[10px] font-bold text-stone-400 uppercase tracking-widest leading-none">Real-Time Mobile Simulation</p>
                    <p className="text-stone-405 text-[10px] mt-1">See client branding & app experience instantly</p>
                  </div>

                  <div className="border-[10px] border-stone-950 rounded-[2.5rem] p-3.5 bg-stone-100 shadow-2xl relative overflow-hidden w-full max-w-[270px] aspect-[9/18.5] select-none flex flex-col justify-between">
                    {/* Top phone notch/speaker bar */}
                    <div className="absolute top-2 inset-x-0 flex justify-center z-10">
                      <div className="w-16 h-3 bg-stone-950 rounded-full" />
                    </div>

                    <div className="flex-1 bg-white rounded-[1.8rem] flex flex-col overflow-hidden border border-stone-200/50 p-2.5 pt-4">
                      {/* Simulated Nav */}
                      <div className="flex items-center justify-between pb-2 border-b border-stone-100 mb-3">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <div className={cn("w-5 h-5 rounded-md flex items-center justify-center text-[10px] shrink-0", COLOR_THEMES[wlAccent as keyof typeof COLOR_THEMES]?.bg || 'bg-stone-900')}>
                            <Coffee size={10} className="text-white" />
                          </div>
                          <span className="text-[9px] font-bold font-serif text-stone-900 tracking-tight leading-none truncate max-w-[150px]">
                            {wlAppName || 'Cafe Express'}
                          </span>
                        </div>
                        <div className="w-4 h-4 rounded-full bg-stone-200 shrink-0" />
                      </div>

                      {/* Simulated Content body */}
                      <div className="flex-1 flex flex-col justify-between gap-2.5 min-h-0">
                        {/* Image header context */}
                        <div className="h-20 bg-stone-105 rounded-xl overflow-hidden relative border border-stone-200/30 shrink-0">
                          <img 
                            src={
                              wlSingleMode && wlDefaultId 
                                ? (cafes.find(c => c.id === wlDefaultId)?.imageUrl || PRESET_IMAGES[2].url)
                                : PRESET_IMAGES[2].url
                            } 
                            className="w-full h-full object-cover" 
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
                          <div className="absolute bottom-1.5 left-2">
                            <p className="text-[8px] font-bold text-amber-400 uppercase tracking-widest leading-none">Open for Delivery</p>
                            <p className="text-[10px] font-bold text-white font-serif truncate mt-0.5 leading-none max-w-[150px]">
                              {wlSingleMode && wlDefaultId 
                                ? (cafes.find(c => c.id === wlDefaultId)?.name || 'Custom Bakery Cafe')
                                : 'Select Target Cafe'
                              }
                            </p>
                          </div>
                        </div>

                        {/* Menu selection bubbles */}
                        <div>
                          <div className="flex gap-1.5 overflow-x-auto pb-1 shrink-0">
                            {['Coffee', 'Tea', 'Pastries'].map((cat, i) => (
                              <span 
                                key={cat} 
                                className={cn(
                                  "px-2 py-0.5 rounded-full text-[8px] font-bold uppercase shrink-0 tracking-wide border",
                                  i === 0 
                                    ? (COLOR_THEMES[wlAccent as keyof typeof COLOR_THEMES]?.lightBg || 'bg-stone-100') + " " + (COLOR_THEMES[wlAccent as keyof typeof COLOR_THEMES]?.text || 'text-stone-900') + " " + (COLOR_THEMES[wlAccent as keyof typeof COLOR_THEMES]?.border || 'border-stone-200')
                                    : "bg-white text-stone-400 border-stone-110"
                                )}
                              >
                                {cat}
                              </span>
                            ))}
                          </div>
                        </div>

                        {/* Mocked Menu Product row */}
                        <div className="flex-1 bg-stone-50 border border-stone-100 p-2 rounded-xl flex flex-col justify-between">
                          <div className="flex items-start justify-between gap-1 overflow-hidden">
                            <div>
                              <p className="text-[9px] font-bold text-stone-900 leading-none truncate max-w-[130px]">Lavender Caramel Latte</p>
                              <p className="text-[7.5px] text-stone-400 mt-0.5 leading-tight line-clamp-2">Real natural lavender reduction mixed with artisan white mocha espresso.</p>
                            </div>
                            <span className="text-[9px] font-bold text-stone-900 shrink-0 font-serif">$6.75</span>
                          </div>

                          <button 
                            type="button"
                            className={cn("w-full py-1.5 rounded-lg text-[8px] font-bold uppercase tracking-wider text-white select-none transition-colors mt-2", COLOR_THEMES[wlAccent as keyof typeof COLOR_THEMES]?.bg || 'bg-stone-900')}
                          >
                            Add to order
                          </button>
                        </div>
                      </div>

                      {/* Simulated Bottom Home indicator bar */}
                      <div className="mt-2.5 pt-1.5 border-t border-stone-100 flex justify-center text-center">
                        <p className="text-[6px] text-stone-400 font-bold uppercase tracking-widest leading-none">Powered by Cafe Express Engine</p>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Detailed Distribution QR / Share Modal */}
      <AnimatePresence>
        {selectedCafeForDetails && (
          <div 
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/80 backdrop-blur-xs animate-fadeIn"
            onClick={() => setSelectedCafeForDetails(null)}
          >
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              className="bg-white rounded-[2rem] p-6 sm:p-8 max-w-md w-full border border-stone-200 shadow-2xl relative space-y-6"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex justify-between items-start">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span className="text-[10px] font-black uppercase tracking-widest text-stone-400">Deployed White-Label Bundle</span>
                  </div>
                  <h3 className="text-xl font-serif font-black text-stone-900 mt-1">Digital Distribution Card</h3>
                </div>
                <button 
                  onClick={() => setSelectedCafeForDetails(null)}
                  className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-stone-100 text-stone-400 hover:text-stone-900 text-lg transition-all cursor-pointer font-black border border-stone-100"
                >
                  ×
                </button>
              </div>

              {/* Simulated Table Tent Sign / QR Showcase */}
              <div className="bg-stone-50 p-6 rounded-2xl border border-stone-150 flex flex-col items-center text-center space-y-4">
                <div className="p-3 bg-white rounded-2xl shadow-xs border border-stone-100/85 flex items-center justify-center">
                  <img 
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=250x250&margin=8&data=${encodeURIComponent(
                      `${window.location.origin}/?tenant=${selectedCafeForDetails.tenantToken || selectedCafeForDetails.slug || selectedCafeForDetails.id}`
                    )}`} 
                    alt="Distribution QR Code" 
                    className="w-44 h-44 block object-contain"
                  />
                </div>
                
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-stone-900 leading-none">Scan to Order Live</h4>
                  <p className="text-[10.5px] leading-relaxed text-stone-500 mt-1.5 max-w-[240px]">
                    Place this QR on counter stickers, receipts, tables, or brochures of <span className="font-bold text-stone-850">{selectedCafeForDetails.rolloutAppName || selectedCafeForDetails.name}</span>.
                  </p>
                </div>
              </div>

              {/* Launcher link details */}
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[9px] font-black text-stone-400 uppercase tracking-widest ml-1">Production Access Link</label>
                  <div className="bg-stone-50 p-3 rounded-xl border border-stone-200 text-xs font-medium flex items-center justify-between gap-3">
                    <span className="truncate text-stone-700 font-mono select-all text-[11px]">{`${window.location.origin}/?tenant=${selectedCafeForDetails.tenantToken || selectedCafeForDetails.slug || selectedCafeForDetails.id}`}</span>
                    <button 
                      onClick={() => handleCopyLink(selectedCafeForDetails)}
                      className="px-3 py-2 bg-stone-900 hover:bg-stone-850 text-white text-[10px] font-bold uppercase tracking-wider rounded-lg shrink-0 flex items-center gap-1 cursor-pointer transition-all active:scale-95 whitespace-nowrap"
                    >
                      {copiedLinkId === selectedCafeForDetails.id ? (
                        <>
                          <Check size={10} className="text-emerald-300" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy size={10} />
                          Copy Link
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="bg-yellow-50/50 border border-yellow-100 p-3 rounded-xl flex gap-2 text-[10.5px] text-stone-600">
                  <HelpCircle size={15} className="shrink-0 text-amber-600 mt-0.5" />
                  <p className="leading-relaxed font-normal">
                    <strong>Multi-Tenant Compilation Hook:</strong> Opening this custom link sets the client-side browser context dynamically, instantly launching a standalone, branded, single-merchant ordering store.
                  </p>
                </div>
              </div>

              {/* Universal Action button to Launch */}
              <div className="grid grid-cols-2 gap-3 pt-2">
                <a 
                  href={`https://api.qrserver.com/v1/create-qr-code/?size=500x500&margin=12&data=${encodeURIComponent(
                    `${window.location.origin}/?tenant=${selectedCafeForDetails.tenantToken || selectedCafeForDetails.slug || selectedCafeForDetails.id}`
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-2 bg-stone-50 hover:bg-stone-100 border border-stone-200 text-stone-700 font-bold text-xs uppercase py-3.5 rounded-xl transition-all cursor-pointer text-center"
                >
                  <Download size={13} />
                  Open QR Asset
                </a>
                <a 
                  href={`${window.location.origin}/?tenant=${selectedCafeForDetails.tenantToken || selectedCafeForDetails.slug || selectedCafeForDetails.id}`}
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
