import { useState, useEffect, useRef } from 'react';
import { collection, query, where, onSnapshot, getDoc, doc, limit, orderBy, getDocs } from 'firebase/firestore';
import { Link, useLocation } from 'react-router-dom';
import { MessageSquare, Bell, Volume2, X } from 'lucide-react';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { OperationType, Conversation, UserProfile, Message } from '../types';
import { handleFirestoreError } from '../lib/error';
import { isUserOnline, getLastSeenText } from '../lib/status';
import { 
  triggerNotification, 
  getNotificationSetting, 
  getNotificationPermissionStatus,
  setNotificationSetting, 
  isNotificationSupported, 
  requestNotificationPermission, 
  playDingSound 
} from '../lib/notifications';

interface ConversationWithUser extends Conversation {
  otherUser?: UserProfile;
  lastMsg?: Message;
}

export const Conversations = ({ hideHeader = false }: { hideHeader?: boolean }) => {
  const { currentUser } = useAuth();
  const location = useLocation();
  const [conversations, setConversations] = useState<ConversationWithUser[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [myPhotoUrl, setMyPhotoUrl] = useState<string | null>(null);
  
  // Real-time user profiles map and unsubscription map
  const [userProfiles, setUserProfiles] = useState<Record<string, UserProfile>>({});
  const userSubsRef = useRef<Record<string, () => void>>({});
  
  // Tracking for browser notifications
  const appSessionStartTime = useRef<number>(Date.now());
  const notifiedMsgIds = useRef<Set<string>>(new Set());
  
  // State for active notification promo banner
  const [showPromoBanner, setShowPromoBanner] = useState(false);

  const resolveSenderName = async (senderId: string) => {
    const cachedUser = userProfiles[senderId];
    const cachedName =
      cachedUser?.displayName?.trim() ||
      [cachedUser?.firstName, cachedUser?.lastName].filter(Boolean).join(' ').trim();
    if (cachedName) {
      return cachedName;
    }

    try {
      const senderSnapshot = await getDoc(doc(db, 'users', senderId));
      if (senderSnapshot.exists()) {
        const senderUser = { uid: senderSnapshot.id, ...senderSnapshot.data() } as UserProfile;
        setUserProfiles((prev) => ({
          ...prev,
          [senderId]: senderUser,
        }));

        const fetchedName =
          senderUser.displayName?.trim() ||
          [senderUser.firstName, senderUser.lastName].filter(Boolean).join(' ').trim();
        if (fetchedName) {
          return fetchedName;
        }
      }
    } catch (error) {
      console.error('Error resolving sender name for notification:', senderId, error);
    }

    return 'Someone';
  };

  useEffect(() => {
    if (isNotificationSupported()) {
      const isGrantedByBrowser = getNotificationPermissionStatus() === 'granted';
      const isEnabledInStorage = getNotificationSetting();
      const isDismissed = localStorage.getItem('chat_notifications_banner_dismissed') === 'true';
      
      // Let user enable notifications if they haven't allowed it yet, or turned it off, and hasn't dismissed the prompt
      if ((!isGrantedByBrowser || !isEnabledInStorage) && !isDismissed) {
        setShowPromoBanner(true);
      }
    }
  }, []);

  const handleEnableNotifications = async () => {
    try {
      const permission = await requestNotificationPermission();
      if (permission === 'granted') {
        await setNotificationSetting(true);
        // Play sweet ding sound as confirmation
        playDingSound();
        triggerNotification("Alerts Enabled! 🔔", {
          body: "You will now receive sound alerts and chimes on new messages.",
        });
      } else {
        await setNotificationSetting(false);
      }
    } catch (e) {
      console.error("Error setting up notifications:", e);
    } finally {
      setShowPromoBanner(false);
    }
  };

  const handleDismissPromo = () => {
    localStorage.setItem('chat_notifications_banner_dismissed', 'true');
    setShowPromoBanner(false);
  };
  
  // Minute-by-minute ticker to trigger re-renders for elapsed active durations
  const [, setTick] = useState(0);
  useEffect(() => {
    const interval = setInterval(() => {
      setTick(t => t + 1);
    }, 60000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    
    // Fetch logged in user's details for latest photoURL
    const userRef = doc(db, 'users', currentUser.uid);
    getDoc(userRef).then(snap => {
      if (snap.exists()) {
        const uProfile = snap.data();
        setMyPhotoUrl(uProfile.photoURL || null);
      }
    }).catch(err => console.error("Error fetching own profile:", err));
    
    const q = query(
      collection(db, 'conversations'),
      where('participants', 'array-contains', currentUser.uid)
    );
    
    const userSubs = userSubsRef.current;
    
    // Sort logic should ideally be applied here but orderBy with array-contains needs composite index. We'll sort on client for now.
    const unsubscribe = onSnapshot(q, async (snap) => {
      try {
        const convs = snap.docs.map(d => ({ id: d.id, ...d.data() } as Conversation));
        
        // Setup real-time listener for each participant we interact with
        convs.forEach(c => {
          const otherId = c.participants.find(p => p !== currentUser.uid);
          if (otherId && !userSubs[otherId]) {
            const uRef = doc(db, 'users', otherId);
            const unsubCheck = onSnapshot(uRef, (userSnap) => {
              if (userSnap.exists()) {
                setUserProfiles(prev => ({
                  ...prev,
                  [otherId]: { uid: userSnap.id, ...userSnap.data() } as UserProfile
                }));
              }
            }, (err) => console.error("Error listening to user status", otherId, err));
            userSubs[otherId] = unsubCheck;
          }
        });
        
        // Fetch the absolute last message in the subcollection
        const withLastMessages = await Promise.all(convs.map(async (c) => {
          // Fetch absolute last message
          let lastMsg: Message | undefined;
          try {
            const lastMsgQ = query(
              collection(db, `conversations/${c.id}/messages`),
              orderBy('createdAt', 'desc'),
              limit(1)
            );
            const lastMsgSn = await getDocs(lastMsgQ);
            if (!lastMsgSn.empty) {
              lastMsg = { id: lastMsgSn.docs[0].id, ...lastMsgSn.docs[0].data() } as Message;
              
              if (lastMsg && lastMsg.senderId !== currentUser.uid && lastMsg.status === 'sent') {
                const msgTime = lastMsg.createdAt?.toMillis ? lastMsg.createdAt.toMillis() : (lastMsg.createdAt?.seconds ? lastMsg.createdAt.seconds * 1000 : Date.now());
                if (msgTime > appSessionStartTime.current && !notifiedMsgIds.current.has(lastMsg.id)) {
                  notifiedMsgIds.current.add(lastMsg.id);
                  const senderName = await resolveSenderName(lastMsg.senderId);
                  const textBody = lastMsg.text || (lastMsg.mediaData ? '📷 Photo' : lastMsg.audioData ? '🎵 Voice message' : 'Attachment');
                  
                  triggerNotification(senderName, {
                    body: textBody,
                    tag: lastMsg.id,
                    data: {
                      conversationId: c.id,
                    },
                  });
                }
              }
            }
          } catch (e) {
            console.error("Error fetching last message for", c.id, e);
          }

          return { ...c, lastMsg };
        }));
        
        // Sort by updatedAt descending
        withLastMessages.sort((a, b) => {
          const tA = (a.updatedAt?.toMillis() || Date.now());
          const tB = (b.updatedAt?.toMillis() || Date.now());
          return tB - tA;
        });

        setConversations(withLastMessages);
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, 'users');
      }
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'conversations'));
    
    return () => {
      unsubscribe();
      // Clean up other users status subscriptions
      Object.values(userSubs).forEach((unsub: any) => {
        if (typeof unsub === 'function') unsub();
      });
      userSubsRef.current = {};
    };
  }, [currentUser]);

  const filteredConversations = conversations.filter(c => {
    const otherId = c.participants.find(p => p !== currentUser?.uid);
    const otherUser = otherId ? userProfiles[otherId] : undefined;
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    const name = otherUser?.displayName?.toLowerCase() || '';
    const first = otherUser?.firstName?.toLowerCase() || '';
    const last = otherUser?.lastName?.toLowerCase() || '';
    return name.includes(term) || first.includes(term) || last.includes(term);
  });

  return (
    <div className="ios-safe-top-page flex-1 flex flex-col bg-white min-h-0 h-full">
      {!hideHeader && (
        <div className="border-b border-slate-200 px-6 py-4 h-20 shrink-0 flex items-center shadow-sm z-10">
          <h1 className="text-xl font-bold text-slate-900">Messages</h1>
        </div>
      )}

      {/* New Desktop Specific Header from design */}
      {hideHeader && currentUser && (
        <div className="shrink-0">
          <div className="p-4 flex items-center justify-between border-b border-slate-100">
            <div className="flex items-center gap-3">
              <div className="relative">
                 <img src={myPhotoUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(currentUser.displayName || 'Me')}&background=4f46e5&color=fff`} className="w-10 h-10 rounded-full object-cover ring-2 ring-emerald-500 ring-offset-1" alt="Me" />
              </div>
              <span className="font-bold text-slate-800 text-sm">{currentUser.displayName}</span>
            </div>
            <div className="flex items-center gap-3">
              <Link to="/search" className="text-slate-400 hover:text-slate-600 transition-colors" title="Add Friend">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                   <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
                </svg>
              </Link>
              <Link to="/settings" className="text-slate-400 hover:text-slate-600 transition-colors" title="Settings">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                 <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
            </Link>
          </div>
        </div>
          
          <div className="p-4 border-b border-slate-100">
             <div className="flex-1 relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <svg className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                </div>
                <input 
                  type="text" 
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  placeholder="Search messages..." 
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border-none rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 outline-none" 
                />
             </div>
          </div>
        </div>
      )}
      
      <div className="flex-1 overflow-y-auto w-full p-4">
        {showPromoBanner && (
          <div className="mb-4 p-3 bg-indigo-50 border border-indigo-100 rounded-2xl flex flex-col gap-2 shadow-sm">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-indigo-600 animate-bounce" />
                <span className="text-xs font-bold text-slate-800">Add Notifications!</span>
              </div>
              <button 
                onClick={handleDismissPromo}
                className="text-slate-400 hover:text-slate-600 p-0.5 rounded-full hover:bg-indigo-100/50 transition-colors"
                title="Dismiss"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            
            <p className="text-[11px] text-slate-500 leading-normal">
              Receive a pleasant <strong className="text-indigo-600">chime ding</strong> and standard browser alerts on new incoming messages!
            </p>
            
            <button
              onClick={handleEnableNotifications}
              className="mt-1 w-full bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-extrabold py-2 px-3 rounded-xl transition-all shadow-sm flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" /> Turn On Alerts
            </button>
          </div>
        )}

        {filteredConversations.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-slate-400 mt-10">
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4">
              <MessageSquare className="w-8 h-8 text-slate-300" />
            </div>
            <p className="text-sm font-medium">No chat logs found.</p>
            <p className="text-xs text-slate-400 mt-1">Start one using the "+" button.</p>
          </div>
        ) : (
          <div className="space-y-1">
            {filteredConversations.map(c => {
              const isActive = location.pathname === `/c/${c.id}`;
              const otherId = c.participants.find(p => p !== currentUser?.uid);
              const otherUser = otherId ? userProfiles[otherId] : undefined;
              const isOnline = isUserOnline(otherUser);
              const lastSeen = getLastSeenText(otherUser);
              
              const isUnread = currentUser && (
                c.lastMsg 
                  ? (c.lastMsg.senderId !== currentUser.uid && c.lastMsg.status === 'sent')
                  : (c.lastMessageSenderId && c.lastMessageSenderId !== currentUser.uid && c.lastMessageStatus === 'sent')
              );

              let displayMessageText = "Tap to view messages";
              if (c.lastMsg) {
                if (c.lastMsg.text) {
                  displayMessageText = c.lastMsg.text.length > 20 ? `${c.lastMsg.text.substring(0, 20)}...` : c.lastMsg.text;
                } else if (c.lastMsg.stickerId) {
                  displayMessageText = "👾 Sticker";
                } else if (c.lastMsg.mediaData) {
                  displayMessageText = "📷 Image";
                } else if (c.lastMsg.audioData) {
                  displayMessageText = "🎵 Voice";
                }
              } else if (c.lastMessageText) {
                displayMessageText = c.lastMessageText.length > 20 ? `${c.lastMessageText.substring(0, 20)}...` : c.lastMessageText;
              } else if (c.lastMessageSenderId) {
                displayMessageText = c.lastMessageMediaData ? "📷 Image" : c.lastMessageAudioData ? "🎵 Voice" : "New message";
              }

              return (
              <Link 
                key={c.id} 
                to={`/c/${c.id}`}
                className={`p-3 rounded-xl flex items-center gap-4 transition-colors cursor-pointer w-full ${isActive ? 'bg-indigo-50 border border-indigo-100' : 'hover:bg-slate-50'}`}
                title={lastSeen}
              >
                <div className="relative shrink-0">
                  <img 
                    src={otherUser?.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(otherUser?.displayName || 'User')}&background=4f46e5&color=fff`} 
                    alt={otherUser?.displayName} 
                    className={`w-12 h-12 rounded-full opacity-90 shadow-sm object-cover ${isOnline ? 'ring-2 ring-emerald-500 ring-offset-1' : ''}`}
                  />
                </div>
                <div className="flex-1 overflow-hidden text-left">
                  <div className="flex justify-between items-baseline mb-1">
                    <h3 className={`text-sm font-semibold truncate ${isActive ? 'text-indigo-900' : 'text-slate-800'} ${isUnread ? 'font-extrabold text-slate-950' : ''}`}>{otherUser?.displayName || 'Unknown'}</h3>
                    {c.updatedAt && (
                      <span className={`text-[10px] uppercase font-bold ${isActive ? 'text-indigo-400' : 'text-slate-400'} ${isUnread ? 'text-indigo-600' : ''}`}>
                        {new Date(c.updatedAt.toDate()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <p className={`text-xs truncate flex-1 ${isUnread ? 'text-slate-900 font-bold' : isActive ? 'text-indigo-500 font-medium' : 'text-slate-500'}`}>
                      {displayMessageText}
                    </p>
                    {isUnread && (
                      <span className="w-2.5 h-2.5 bg-indigo-600 rounded-full shrink-0"></span>
                    )}
                  </div>
                </div>
              </Link>
            )})}
          </div>
        )}
      </div>
    </div>
  );
};
