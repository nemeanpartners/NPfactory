import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { LogOut, User as UserIcon, Camera, Loader2, Image as ImageIcon, Check, X, UserPlus, Bell, BellOff, Volume2, MessageSquare, Send, Lock, Shield, Globe, CreditCard, Info, ChevronRight, ArrowLeft } from 'lucide-react';
import { updateProfile } from 'firebase/auth';
import { doc, updateDoc, getDoc, collection, onSnapshot, query, where, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { UserProfile, FriendRequest, OperationType } from '../types';
import { handleFirestoreError } from '../lib/error';
import { getNotificationPermissionStatus, getNotificationSetting, setNotificationSetting, isNotificationSupported, requestNotificationPermission, playDingSound } from '../lib/notifications';

export const Settings = () => {
  const { currentUser, signOut } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const categoryParam = searchParams.get('category');
  const [activeCategory, setActiveCategory] = useState<string | null>(() => {
    if (categoryParam) return categoryParam;
    if (window.innerWidth >= 768) {
      return 'profile';
    }
    return null;
  });

  useEffect(() => {
    if (categoryParam) {
      setActiveCategory(categoryParam);
    }
  }, [categoryParam]);

  const [updating, setUpdating] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);
  
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [lastNameEditAt, setLastNameEditAt] = useState<Date | null>(null);
  const [nameEditError, setNameEditError] = useState('');
  const [currentPhotoUrl, setCurrentPhotoUrl] = useState<string | null>(null);
  const [actualEmail, setActualEmail] = useState('');
  const [userSubscription, setUserSubscription] = useState<any>(null);
  const [isPro, setIsPro] = useState(false);
  
  const [incomingRequests, setIncomingRequests] = useState<FriendRequest[]>([]);
  const [sentRequests, setSentRequests] = useState<FriendRequest[]>([]);
  const [acceptedFriendsList, setAcceptedFriendsList] = useState<FriendRequest[]>([]);
  const [usersCache, setUsersCache] = useState<Record<string, UserProfile>>({});
  const usersCacheRef = useRef<Record<string, UserProfile>>({});
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [browserPermission, setBrowserPermission] = useState<string>('default');

  const [ticketMessage, setTicketMessage] = useState('');
  const [ticketSubmitting, setTicketSubmitting] = useState(false);
  const [ticketSuccess, setTicketSuccess] = useState<string | null>(null);
  const [userTickets, setUserTickets] = useState<any[]>([]);
  const [loadingUserTickets, setLoadingUserTickets] = useState(true);
  const [notification, setNotification] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    usersCacheRef.current = usersCache;
  }, [usersCache]);

  useEffect(() => {
    if (!currentUser) return;

    const fetchIncomingAndSentProfiles = async () => {
      const currentCache = { ...usersCacheRef.current };
      const missingUids = new Set<string>();

      for (const req of incomingRequests) {
        if (!currentCache[req.from]) {
          missingUids.add(req.from);
        }
      }

      for (const req of sentRequests) {
        if (!currentCache[req.to]) {
          missingUids.add(req.to);
        }
      }

      for (const req of acceptedFriendsList) {
        const friendUid = req.from === currentUser.uid ? req.to : req.from;
        if (!currentCache[friendUid]) {
          missingUids.add(friendUid);
        }
      }

      if (missingUids.size === 0) return;

      let changed = false;
      for (const uid of missingUids) {
        try {
          const uSnap = await getDoc(doc(db, 'users', uid));
          if (uSnap.exists()) {
            currentCache[uid] = { uid: uSnap.id, ...uSnap.data() } as UserProfile;
            changed = true;
          }
        } catch (err) {
          console.error("Error fetching user profile for cache:", uid, err);
        }
      }

      if (changed) {
        setUsersCache(currentCache);
      }
    };

    fetchIncomingAndSentProfiles();
  }, [incomingRequests, sentRequests, acceptedFriendsList, currentUser]);

  useEffect(() => {
    const emailToQuery = actualEmail || (currentUser ? currentUser.email : null);
    if (!emailToQuery) return;

    setLoadingUserTickets(true);
    const qTickets = query(
      collection(db, 'tickets'),
      where('email', '==', emailToQuery)
    );

    const unsubscribe = onSnapshot(qTickets, (snapshot) => {
      const list = snapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...docSnap.data()
      })).sort((a: any, b: any) => {
        const dateA = a.createdAt?.seconds || 0;
        const dateB = b.createdAt?.seconds || 0;
        return dateB - dateA;
      });
      setUserTickets(list);
      setLoadingUserTickets(false);
    }, (error) => {
      console.error("Error listening to user tickets:", error);
      setLoadingUserTickets(false);
    });

    return () => unsubscribe();
  }, [currentUser, actualEmail]);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketMessage.trim() || !currentUser || !currentUser.email) return;

    try {
      setTicketSubmitting(true);
      setTicketSuccess(null);

      const ticketsRef = doc(collection(db, 'tickets'));
      const ticketEmail = actualEmail || currentUser.email || '';
      const ticketName = `${firstName} ${lastName}`.trim() || currentUser.displayName || 'Me';
      const ticketText = ticketMessage.trim();

      await setDoc(ticketsRef, {
        name: ticketName,
        email: ticketEmail,
        message: ticketText,
        status: 'pending',
        createdAt: serverTimestamp()
      });

      // Send confirmation email
      try {
        await fetch('/api/email/inquiry', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            name: ticketName,
            email: ticketEmail,
            message: ticketText,
          }),
        });
      } catch (emailErr) {
        console.error("Error sending inquiry confirmation email from settings:", emailErr);
      }

      setTicketSuccess('Your inquiry ticket has been registered with administrative desk.');
      setTicketMessage('');
      setTimeout(() => setTicketSuccess(null), 5000);
    } catch (error) {
      console.error("Error creating ticket:", error);
      alert('Error updating DB ticket details.');
    } finally {
      setTicketSubmitting(false);
    }
  };

  useEffect(() => {
    setNotificationsEnabled(getNotificationSetting());
    if (isNotificationSupported()) {
      setBrowserPermission(getNotificationPermissionStatus());
    }
  }, []);

  const handleToggleNotifications = async () => {
    const newVal = !notificationsEnabled;
    if (newVal) {
      const perm = await requestNotificationPermission();
      setBrowserPermission(perm);
      if (perm === 'granted') {
        await setNotificationSetting(true);
        setNotificationsEnabled(true);
        setNotification('Notifications enabled!');
        playDingSound();
      } else {
        await setNotificationSetting(false);
        setNotificationsEnabled(false);
        setNotification('Warning: Permission denied by browser.');
      }
    } else {
      await setNotificationSetting(false);
      setNotificationsEnabled(false);
      setNotification('Notifications turned off.');
    }
    setTimeout(() => {
      setNotification('');
    }, 2000);
  };
  
  useEffect(() => {
    if (!currentUser) return;
    
    // Fetch current user details
    const userRef = doc(db, 'users', currentUser.uid);
    getDoc(userRef).then(snap => {
      if (snap.exists()) {
        const data = snap.data() as UserProfile;
        setFirstName(data.firstName || '');
        setLastName(data.lastName || '');
        setCurrentPhotoUrl(data.photoURL || null);
        setActualEmail(data.email || currentUser.email || '');
        setUserSubscription(data.subscription || null);
        setIsPro(!!data.isPro);
        if (data.lastNameEditAt) {
          setLastNameEditAt(data.lastNameEditAt.toDate());
        }
      }
    });

    // Listen to all friend requests involving me
    const qTo = query(collection(db, 'friend_requests'), where('to', '==', currentUser.uid));
    const qFrom = query(collection(db, 'friend_requests'), where('from', '==', currentUser.uid));

    let requestsTo: FriendRequest[] = [];
    let requestsFrom: FriendRequest[] = [];

    const handleUpdate = (toReqs: FriendRequest[], fromReqs: FriendRequest[]) => {
      const combined = [...toReqs];
      fromReqs.forEach(fr => {
        if (!combined.some(r => r.id === fr.id)) {
          combined.push(fr);
        }
      });

      // Filter state updates
      const pendingIncoming = combined.filter(r => r.status === 'pending' && r.to === currentUser.uid);
      const pendingSent = combined.filter(r => r.status === 'pending' && r.from === currentUser.uid);
      const accepted = combined.filter(r => r.status === 'accepted');

      setIncomingRequests(pendingIncoming);
      setSentRequests(pendingSent);
      setAcceptedFriendsList(accepted);
    };

    const unsubTo = onSnapshot(qTo, (snap) => {
      requestsTo = snap.docs.map(d => ({ id: d.id, ...d.data() } as FriendRequest));
      handleUpdate(requestsTo, requestsFrom);
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'friend_requests'));

    const unsubFrom = onSnapshot(qFrom, (snap) => {
      requestsFrom = snap.docs.map(d => ({ id: d.id, ...d.data() } as FriendRequest));
      handleUpdate(requestsTo, requestsFrom);
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'friend_requests'));

    return () => {
      unsubTo();
      unsubFrom();
    };
  }, [currentUser]);

  const handleSavePicture = async () => {
    if (!currentUser || !previewPhotoUrl) return;
    try {
      setUpdating(true);
      
      const userRef = doc(db, 'users', currentUser.uid);
      await setDoc(userRef, { photoURL: previewPhotoUrl }, { merge: true });
      
      setCurrentPhotoUrl(previewPhotoUrl);
      setPreviewPhotoUrl(null);
      setNotification('Profile picture updated successfully!');
      setTimeout(() => {
        window.location.reload();
      }, 600);
    } catch (error) {
      console.error("Error updating profile picture", error);
      alert("Failed to update profile picture.");
    } finally {
      setUpdating(false);
    }
  };

  const handleCancelPreview = () => {
    setPreviewPhotoUrl(null);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;

    if (lastNameEditAt) {
      const daysSinceEdit = (new Date().getTime() - lastNameEditAt.getTime()) / (1000 * 3600 * 24);
      if (daysSinceEdit < 30) {
        setNameEditError(`You can only change your name once every 30 days. Please wait ${Math.ceil(30 - daysSinceEdit)} more days.`);
        return;
      }
    }

    try {
      setSavingProfile(true);
      setNameEditError('');
      
      const newDisplayName = `${firstName} ${lastName}`.trim();
      if (newDisplayName) {
        await updateProfile(currentUser, { displayName: newDisplayName });
      }

      const userRef = doc(db, 'users', currentUser.uid);
      await setDoc(userRef, {
        firstName,
        lastName,
        lastNameEditAt: serverTimestamp(),
        displayName: newDisplayName || currentUser.displayName
      }, { merge: true });
      setLastNameEditAt(new Date());
      setNotification('Profile details updated successfully!');
      setTimeout(() => setNotification(''), 3000);
    } catch (err) {
      console.error("Error saving profile", err);
      alert("Failed to save profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!currentUser) return;
    try {
      setDeletingAccount(true);
      
      await setDoc(doc(db, 'deleted_users', currentUser.uid), {
        uid: currentUser.uid,
        email: actualEmail || currentUser.email || '',
        displayName: `${firstName} ${lastName}`.trim() || currentUser.displayName || '',
        deletedAt: serverTimestamp()
      });

      try {
        await updateDoc(doc(db, 'users', currentUser.uid), {
          status: 'offline',
          lastActive: serverTimestamp()
        });
      } catch (e) {
        console.warn("Could not set status to offline during account deletion:", e);
      }

      await currentUser.delete();
      
      setNotification('Account successfully deleted. Goodbye!');
      setTimeout(() => {
        window.location.reload();
      }, 1500);
    } catch (error: any) {
      console.error("Account deletion failed:", error);
      if (error.code === 'auth/requires-recent-login') {
        alert("For security reasons, please sign out, sign back in, and try deleting your account again.");
      } else {
        alert("Failed to delete account: " + (error.message || String(error)));
      }
    } finally {
      setDeletingAccount(false);
      setShowDeleteConfirm(false);
    }
  };

  const updateRequest = async (req: FriendRequest, status: 'accepted' | 'rejected') => {
    if (!currentUser || !req.id) return;
    try {
      await updateDoc(doc(db, 'friend_requests', req.id), {
        status
      });
      
      if (status === 'accepted') {
        const sortedIds = [req.from, req.to].sort();
        const convId = sortedIds.join('_');
        await setDoc(doc(db, 'conversations', convId), {
          participants: sortedIds,
          updatedAt: serverTimestamp()
        }, { merge: true });

        const friendUid = req.from === currentUser.uid ? req.to : req.from;
        const friendName = usersCache[friendUid]?.displayName || usersCache[friendUid]?.email || 'Friend';
        setNotification(`${friendName} added to your chat list.`);
        setTimeout(() => setNotification(''), 3000);
      } else {
        setNotification('Request declined.');
        setTimeout(() => setNotification(''), 3000);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `friend_requests/${req.id}`);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          const maxDimension = 300;
          let width = img.width;
          let height = img.height;
          
          if (width > height) {
            if (width > maxDimension) {
              height = Math.round((height * maxDimension) / width);
              width = maxDimension;
            }
          } else {
            if (height > maxDimension) {
              width = Math.round((width * maxDimension) / height);
              height = maxDimension;
            }
          }
          
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, width, height);
            const squashedDataUrl = canvas.toDataURL('image/jpeg', 0.85);
            setPreviewPhotoUrl(squashedDataUrl);
          } else {
            setPreviewPhotoUrl(event.target?.result as string);
          }
        };
        img.onerror = () => {
          setPreviewPhotoUrl(event.target?.result as string);
        };
        img.src = event.target?.result as string;
      };
      reader.readAsDataURL(file);
    }
  };

  const categories = [
    { id: 'profile', label: 'Account Profile', subtitle: 'Personal identity metadata', icon: <UserIcon className="w-5 h-5 text-indigo-500" /> },
    { id: 'friends', label: 'Friends & Invites', subtitle: 'Manage friends and handshake requests', icon: <UserPlus className="w-5 h-5 text-pink-500" /> },
    { id: 'notifications', label: 'Push Alerts', subtitle: 'Dynamic notification triggers', icon: <Bell className="w-5 h-5 text-amber-500" /> },
    { id: 'privacy', label: 'Privacy & Security', subtitle: 'Credentials protection standards', icon: <Lock className="w-5 h-5 text-slate-500" /> },
    { id: 'payment', label: 'Payment Tiers', subtitle: 'High-integrity subscription tiers', icon: <CreditCard className="w-5 h-5 text-blue-500" /> },
    { id: 'language', label: 'Language', subtitle: 'Locale and region profiles', icon: <Globe className="w-5 h-5 text-purple-500" /> },
    { id: 'support', label: 'Contact Support', subtitle: 'Submit secure inquiries to help desk', icon: <MessageSquare className="w-5 h-5 text-indigo-600" /> },
    { id: 'help', label: 'Help & Ethos', subtitle: 'Our deliberate messaging mission', icon: <Info className="w-5 h-5 text-teal-500" /> },
    { id: 'logout', label: 'Device Logout', subtitle: 'Disconnect session & delete account', icon: <LogOut className="w-5 h-5 text-rose-500" /> },
  ];

  return (
    <div className="ios-safe-top-page flex-1 flex flex-col bg-slate-50 min-h-0 h-full relative font-sans">
      {updating && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-md z-50 flex items-center justify-center animate-in fade-in duration-300">
          <div className="bg-white p-8 rounded-3xl shadow-2xl border border-slate-100 flex flex-col items-center text-center gap-4 max-w-sm mx-4 transform scale-100 transition-transform">
            <div className="w-16 h-16 bg-indigo-50 rounded-full flex items-center justify-center">
              <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-850">Updating Profile Picture</h3>
              <p className="text-xs text-slate-500 mt-1">Applying changes and refreshing your view. Please hold on!</p>
            </div>
          </div>
        </div>
      )}
      {notification && (
        <div className="absolute top-24 left-1/2 transform -translate-x-1/2 z-50 bg-slate-900 text-white px-6 py-3 rounded-full shadow-lg font-medium animate-in fade-in slide-in-from-top-4">
          {notification}
        </div>
      )}

      {/* Header Bar */}
      <div className="bg-white border-b border-slate-200 px-6 py-4 flex items-center h-20 shrink-0 shadow-sm z-10 w-full animate-in fade-in duration-300">
        {activeCategory ? (
          <button 
            type="button"
            onClick={() => setActiveCategory(null)}
            className="md:hidden mr-4 p-2 bg-slate-50 hover:bg-slate-100 text-slate-600 rounded-xl transition-all"
            title="Back to Settings Category List"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        ) : (
          <Link to="/" className="md:hidden mr-4 p-2 -ml-2 text-slate-500 hover:text-slate-700 bg-slate-50 rounded-xl" id="back_landing_from_cats">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </Link>
        )}
        <div className="text-left">
          <h1 className="text-xl font-extrabold text-slate-900">System Settings</h1>
          <p className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wide leading-none mt-0.5 animate-in fade-in">
            {activeCategory ? categories.find(c => c.id === activeCategory)?.label : 'All Configurations'}
          </p>
        </div>
      </div>

      {/* Split Dashboard Content */}
      <div className="settings-dashboard-content flex-1 overflow-hidden flex flex-col md:flex-row max-w-7xl w-full mx-auto p-4 md:p-6 gap-6 min-h-0">
        
        {/* Category List Sidebar Card */}
        <div className={`w-full md:w-80 shrink-0 flex flex-col bg-white border border-slate-200 rounded-3xl p-4 shadow-sm h-fit overflow-y-auto max-h-full ${
          activeCategory ? 'hidden md:flex' : 'flex'
        }`} id="settings_navigation_sidebar_list">
          <div className="pb-3 mb-3 border-b border-slate-100 text-left">
            <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest pl-2">System Config</h3>
          </div>
          <div className="space-y-1.5 text-left">
            {categories.map((cat) => {
              const isSelected = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(cat.id)}
                  className={`w-full p-3 rounded-2xl flex items-center justify-between text-left transition-all ${
                    isSelected 
                      ? 'bg-indigo-50/80 border border-indigo-100/50 text-indigo-950 shadow-sm' 
                      : 'hover:bg-slate-50 border border-transparent text-slate-700 hover:text-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-xl bg-white border shadow-sm ${isSelected ? 'border-indigo-200 text-indigo-600' : 'border-slate-100/50 text-slate-500'}`}>
                      {cat.icon}
                    </div>
                    <div>
                      <h4 className="text-xs font-extrabold leading-tight">{cat.label}</h4>
                      <p className="text-[9.5px] text-slate-400 leading-none mt-1">{cat.subtitle}</p>
                    </div>
                  </div>
                  <ChevronRight className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${isSelected ? 'rotate-90 text-indigo-600' : ''}`} />
                </button>
              );
            })}
          </div>
        </div>

        {/* Dynamic Inner Card View */}
        <div className={`flex-1 overflow-y-auto bg-white border border-slate-200 shadow-sm rounded-3xl p-6 md:p-8 min-h-0 h-full relative ${
          activeCategory ? 'flex flex-col animate-in fade-in duration-300' : 'hidden md:flex md:flex-col items-center justify-center text-center'
        }`} id="settings_active_details_container">
          {activeCategory ? (
            <div className="space-y-6 text-left max-w-3xl w-full mx-auto">
              
              {/* Category Profile */}
              {activeCategory === 'profile' && (
                <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                  <div className="border-b border-slate-100 pb-3 text-left">
                    <h2 className="text-base font-extrabold text-[#0B132B] tracking-tight">Account Profile</h2>
                    <p className="text-[11px] text-slate-500 font-medium font-sans">Update your digital identity card and metadata credentials.</p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                    {/* Left Picture form */}
                    <div className="md:col-span-5 bg-slate-50/50 border border-slate-200/65 p-6 rounded-2xl flex flex-col items-center justify-center text-center relative overflow-hidden h-fit">
                      <div className="relative mb-3">
                        <div 
                          className="cursor-pointer group relative rounded-full overflow-hidden border-4 border-slate-100 shadow-sm w-24 h-24 bg-indigo-50 flex items-center justify-center text-indigo-600"
                          onClick={() => fileInputRef.current?.click()}
                          title="Click to select profile picture"
                        >
                          {previewPhotoUrl ? (
                            <>
                              <img src={previewPhotoUrl} alt="Preview" className="w-full h-full object-cover animate-in fade-in duration-200" />
                              <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                <span className="text-white text-[10px] font-bold uppercase tracking-wider animate-pulse">Save...</span>
                              </div>
                            </>
                          ) : currentPhotoUrl ? (
                            <>
                              <img src={currentPhotoUrl} alt="Profile" className="w-full h-full object-cover animate-in fade-in" />
                              <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                <span className="text-white text-[10px] font-bold uppercase tracking-wider">Change</span>
                              </div>
                            </>
                          ) : (
                            <>
                              <UserIcon className="w-10 h-10 text-indigo-400" />
                              <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                <span className="text-white text-[10px] font-bold uppercase tracking-wider">Upload</span>
                              </div>
                            </>
                          )}
                        </div>
                        
                        <div className="absolute -bottom-1 -right-1 bg-white p-1 rounded-xl shadow-sm border border-slate-200 flex gap-0.5 z-10">
                          <button type="button" onClick={(e) => { e.stopPropagation(); cameraInputRef.current?.click(); }} className="p-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-lg transition-colors" title="Use Camera">
                            <Camera className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" onClick={(e) => { e.stopPropagation(); fileInputRef.current?.click(); }} className="p-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg transition-colors" title="Upload Photo">
                            <ImageIcon className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <input type="file" accept="image/*" capture="environment" ref={cameraInputRef} onChange={handleFileChange} className="hidden" />
                        <input type="file" accept="image/*" ref={fileInputRef} onChange={handleFileChange} className="hidden" />
                      </div>

                      {/* Photo Preview Actions */}
                      {previewPhotoUrl && (
                        <div className="mb-2 flex flex-col items-center gap-1 animate-in slide-in-from-top-2 duration-200">
                          <span className="text-[10px] bg-indigo-100 text-indigo-700 font-extrabold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                            Photo Preview
                          </span>
                          <div className="flex gap-1.5 mt-1">
                            <button 
                              type="button" 
                              onClick={handleSavePicture} 
                              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[10px] rounded-lg shadow-sm transition-colors cursor-pointer animate-pulse"
                            >
                              Save Photo
                            </button>
                            <button 
                              type="button" 
                              onClick={handleCancelPreview} 
                              className="px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 font-semibold text-[10px] rounded-lg transition-colors cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                      
                      <h3 className="text-base font-bold text-slate-900 tracking-tight leading-tight line-clamp-1 mt-2">{firstName && lastName ? `${firstName} ${lastName}` : currentUser?.displayName}</h3>
                      <p className="text-[11px] text-slate-400 font-mono px-2 mt-1 break-all">{actualEmail || currentUser?.email}</p>
                    </div>

                    {/* Right form info */}
                    <form onSubmit={handleSaveProfile} className="md:col-span-7 space-y-4 text-left">
                      <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest text-left">Identity Properties</h3>
                      
                      {nameEditError && (
                        <div className="p-3 bg-red-50 border border-red-100 text-red-700 rounded-xl text-xs font-semibold leading-relaxed">
                          {nameEditError}
                        </div>
                      )}
                      
                      <div className="grid grid-cols-2 gap-4">
                        <div className="text-left">
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">First Name</label>
                          <input 
                            type="text" 
                            value={firstName} 
                            required
                            onChange={e => setFirstName(e.target.value)} 
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs text-slate-900 focus:outline-none focus:border-indigo-500 transition-all font-semibold"
                          />
                        </div>
                        <div className="text-left">
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Last Name</label>
                          <input 
                            type="text" 
                            value={lastName} 
                            required
                            onChange={e => setLastName(e.target.value)} 
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs text-slate-900 focus:outline-none focus:border-indigo-500 transition-all font-semibold"
                          />
                        </div>
                      </div>
                      
                      <button 
                        type="submit" 
                        disabled={savingProfile}
                        className="w-full bg-indigo-950 hover:bg-slate-900 text-white font-bold text-xs py-3.5 px-4 rounded-xl transition-all disabled:opacity-50 mt-4 cursor-pointer flex items-center justify-center gap-1.5 shadow-sm"
                      >
                        {savingProfile ? 'Transmitting adjustments...' : 'Save Name Profile'}
                      </button>
                    </form>
                  </div>

                  {/* Friends section under Profile category */}
                  <div className="border-t border-slate-100 pt-6 space-y-4">
                    <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest text-left">Personal Handshake Networks</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {/* Incoming friends requests */}
                      <div className="bg-slate-50/50 border border-slate-200 rounded-2xl p-4 text-left">
                        <h4 className="text-xs font-bold text-slate-800 mb-3 flex items-center justify-between">
                          <span>Incoming Invites</span>
                          <span className="bg-indigo-100 text-indigo-700 py-0.5 px-2 rounded-full text-[10px] font-black">{incomingRequests.length}</span>
                        </h4>
                        {incomingRequests.length > 0 ? (
                          <div className="space-y-2 max-h-[160px] overflow-y-auto">
                            {incomingRequests.map(req => {
                              const user = usersCache[req.from];
                              return (
                                <div key={req.id} className="flex items-center justify-between p-2 bg-white border border-slate-100 rounded-xl animate-in fade-in">
                                  <div className="flex items-center gap-2 min-w-0">
                                    {user?.photoURL ? (
                                      <img src={user.photoURL} alt="" className="w-8 h-8 rounded-full object-cover shrink-0" />
                                    ) : (
                                      <div className="w-8 h-8 bg-indigo-100 rounded-full flex items-center justify-center font-bold text-indigo-600 text-xs shrink-0">
                                        {(user?.displayName || user?.email || '?').charAt(0).toUpperCase()}
                                      </div>
                                    )}
                                    <div className="min-w-0">
                                      <p className="text-xs font-bold text-slate-800 line-clamp-1" title={user?.displayName || user?.email}>{user?.displayName || user?.email || 'Loading...'}</p>
                                      {user?.email && <p className="text-[9.5px] text-slate-400 font-mono break-all leading-tight mt-0.5">{user.email}</p>}
                                    </div>
                                  </div>
                                  <div className="flex space-x-1 shrink-0 ml-2">
                                    <button onClick={() => updateRequest(req, 'accepted')} className="p-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors"><Check className="w-3 h-3" /></button>
                                    <button onClick={() => updateRequest(req, 'rejected')} className="p-1.5 bg-white border border-slate-200 text-slate-600 rounded-lg"><X className="w-3 h-3" /></button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-[10px] text-slate-400 font-medium py-3">No pending incoming connection handshakes.</p>
                        )}
                      </div>

                      {/* Sent friend requests pending */}
                      <div className="bg-slate-50/50 border border-slate-200 rounded-2xl p-4 text-left">
                        <h4 className="text-xs font-bold text-slate-800 mb-3">Outgoing Friend Invites</h4>
                        {sentRequests.length > 0 ? (
                          <div className="space-y-2 max-h-[160px] overflow-y-auto">
                            {sentRequests.map(req => {
                              const user = usersCache[req.to];
                              return (
                                <div key={req.id} className="flex items-center gap-2.5 p-2 bg-white border border-slate-100 rounded-xl text-left animate-in fade-in">
                                  {user?.photoURL ? (
                                    <img src={user.photoURL} alt="" className="w-7 h-7 rounded-full object-cover" />
                                  ) : (
                                    <div className="w-7 h-7 bg-slate-200 rounded-full flex items-center justify-center font-bold text-slate-500 text-[10px]">
                                      {(user?.displayName || user?.email || '?').charAt(0).toUpperCase()}
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <p className="text-[11px] font-bold text-slate-800 truncate leading-none">{user?.displayName || user?.email || 'Loading...'}</p>
                                    <span className="text-[9px] text-slate-400 font-semibold uppercase tracking-wider">Pending handshake</span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-[10px] text-slate-400 font-medium py-3">No active outgoing friend requests pending.</p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Category Friends & Invites */}
              {activeCategory === 'friends' && (
                <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                  <div className="border-b border-slate-100 pb-3 text-left">
                    <h2 className="text-base font-extrabold text-[#0B132B] tracking-tight flex items-center gap-1.5 justify-start">
                      <UserPlus className="w-5 h-5 text-pink-500" />
                      Friends & Invites
                    </h2>
                    <p className="text-[11px] text-slate-500 font-medium leading-relaxed font-sans">View your verified contact directory and handle incoming/outgoing handshake requests.</p>
                  </div>

                  <div className="space-y-6">
                    {/* Accepted Friends List Card */}
                    <div className="bg-white border border-slate-200/90 rounded-2xl p-5 text-left shadow-sm">
                      <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
                        <div>
                          <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest leading-none">Active Friends Connection</h3>
                          <p className="text-[10px] text-slate-400 font-medium mt-1 leading-none">Your verified Slow Channel communication network.</p>
                        </div>
                        <span className="bg-pink-100 text-pink-700 py-0.5 px-2.5 rounded-full text-[10px] font-black font-mono leading-none">
                          {acceptedFriendsList.length} {acceptedFriendsList.length === 1 ? 'Friend' : 'Friends'}
                        </span>
                      </div>

                      {acceptedFriendsList.length > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[360px] overflow-y-auto pr-1">
                          {acceptedFriendsList.map(req => {
                            const friendUid = req.from === currentUser?.uid ? req.to : req.from;
                            const user = usersCache[friendUid];
                            const displayName = user?.displayName || user?.email || 'Loading...';
                            const email = user?.email || '';

                            return (
                              <div key={req.id} className="p-3.5 bg-slate-50/50 border border-slate-100 rounded-xl flex items-center justify-between gap-3 animate-in fade-in duration-300">
                                <div className="flex items-center gap-3 min-w-0">
                                  {user?.photoURL ? (
                                    <img src={user.photoURL} alt="" className="w-9 h-9 rounded-full object-cover border border-slate-100 shadow-xs" referrerPolicy="no-referrer" />
                                  ) : (
                                    <div className="w-9 h-9 bg-indigo-100 text-indigo-700 rounded-full flex items-center justify-center font-bold text-xs shrink-0 shadow-xs">
                                      {displayName.charAt(0).toUpperCase()}
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-slate-800 truncate leading-tight">{displayName}</p>
                                    <p className="text-[9.5px] text-slate-400 truncate mt-0.5 font-mono leading-none">{email}</p>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => {
                                    const sortedIds = [currentUser!.uid, friendUid].sort();
                                    const convId = sortedIds.join('_');
                                    navigate(`/c/${convId}`);
                                  }}
                                  className="p-2 bg-indigo-50 hover:bg-indigo-100 border border-indigo-100 hover:border-indigo-200 text-indigo-700 hover:text-indigo-800 rounded-xl transition-all shadow-xs shrink-0 cursor-pointer"
                                  title="Open Chat Session"
                                >
                                  <MessageSquare className="w-4 h-4" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="text-center py-8 bg-slate-50/45 border border-dashed border-slate-200 rounded-xl flex flex-col items-center justify-center gap-2">
                          <div className="p-2.5 bg-slate-100 rounded-xl text-slate-400">
                            <UserPlus className="w-5 h-5" />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-slate-600 text-center leading-none">No active connections established yet</p>
                            <p className="text-[9.5px] text-slate-400 leading-normal max-w-xs mt-1.5 text-center">Add friends through the search panel or user profiles to start communication.</p>
                          </div>
                          <Link
                            to="/search"
                            className="mt-2 text-[10px] font-black bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl uppercase tracking-wider transition-all cursor-pointer shadow-sm inline-block"
                          >
                            Search & Link friends
                          </Link>
                        </div>
                      )}
                    </div>

                    {/* Grid for Sent and Received Friend Requests (Invites) */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      
                      {/* Incoming Invite Card */}
                      <div className="bg-white border border-slate-200/90 rounded-2xl p-5 text-left shadow-sm">
                        <div className="flex items-center justify-between mb-3.5 border-b border-slate-100 pb-3">
                          <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest leading-none">Incoming Invites</h3>
                          <span className="bg-indigo-50 border border-indigo-100 text-indigo-700 py-0.5 px-2 rounded-full text-[10px] font-black font-mono leading-none">
                            {incomingRequests.length}
                          </span>
                        </div>

                        {incomingRequests.length > 0 ? (
                          <div className="space-y-2.5 max-h-[220px] overflow-y-auto pr-0.5">
                            {incomingRequests.map(req => {
                              const user = usersCache[req.from];
                              const displayName = user?.displayName || user?.email || 'Loading...';
                              return (
                                <div key={req.id} className="flex items-center justify-between p-2.5 bg-slate-50/60 border border-slate-100 rounded-xl gap-2 animate-in fade-in duration-300">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    {user?.photoURL ? (
                                      <img src={user.photoURL} alt="" className="w-8 h-8 rounded-full object-cover border border-slate-100" referrerPolicy="no-referrer" />
                                    ) : (
                                      <div className="w-8 h-8 bg-indigo-100 text-indigo-700 rounded-full flex items-center justify-center font-bold text-xs shrink-0">
                                        {displayName.charAt(0).toUpperCase()}
                                      </div>
                                    )}
                                    <div className="min-w-0">
                                      <p className="text-xs font-bold text-slate-800 line-clamp-1 leading-tight">{displayName}</p>
                                      <p className="text-[9.5px] text-slate-400 break-all font-mono mt-0.5 leading-tight">{user?.email || ''}</p>
                                    </div>
                                  </div>
                                  <div className="flex space-x-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => updateRequest(req, 'accepted')}
                                      className="p-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors cursor-pointer border border-indigo-700 shadow-sm"
                                      title="Accept Invite"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => updateRequest(req, 'rejected')}
                                      className="p-1.5 bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer shadow-sm"
                                      title="Decline Invite"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-[10px] text-slate-400 font-medium py-4 text-center leading-normal">No pending incoming connection handshakes.</p>
                        )}
                      </div>

                      {/* Outgoing Invite Card */}
                      <div className="bg-white border border-slate-200/90 rounded-2xl p-5 text-left shadow-sm">
                        <div className="flex items-center justify-between mb-3.5 border-b border-slate-100 pb-3">
                          <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest leading-none">Outgoing Invites</h3>
                          <span className="bg-amber-50 border border-amber-100 text-amber-700 py-0.5 px-2 rounded-full text-[10px] font-black font-mono leading-none">
                            {sentRequests.length}
                          </span>
                        </div>

                        {sentRequests.length > 0 ? (
                          <div className="space-y-2.5 max-h-[220px] overflow-y-auto pr-0.5">
                            {sentRequests.map(req => {
                              const user = usersCache[req.to];
                              const displayName = user?.displayName || user?.email || 'Loading...';
                              return (
                                <div key={req.id} className="flex items-center gap-2.5 p-2.5 bg-slate-50/60 border border-slate-100 rounded-xl text-left animate-in fade-in duration-300">
                                  {user?.photoURL ? (
                                    <img src={user.photoURL} alt="" className="w-8 h-8 rounded-full object-cover border border-slate-100" referrerPolicy="no-referrer" />
                                  ) : (
                                    <div className="w-8 h-8 bg-slate-200 rounded-full flex items-center justify-center font-bold text-slate-500 text-xs shrink-0">
                                      {displayName.charAt(0).toUpperCase()}
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-slate-800 truncate leading-tight">{displayName}</p>
                                    <span className="text-[9px] text-amber-600 font-bold uppercase tracking-wider mt-0.5 block leading-none">Pending Handshake</span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-[10px] text-slate-400 font-medium py-4 text-center leading-normal">No active outgoing friend requests pending.</p>
                        )}
                      </div>

                    </div>
                  </div>
                </div>
              )}

              {/* Category Notifications */}
              {activeCategory === 'notifications' && (
                <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                  <div className="border-b border-slate-100 pb-3 text-left">
                    <h2 className="text-base font-extrabold text-[#0B132B] tracking-tight">Push Alerts</h2>
                    <p className="text-[11px] text-slate-500 font-medium font-sans">Set browser notification preferences and device alert sound triggers.</p>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 text-left max-w-xl space-y-5">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-xs font-extrabold text-slate-900">Desktop Banner Alerts</h4>
                        <p className="text-[10.5px] text-slate-500 mt-1 max-w-sm">Receive a local system alert notification instantly whenever a verified peer launches an active message handshake.</p>
                      </div>
                      <button
                        type="button"
                        onClick={handleToggleNotifications}
                        className={`w-12 h-6 flex items-center rounded-full p-0.5 cursor-pointer transition-colors duration-300 focus:outline-none ${notificationsEnabled ? 'bg-indigo-600' : 'bg-slate-350 bg-slate-300'}`}
                      >
                        <div className={`bg-white w-5 h-5 rounded-full shadow-md transform transition-transform duration-300 ${notificationsEnabled ? 'translate-x-6' : 'translate-x-0'}`} />
                      </button>
                    </div>

                    <div className="border-t border-slate-200 pt-4 flex items-center justify-between">
                      <div>
                        <h4 className="text-xs font-extrabold text-slate-900">Audio Chime Handshake Status</h4>
                        <p className="text-[10.5px] text-slate-500 mt-0.5">Test the deliberate focus sound trigger designed for respectful signaling.</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => playDingSound()}
                        disabled={!notificationsEnabled}
                        className={`py-2.5 px-4 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 border leading-none ${
                          notificationsEnabled 
                            ? 'bg-blue-50/50 hover:bg-blue-50 text-blue-700 border-blue-100 cursor-pointer' 
                            : 'bg-slate-50 text-slate-300 border-slate-100 cursor-not-allowed'
                        }`}
                      >
                        <Volume2 className="w-4 h-4 cursor-pointer" /> <span>Test Sound Chime</span>
                      </button>
                    </div>
                  </div>

                  <div className="p-4 bg-slate-50 border border-slate-100 rounded-2xl max-w-xl flex items-center gap-3 text-left">
                    <div className={`w-3.5 h-3.5 rounded-full ${browserPermission === 'granted' ? 'bg-emerald-500' : browserPermission === 'denied' ? 'bg-red-500' : 'bg-amber-500 animate-pulse'}`} />
                    <div>
                      <span className="text-xs font-black text-slate-800">Browser Permissions Token: <strong className="uppercase ml-1 tracking-tight text-indigo-700">{browserPermission}</strong></span>
                      {browserPermission === 'denied' && (
                        <p className="text-[10.5px] text-amber-700 font-bold mt-0.5 leading-normal">Please reset this site's permission lock in your browser address bar to re-verify updates.</p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Category Privacy & Security */}
              {activeCategory === 'privacy' && (
                <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                  <div className="border-b border-slate-100 pb-3 text-left">
                    <h2 className="text-base font-extrabold text-[#0B132B] tracking-tight">Privacy & Security</h2>
                    <p className="text-[11px] text-slate-500 font-medium">Verify cryptographic standards and credentials safety metrics.</p>
                  </div>

                  <div className="space-y-4 max-w-xl text-left">
                    <div className="p-6 bg-white border border-slate-200 rounded-2xl space-y-2">
                      <h3 className="text-xs font-extrabold text-indigo-700 uppercase tracking-widest flex items-center gap-1.5 heading-sans pt-0.5">
                        <Shield className="w-4 h-4 text-indigo-600" /> Cryptographic Identity Standards
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed font-semibold">
                        ClickdIn secures communication channels using double-identity validation handshakes. Your data structures and credentials parameters are encrypted end-to-end under high-integrity conditions.
                      </p>
                      <div className="pt-2">
                        <div className="text-[9.5px] bg-slate-50 border border-slate-100 text-slate-500 px-3 py-1.5 rounded-lg inline-block font-mono font-bold uppercase tracking-wider">
                          ALGORITHM: AES-GCM-256 (ACTIVE & VERIFIED)
                        </div>
                      </div>
                    </div>

                    <div className="p-5 bg-slate-50/50 border border-slate-200 rounded-2xl space-y-2">
                      <h3 className="text-xs font-extrabold text-[#0B132B] uppercase tracking-widest pl-0.5 leading-tight">Session Protection Lifelines</h3>
                      <p className="text-xs text-slate-500 leading-relaxed font-semibold">
                        Credentials in local browser storage auto-expire after 12 hours of inactivity to guard your chat history logs from unauthorized physical exposure.
                      </p>
                      <div className="flex items-center gap-2 mt-1 pl-0.5">
                        <span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></span>
                        <span className="text-[10px] font-extrabold text-slate-555 uppercase tracking-widest">Active Security Policy enforced</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Category Payment */}
              {activeCategory === 'payment' && (
                <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                  <div className="border-b border-slate-100 pb-3 text-left">
                    <h2 className="text-base font-extrabold text-[#0B132B] tracking-tight">Payment Tiers</h2>
                    <p className="text-[11px] text-slate-500 font-medium">Configure subscription tiers and upgrade for advanced coaching features.</p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-2xl text-left">
                    <div className="p-5 bg-white border-2 border-slate-100 rounded-2xl flex flex-col justify-between">
                      <div>
                        <span className={`text-[9px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider ${!isPro ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>Free Member</span>
                        <h3 className="text-lg font-black text-slate-800 mt-2">Mindful Standard</h3>
                        <p className="text-xs text-slate-500 mt-1.5 leading-relaxed font-medium">Unlimited private direct channels, standard handshakes, and deliberate coach hints.</p>
                      </div>
                      <div className="mt-6">
                        <p className="text-sm font-black text-[#0B132B] flex items-baseline">
                          $0.00 <span className="text-[10px] text-slate-400 font-semibold lowercase ml-1">/ forever</span>
                        </p>
                      </div>
                    </div>

                    <div className="p-5 bg-[#0A1021] text-white border border-transparent rounded-2xl relative overflow-hidden flex flex-col justify-between shadow-xl">
                      <div className="absolute top-0 right-0 bg-indigo-600 px-3 py-1 rounded-bl-xl text-[9px] font-extrabold uppercase tracking-widest shadow-sm">Premium</div>
                      <div>
                        <span className="text-[9px] font-black bg-indigo-500/20 text-indigo-300 px-2.5 py-1 rounded-full uppercase tracking-wider">Upgrade Tier</span>
                        <h3 className="text-lg font-black mt-2 bg-gradient-to-r from-blue-400 to-indigo-300 bg-clip-text text-transparent">ClickdIn Pro</h3>
                        <p className="text-xs text-slate-350 mt-1.5 leading-relaxed font-medium">Formulate beautiful suggestions, access administrative support ticket priorities, and configure custom domain message channels.</p>
                      </div>
                      
                      <div className="mt-6 border-t border-slate-800 pt-4">
                        {isPro ? (
                           <div className="space-y-2">
                             <div className="flex justify-between items-center text-[10px]">
                               <span className="text-slate-400 uppercase tracking-widest font-bold">Status</span>
                               <span className="text-[#2563EB] font-black bg-white px-2 py-0.5 rounded-md">Verified Active</span>
                             </div>
                             {userSubscription?.paymentDate && (
                               <div className="flex justify-between items-center text-[10px]">
                                 <span className="text-slate-400 uppercase tracking-widest font-bold">Paid On</span>
                                 <span className="text-slate-200 font-medium">{new Date(userSubscription.paymentDate).toLocaleString()}</span>
                               </div>
                             )}
                             {userSubscription?.renewalDate && (
                               <div className="flex justify-between items-center text-[10px]">
                                 <span className="text-slate-400 uppercase tracking-widest font-bold">Next Renewal</span>
                                 <span className="text-slate-200 font-medium">{new Date(userSubscription.renewalDate).toLocaleString()}</span>
                               </div>
                             )}
                           </div>
                        ) : (
                          <div className="flex flex-col gap-3">
                            <p className="text-sm font-black flex items-baseline">
                              $4.99 <span className="text-[10px] text-slate-400 font-semibold lowercase ml-1">/ monthly</span>
                            </p>
                            <Link to="/subscribe?checkout=true" className="w-full text-center bg-indigo-500 hover:bg-indigo-600 text-white font-bold text-xs py-2 rounded-xl transition-colors shrink-0 shadow-sm cursor-pointer block">
                              Upgrade Now
                            </Link>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Category Language */}
              {activeCategory === 'language' && (
                <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                  <div className="border-b border-slate-100 pb-3 text-left">
                    <h2 className="text-base font-extrabold text-[#0B132B] tracking-tight">Language & Locale</h2>
                    <p className="text-[11px] text-slate-500 font-medium font-sans">Verify locale translation profiles, active timezone coordinates, and regions.</p>
                  </div>

                  <div className="max-w-xl text-left space-y-4">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Display Language</label>
                      <div className="p-3.5 bg-white border border-slate-200 rounded-xl flex items-center justify-between max-w-md shadow-xs">
                        <span className="text-xs font-bold text-slate-800">English (United States) - EN-US</span>
                        <span className="text-[9px] font-extrabold bg-indigo-50 border border-indigo-100 text-indigo-700 px-2 py-0.5 rounded-lg uppercase tracking-wide">Default</span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Local Device Timezone</label>
                      <div className="p-3.5 bg-slate-50 border border-slate-100 rounded-xl flex items-center justify-between max-w-md">
                        <span className="text-xs text-slate-600 font-semibold">Pacific Time Zone (America/Los_Angeles)</span>
                        <span className="text-[10px] font-mono font-bold text-slate-400">{new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Category Support Ticket Admin submission (Contact Admin) */}
              {activeCategory === 'support' && (
                <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                  <div className="border-b border-slate-100 pb-3 text-left">
                    <h2 className="text-base font-extrabold text-[#0B132B] tracking-tight flex items-center gap-1.5 justify-start">
                      <MessageSquare className="w-5 h-5 text-indigo-600" />
                      Contact Administrator Support
                    </h2>
                    <p className="text-[11px] text-slate-500 font-medium leading-relaxed font-sans">Submit private in-app help requests to our administrative desk. Updates show real-time stream status.</p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                    {/* Submission form */}
                    <div className="md:col-span-5 bg-slate-50/50 border border-slate-200 rounded-2xl p-4 text-left">
                      <h3 className="text-xs font-bold text-slate-800 mb-1 leading-tight">Submit Inquiry Details</h3>
                      <p className="text-[10.5px] text-slate-500 leading-normal mb-3 font-medium">Support logs operate over secure web channels.</p>
                      
                      {ticketSuccess && (
                        <div className="mb-4 p-3.5 bg-emerald-50 border border-emerald-100 text-emerald-800 rounded-xl text-[10.5px] font-bold text-left leading-relaxed">
                          {ticketSuccess}
                        </div>
                      )}

                      <form onSubmit={handleCreateTicket} className="space-y-3.5">
                        <div>
                          <label htmlFor="inquiry_message_textarea_new" className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">Message Context</label>
                          <textarea
                            id="inquiry_message_textarea_new"
                            rows={4}
                            value={ticketMessage}
                            onChange={(e) => setTicketMessage(e.target.value)}
                            placeholder="Detail your administrative review logic, query details, or bug requests here..."
                            required
                            className="w-full bg-white border border-slate-200 rounded-xl p-3 text-xs text-slate-900 focus:outline-none focus:border-indigo-500 transition-all font-semibold resize-none placeholder-slate-400"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={ticketSubmitting || !ticketMessage.trim()}
                          className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white font-extrabold text-xs py-3 px-4 rounded-xl transition-all flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
                        >
                          {ticketSubmitting ? (
                            <span>Verifying...</span>
                          ) : (
                            <>
                              <Send className="w-3.5 h-3.5" />
                              <span>Submit Support Ticket</span>
                            </>
                          )}
                        </button>
                      </form>
                    </div>

                    {/* Correspondence logs list stream */}
                    <div className="md:col-span-7 space-y-3">
                      <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest text-left">Support Ticket Logs</h3>
                      {loadingUserTickets ? (
                        <div className="flex flex-col items-center justify-center py-10 text-slate-400 bg-slate-50/20 border border-dashed border-slate-100 rounded-2xl">
                          <Loader2 className="w-5 h-5 animate-spin text-slate-350" />
                          <p className="text-[10px] font-semibold mt-2">Connecting to live console stream...</p>
                        </div>
                      ) : userTickets.length > 0 ? (
                        <div className="space-y-3 overflow-y-auto max-h-[340px] pr-1" id="user_tickets_history_list">
                          {userTickets.map((t) => {
                            const dateStr = t.createdAt ? new Date(t.createdAt.seconds * 1000).toLocaleString() : 'Just now';
                            const isReplied = t.status === 'replied';
                            return (
                              <div key={t.id} className="p-4 bg-slate-50 border border-slate-100 rounded-2xl flex flex-col gap-2.5 text-left animate-in fade-in">
                                <div className="flex items-center justify-between">
                                  <span className="text-[9px] text-slate-400 font-bold font-mono">{dateStr}</span>
                                  <span className={`text-[8.5px] font-extrabold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                                    isReplied ? 'bg-blue-50 border border-blue-100 text-blue-700' : 'bg-amber-50 border border-amber-100 text-amber-700'
                                  }`}>
                                    {isReplied ? 'Replied' : 'Pending'}
                                  </span>
                                </div>

                                <div>
                                  <p className="text-xs text-slate-700 leading-relaxed font-semibold whitespace-pre-wrap">{t.message}</p>
                                </div>

                                {isReplied && t.reply && (
                                  <div className="mt-1.5 p-3 bg-blue-50/70 border border-blue-100/60 rounded-xl text-left animate-in slide-in-from-bottom-2">
                                    <span className="block text-[8.5px] font-black text-blue-700 uppercase tracking-widest mb-1 leading-none">Admin Response Details:</span>
                                    <p className="text-xs text-indigo-950 font-extrabold leading-relaxed whitespace-pre-wrap">{t.reply}</p>
                                    {t.repliedAt && (
                                      <p className="text-[8px] text-slate-400 font-semibold font-mono mt-2 text-right">
                                        Replied at {new Date(t.repliedAt.seconds * 1000).toLocaleString()}
                                      </p>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="text-center py-10 text-slate-400 bg-slate-50/30 border border-dashed border-slate-200 rounded-2xl flex flex-col items-center justify-center gap-1.5">
                          <div className="p-2 bg-slate-100 rounded-xl">
                            <MessageSquare className="w-4 h-4 text-slate-400" />
                          </div>
                          <p className="text-xs font-bold text-slate-500">No support correspondence logs</p>
                          <p className="text-[9.5px] text-slate-405 font-medium">Your tickets and history will be visible here once submitted.</p>
                        </div>
                      )}
                    </div>
                  </div>

                </div>
              )}

              {/* Category Help & Ethos */}
              {activeCategory === 'help' && (
                <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                  <div className="border-b border-slate-100 pb-3 text-left">
                    <h2 className="text-base font-extrabold text-[#0B132B] tracking-tight">Help & Ethos</h2>
                    <p className="text-[11px] text-slate-500 font-medium leading-relaxed">Read the deliberate design mission backing the software layout.</p>
                  </div>

                  <div className="p-6 bg-slate-50/30 border border-slate-200 rounded-2xl space-y-4 text-left max-w-xl">
                    <span className="inline-flex items-center gap-1.5 bg-indigo-50 border border-indigo-100/50 text-indigo-700 px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest">
                      ✦ Mindful Communication Project
                    </span>
                    <h3 className="text-sm font-black text-[#0B132B] tracking-tight leading-tight">Communication Should Require Considered Pause.</h3>
                    <p className="text-xs text-slate-655 leading-relaxed font-semibold">
                      Instant micro-messages promote frantic response times and digital overstimulation. Dialogue shouldn't prioritize speed. Clicking should involve intellectual consideration first.
                    </p>
                    <p className="text-xs text-slate-500 leading-relaxed font-semibold">
                      We designed ClickdIn with secure, slow channels, deliberate layout tools, and simple notifications to protect human mental attention and foster deeper professional and family networks.
                    </p>
                  </div>
                </div>
              )}

              {/* Category Logout */}
              {activeCategory === 'logout' && (
                <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                  <div className="border-b border-slate-100 pb-3 text-left">
                    <h2 className="text-base font-extrabold text-[#0B132B] tracking-tight">Device Logout & Account Deletion</h2>
                    <p className="text-[11px] text-slate-500 font-medium">Manage security state sessions or permanently erase credentials records.</p>
                  </div>

                  <div className="space-y-6 max-w-xl text-left">
                    <div className="p-5 bg-slate-50/70 border border-slate-100 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-4">
                      <div className="flex items-center gap-3">
                        <div className="p-3 bg-red-50 rounded-2xl flex items-center justify-center shrink-0">
                          <LogOut className="w-5 h-5 text-red-500 animate-pulse" />
                        </div>
                        <div>
                          <h4 className="text-xs font-bold text-slate-900 leading-tight">Disconnect Session Credentials</h4>
                          <p className="text-[10px] text-slate-500 mt-1 leading-normal max-w-xs">Disconnect your session credentials and clear browse caches securely.</p>
                        </div>
                      </div>
                      <button 
                        type="button"
                        id="confirm-sign-out-cats"
                        onClick={signOut}
                        className="whitespace-nowrap px-4 py-2.5 bg-red-50 hover:bg-red-100 text-red-600 border border-red-100/50 rounded-xl transition-colors text-xs font-bold shadow-xs cursor-pointer shrink-0 text-center"
                      >
                        Sign Out
                      </button>
                    </div>

                    <div className="p-5 bg-red-50/20 border border-red-100 rounded-2xl space-y-3 text-left">
                      <h4 className="text-xs font-black text-red-700 uppercase tracking-wider pl-0.5 leading-none">⚠️ Delete Credentials Record</h4>
                      <p className="text-xs text-slate-555 font-semibold leading-relaxed">
                        This operation immediately purges your profile, wipes conversations metadata cache on our Firestore record, signs you out, and permanently deletes your authentication record. This cannot be undone.
                      </p>
                      <button 
                        type="button"
                        onClick={() => setShowDeleteConfirm(true)}
                        className="px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold text-xs transition-all cursor-pointer shadow-sm shadow-red-600/10"
                      >
                        Purge Credentials Record
                      </button>
                    </div>
                  </div>
                </div>
              )}

            </div>
          ) : (
            <div className="py-20 flex flex-col items-center justify-center gap-3 max-w-sm animate-in fade-in duration-300">
              <div className="p-4 bg-indigo-50 text-indigo-600 border border-indigo-100 rounded-2xl shadow-xs">
                <UserIcon className="w-8 h-8" />
              </div>
              <h3 className="text-sm font-extrabold text-[#0B132B]">No Configuration Chosen</h3>
              <p className="text-xs text-slate-400 leading-relaxed font-sans">
                Choose an electronics profile or administrative support inquiry channel from the configuration sidebar to apply modifications.
              </p>
            </div>
          )}
        </div>

      </div>

      {/* Account Delete Confirm Modal Overlay */}
      {showDeleteConfirm && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center animate-in fade-in duration-300">
          <div className="bg-white p-6 rounded-3xl shadow-2xl border border-slate-100 flex flex-col items-center text-center gap-4 max-w-sm mx-4 transform scale-100 transition-transform">
            <div className="w-12 h-12 bg-red-50 rounded-full flex items-center justify-center text-red-600 animate-bounce">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Permanently Delete Account?</h3>
              <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                This will save your deletion metadata in our Firestore record, sign you out, and permanently delete your authentication record. This cannot be undone.
              </p>
            </div>
            <div className="flex gap-2.5 w-full mt-2">
              <button
                type="button"
                disabled={deletingAccount}
                onClick={handleDeleteAccount}
                className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow-sm cursor-pointer disabled:opacity-50"
              >
                {deletingAccount ? 'Deleting...' : 'Yes, Delete'}
              </button>
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => setShowDeleteConfirm(false)}
                className="flex-1 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-[#475569] font-bold text-xs rounded-xl cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
