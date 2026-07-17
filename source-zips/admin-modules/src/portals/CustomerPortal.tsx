import * as React from 'react';
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  db, handleFirestoreError, OperationType, collection, query, where, onSnapshot, doc, updateDoc 
} from '../firebase';
import { User } from 'firebase/auth';
import { Order, Cafe, WhiteLabelConfig, UserProfile } from '../types';
import { COLOR_THEMES, PRESET_IMAGES } from '../constants';
import { cn } from '../lib/utils';
import { 
  Coffee, Clock, ChevronRight, Timer, Package, CheckCircle, Building, ArrowLeft, ArrowUpRight, Search, ShoppingBag, ShieldAlert, Link, Unlink, Heart
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { formatDistanceToNow } from 'date-fns';
import { toast } from 'sonner';

export const CustomerPortalFlow = ({ user, profile, whiteLabel, isAuthReady, onBack }: { 
  user: User, 
  profile: UserProfile | null, 
  whiteLabel: WhiteLabelConfig,
  isAuthReady: boolean,
  onBack: () => void 
}) => {
  const navigate = useNavigate();
  const [cafes, setCafes] = useState<Cafe[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingConnection, setSavingConnection] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewTab, setViewTab] = useState<'explore' | 'tickets'>('explore');
  
  const theme = COLOR_THEMES[whiteLabel.accentColor as keyof typeof COLOR_THEMES] || COLOR_THEMES.stone;

  // Load all partner cafes
  useEffect(() => {
    if (!isAuthReady) return;
    const unsub = onSnapshot(collection(db, 'cafes'), (snap) => {
      const list = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Cafe));
      setCafes(list);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'cafes');
    });
    return unsub;
  }, [isAuthReady]);

  // Load globally active or completed order tickets for this customer, filtered by their active tenant in-memory
  useEffect(() => {
    if (!isAuthReady || !user.uid) return;
    const qOrders = query(collection(db, 'orders'), where('customerUid', '==', user.uid));
    const unsubOrders = onSnapshot(qOrders, (snapshot) => {
      const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order));
      
      // Filter list in-memory dynamically to matching assigned cafe id for strict multi-tenant isolate view
      const tenantFiltered = list.filter(o => o.cafeId === profile?.assignedCafeId);

      // Sort newest first
      tenantFiltered.sort((a, b) => {
        const dateA = a.createdAt?.toDate?.() || new Date(0);
        const dateB = b.createdAt?.toDate?.() || new Date(0);
        return dateB.getTime() - dateA.getTime();
      });

      // Show toast notifications for server status modifications
      snapshot.docChanges().forEach(change => {
        if (change.type === 'modified') {
          const updated = change.doc.data() as Order;
          // Only fire toast alert if this modified ticket is for the customer's current selected cafe brand
          if (updated.cafeId === profile?.assignedCafeId) {
            const messages = {
              preparing: `Chef is preparing your order at ${updated.cafeName || 'the cafe'}! 👨‍🍳`,
              almost_ready: `Your order is almost ready! ⏳`,
              ready: `Order is hot & ready for pickup at the counter! ☕️✨`,
              completed: `Order finalized! Enjoy your meal. ❤️`,
              cancelled: `Order cancelled by host staff. ❌`
            };
            const msg = messages[updated.status as keyof typeof messages];
            if (msg) {
              toast.info(msg, {
                icon: <Coffee className="text-amber-900 font-semibold" />,
                duration: 5000
              });
            }
          }
        }
      });

      setOrders(tenantFiltered);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'orders');
    });

    return unsubOrders;
  }, [isAuthReady, user.uid, profile?.assignedCafeId]);

  // Auto-redirect to default cafe storefront if in Single-Cafe mode
  useEffect(() => {
    if (whiteLabel.singleCafeMode && whiteLabel.defaultCafeId && cafes.length > 0) {
      const targetCafe = cafes.find(c => c.id === whiteLabel.defaultCafeId);
      if (targetCafe) {
        navigate(`/cafe/${targetCafe.slug || targetCafe.id}`);
      }
    }
  }, [whiteLabel.singleCafeMode, whiteLabel.defaultCafeId, cafes, navigate]);

  const handleConnectCafe = async (cafeId: string, cafeName: string) => {
    setSavingConnection(true);
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        assignedCafeId: cafeId
      });
      toast.success(`Secure association active! Connected you with ${cafeName}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    } finally {
      setSavingConnection(false);
    }
  };

  const handleDisconnectCafe = async () => {
    if (!window.confirm("Are you sure you want to disconnect? Changing stores hides your active ticket history for this merchant.")) return;
    setSavingConnection(true);
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        assignedCafeId: null
      });
      toast.success("Branch lock cleared. You can now select another partner company.");
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    } finally {
      setSavingConnection(false);
    }
  };

  const isLockedTenant = !!localStorage.getItem('tenant_lock_cafe_id');
  const lockedTenantCafeId = localStorage.getItem('tenant_lock_cafe_id');

  // Find the exact active connected cafe object
  const connectedCafe = cafes.find(c => c.id === profile?.assignedCafeId);

  const filteredCafes = cafes.filter(c => 
    c.ownerUid !== 'deleted' && (
      !isLockedTenant || c.id === lockedTenantCafeId
    ) && (
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
      c.description.toLowerCase().includes(searchQuery.toLowerCase())
    )
  );

  const activeOrders = orders.filter(o => o.status !== 'completed' && o.status !== 'cancelled');

  return (
    <div className="max-w-4xl mx-auto p-4 pb-24">
      {/* Header and go back control */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-100 pb-6 mb-8 animate-fade-in font-semibold">
        <div className="flex items-center gap-3">
          {!isLockedTenant && (
            <button 
              onClick={onBack}
              className="p-2 border border-stone-200 hover:bg-stone-50 rounded-xl transition-colors cursor-pointer text-stone-600"
            >
              <ArrowLeft size={16} />
            </button>
          )}
          <div>
            <h2 className="text-2xl font-serif font-black text-stone-900">{whiteLabel.appName || 'Cafe Express'} Diner Hub</h2>
            <p className="text-stone-400 text-xs mt-0.5">Secure client dashboard with strict transaction & data separation.</p>
          </div>
        </div>

        {connectedCafe && (
          /* Tab Switcher (Only visible if linked to a company) */
          <div className="flex bg-stone-100 p-1 rounded-xl shrink-0 font-semibold">
            <button 
              onClick={() => setViewTab('explore')}
              className={cn(
                "px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer",
                viewTab === 'explore' ? "bg-white text-stone-950 shadow-sm" : "text-stone-500 hover:text-stone-700"
              )}
            >
              My Storefront
            </button>
            <button 
              onClick={() => setViewTab('tickets')}
              className={cn(
                "px-4 py-1.5 rounded-lg text-xs font-bold transition-all relative cursor-pointer",
                viewTab === 'tickets' ? "bg-white text-stone-950 shadow-sm" : "text-stone-500 hover:text-stone-700"
              )}
            >
              My Order Tickets
              {activeOrders.length > 0 && (
                <span className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-amber-500 text-white text-[8px] font-bold flex items-center justify-center rounded-full border border-white animate-pulse font-mono">
                  {activeOrders.length}
                </span>
              )}
            </button>
          </div>
        )}
      </div>

      {loading || savingConnection ? (
        <div className="flex flex-col justify-center items-center py-20 gap-3">
          <div className="w-8 h-8 border-4 border-stone-200 border-t-stone-900 rounded-full animate-spin" />
          <p className="text-xs font-serif italic text-stone-450">Securing data tunnels...</p>
        </div>
      ) : !profile?.assignedCafeId || !connectedCafe ? (
        /* ONBOARDING STATE: Select a Specific Cafe to connect to */
        <div className="space-y-6">
          <div className="bg-amber-50/50 border border-amber-201 p-6 rounded-3xl flex flex-col sm:flex-row gap-4 items-start sm:items-center">
            <div className="w-12 h-12 bg-amber-100 rounded-2xl flex items-center justify-center text-amber-700 shrink-0 border border-amber-200">
              <ShieldAlert size={20} />
            </div>
            <div>
              <h4 className="font-serif font-black text-stone-900 text-sm">Tenant Storefront Association Required</h4>
              <p className="text-stone-500 text-xs mt-1 leading-relaxed">
                To isolate billing registers and ticket queues, Diner accounts must lock onto a specific partner brand storefront first. Select a company to begin ordering.
              </p>
            </div>
          </div>

          <div className="relative">
            <Search className="absolute left-3.5 top-3.5 text-stone-400" size={16} />
            <input 
              type="text"
              placeholder="Search partner bakeries, roasters, micro-stalls..."
              className="w-full bg-stone-50 border-none p-3.5 pl-11 rounded-2xl text-xs font-semibold placeholder-stone-400 focus:ring-2 focus:ring-stone-900"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          </div>

          {filteredCafes.length === 0 ? (
            <div className="bg-stone-50 border border-dashed border-stone-200 p-16 text-center rounded-3xl">
              <Building className="mx-auto text-stone-300 mb-2" size={44} />
              <p className="text-stone-400 text-sm font-semibold">No registered partner storefronts.</p>
              <p className="text-stone-400 text-xs">Verify your search characters or consult the marketplace administration.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {filteredCafes.map(cafe => (
                <div 
                  key={cafe.id}
                  className="bg-white rounded-3xl overflow-hidden border border-stone-100 shadow-xs flex flex-col hover:shadow-md transition-all h-full"
                >
                  <div className="h-40 bg-stone-50 relative overflow-hidden">
                    <img 
                      src={cafe.imageUrl || PRESET_IMAGES[0].url} 
                      alt={cafe.name} 
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute top-3 right-3 text-[8px] uppercase tracking-widest font-black px-2 py-1 rounded bg-stone-900/85 text-white font-mono">
                      {cafe.openingHours || 'Open'}
                    </div>
                  </div>
                  
                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div className="mb-4">
                      <h3 className="text-lg font-serif font-black text-stone-950 mb-1">{cafe.name}</h3>
                      <p className="text-stone-400 text-xs leading-relaxed line-clamp-2">{cafe.description}</p>
                    </div>

                    <button 
                      onClick={() => handleConnectCafe(cafe.id, cafe.name)}
                      className={cn("w-full text-white font-bold text-xs py-3 rounded-xl transition-all shadow-md hover:opacity-90 flex items-center justify-center gap-1.5 cursor-pointer", theme.bg)}
                    >
                      <Link size={13} />
                      Connect Diner Profile
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : viewTab === 'explore' ? (
        /* CONNECTED STATE: Showing Only the Locked Connected Cafe Brand Information */
        <div className="space-y-6">
          <div className="bg-stone-900 rounded-3xl overflow-hidden shadow-lg border border-stone-800 text-white relative">
            <div className="absolute inset-0 bg-cover bg-center brightness-[0.25]" style={{ backgroundImage: `url(${connectedCafe.imageUrl || PRESET_IMAGES[0].url})` }} />
            
            <div className="relative z-10 p-6 sm:p-10 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  {connectedCafe.logo ? (
                    <img src={connectedCafe.logo} alt={connectedCafe.name} className="w-14 h-14 rounded-xl object-cover bg-white shrink-0" referrerPolicy="no-referrer" />
                  ) : (
                    <div className={cn("w-14 h-14 rounded-xl flex items-center justify-center font-serif text-2xl font-black shrink-0 text-white", theme.bg)}>
                      {connectedCafe.name.charAt(0)}
                    </div>
                  )}
                  <div>
                    <span className="inline-flex items-center gap-1 text-[9px] uppercase tracking-widest font-bold bg-white/10 px-2 py-0.5 rounded-full backdrop-blur-md mb-1.5 border border-white/10">
                      <Heart size={10} className="fill-white" /> Connected Storefront
                    </span>
                    <h3 className="text-2xl font-serif font-black tracking-tight">{connectedCafe.name}</h3>
                  </div>
                </div>

                {!isLockedTenant && (
                  <button 
                    onClick={handleDisconnectCafe}
                    className="flex items-center gap-1 hover:text-red-400 text-stone-300 text-[10px] font-black uppercase tracking-widest bg-white/5 hover:bg-white/10 border border-white/10 transition-colors py-2 px-3.5 rounded-xl self-start sm:self-center"
                  >
                    <Unlink size={11} />
                    Switch Store
                  </button>
                )}
              </div>

              <p className="text-stone-305 text-xs max-w-xl leading-relaxed">{connectedCafe.description}</p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-4 border-t border-white/10 text-xs">
                <div>
                  <span className="text-stone-400 block text-[10px] font-bold uppercase tracking-wider">Business Hours</span>
                  <span className="font-bold text-white mt-1 block">{connectedCafe.openingHours || 'Not Configured'}</span>
                </div>
                <div>
                  <span className="text-stone-400 block text-[10px] font-bold uppercase tracking-wider">Prep Times</span>
                  <span className="font-bold text-white mt-1 block">{connectedCafe.prepTime || '10-15 Mins'}</span>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <span className="text-stone-400 block text-[10px] font-bold uppercase tracking-wider">Pickup Counter</span>
                  <span className="font-bold text-white mt-1 block truncate">{connectedCafe.pickupLocation || 'Main Register'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Order Promotion Card */}
          <div className="bg-white p-8 rounded-3xl border border-stone-100 shadow-sm text-center space-y-4">
            <div className="w-16 h-16 bg-stone-50 rounded-2xl border border-stone-100 flex items-center justify-center mx-auto text-stone-800 shadow-xs">
              <ShoppingBag size={24} />
            </div>
            <div className="max-w-md mx-auto">
              <h4 className="font-serif font-black text-stone-900 text-lg">Browse & Place Orders</h4>
              <p className="text-stone-400 text-xs mt-1 leading-relaxed">
                Ready for fresh brews and dishes? Navigate directly to {connectedCafe.name}'s white-label storefront to assemble your custom shopping cart.
              </p>
            </div>
            <button 
              onClick={() => navigate(`/cafe/${connectedCafe.slug || connectedCafe.id}`)}
              className={cn("px-8 py-3.5 text-white font-bold text-xs uppercase tracking-wider rounded-2xl transition-all shadow-md hover:opacity-90 flex items-center justify-center gap-1.5 mx-auto cursor-pointer", theme.bg)}
            >
              Open Menu Card
              <ArrowUpRight size={14} />
            </button>
          </div>
        </div>
      ) : (
        /* Global order tickets tracking list for CONNECTED CAFE ONLY */
        <div className="space-y-4">
          <div className="flex items-center justify-between mb-2 px-1">
            <div className="flex items-center gap-2">
              <Clock className="text-stone-400 animate-pulse" size={16} />
              <h3 className="text-[10px] font-bold text-stone-400 uppercase tracking-widest">{connectedCafe.name} Tickets</h3>
            </div>
            <span className="text-[9px] font-black uppercase tracking-widest text-stone-400 font-mono">
              Active Session Logs
            </span>
          </div>

          {orders.length === 0 ? (
            <div className="bg-stone-50 border border-dashed border-stone-200 p-16 text-center rounded-3xl">
              <Package className="mx-auto text-stone-300 mb-2" size={44} />
              <p className="text-stone-400 text-sm font-semibold">No order logs found for {connectedCafe.name}.</p>
              <p className="text-stone-400 text-xs mt-1">Visit their menu tab to submit your first secure dining transaction ticket!</p>
            </div>
          ) : (
            <div className="grid gap-4">
              {orders.map(order => (
                <div key={order.id} className="bg-white rounded-3xl p-5 border border-stone-100 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[9px] font-black uppercase text-stone-400">#{order.id.slice(-6).toUpperCase()}</span>
                      <span className="text-stone-300">•</span>
                      <span className="font-bold text-stone-900 text-sm">{order.cafeName}</span>
                    </div>

                    <div className="text-xs text-stone-700 font-medium">
                      {order.items.map(it => `${it.quantity}x ${it.name}`).join(', ')}
                    </div>

                    <p className="text-[10px] text-stone-400 font-bold uppercase tracking-widest pt-1">
                      Submitted {order.createdAt?.toDate ? formatDistanceToNow(order.createdAt.toDate(), { addSuffix: true }) : 'Just now'}
                    </p>
                  </div>

                  <div className="flex items-center sm:justify-end gap-3 shrink-0">
                    <div className="text-right">
                      <p className="text-[10px] text-stone-400 uppercase font-black tracking-widest block font-mono">Invoice</p>
                      <span className="font-mono text-sm font-black text-stone-900">${order.totalPrice.toFixed(2)}</span>
                    </div>

                    <div className={cn(
                      "px-3.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 border leading-none shadow-xs font-semibold",
                      order.status === 'pending' && "bg-amber-50 text-amber-700 border-amber-100",
                      order.status === 'preparing' && "bg-blue-50 text-blue-700 border-blue-100",
                      order.status === 'almost_ready' && "bg-indigo-50 text-indigo-700 border-indigo-100 animate-pulse",
                      order.status === 'ready' && "bg-green-105 text-green-700 border-green-250 animate-bounce",
                      order.status === 'completed' && "bg-stone-50 text-stone-400 border-stone-200",
                      order.status === 'cancelled' && "bg-red-50 text-red-700 border-red-200"
                    )}>
                      {order.status === 'preparing' && <Timer size={12} className="animate-spin" />}
                      {order.status === 'ready' && <CheckCircle size={12} />}
                      {order.status.replace('_', ' ')}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
