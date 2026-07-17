import * as React from 'react';
import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  db, handleFirestoreError, OperationType, collection, doc, query, where, onSnapshot, addDoc, getDocs, serverTimestamp, auth 
} from '../firebase';
import { Cafe, MenuItem, Order, OrderStatus, OrderItem } from '../types';
import { COLOR_THEMES, PRESET_IMAGES, CATEGORIES } from '../constants';
import { cn } from '../lib/utils';
import { 
  Coffee, ShoppingCart, Clock, CheckCircle2, MapPin, 
  ChevronRight, Plus, Minus, CreditCard, Bell, ArrowLeft, Loader2, Compass 
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { toast } from 'sonner';

export default function CafeStorefront() {
  const { slugOrId } = useParams<{ slugOrId: string }>();
  const navigate = useNavigate();
  
  const [cafe, setCafe] = useState<Cafe | null>(null);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  
  // Cart & Checkout state
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [customerContact, setCustomerContact] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [placedOrderId, setPlacedOrderId] = useState<string | null>(null);
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);

  // Pre-fill user profile info for orders if logged in
  useEffect(() => {
    const currentLoggedInUser = auth.currentUser;
    if (currentLoggedInUser) {
      if (!customerName && currentLoggedInUser.displayName) {
        setCustomerName(currentLoggedInUser.displayName);
      }
      if (!customerContact && currentLoggedInUser.email) {
        setCustomerContact(currentLoggedInUser.email);
      }
    }
  }, []);

  // Fetch Cafe by ID or Slug
  useEffect(() => {
    if (!slugOrId) return;
    setLoading(true);

    const loadCafe = async () => {
      try {
        // 1. Try document ID direct lookup first
        const docRef = doc(db, 'cafes', slugOrId);
        const qRef = query(collection(db, 'cafes'));
        
        let foundCafe: Cafe | null = null;
        const cafesSnap = await getDocs(qRef);
        
        // Find by custom slug, ID, or tenantToken match
        const matchingDoc = cafesSnap.docs.find(d => 
          d.id === slugOrId || 
          d.data().slug === slugOrId || 
          (d.data().tenantToken && d.data().tenantToken.toLowerCase() === slugOrId.toLowerCase())
        );
        if (matchingDoc) {
          foundCafe = { id: matchingDoc.id, ...matchingDoc.data() } as Cafe;
        }

        if (foundCafe && foundCafe.ownerUid !== 'deleted') {
          setCafe(foundCafe);
          
          // Subscribe to dynamic menu items
          const qMenu = query(collection(db, 'cafes', foundCafe.id, 'menuItems'), where('available', '==', true));
          const unsubMenu = onSnapshot(qMenu, (menuSnap) => {
            const list = menuSnap.docs
              .map(d => ({ id: d.id, ...d.data() } as MenuItem))
              .filter(i => !i.deleted);
            setMenu(list);
            setLoading(false);
          }, (err) => {
            handleFirestoreError(err, OperationType.GET, `cafes/${foundCafe?.id}/menuItems`);
          });

          return () => unsubMenu();
        } else {
          setCafe(null);
          setLoading(false);
        }
      } catch (err) {
        console.error("Error checking cafe profile:", err);
        setLoading(false);
      }
    };

    loadCafe();
  }, [slugOrId]);

  // Subscribe to placed order modifications (Listen for live pickup notifications)
  useEffect(() => {
    if (!placedOrderId) return;
    
    const unsub = onSnapshot(doc(db, 'orders', placedOrderId), (docSnap) => {
      if (docSnap.exists()) {
        const orderData = { id: docSnap.id, ...docSnap.data() } as Order;
        setPlacedOrder(orderData);
        
        // Push-notifications or in-app toasts of status change
        if (placedOrder && placedOrder.status !== orderData.status) {
          notifyUserOfState(orderData.status, cafe?.name || 'Cafe');
        }
      }
    });

    return () => unsub();
  }, [placedOrderId, placedOrder, cafe]);

  const notifyUserOfState = (status: OrderStatus, cafeTitle: string) => {
    const notifyMap = {
      pending: "Order transmitted to kitchen! 🍳",
      preparing: "Kitchen is now preparing your fresh order! 👨‍🍳",
      almost_ready: "Your fresh brews are 5 minutes away! ⏳☕",
      ready: "🚨 READY FOR PICKUP! Visit the counter now! 🚨",
      completed: "Ticket closed. Enjoy your delicious food! ❤️",
      cancelled: "This order was cancelled by the shop team. Please enquire. ❌"
    };
    
    const msg = notifyMap[status];
    if (msg) {
      toast.success(msg, {
        description: `Alert from ${cafeTitle}`,
        duration: 8000,
      });

      // Play audio notification chime
      try {
        const audio = new Audio("https://assets.mixkit.co/active_storage/sfx/2869/2869-84.wav");
        audio.volume = 0.4;
        audio.play();
      } catch (e) {
        // Audio auto-play block bypass
      }
    }
  };

  if (loading) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center gap-4">
        <Loader2 className="w-10 h-10 animate-spin text-stone-500" />
        <p className="font-serif italic text-stone-500 text-sm">Brewing branded storefront...</p>
      </div>
    );
  }

  if (!cafe) {
    return (
      <div className="max-w-md mx-auto text-center py-20 px-4">
        <div className="w-16 h-16 bg-stone-100 rounded-3xl flex items-center justify-center mx-auto mb-6 text-stone-400 border border-stone-200">
          <Coffee size={32} />
        </div>
        <h3 className="text-2xl font-serif font-bold text-stone-900 mb-2">Cafe Profile Missing</h3>
        <p className="text-stone-500 text-sm mb-8 leading-relaxed">
          The requested white-label portal link does not exist or has been retired. Please confirm the custom URL again.
        </p>
        <button
          onClick={() => navigate('/')}
          className="w-full flex items-center justify-center gap-2 bg-stone-900 hover:bg-stone-800 text-white font-bold py-3.5 rounded-2xl text-xs uppercase tracking-wider transition-all"
        >
          <Compass size={16} />
          Return to Hub Portal
        </button>
      </div>
    );
  }

  // Get current accent color theme configuration
  const theme = COLOR_THEMES[cafe.accentColor as keyof typeof COLOR_THEMES] || COLOR_THEMES.stone;
  
  // Get active menu categories listed
  const activeCategories = ['All', ...new Set(menu.map(i => i.category))];
  const filteredMenu = selectedCategory === 'All' 
    ? menu 
    : menu.filter(i => i.category === selectedCategory);

  const handleAddToCart = (item: MenuItem) => {
    setCart(prev => {
      const existing = prev.find(i => i.id === item.id);
      if (existing) {
        return prev.map(i => i.id === item.id ? { ...i, quantity: i.quantity + 1 } : i);
      }
      return [...prev, { id: item.id, name: item.name, price: item.price, quantity: 1 }];
    });
    toast.success(`Added ${item.name} to checkout basket`);
  };

  const handleDecreaseCart = (itemId: string) => {
    setCart(prev => {
      const existing = prev.find(i => i.id === itemId);
      if (existing && existing.quantity > 1) {
        return prev.map(i => i.id === itemId ? { ...i, quantity: i.quantity - 1 } : i);
      }
      return prev.filter(i => i.id !== itemId);
    });
  };

  const cartTotal = cart.reduce((sum, i) => sum + (i.price * i.quantity), 0);

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    if (!customerName || !customerContact) {
      toast.error("Please supply your name and telephone/email contact for live pickup updates");
      return;
    }

    setSubmittingOrder(true);
    try {
      const currentLoggedInUser = auth.currentUser;
      const orderPayload = {
        cafeId: cafe.id,
        cafeName: cafe.name,
        customerName: customerName,
        customerContact: customerContact,
        customerUid: currentLoggedInUser ? currentLoggedInUser.uid : '__guest__' + Math.random().toString(36).slice(2, 9),
        items: cart,
        totalPrice: cartTotal,
        status: 'pending' as OrderStatus,
        estimatedReadyTime: cafe.prepTime || '10-15 mins',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };

      const docAdded = await addDoc(collection(db, 'orders'), orderPayload);
      setPlacedOrderId(docAdded.id);
      setPlacedOrder({ id: docAdded.id, ...orderPayload } as any);
      setCart([]);
      toast.success("Order dispatched to kitchen! Track live cabinet updates below.");
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'orders');
    } finally {
      setSubmittingOrder(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 pb-24">
      {/* Dynamic White Label Shop Banner */}
      <div className="relative rounded-[32px] overflow-hidden bg-stone-900 text-white p-6 sm:p-12 mb-8 shadow-xl">
        <div className="absolute inset-0 bg-cover bg-center brightness-[0.35]" style={{ backgroundImage: `url(${cafe.imageUrl || PRESET_IMAGES[0].url})` }} />
        
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-4">
            <span className={cn("inline-flex items-center gap-1 text-[10px] uppercase tracking-widest font-bold px-3 py-1.5 rounded-full backdrop-blur-md bg-white/10 border border-white/20")}>
              <Coffee size={12} />
              White-label Partner Storefront
            </span>
            <div className="flex items-center gap-4">
              {cafe.logo ? (
                <img src={cafe.logo} alt={cafe.name} className="w-16 h-16 rounded-2xl object-cover bg-white" referrerPolicy="no-referrer" />
              ) : (
                <div className={cn("w-16 h-16 rounded-2xl flex items-center justify-center font-bold text-3xl shrink-0 text-white", theme.bg)}>
                  {cafe.name.charAt(0)}
                </div>
              )}
              <div>
                <h1 className="text-3xl sm:text-4xl font-serif font-black tracking-tight">{cafe.name}</h1>
                <p className="text-stone-300 text-sm mt-1 max-w-xl">{cafe.description}</p>
              </div>
            </div>
            
            {/* Metadata Tags */}
            <div className="flex flex-wrap gap-4 pt-2 text-xs">
              {cafe.openingHours && (
                <div className="flex items-center gap-1.5 text-stone-200">
                  <Clock size={14} className="text-stone-400" />
                  <span>Hours: <strong>{cafe.openingHours}</strong></span>
                </div>
              )}
              {cafe.prepTime && (
                <div className="flex items-center gap-1.5 text-stone-200">
                  <Clock size={14} className="text-stone-400 animate-pulse" />
                  <span>Ready in: <strong>{cafe.prepTime}</strong></span>
                </div>
              )}
              {cafe.pickupLocation && (
                <div className="flex items-center gap-1.5 text-stone-200">
                  <MapPin size={14} className="text-stone-400 animate-bounce" />
                  <span>Pickup: <strong>{cafe.pickupLocation}</strong></span>
                </div>
              )}
            </div>
          </div>

          <div className="shrink-0 bg-white/15 backdrop-blur-md p-6 rounded-2xl border border-white/20 max-w-sm">
            <h3 className="font-bold text-xs uppercase tracking-wider text-stone-200 mb-1">Fulfillment Engine</h3>
            <p className="text-xs text-stone-300">
              Skip lines & order instantly. Your ticket transmits straight to the local stall kitchen with live progress updates.
            </p>
          </div>
        </div>
      </div>

      {placedOrder ? (
        /* live tracking card for checking pickup order status */
        <div className="max-w-2xl mx-auto bg-white border border-stone-100 rounded-[32px] shadow-lg p-8 text-center space-y-6">
          <div className="w-20 h-20 bg-green-50 rounded-[24px] flex items-center justify-center mx-auto text-green-600 border border-green-200 shadow-sm animate-pulse">
            <CheckCircle2 size={40} />
          </div>
          <div>
            <h2 className="text-2xl font-serif font-bold text-stone-900">Your Fresh Order is Active!</h2>
            <p className="text-stone-500 text-xs mt-1">Order Ticket Reference ID <code className="bg-stone-50 p-1 rounded font-bold text-stone-800">#{placedOrder.id.slice(-6).toUpperCase()}</code></p>
          </div>

          {/* Current progress timeline */}
          <div className="py-4 px-6 bg-stone-50 rounded-2xl flex items-center justify-between gap-4">
            <div className="text-left">
              <span className="text-[10px] font-bold text-stone-400 uppercase tracking-widest block">Cabinet Status</span>
              <span className={cn(
                "font-bold text-sm uppercase px-2 py-0.5 rounded-md inline-block mt-1",
                placedOrder.status === 'pending' && "bg-amber-100 text-amber-700",
                placedOrder.status === 'preparing' && "bg-blue-105 text-blue-700",
                placedOrder.status === 'almost_ready' && "bg-indigo-100 text-indigo-700",
                placedOrder.status === 'ready' && "bg-green-100 text-green-700 animate-bounce",
                placedOrder.status === 'completed' && "bg-stone-100 text-stone-500"
              )}>
                {placedOrder.status.replace('_', ' ')}
              </span>
            </div>
            
            <div className="text-right">
              <span className="text-[10px] font-bold text-stone-400 uppercase tracking-widest block">Est. Ready Time</span>
              <span className="text-sm font-semibold text-stone-800 block mt-1">{placedOrder.estimatedReadyTime || '10-15 mins'}</span>
            </div>
          </div>

          {/* Customer instructions box */}
          <div className="space-y-4 text-left p-6 border border-stone-100 rounded-2xl bg-stone-50/50">
            <h4 className="text-xs font-bold uppercase tracking-wider text-stone-400">Store Cabinet Pickup Details</h4>
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-stone-400 block">Stall Location</span>
                <span className="font-semibold text-stone-800">{cafe.pickupLocation || 'Main Counter'}</span>
              </div>
              <div>
                <span className="text-stone-400 block">Payment Mode</span>
                <span className="font-semibold text-stone-800">{cafe.paymentSettings || 'Pay on Pickup'}</span>
              </div>
            </div>
          </div>

          <div className="pt-2">
            <button 
              onClick={() => {
                setPlacedOrderId(null);
                setPlacedOrder(null);
              }}
              className={cn("w-full py-3.5 rounded-2xl text-xs font-bold uppercase tracking-wider text-white transition-all hover:opacity-90", theme.bg)}
            >
              Order Something Else
            </button>
          </div>
        </div>
      ) : (
        /* Front Shop grid of categories & menu */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            {/* Category Filter Pills */}
            <div className="flex gap-2 pb-2 overflow-x-auto no-scrollbar scroll-smooth">
              {activeCategories.map(cat => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={cn(
                    "px-4 py-2 rounded-2xl text-xs font-bold tracking-wide shrink-0 transition-all border outline-none cursor-pointer",
                    selectedCategory === cat 
                      ? `${theme.bg} text-white border-transparent shadow` 
                      : "bg-white text-stone-500 hover:text-stone-800 border-stone-101 hover:border-stone-200"
                  )}
                >
                  {cat}
                </button>
              ))}
            </div>

            {filteredMenu.length === 0 ? (
              <div className="bg-white rounded-3xl p-16 text-center border border-stone-100 shadow-sm">
                <Coffee size={40} className="mx-auto text-stone-300 mb-2" />
                <p className="text-stone-400 font-medium">This cafe's menu is currently being crafted.</p>
                <p className="text-stone-400 text-xs mt-1">Please explore soon or enquire with the operator.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {filteredMenu.map(item => (
                  <motion.div
                    key={item.id}
                    whileHover={{ y: -2 }}
                    className="bg-white rounded-2xl p-4 border border-stone-100 shadow-xs flex justify-between gap-4 hover:shadow-md transition-all"
                  >
                    <div className="flex-1 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-stone-900 text-sm">{item.name}</span>
                          <span className={cn("text-[9px] uppercase tracking-tighter font-black px-1.5 py-0.5 rounded", theme.bg + "/10", theme.text)}>
                            {item.category}
                          </span>
                        </div>
                        <p className="text-stone-400 text-xs mt-1 line-clamp-2 leading-relaxed">
                          {item.description || 'No direct ingredients detailed.'}
                        </p>
                      </div>
                      
                      <div className="flex items-center justify-between pt-3">
                        <span className="font-extrabold text-stone-905 text-sm">${item.price.toFixed(2)}</span>
                        <button
                          onClick={() => handleAddToCart(item)}
                          className={cn("p-1.5 rounded-xl text-white hover:opacity-90 transition-opacity cursor-pointer", theme.bg)}
                          title="Add to checkout"
                        >
                          <Plus size={16} />
                        </button>
                      </div>
                    </div>

                    {item.imageUrl && (
                      <div className="w-20 h-20 sm:w-24 sm:h-24 bg-stone-50 rounded-xl overflow-hidden shrink-0">
                        <img src={item.imageUrl} alt={item.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                      </div>
                    )}
                  </motion.div>
                ))}
              </div>
            )}
          </div>

          {/* Checkout checkout sidebar pane */}
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-[32px] border border-stone-100 shadow-md">
              <div className="flex items-center justify-between mb-6 pb-2 border-b border-stone-50">
                <div className="flex items-center gap-2">
                  <ShoppingCart className={theme.text} size={18} />
                  <h3 className="font-serif font-black text-stone-900 text-base">Your Basket</h3>
                </div>
                <span className="bg-stone-100 px-2 py-0.5 rounded-full text-[10px] font-bold text-stone-500 font-mono">
                  {cart.reduce((sum, i) => sum + i.quantity, 0)} items
                </span>
              </div>

              {cart.length === 0 ? (
                <div className="py-12 text-center text-stone-400">
                  <ShoppingCart size={32} className="mx-auto mb-2 text-stone-200" />
                  <p className="text-xs font-semibold text-stone-300">Checkout basket is empty.</p>
                  <p className="text-[10px] text-stone-400 mt-1">Select items on the menu to start checkout.</p>
                </div>
              ) : (
                <form onSubmit={handleSubmitOrder} className="space-y-6">
                  {/* Cart Items list */}
                  <div className="space-y-3 max-h-56 overflow-y-auto pr-2 no-scrollbar">
                    {cart.map(item => (
                      <div key={item.id} className="flex items-center justify-between text-xs py-2 border-b border-stone-50">
                        <div className="flex-1 pr-2">
                          <span className="font-bold text-stone-900 block">{item.name}</span>
                          <span className="text-stone-400">${item.price.toFixed(2)} each</span>
                        </div>
                        <div className="flex items-center gap-3 bg-stone-50 p-1.5 rounded-xl">
                          <button
                            type="button"
                            onClick={() => handleDecreaseCart(item.id)}
                            className="bg-white shadow-sm p-1 rounded hover:bg-stone-100 transition-colors cursor-pointer"
                          >
                            <Minus size={10} />
                          </button>
                          <span className="font-mono font-black text-stone-800 text-xs">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => {
                              const matchObj = menu.find(m => m.id === item.id);
                              if (matchObj) handleAddToCart(matchObj);
                            }}
                            className="bg-white shadow-sm p-1 rounded hover:bg-stone-100 transition-colors cursor-pointer"
                          >
                            <Plus size={10} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Calculations breakdown */}
                  <div className="space-y-1.5 text-xs border-t border-stone-50 pt-4">
                    <div className="flex justify-between text-stone-400">
                      <span>Subtotal</span>
                      <span>${cartTotal.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between font-bold text-stone-900 text-sm pt-1">
                      <span>Total Invoice</span>
                      <span>${cartTotal.toFixed(2)}</span>
                    </div>
                  </div>

                  {/* Customer Information gathering */}
                  <div className="space-y-3 pt-4 border-t border-stone-50">
                    <h4 className="text-[10px] font-bold uppercase tracking-wider text-stone-400">Customer Pickup Information</h4>
                    
                    <div className="space-y-2">
                      <input
                        type="text"
                        placeholder="Your full name"
                        required
                        className="w-full text-xs p-3 rounded-xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-950 font-medium text-stone-700"
                        value={customerName}
                        onChange={e => setCustomerName(e.target.value)}
                      />
                      <input
                        type="text"
                        placeholder="Phone number / Email address"
                        required
                        className="w-full text-xs p-3 rounded-xl bg-stone-50 border-none focus:ring-2 focus:ring-stone-950 font-medium text-stone-700"
                        value={customerContact}
                        onChange={e => setCustomerContact(e.target.value)}
                      />
                    </div>
                  </div>

                  {/* Payment Mode note */}
                  <div className="p-3 bg-stone-50/70 border border-stone-100 rounded-xl text-[10px] text-stone-500 leading-normal">
                    <span className="font-extrabold text-stone-900 block mb-0.5">💳 Store Billing Policy</span>
                    {cafe.paymentSettings || 'Checkout represents physical pay-on-pickup billing instructions at the counter.'}
                  </div>

                  {/* Submit Order Action Button */}
                  <button
                    type="submit"
                    disabled={submittingOrder}
                    className={cn(
                      "w-full text-white font-bold py-3.5 rounded-2xl text-xs uppercase tracking-wider shadow-md flex items-center justify-center gap-1.5 transition-all cursor-pointer",
                      theme.bg
                    )}
                  >
                    {submittingOrder ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Transmitting Ticket...
                      </>
                    ) : (
                      <>
                        <CreditCard size={15} />
                        Disparch Pickup Order
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
            
            {/* Quick home navigation button */}
            <button
              onClick={() => navigate('/')}
              className="w-full border border-stone-200 hover:bg-stone-50 p-3 rounded-2xl text-stone-500 text-xs uppercase tracking-wider font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft size={14} />
              Return to Hub Switcher
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
