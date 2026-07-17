import React, { useState, useEffect, useRef } from 'react';
import { useParams, Navigate, Link } from 'react-router-dom';
import { collection, query, orderBy, onSnapshot, doc, getDoc, setDoc, updateDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { Mic, Send, Square, Check, CheckCheck, Play, Pause, Plus, Image as ImageIcon, Video, Wand2, BrainCircuit, Copy, ThumbsUp, Heart, Smile, Camera, X, Loader2, Sparkles, Lock, Star, Gauge } from 'lucide-react';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { OperationType, Message, UserProfile } from '../types';
import { handleFirestoreError } from '../lib/error';
import { cn } from '../components/MainLayout';
import { isUserOnline, getLastSeenText } from '../lib/status';
import { StickersPanel } from '../components/StickersPanel';
import { CameraModal } from '../components/CameraModal';

export interface MessageInsight {
  insights: string;
  suggestions: { type: string; reply: string }[];
  spaceAdvice: string;
}

export const Chat = () => {
  const { conversationId } = useParams();
  const { currentUser } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [otherUser, setOtherUser] = useState<UserProfile | null>(null);
  const [currentUserProfile, setCurrentUserProfile] = useState<UserProfile | null>(null);
  const [text, setText] = useState('');
  const [replyingMessage, setReplyingMessage] = useState<Message | null>(null);

  // Apple/Facebook drag-to-reveal-timestamp and dynamic layout states
  const [dragOffset, setDragOffset] = useState(0);
  const dragStartRef = useRef<number | null>(null);
  const dragStartYRef = useRef<number | null>(null);
  const dragActiveRef = useRef<boolean>(false);

  const handleDragStart = (clientX: number, clientY: number) => {
    dragStartRef.current = clientX;
    dragStartYRef.current = clientY;
    dragActiveRef.current = false;
  };

  const handleDragMove = (clientX: number, clientY: number) => {
    if (dragStartRef.current === null || dragStartYRef.current === null) return;
    const diffX = clientX - dragStartRef.current;
    const diffY = clientY - dragStartYRef.current;
    
    if (!dragActiveRef.current) {
      if (Math.abs(diffX) > 8 && Math.abs(diffX) > Math.abs(diffY)) {
        dragActiveRef.current = true;
      } else if (Math.abs(diffY) > 8) {
        dragStartRef.current = null;
        dragStartYRef.current = null;
        return;
      }
    }
    
    if (dragActiveRef.current) {
      if (diffX < 0) {
        setDragOffset(Math.max(-104, diffX));
      } else {
        setDragOffset(0);
      }
    }
  };

  const handleDragEnd = () => {
    dragStartRef.current = null;
    dragStartYRef.current = null;
    dragActiveRef.current = false;
    setDragOffset(0);
  };

  useEffect(() => {
    handleDragEnd();
  }, [conversationId]);
  
  // Attachments
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showAttachments, setShowAttachments] = useState(false);
  const [showStickers, setShowStickers] = useState(false);
  
  // AI Feedback
  const [showAiFeedback, setShowAiFeedback] = useState(false);
  const [aiScore, setAiScore] = useState<number | null>(null);
  const [aiFeedbackText, setAiFeedbackText] = useState('');
  const [aiRewriteText, setAiRewriteText] = useState('');
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiCache, setAiCache] = useState<Record<string, {score: number, feedback: string, rewrite: string}>>({});
  const [showPaywallModal, setShowPaywallModal] = useState(false);

  // Rate My Text Feature
  const [showRateMyText, setShowRateMyText] = useState(false);
  const [rateTextRating, setRateTextRating] = useState<number | null>(null);
  const [rateTextExplanation, setRateTextExplanation] = useState('');
  const [isRatingLoading, setIsRatingLoading] = useState(false);
  const [rateCache, setRateCache] = useState<Record<string, { rating: number, explanation: string }>>({});

  // Message Insights (Popover)
  const [activeMessageId, setActiveMessageId] = useState<string | null>(null);
  const [showMoreEmojisMsgId, setShowMoreEmojisMsgId] = useState<string | null>(null);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const [msgInsights, setMsgInsights] = useState<Record<string, MessageInsight>>({});
  const [insightsLoadingId, setInsightsLoadingId] = useState<string | null>(null);
  const [isInsightsLoading, setIsInsightsLoading] = useState(false);
  const [selectedInsight, setSelectedInsight] = useState<{ msgId: string; text: string; insight: MessageInsight } | null>(null);
  
  // Custom suggested replies for quick access
  const [suggestedRepliesMessage, setSuggestedRepliesMessage] = useState<{ id: string; text: string; suggestions: Array<{ type: string; reply: string }> } | null>(null);
  const [loadingSuggestionsId, setLoadingSuggestionsId] = useState<string | null>(null);

  // Live duration ticker to update "last seen" times in real-time
  const [, setTick] = useState(0);
  useEffect(() => {
    const interval = setInterval(() => setTick(t => t + 1), 60000);
    return () => clearInterval(interval);
  }, []);

  // Smart Mobile View Sizing
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);
  
  // Audio recording states
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const hasStabilizedInitialLayoutRef = useRef(false);
  const previousMessageCountRef = useRef(0);
  const initialResetTimersRef = useRef<number[]>([]);
  const keyboardScrollTimersRef = useRef<number[]>([]);
  const lastViewportResetAtRef = useRef(0);

  // Camera in-app popup states
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [cameraInitialMode, setCameraInitialMode] = useState<'photo' | 'video'>('photo');

  // Voice playback preview before sending
  const [voiceBlob, setVoiceBlob] = useState<Blob | null>(null);
  const [voicePreviewUrl, setVoicePreviewUrl] = useState<string | null>(null);
  const [voiceDuration, setVoiceDuration] = useState<number>(0);
  const [isVoicePlaying, setIsVoicePlaying] = useState<boolean>(false);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const getResolvedSenderDisplayName = async () => {
    if (!currentUser) return 'Someone';

    try {
      const senderProfileSnapshot = await getDoc(doc(db, 'users', currentUser.uid));
      if (senderProfileSnapshot.exists()) {
        const senderProfile = senderProfileSnapshot.data() as Partial<UserProfile>;
        const firestoreName =
          senderProfile.displayName?.trim() ||
          [senderProfile.firstName, senderProfile.lastName].filter(Boolean).join(' ').trim();

        if (firestoreName) {
          return firestoreName;
        }
      }
    } catch (error) {
      console.error('Failed to resolve sender display name from Firestore:', error);
    }

    return (
      currentUserProfile?.displayName?.trim() ||
      [currentUserProfile?.firstName, currentUserProfile?.lastName].filter(Boolean).join(' ').trim() ||
      currentUser.displayName?.trim() ||
      currentUser.email?.split('@')[0]?.trim() ||
      'Someone'
    );
  };

  const notifyRecipientDevice = async (messagePreview: string, messageId: string) => {
    if (!currentUser || !conversationId) return;

    const recipientUserId = conversationId.includes('_')
      ? conversationId.split('_').find((participantId) => participantId !== currentUser.uid)
      : undefined;

    if (!recipientUserId) return;

    try {
      const senderName = await getResolvedSenderDisplayName();

      await fetch('/api/push/send-message', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          recipientUserId,
          conversationId,
          senderName,
          body: messagePreview,
          messageId,
        }),
      });
    } catch (error) {
      console.error('Failed to trigger push notification send:', error);
    }
  };

  // Load conversation & other user
  useEffect(() => {
    if (!currentUser) {
      setCurrentUserProfile(null);
      return;
    }

    const currentUserRef = doc(db, 'users', currentUser.uid);
    const unsubscribeCurrentUser = onSnapshot(currentUserRef, (snapshot) => {
      if (snapshot.exists()) {
        setCurrentUserProfile({ uid: snapshot.id, ...snapshot.data() } as UserProfile);
      }
    }, (error) => {
      console.error('Error listening to current user profile:', error);
    });

    return () => unsubscribeCurrentUser();
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser || !conversationId) return;

    const unsubscribeUserRef = { current: null as (() => void) | null };

    const fetchOther = async () => {
      try {
        const cRef = doc(db, 'conversations', conversationId);
        const cSnap = await getDoc(cRef);
        let otherId: string | undefined;
        if (cSnap.exists()) {
          const participants = cSnap.data().participants as string[];
          otherId = participants.find(p => p !== currentUser.uid);
        }
        
        // Fallback: parse from conversationId which is of form uid1_uid2
        if (!otherId && conversationId.includes('_')) {
          otherId = conversationId.split('_').find(p => p !== currentUser.uid);
        }

        if (otherId) {
          const uRef = doc(db, 'users', otherId);
          unsubscribeUserRef.current = onSnapshot(uRef, (uSnap) => {
            if (uSnap.exists()) {
              setOtherUser({ uid: uSnap.id, ...uSnap.data() } as UserProfile);
            }
          });
        }
      } catch (err) {
        console.error("Error loading other user profile:", err);
      }
    };
    fetchOther();
    
    const q = query(
      collection(db, `conversations/${conversationId}/messages`),
      orderBy('createdAt', 'asc')
    );
    
    const unsubscribeMessages = onSnapshot(q, (snap) => {
      const msgs = snap.docs.map(d => ({ id: d.id, ...d.data() } as Message));
      setMessages(msgs);
      
      // Update read status for messages not sent by me and not read yet
      const batch = writeBatch(db);
      let batchCount = 0;
      snap.docs.forEach(d => {
        const data = d.data() as Message;
        if (data.senderId !== currentUser.uid && data.status === 'sent') {
          batch.update(d.ref, { status: 'read' });
          batchCount++;
        }
      });
      if (batchCount > 0) {
        // Mark conversation document last message as read
        batch.update(doc(db, 'conversations', conversationId), { lastMessageStatus: 'read' });
        batch.commit().catch(e => console.error("Batch update read status failed", e));
      }
    }, (error) => handleFirestoreError(error, OperationType.LIST, `conversations/${conversationId}/messages`));
    
    return () => {
      if (unsubscribeUserRef.current) unsubscribeUserRef.current();
      unsubscribeMessages();
    };
  }, [currentUser, conversationId]);

  const forceChatViewportReset = (scrollBehavior: ScrollBehavior = 'auto') => {
    const now = Date.now();
    if (now - lastViewportResetAtRef.current < 120) {
      return;
    }
    lastViewportResetAtRef.current = now;

    const isNativeIosWrapper = document.documentElement.classList.contains('clickin-ios-wrapper');

    // WKWebView owns the root viewport on iOS. Scrolling the document here can
    // leave the focused composer pinned near the top after the keyboard opens.
    if (!isNativeIosWrapper) {
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    }

    const scrollToBottom = () => {
      const container = messagesContainerRef.current;
      if (container) {
        container.scrollTo({
          top: container.scrollHeight,
          behavior: scrollBehavior,
        });
      }
    };

    scrollToBottom();
    requestAnimationFrame(() => {
      scrollToBottom();
    });
  };

  const queueInitialViewportReset = () => {
    initialResetTimersRef.current.forEach(window.clearTimeout);
    initialResetTimersRef.current = [];

    forceChatViewportReset('auto');

    [120].forEach((delay) => {
      const timerId = window.setTimeout(() => forceChatViewportReset('auto'), delay);
      initialResetTimersRef.current.push(timerId);
    });
  };

  const queueKeyboardAwareBottomScroll = () => {
    keyboardScrollTimersRef.current.forEach(window.clearTimeout);
    keyboardScrollTimersRef.current = [];

    [0, 90, 220, 380].forEach((delay) => {
      const timerId = window.setTimeout(() => {
        const container = messagesContainerRef.current;
        if (container) {
          container.scrollTop = container.scrollHeight;
        }
      }, delay);
      keyboardScrollTimersRef.current.push(timerId);
    });
  };

  useEffect(() => {
    hasStabilizedInitialLayoutRef.current = false;
    previousMessageCountRef.current = 0;
    lastViewportResetAtRef.current = 0;
    initialResetTimersRef.current.forEach(window.clearTimeout);
    initialResetTimersRef.current = [];
    keyboardScrollTimersRef.current.forEach(window.clearTimeout);
    keyboardScrollTimersRef.current = [];
  }, [conversationId]);

  useEffect(() => {
    if (!messages.length) {
      previousMessageCountRef.current = 0;
      return;
    }

    const isInitialLayout = !hasStabilizedInitialLayoutRef.current;
    const didAppendMessage = previousMessageCountRef.current > 0 && messages.length > previousMessageCountRef.current;

    if (isInitialLayout) {
      queueInitialViewportReset();
      hasStabilizedInitialLayoutRef.current = true;
    } else if (didAppendMessage) {
      forceChatViewportReset('smooth');
    }

    previousMessageCountRef.current = messages.length;
  }, [messages, conversationId]);

  useEffect(() => {
    const stabilizeViewport = () => {
      if (!hasStabilizedInitialLayoutRef.current) return;
      forceChatViewportReset('auto');
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        stabilizeViewport();
      }
    };

    const handleNativeViewportUpdate = (event: Event) => {
      const customEvent = event as CustomEvent<{ height?: number; keyboardVisible?: boolean }>;
      if (customEvent.detail?.keyboardVisible) {
        queueKeyboardAwareBottomScroll();
      } else {
        stabilizeViewport();
      }
    };

    window.addEventListener('pageshow', stabilizeViewport);
    window.addEventListener('clickin-native-viewport-changed', handleNativeViewportUpdate as EventListener);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('pageshow', stabilizeViewport);
      window.removeEventListener('clickin-native-viewport-changed', handleNativeViewportUpdate as EventListener);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      initialResetTimersRef.current.forEach(window.clearTimeout);
      initialResetTimersRef.current = [];
      keyboardScrollTimersRef.current.forEach(window.clearTimeout);
      keyboardScrollTimersRef.current = [];
    };
  }, []);

  const scrollToMessage = (msgId: string) => {
    const el = document.getElementById(`msg-${msgId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedMessageId(msgId);
      setTimeout(() => {
        setHighlightedMessageId(null);
      }, 2000);
    }
  };

  const sendMessage = async (audioBase64?: string, mediaBase64?: string) => {
    if (!currentUser || !conversationId) return;
    if (!text.trim() && !audioBase64 && !mediaBase64) return;
    
    try {
      const mRef = doc(collection(db, `conversations/${conversationId}/messages`));
      
      const payload: any = {
        senderId: currentUser.uid,
        status: 'sent',
        createdAt: serverTimestamp()
      };
      if (text.trim()) payload.text = text.trim();
      if (audioBase64) payload.audioData = audioBase64;
      if (mediaBase64) payload.mediaData = mediaBase64;
      
      if (replyingMessage) {
        payload.replyToText = replyingMessage.text || (replyingMessage.mediaData ? '📷 Photo' : replyingMessage.audioData ? '🎵 Voice' : 'Attachment');
        payload.replyToSenderName = replyingMessage.senderId === currentUser.uid ? 'themselves' : otherUser?.displayName || 'User';
        if (replyingMessage.id) {
          payload.replyToId = replyingMessage.id;
        }
      }
      
      await setDoc(mRef, payload);
      setText('');
      setReplyingMessage(null);
      setShowAiFeedback(false);
      setShowRateMyText(false);
      
      // Update conversation updatedAt and last message details for real-time list previews
      const cRef = doc(db, 'conversations', conversationId);
      const participants = conversationId.includes('_') ? conversationId.split('_') : [currentUser.uid];
      await setDoc(cRef, { 
        participants,
        updatedAt: serverTimestamp(),
        lastMessageText: text.trim() || '',
        lastMessageSenderId: currentUser.uid,
        lastMessageStatus: 'sent',
        lastMessageMediaData: mediaBase64 ? true : false,
        lastMessageAudioData: audioBase64 ? true : false,
      }, { merge: true });

      const messagePreview = text.trim() || (
        mediaBase64 ? '📷 Photo' : audioBase64 ? '🎵 Voice message' : 'New message'
      );
      void notifyRecipientDevice(messagePreview, mRef.id);
      
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `conversations/${conversationId}/messages`);
    }
  };

  const sendSticker = async (stickerId: string, stickerData: string) => {
    if (!currentUser || !conversationId) return;
    
    try {
      const mRef = doc(collection(db, `conversations/${conversationId}/messages`));
      
      const payload: any = {
        senderId: currentUser.uid,
        status: 'sent',
        createdAt: serverTimestamp(),
        stickerId,
        stickerData
      };
      
      await setDoc(mRef, payload);
      
      const cRef = doc(db, 'conversations', conversationId);
      const participants = conversationId.includes('_') ? conversationId.split('_') : [currentUser.uid];
      await setDoc(cRef, { 
        participants,
        updatedAt: serverTimestamp(),
        lastMessageText: "👾 Sticker",
        lastMessageSenderId: currentUser.uid,
        lastMessageStatus: 'sent',
        lastMessageMediaData: false,
        lastMessageAudioData: false,
      }, { merge: true });

      void notifyRecipientDevice('👾 Sticker', mRef.id);
      
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `conversations/${conversationId}/messages`);
    }
  };

  const blobToBase64 = (blob: Blob): Promise<string> => {
    return new Promise((resolve, _) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.readAsDataURL(blob);
    });
  };

  const compressImage = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;
          
          const MAX_DIM = 800; // Optimal width/height for chat preview so data stays small!
          if (width > MAX_DIM || height > MAX_DIM) {
            if (width > height) {
              height = Math.round((height * MAX_DIM) / width);
              width = MAX_DIM;
            } else {
              width = Math.round((width * MAX_DIM) / height);
              height = MAX_DIM;
            }
          }
          
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(e.target?.result as string);
            return;
          }
          
          ctx.drawImage(img, 0, 0, width, height);
          
          // Downsample to highly compressed JPG (keeps Base64 small & fast to write to Firestore!)
          const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
          resolve(dataUrl);
        };
        img.onerror = () => {
          reject(new Error("Failed to load image"));
        };
        img.src = e.target?.result as string;
      };
      reader.onerror = () => reject(new Error("Failed to read file"));
      reader.readAsDataURL(file);
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    try {
      if (file.type.startsWith('image/')) {
        // Compress image client-side to easily fit within Firestore's 1MB document limit
        const compressedBase64 = await compressImage(file);
        await sendMessage(undefined, compressedBase64);
      } else {
        // Stricter limits for uncompressible media types to avoid storage/Firestore size limit violations
        if (file.size > 700000) {
          alert("File too large. Only image files can be automatically compressed. Please keep video files under 700KB.");
          return;
        }
        const b64 = await blobToBase64(file);
        await sendMessage(undefined, b64);
      }
      setShowAttachments(false);
    } catch (err) {
      console.error("File processing failed:", err);
      alert("Failed to process the selected file.");
    }
  };

  const getAiFeedback = async () => {
    const trimmedText = text.trim();
    if (!trimmedText) return;
    
    if (currentUserProfile?.isPro !== true && currentUserProfile?.subscription?.status !== 'active') {
      setShowPaywallModal(true);
      return;
    }
    
    setShowAiFeedback(true);
    
    if (aiCache[trimmedText]) {
      setAiScore(aiCache[trimmedText].score);
      setAiFeedbackText(aiCache[trimmedText].feedback);
      setAiRewriteText(aiCache[trimmedText].rewrite);
      return;
    }

    setIsAiLoading(true);
    try {
      const res = await fetch('/api/rewrite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: trimmedText })
      });
      const data = await res.json();
      setAiScore(data.score);
      setAiFeedbackText(data.feedback);
      setAiRewriteText(data.rewrite);
      
      setAiCache(prev => ({
        ...prev,
        [trimmedText]: { score: data.score, feedback: data.feedback, rewrite: data.rewrite }
      }));
    } catch (err) {
      console.error(err);
      setAiFeedbackText('Failed to load feedback');
    } finally {
      setIsAiLoading(false);
    }
  };

  const applyRewrite = () => {
    if (aiRewriteText) {
      setText(aiRewriteText);
      setShowAiFeedback(false);
    }
  };

  const handleRateMyText = async () => {
    const trimmedText = text.trim();
    if (!trimmedText) return;

    if (currentUserProfile?.isPro !== true && currentUserProfile?.subscription?.status !== 'active') {
      setShowPaywallModal(true);
      return;
    }

    setShowRateMyText(true);

    if (rateCache[trimmedText]) {
      setRateTextRating(rateCache[trimmedText].rating);
      setRateTextExplanation(rateCache[trimmedText].explanation);
      return;
    }

    setIsRatingLoading(true);
    try {
      const res = await fetch('/api/rate-text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: trimmedText })
      });
      const data = await res.json();
      setRateTextRating(data.rating);
      setRateTextExplanation(data.explanation);

      setRateCache(prev => ({
        ...prev,
        [trimmedText]: { rating: data.rating, explanation: data.explanation }
      }));
    } catch (err) {
      console.error(err);
      setRateTextExplanation('Failed to generate rating.');
      setRateTextRating(5);
    } finally {
      setIsRatingLoading(false);
    }
  };

  const getMessageInsights = async (msgId: string, msgText: string) => {
    if (!msgText || msgInsights[msgId]) return;
    if (currentUserProfile?.isPro !== true && currentUserProfile?.subscription?.status !== 'active') {
      setShowPaywallModal(true);
      return;
    }
    setInsightsLoadingId(msgId);
    setIsInsightsLoading(true);
    try {
      const res = await fetch('/api/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: msgText })
      });
      const data = await res.json();
      setMsgInsights(prev => ({ 
        ...prev, 
        [msgId]: { 
          insights: data.insights, 
          suggestions: data.suggestions || [], 
          spaceAdvice: data.spaceAdvice || '' 
        } 
      }));
      // Loaded: auto-close the message features (popover/tap features)
      setActiveMessageId(null);
    } catch (err) {
      console.error(err);
    } finally {
      setIsInsightsLoading(false);
      setInsightsLoadingId(null);
    }
  };

  const handleGetSuggestedReplies = async (msgId: string, msgText: string) => {
    if (!msgText) return;
    setActiveMessageId(null); // Close the message actions popover
    
    if (currentUserProfile?.isPro !== true && currentUserProfile?.subscription?.status !== 'active') {
      setShowPaywallModal(true);
      return;
    }
    
    const existing = msgInsights[msgId];
    if (existing && existing.suggestions && existing.suggestions.length > 0) {
      setSuggestedRepliesMessage({
        id: msgId,
        text: msgText,
        suggestions: existing.suggestions
      });
      return;
    }
    
    setSuggestedRepliesMessage({
      id: msgId,
      text: msgText,
      suggestions: []
    });
    setLoadingSuggestionsId(msgId);
    
    try {
      const res = await fetch('/api/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: msgText })
      });
      const data = await res.json();
      
      const suggestions = data.suggestions || [];
      const insights = data.insights || "No insight generated.";
      const spaceAdvice = data.spaceAdvice || "";

      setMsgInsights(prev => ({
        ...prev,
        [msgId]: {
          insights,
          suggestions,
          spaceAdvice
        }
      }));

      setSuggestedRepliesMessage(prev => {
        if (prev && prev.id === msgId) {
          return {
            ...prev,
            suggestions
          };
        }
        return prev;
      });
    } catch (err) {
      console.error(err);
      setSuggestedRepliesMessage(null);
    } finally {
      setLoadingSuggestionsId(null);
    }
  };

  const handleReaction = async (msgId: string, emoji: string) => {
    if (!currentUser || !conversationId) return;
    try {
      const msgRef = doc(db, 'conversations', conversationId, 'messages', msgId);
      const msgDoc = messages.find(m => m.id === msgId);
      if (!msgDoc) return;
      
      const currentReactions = msgDoc.reactions || {};
      const newReactions = { ...currentReactions };
      
      if (newReactions[currentUser.uid] === emoji) {
        delete newReactions[currentUser.uid]; // Toggle off
      } else {
        newReactions[currentUser.uid] = emoji;
      }
      
      await updateDoc(msgRef, {
        reactions: newReactions
      });
      setActiveMessageId(null);
    } catch (error) {
      console.error("Error reacting to message:", error);
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];
      
      mediaRecorder.ondataavailable = e => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      
      mediaRecorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        // Check size (firestore 1MB limit for doc, base64 increases size by ~33%)
        if (blob.size > 700000) {
          alert('Audio recording is too long. Please keep it under 30 seconds.');
          return;
        }
        const url = URL.createObjectURL(blob);
        setVoiceBlob(blob);
        setVoicePreviewUrl(url);
      };
      
      mediaRecorder.start();
      setIsRecording(true);
      setRecordingTime(0);
      timerRef.current = setInterval(() => setRecordingTime(prev => prev + 1), 1000);
    } catch (e) {
      console.error("Microphone access denied or error", e);
      alert('Could not access microphone.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      setVoiceDuration(recordingTime || 1);
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current.stream.getTracks().forEach(t => t.stop());
      setIsRecording(false);
      clearInterval(timerRef.current);
    }
  };

  const toggleVoicePreviewPlayback = () => {
    if (!previewAudioRef.current) return;
    if (isVoicePlaying) {
      previewAudioRef.current.pause();
    } else {
      previewAudioRef.current.play().catch(e => console.error("Playback failed:", e));
    }
    setIsVoicePlaying(!isVoicePlaying);
  };

  const sendVoiceMsg = async () => {
    if (!voiceBlob) return;
    try {
      const b64 = await blobToBase64(voiceBlob);
      await sendMessage(b64);
      clearVoicePreview();
    } catch (err) {
      console.error("Failed to send voice preview:", err);
      alert("Error sending voice message.");
    }
  };

  const clearVoicePreview = () => {
    if (voicePreviewUrl) {
      URL.revokeObjectURL(voicePreviewUrl);
    }
    setVoiceBlob(null);
    setVoicePreviewUrl(null);
    setVoiceDuration(0);
    setIsVoicePlaying(false);
  };

  // Prevent accessing chat if not logged in
  if (!currentUser) return <Navigate to="/login" replace />;

  return (
    <div 
      className="chat-page flex-1 flex flex-col bg-white relative min-h-0 h-full"
      onClick={() => {
        setActiveMessageId(null);
        setShowAttachments(false);
        setShowAiFeedback(false);
        setShowRateMyText(false);
      }}
    >
      {/* Header */}
      <header className="h-20 bg-white border-b border-slate-200 px-4 md:px-6 shrink-0 flex items-center justify-between shadow-sm z-10 w-full animate-in fade-in duration-300">
        <div className="flex items-center gap-3">
          <Link to="/" className="md:hidden p-2 -ml-2 text-slate-500 hover:text-slate-700 bg-slate-50 rounded-xl">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </Link>
          {otherUser && (() => {
            const isOnline = isUserOnline(otherUser);
            const statusText = isOnline ? 'Active Now' : getLastSeenText(otherUser);
            return (
              <div className="flex items-center gap-3">
                <div className="relative">
                  <img 
                    src={otherUser.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(otherUser.displayName)}&background=f472b6&color=fff`} 
                    alt={otherUser.displayName} 
                    className={`w-10 h-10 rounded-full object-cover shadow-sm border border-slate-100 ${isOnline ? 'ring-2 ring-emerald-500 ring-offset-1' : ''}`} 
                  />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900 leading-tight">{otherUser.displayName}</h2>
                  <span className={`text-[10px] font-bold flex items-center gap-1 mt-0.5 ${isOnline ? 'text-green-500' : 'text-slate-400 font-medium'}`}>
                    {statusText}
                  </span>
                </div>
              </div>
            );
          })()}
        </div>

        {otherUser && (
          <Link
            to={`/c/${conversationId}/profile`}
            className="flex items-center gap-1.5 px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 hover:text-indigo-800 transition-all rounded-xl text-xs font-bold shadow-sm active:scale-95"
          >
            <BrainCircuit className="w-4 h-4 text-indigo-600 shrink-0" />
            <span className="hidden sm:inline">View Profile</span>
            <span className="sm:hidden">Profile</span>
          </Link>
        )}
      </header>
      
      {/* Messages */}
      <div 
        ref={messagesContainerRef}
        className="flex-1 overflow-y-auto overflow-x-hidden p-4 md:p-6 select-none relative" 
        onMouseDown={(e) => {
          if (e.button !== 0) return;
          const target = e.target as HTMLElement;
          if (target.closest('button') || target.closest('input') || target.closest('textarea') || target.closest('a') || target.closest('.cursor-pointer')) return;
          handleDragStart(e.clientX, e.clientY);
        }}
        onMouseMove={(e) => {
          if (dragStartRef.current !== null) {
            handleDragMove(e.clientX, e.clientY);
          }
        }}
        onMouseUp={handleDragEnd}
        onMouseLeave={handleDragEnd}
        onTouchStart={(e) => {
          const target = e.target as HTMLElement;
          if (target.closest('button') || target.closest('input') || target.closest('textarea') || target.closest('a') || target.closest('.cursor-pointer')) return;
          handleDragStart(e.touches[0].clientX, e.touches[0].clientY);
        }}
        onTouchMove={(e) => {
          if (dragStartRef.current !== null) {
            handleDragMove(e.touches[0].clientX, e.touches[0].clientY);
          }
        }}
        onTouchEnd={handleDragEnd}
        onTouchCancel={handleDragEnd}
        onClick={() => { 
          setActiveMessageId(null); 
          setShowAttachments(false); 
          setShowAiFeedback(false); 
          setShowRateMyText(false);
        }}
      >
        {messages.map((m, index) => {
          const isMine = m.senderId === currentUser.uid;
          const showPopover = activeMessageId === m.id;
          const isLastMsg = index === messages.length - 1;

          // Clustered grouping context
          const prevMsg = index > 0 ? messages[index - 1] : null;
          const isSameSender = prevMsg && prevMsg.senderId === m.senderId;

          // Day split context strings
          let showDayDivider = false;
          let dayDividerText = "";

          if (m.createdAt) {
            const currentMsgDate = m.createdAt.toDate();
            if (!prevMsg || !prevMsg.createdAt) {
              showDayDivider = true;
            } else {
              const prevMsgDate = prevMsg.createdAt.toDate();
              if (currentMsgDate.toDateString() !== prevMsgDate.toDateString()) {
                showDayDivider = true;
              }
            }

            if (showDayDivider) {
              const now = new Date();
              const diffTime = Math.abs(now.getTime() - currentMsgDate.getTime());
              const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
              const timeString = currentMsgDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

              if (currentMsgDate.toDateString() === now.toDateString()) {
                dayDividerText = `Today at ${timeString}`;
              } else {
                const yesterday = new Date(now);
                yesterday.setDate(now.getDate() - 1);
                if (currentMsgDate.toDateString() === yesterday.toDateString()) {
                  dayDividerText = `Yesterday at ${timeString}`;
                } else if (diffDays < 7) {
                  const weekday = currentMsgDate.toLocaleDateString([], { weekday: 'long' });
                  dayDividerText = `${weekday} at ${timeString}`;
                } else {
                  const dateStr = currentMsgDate.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
                  dayDividerText = `${dateStr}, ${timeString}`;
                }
              }
            }
          }

          // Spacing calculation based on message cluster
          const isOldFromPrev = prevMsg && m.createdAt && prevMsg.createdAt && (m.createdAt.toDate().getTime() - prevMsg.createdAt.toDate().getTime() > 180000); // 3 minutes
          const spacingClass = (isSameSender && !isOldFromPrev && !showDayDivider) ? "mt-1" : "mt-4";

          return (
            <div key={m.id} className="w-full flex flex-col">
              {/* Day divider separator styled beautifully like Facebook Messenger */}
              {showDayDivider && dayDividerText && (
                <div className="flex justify-center my-4 select-none animate-in fade-in duration-300">
                  <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase bg-slate-50 px-3 py-1 rounded-full border border-slate-100/50">
                    {dayDividerText}
                  </span>
                </div>
              )}

              <div 
                id={`msg-${m.id}`}
                style={{ 
                  transform: `translateX(${dragOffset}px)`,
                  transition: dragStartRef.current !== null ? 'none' : 'transform 300ms cubic-bezier(0.16, 1, 0.3, 1)'
                }}
                className={cn(
                  "flex items-end gap-2 relative rounded-2xl p-0.5 select-none w-full transition-transform ease-out duration-100", 
                  highlightedMessageId === m.id ? "bg-indigo-100/40 scale-[1.01] ring-2 ring-indigo-500/10 z-10" : "",
                  isMine ? "flex-row-reverse" : "",
                  spacingClass
                )}
              >
                {!isMine && otherUser && (
                  isSameSender && !isOldFromPrev && !showDayDivider ? (
                    <div className="w-7 shrink-0" /> // Invisible spacer to line up bubbles perfectly
                  ) : (
                    <img 
                      src={otherUser.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(otherUser.displayName)}&background=f472b6&color=fff`} 
                      className="w-7 h-7 rounded-full object-cover shrink-0 select-none shadow-xs" 
                      alt="" 
                    />
                  )
                )}

                <div className={cn("max-w-[70%] flex flex-col relative", isMine ? "items-end ml-auto" : "items-start mr-auto")}>
                  {showPopover && (
                    <div className={cn(
                      "absolute bottom-full mb-2 z-20 flex flex-col sm:flex-row items-center gap-2 sm:gap-1.5 bg-white shadow-xl border border-slate-100 rounded-2xl sm:rounded-full p-2 sm:px-2.5 sm:py-1 animate-in slide-in-from-bottom-2 whitespace-nowrap shrink-0",
                      isMine ? "right-0 sm:right-4" : "left-0 sm:left-4"
                    )}>
                      {/* AI Features (Insights & Suggestions) */}
                      <div className="flex items-center gap-1.5">
                        <button 
                          onClick={(e) => { e.stopPropagation(); getMessageInsights(m.id, m.text || ''); }} 
                          className="flex items-center gap-1 bg-blue-50 text-blue-700 hover:bg-blue-100 px-2.5 py-1 rounded-full text-xs font-semibold transition-colors shrink-0 cursor-pointer"
                        >
                          <BrainCircuit className="w-3.5 h-3.5" /> Insights
                        </button>
                        {!isMine && m.text && (
                          <>
                            <div className="w-px h-4 bg-slate-200"></div>
                            <button 
                              onClick={(e) => { e.stopPropagation(); handleGetSuggestedReplies(m.id, m.text || ''); }} 
                              className="flex items-center gap-1 bg-amber-50 text-amber-700 hover:bg-amber-100 px-2.5 py-1 rounded-full text-xs font-semibold transition-colors shrink-0 cursor-pointer"
                            >
                              <Sparkles className="w-3.5 h-3.5 text-amber-500 animate-pulse" /> Suggestions
                            </button>
                          </>
                        )}
                      </div>

                      <div className="hidden sm:block w-px h-4 bg-slate-200"></div>

                      {/* Messaging Controls & Reactions */}
                      <div className="flex items-center gap-2 sm:gap-1.5">
                        <button 
                          onClick={(e) => { 
                            e.stopPropagation(); 
                            setReplyingMessage(m); 
                            setActiveMessageId(null); 
                          }} 
                          className="text-xs font-medium text-slate-600 hover:text-slate-900 px-1.5 py-0.5 transition-colors cursor-pointer"
                        >
                          Reply
                        </button>
                        <button onClick={() => { navigator.clipboard.writeText(m.text || ''); setActiveMessageId(null); }} className="text-xs font-medium text-slate-600 hover:text-slate-900 px-1.5 py-0.5 transition-colors cursor-pointer">Copy</button>
                        <div className="w-px h-4 bg-slate-200"></div>
                        <button onClick={(e) => { e.stopPropagation(); handleReaction(m.id, '👍'); }} className="text-md hover:scale-125 transition-transform cursor-pointer">👍</button>
                        <button onClick={(e) => { e.stopPropagation(); handleReaction(m.id, '❤️'); }} className="text-md hover:scale-125 transition-transform cursor-pointer">❤️</button>
                        <button onClick={(e) => { e.stopPropagation(); handleReaction(m.id, '😂'); }} className="text-md hover:scale-125 transition-transform cursor-pointer">😂</button>
                        <div className="relative flex items-center">
                          <button 
                            onClick={(e) => { 
                              e.stopPropagation(); 
                              setShowMoreEmojisMsgId(showMoreEmojisMsgId === m.id ? null : m.id); 
                            }} 
                            className="text-slate-400 hover:text-slate-600 p-1 rounded-full hover:bg-slate-100 transition-colors flex items-center justify-center cursor-pointer"
                            title="More Reactions"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          {showMoreEmojisMsgId === m.id && (
                            <div className="absolute bottom-full mb-2 right-0 bg-white border border-slate-100 shadow-2xl rounded-xl p-1.5 flex items-center gap-2 animate-in fade-in slide-in-from-bottom-1 z-30">
                              {['😮', '😢', '😡', '👏', '🔥', '🎉', '🙏'].map(emoji => (
                                <button 
                                  key={emoji}
                                  onClick={(e) => { 
                                    e.stopPropagation(); 
                                    handleReaction(m.id, emoji); 
                                    setShowMoreEmojisMsgId(null);
                                    setActiveMessageId(null);
                                  }} 
                                  className="text-md hover:scale-125 transition-transform cursor-pointer"
                                >
                                  {emoji}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {m.stickerId ? (
                    <div 
                      onClick={(e) => { e.stopPropagation(); setActiveMessageId(showPopover ? null : m.id); }}
                      className="cursor-pointer hover:scale-100 active:scale-95 transition-all duration-100 py-1 max-w-[112px]"
                    >
                      {m.stickerData?.trim().startsWith('<svg') ? (
                        <div 
                          className="w-24 h-24 object-contain bg-transparent select-none [&_svg]:w-full [&_svg]:h-full"
                          dangerouslySetInnerHTML={{ __html: m.stickerData }} 
                        />
                      ) : (
                        <img 
                          src={m.stickerData} 
                          alt="Sticker" 
                          className="w-24 h-24 object-contain bg-transparent rounded-xl select-none" 
                        />
                      )}
                    </div>
                  ) : (
                    <div 
                      onClick={(e) => { e.stopPropagation(); setActiveMessageId(showPopover ? null : m.id); }}
                      className={cn(
                        "py-1.5 px-3 md:py-2 md:px-3 text-xs md:text-sm shadow-xs cursor-pointer transition-all active:scale-[0.98] relative", 
                        isMine 
                          ? "bg-indigo-600 text-white rounded-2xl rounded-br-sm shadow-indigo-100/50" 
                          : "bg-white border border-slate-200 text-slate-850 rounded-2xl rounded-bl-sm hover:bg-slate-50"
                      )}
                    >
                      {m.replyToText && (
                        <div 
                          onClick={(e) => {
                            if (m.replyToId) {
                              e.stopPropagation();
                              scrollToMessage(m.replyToId);
                            }
                          }}
                          className={cn(
                            "mb-1.5 p-1 px-2 rounded-lg border-l-2 text-[9px] truncate max-w-xs text-left transition-all",
                            m.replyToId ? "cursor-pointer hover:opacity-80 active:scale-[0.98]" : "",
                            isMine ? "border-white/50 text-indigo-100 bg-white/10" : "border-slate-400 text-slate-500 bg-slate-50"
                          )}
                          title={m.replyToId ? "Click to jump to original message" : undefined}
                        >
                          <span className="truncate italic block opacity-90 text-[9px]">
                            {m.replyToText}
                          </span>
                        </div>
                      )}
                      {m.mediaData && (
                        m.mediaData.startsWith('data:video/') ? (
                          <video src={m.mediaData} controls className="rounded-xl max-w-full max-h-48 mb-1 shadow-sm" />
                        ) : (
                          <img src={m.mediaData} alt="attachment" className="rounded-xl max-w-full mb-1 shadow-sm max-h-48" />
                        )
                      )}
                      {m.audioData && (
                        <AudioPlayer data={m.audioData} isMine={isMine} />
                      )}
                      {m.text && <p className={cn("leading-relaxed", m.audioData || m.mediaData ? "mt-1" : "")}>{m.text}</p>}
                    </div>
                  )}
                  {m.reactions && Object.keys(m.reactions).length > 0 && (
                    <div className={cn(
                      "flex items-center gap-0.5 bg-white shadow-sm border border-slate-100 rounded-full px-1.5 py-0.5 mt-[-10px] z-10 w-fit",
                      isMine ? "mr-1 self-end" : "ml-1 self-start"
                    )}>
                      {Array.from(new Set(Object.values(m.reactions))).map((emoji, idx) => (
                        <span key={idx} className="text-[10px] leading-none">{emoji}</span>
                      ))}
                      {Object.keys(m.reactions).length > 1 && (
                        <span className="text-[9px] font-bold text-slate-500 ml-0.5">{Object.keys(m.reactions).length}</span>
                      )}
                    </div>
                  )}

                  {/* Insights Loading State */}
                  {insightsLoadingId === m.id && (
                    <div className="mt-1 p-2 bg-blue-50/50 rounded-xl border border-blue-100/30 max-w-sm text-[10px] text-blue-700 animate-pulse flex items-center gap-1 self-start">
                      <Loader2 className="w-3 h-3 animate-spin text-indigo-500" />
                      <span>insights...</span>
                    </div>
                  )}

                  {/* Substantive AI Insights Box with Coach Suggestions & View More Action */}
                  {msgInsights[m.id] && (
                    <div className={cn("mt-1 p-2.5 bg-blue-50/95 rounded-2xl border border-blue-100 max-w-xs text-[11px] text-blue-950 animate-in fade-in slide-in-from-top-2 text-left shadow-sm", isMine ? "ml-auto" : "mr-auto")}>
                      <p className="flex items-center gap-1 font-bold text-blue-700 mb-0.5">
                        <BrainCircuit className="w-3 h-3 animate-pulse" /> AI Insight
                      </p>
                      <p className="opacity-90 leading-relaxed text-[10px]">{msgInsights[m.id].insights}</p>
                      <div className="mt-1.5 pt-1.5 border-t border-blue-100/40">
                        <button 
                          onClick={(e) => { 
                            e.stopPropagation(); 
                            setSelectedInsight({ msgId: m.id, text: m.text || '', insight: msgInsights[m.id] }); 
                          }} 
                          className="text-[9px] font-bold text-blue-600 hover:text-blue-800 bg-blue-100/40 hover:bg-blue-100/80 px-2 py-0.5 rounded transition-all cursor-pointer"
                        >
                          Coached Replies &rarr;
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Redundant persistent timestamps are removed to match Messenger layout, but we keep an elegant mini delivery receipt */}
                  {isLastMsg && isMine && (
                    <div className="flex items-center gap-1 mt-1 mr-1 self-end text-[9px] text-slate-400 font-extrabold uppercase tracking-wider select-none animate-in fade-in duration-300">
                      <span>{m.status === 'read' ? 'Read' : 'Delivered'}</span>
                      <span className={cn("shrink-0", m.status === 'read' ? "text-indigo-500" : "text-slate-300")}>
                        {m.status === 'read' ? <CheckCheck className="w-3 h-3" strokeWidth={3} /> : <Check className="w-3 h-3" strokeWidth={3} />}
                      </span>
                    </div>
                  )}
                </div>

                {/* iMessage slide-in revealed timestamps in horizontal alignment offset */}
                <div className="chat-swipe-timestamp absolute right-[-108px] top-1/2 -translate-y-1/2 flex w-[104px] justify-end opacity-70 select-none pointer-events-none pr-2 text-right">
                  <span className="text-[10px] text-slate-500 font-extrabold tracking-wider whitespace-nowrap font-mono">
                    {m.createdAt ? new Date(m.createdAt.toDate()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      {/* Input Form optimized specifically to match Facebook Messenger sizing */}
      <footer 
        onClick={(e) => e.stopPropagation()} 
        className="chat-composer-footer bg-white p-2 md:p-3.5 border-t border-slate-100 relative z-30 shrink-0"
      >
        {showStickers && (
          <div className="mb-3.5 max-w-4xl mx-auto">
            <StickersPanel
              currentUser={currentUser}
              onSelectSticker={(id, imgData) => {
                sendSticker(id, imgData);
                setShowStickers(false);
              }}
              onClose={() => setShowStickers(false)}
            />
          </div>
        )}

        {replyingMessage && (
          <div className="mb-2 max-w-4xl mx-auto bg-slate-50 border border-slate-200/60 rounded-xl p-2 px-3 flex items-center justify-between text-xs animate-in slide-in-from-bottom-2 text-left">
            <div className="flex flex-col border-l-2 border-indigo-500 pl-2 overflow-hidden">
              <span className="font-extrabold text-[9px] text-indigo-600 uppercase tracking-wider block">
                Replying to {replyingMessage.senderId === currentUser.uid ? 'yourself' : otherUser?.displayName || 'User'}
              </span>
              <span className="truncate max-w-[280px] md:max-w-md mt-0.5 text-slate-600 font-medium font-sans">
                {replyingMessage.text || (replyingMessage.mediaData ? '📷 Photo' : replyingMessage.audioData ? '🎵 Voice message' : 'Attachment')}
              </span>
            </div>
            <button 
              type="button" 
              onClick={() => setReplyingMessage(null)}
              className="p-1 hover:bg-slate-200 text-slate-400 hover:text-slate-600 rounded-full transition-all shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        
        {showAiFeedback && (
          <div 
            onClick={(e) => e.stopPropagation()} 
            className="absolute bottom-[calc(100%+8px)] left-2 right-2 md:left-auto md:right-4 bg-white border border-slate-100 rounded-2xl p-4 shadow-2xl md:w-[380px] animate-in slide-in-from-bottom-4 max-h-[60vh] overflow-y-auto z-40"
          >
            <div className="flex items-center justify-between mb-3 sticky top-0 bg-white pb-1.5 z-10 border-b border-slate-50">
              <h4 className="font-bold flex items-center gap-1.5 text-slate-900 text-sm">
                <Wand2 className="w-4 h-4 text-indigo-500 animate-pulse" /> AI Rewriter
              </h4>
              <button 
                onClick={() => setShowAiFeedback(false)} 
                className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-50 rounded-full transition-all"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {isAiLoading ? (
              <div className="py-8 flex flex-col items-center justify-center text-indigo-500 space-y-2">
                <BrainCircuit className="w-8 h-8 animate-spin text-indigo-500" />
                <p className="text-xs font-semibold text-indigo-600 animate-pulse">Analyzing text tone...</p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between bg-slate-50 px-3 py-2 rounded-xl border border-slate-100">
                  <span className="text-xs text-slate-600 font-semibold">Message Clarity</span>
                  <div className={cn(
                    "text-xs font-black px-2 py-0.5 rounded-full",
                    aiScore && aiScore >= 80 ? "bg-green-100 text-green-700" : 
                    aiScore && aiScore >= 60 ? "bg-yellow-100 text-yellow-700" : "bg-red-100 text-red-700"
                  )}>
                    {aiScore}/100
                  </div>
                </div>
                
                <div className="space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider ml-0.5">Tone Feedback</span>
                  <div className="bg-slate-50/60 p-3 rounded-xl text-xs leading-relaxed text-slate-700 border border-slate-100">
                    {aiFeedbackText}
                  </div>
                </div>

                {aiRewriteText && (
                  <div className="space-y-1 pt-1">
                    <span className="text-[10px] font-bold text-indigo-500 uppercase tracking-wider ml-0.5">Suggested Rewrite</span>
                    <div className="bg-indigo-50/60 border border-indigo-100/80 p-3 rounded-xl flex flex-col gap-2">
                      <p className="text-xs leading-relaxed text-indigo-950 font-medium">{aiRewriteText}</p>
                      <div className="flex justify-end">
                        <button 
                          onClick={applyRewrite} 
                          className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[10px] font-bold shadow-md shadow-indigo-600/15 active:scale-95 transition-all"
                        >
                          Apply Rewrite
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {showRateMyText && (
          <div 
            onClick={(e) => e.stopPropagation()} 
            className="absolute bottom-[calc(100%+8px)] left-2 right-2 md:left-auto md:right-4 bg-white border border-slate-100 rounded-2xl p-4 shadow-2xl md:w-[350px] animate-in slide-in-from-bottom-4 z-40"
          >
            <div className="flex items-center justify-between mb-3 border-b border-slate-50 pb-2">
              <h4 className="font-bold flex items-center gap-1.5 text-slate-900 text-sm">
                <Gauge className="w-4 h-4 text-emerald-500 animate-pulse" /> Rate My Text
              </h4>
              <button 
                onClick={() => setShowRateMyText(false)} 
                className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-50 rounded-full transition-all"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {isRatingLoading ? (
              <div className="py-8 flex flex-col items-center justify-center text-emerald-500 space-y-2">
                <Loader2 className="w-8 h-8 animate-spin text-emerald-500" />
                <p className="text-xs font-semibold text-emerald-600 animate-pulse">Rating text quality...</p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between bg-slate-50 px-3 py-2 rounded-xl border border-slate-100">
                  <span className="text-xs text-slate-600 font-semibold">Overall Communication Score</span>
                  <div className={cn(
                    "text-lg font-black px-3 py-0.5 rounded-full",
                    rateTextRating && rateTextRating <= 2 ? "bg-red-50 text-red-600 border border-red-100" :
                    rateTextRating && rateTextRating <= 4 ? "bg-orange-50 text-orange-600 border border-orange-100" :
                    rateTextRating && rateTextRating <= 5 ? "bg-amber-50 text-amber-600 border border-amber-100" :
                    rateTextRating && rateTextRating <= 7 ? "bg-lime-50 text-lime-600 border border-lime-100" :
                    "bg-emerald-50 text-emerald-600 border border-emerald-100"
                  )}>
                    {rateTextRating}/10
                  </div>
                </div>

                {/* Segmented rating bar working its way up */}
                <div className="space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider ml-0.5">Rating Scale</span>
                  <div className="flex items-center gap-1 h-3.5 my-1.5 bg-slate-50 p-1 rounded-lg border border-slate-100/50">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((idx) => {
                      let segmentColor = "bg-slate-200/70";
                      if (rateTextRating && idx <= rateTextRating) {
                        if (idx === 1) segmentColor = "bg-red-500";
                        else if (idx === 2) segmentColor = "bg-orange-600";
                        else if (idx === 3) segmentColor = "bg-orange-500";
                        else if (idx === 4) segmentColor = "bg-amber-600";
                        else if (idx === 5) segmentColor = "bg-amber-500";
                        else if (idx === 6) segmentColor = "bg-lime-600";
                        else if (idx === 7) segmentColor = "bg-lime-500";
                        else if (idx === 8) segmentColor = "bg-emerald-500";
                        else if (idx === 9) segmentColor = "bg-green-600";
                        else if (idx === 10) segmentColor = "bg-emerald-600";
                      }
                      return (
                        <div 
                          key={idx} 
                          className={cn(
                            "flex-1 h-full rounded-md transition-all duration-500",
                            segmentColor,
                            rateTextRating && idx === rateTextRating ? "ring-2 ring-indigo-500/25 scale-y-110" : ""
                          )}
                          title={`Level ${idx}`}
                        />
                      );
                    })}
                  </div>
                </div>
                
                <div className="space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider ml-0.5">AI Insights</span>
                  <div className="bg-slate-50/60 p-3 rounded-xl text-xs leading-relaxed text-slate-700 border border-slate-100">
                    {rateTextExplanation}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      
        {voicePreviewUrl ? (
          <div className="flex items-center space-x-3 bg-indigo-50 text-indigo-900 p-1.5 rounded-2xl px-4 border border-indigo-100 max-w-4xl mx-auto h-12 w-full animate-in slide-in-from-bottom duration-250">
            <span className="text-[10px] uppercase font-bold text-indigo-600 bg-indigo-100/60 px-2 py-0.5 rounded-full shrink-0">
              Voice Preview
            </span>
            <button 
              type="button"
              onClick={toggleVoicePreviewPlayback} 
              className="p-1.5 bg-indigo-600 text-white rounded-full hover:bg-indigo-700 transition-colors shrink-0 flex items-center justify-center shadow-sm"
              title={isVoicePlaying ? "Pause preview" : "Play preview"}
            >
              {isVoicePlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current ml-0.5" />}
            </button>
            <div className="flex-1 max-w-[150px] md:max-w-[240px]">
              {/* Animated visualizer matching play state */}
              <div className="flex items-center justify-between h-4 space-x-0.5">
                 {[...Array(isMobile ? 8 : 16)].map((_, i) => (
                   <div 
                     key={i} 
                     className={cn(
                       "w-1 rounded-full bg-indigo-400 transition-all duration-300", 
                       isVoicePlaying ? "animate-pulse" : ""
                     )} 
                     style={{ 
                       height: isVoicePlaying ? `${Math.max(20, Math.random() * 100)}%` : '40%',
                     }}
                   ></div>
                 ))}
              </div>
            </div>
            <span className="font-mono text-xs text-indigo-700 font-bold shrink-0">
              {Math.floor(voiceDuration / 60)}:{(voiceDuration % 60).toString().padStart(2, '0')}
            </span>
            <div className="flex-1"></div>
            
            {/* Delete/Cancel Button */}
            <button 
              type="button" 
              onClick={clearVoicePreview} 
              className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors rounded-full"
              title="Discard recording"
            >
              <X className="w-4.5 h-4.5" />
            </button>
            
            {/* Send Button */}
            <button 
              type="button"
              onClick={sendVoiceMsg} 
              className="p-1.5 bg-green-600 text-white rounded-full hover:bg-green-700 transition-colors shrink-0 flex items-center justify-center shadow-sm"
              title="Send recording"
            >
              <Send className="w-3.5 h-3.5 ml-0.5" />
            </button>
            
            <audio 
              ref={previewAudioRef} 
              src={voicePreviewUrl} 
              onEnded={() => setIsVoicePlaying(false)} 
              className="hidden"
            />
          </div>
        ) : isRecording ? (
          <div className="flex items-center space-x-3 bg-red-50 text-red-600 p-1.5 rounded-xl px-3 border border-red-100/50 max-w-4xl mx-auto h-9">
            <div className="w-2 h-2 rounded-full bg-red-600 animate-pulse"></div>
            <span className="font-mono text-xs">{Math.floor(recordingTime / 60)}:{(recordingTime % 60).toString().padStart(2, '0')}</span>
            <div className="flex-1"></div>
            <button onClick={stopRecording} className="p-1 bg-red-600 text-white rounded-lg hover:bg-red-700">
              <Square className="w-4 h-4 fill-current" />
            </button>
          </div>
        ) : (
          <form 
            onSubmit={(e) => { e.preventDefault(); sendMessage(); }} 
            className="flex items-center gap-2 max-w-4xl mx-auto"
          >
            <div className="relative shrink-0 flex items-center">
              <button 
                type="button"
                onClick={() => setShowAttachments(!showAttachments)}
                className="w-8 h-8 flex items-center justify-center bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-700 transition-all rounded-full"
              >
                <Plus className="w-4.5 h-4.5" />
              </button>
              
              {showAttachments && (
                <div className="absolute bottom-full mb-2 left-0 bg-white border border-slate-100 rounded-2xl p-1 shadow-xl flex flex-col gap-0.5 w-44 animate-in slide-in-from-bottom-2">
                  <button 
                    type="button" 
                    onClick={() => {
                      if (!text.trim()) {
                        alert("Please type a message first to get tone feedback.");
                      } else {
                        getAiFeedback();
                      }
                      setShowAttachments(false);
                    }} 
                    className="w-full flex items-center gap-2 px-3 py-2 hover:bg-indigo-50 rounded-xl text-indigo-700 text-xs font-semibold transition-colors"
                  >
                    <Wand2 className="w-4 h-4 text-indigo-500" /> Get Feedback
                  </button>
                  <button 
                    type="button" 
                    onClick={() => {
                      if (!text.trim()) {
                        alert("Please type a message first to get a rating.");
                      } else {
                        handleRateMyText();
                      }
                      setShowAttachments(false);
                    }} 
                    className="w-full flex items-center gap-2 px-3 py-2 hover:bg-emerald-50 rounded-xl text-emerald-700 text-xs font-semibold transition-colors"
                  >
                    <Gauge className="w-4 h-4 text-emerald-500" /> Rate My Text
                  </button>
                  <button type="button" onClick={() => fileInputRef.current?.click()} className="w-full flex items-center gap-2 px-3 py-2 hover:bg-slate-50 rounded-xl text-slate-700 text-xs font-semibold transition-colors">
                    <ImageIcon className="w-4 h-4 text-indigo-500" /> Photo Library
                  </button>
                  <button 
                    type="button" 
                    onClick={() => {
                      setCameraInitialMode('photo');
                      setIsCameraOpen(true);
                      setShowAttachments(false);
                    }} 
                    className="w-full flex items-center gap-2 px-3 py-2 hover:bg-slate-50 rounded-xl text-slate-700 text-xs font-semibold transition-colors"
                  >
                    <Camera className="w-4 h-4 text-blue-500" /> Take Photo
                  </button>
                  <button 
                    type="button" 
                    onClick={() => {
                      setCameraInitialMode('video');
                      setIsCameraOpen(true);
                      setShowAttachments(false);
                    }} 
                    className="w-full flex items-center gap-2 px-3 py-2 hover:bg-slate-50 rounded-xl text-slate-700 text-xs font-semibold transition-colors"
                  >
                    <Video className="w-4 h-4 text-purple-500" /> Take Video
                  </button>
                  <button type="button" onClick={() => { setShowStickers(true); setShowAttachments(false); }} className="w-full flex items-center gap-2 px-3 py-2 hover:bg-slate-50 rounded-xl text-slate-700 text-xs font-semibold transition-colors">
                    <Smile className="w-4 h-4 text-amber-500" /> Stickers
                  </button>
                </div>
              )}
            </div>
            
            <input type="file" accept="image/*,video/*" ref={fileInputRef} onChange={handleFileChange} className="hidden" />

            {/* Tight, compact main input wrapper - styled exactly like Messenger */}
            <div className="flex-1 bg-slate-100 rounded-full py-0.5 px-3 flex items-center border border-slate-200/50 focus-within:ring-2 focus-within:ring-indigo-500/20 focus-within:bg-white transition-all">
              <textarea 
                value={text}
                onChange={e => setText(e.target.value)}
                placeholder="Type a message..."
                rows={1}
                style={{ minHeight: isMobile ? '32px' : '36px' }}
                className="flex-1 bg-transparent border-none px-1 py-1.5 focus:ring-0 text-base md:text-sm resize-none text-slate-800 outline-none w-full"
                onFocus={() => {
                  setShowAttachments(false);
                  setShowStickers(false);
                  setShowAiFeedback(false);
                  setShowRateMyText(false);
                  setActiveMessageId(null);
                  setShowMoreEmojisMsgId(null);
                  setSelectedInsight(null);
                  queueKeyboardAwareBottomScroll();
                  if (!document.documentElement.classList.contains('clickin-ios-wrapper')) {
                    window.setTimeout(() => forceChatViewportReset('auto'), 40);
                  }
                }}
                onClick={(e) => {
                  setShowAttachments(false);
                  setShowStickers(false);
                  setShowAiFeedback(false);
                  setShowRateMyText(false);
                  setActiveMessageId(null);
                  setShowMoreEmojisMsgId(null);
                  setSelectedInsight(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
              />
              <div className="flex items-center gap-0.5 shrink-0 pl-1">
                {text.trim() && (
                  <button type="button" onClick={getAiFeedback} className="p-1.5 text-indigo-500 hover:bg-indigo-50 transition-colors rounded-full" title="AI Rewrite">
                    <Wand2 className="w-4.5 h-4.5" />
                  </button>
                )}
                {!text.trim() && (
                  <button type="button" onClick={startRecording} className="p-1.5 text-slate-400 hover:text-indigo-500 hover:bg-slate-200/50 transition-colors rounded-full">
                    <Mic className="w-4.5 h-4.5" />
                  </button>
                )}
              </div>
            </div>
            
            <button 
              type="submit" 
              disabled={!text.trim() && !fileInputRef.current} 
              className="w-8 h-8 flex items-center justify-center bg-indigo-600 text-white rounded-full hover:bg-indigo-700 disabled:opacity-40 hover:scale-100 active:scale-95 transition-all shrink-0"
            >
              <Send className="w-3.5 h-3.5 ml-0.5" />
            </button>
          </form>
        )}
      </footer>

      {/* Paywall Modal */}
      {showPaywallModal && (
        <div 
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in duration-200"
          onClick={() => setShowPaywallModal(false)}
        >
          <div 
            className="bg-white rounded-[2rem] shadow-2xl max-w-sm w-full p-6 text-center animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-16 h-16 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <Lock className="w-8 h-8 text-indigo-600" />
            </div>
            <h3 className="text-xl font-bold text-slate-800 mb-2">ClickdIn Pro Required</h3>
            <p className="text-sm text-slate-500 mb-6 font-medium">This feature requires an active ClickdIn Pro subscription. Upgrade to access AI insights, smart rewrites, and relationship coaching.</p>
            <div className="flex flex-col gap-3">
              <Link 
                to="/settings?category=payment"
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 rounded-xl transition-all flex justify-center items-center"
              >
                Upgrade Now
              </Link>
              <button 
                onClick={() => setShowPaywallModal(false)}
                className="text-slate-500 text-sm font-semibold py-2 hover:text-slate-800"
              >
                Not right now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Advanced coaching / relationship Space advice popup modal */}
      {selectedInsight && (
        <div 
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in duration-200"
          onClick={() => setSelectedInsight(null)}
        >
          <div 
            className="bg-white rounded-[2rem] shadow-2xl max-w-md w-full max-h-[80vh] overflow-y-auto flex flex-col p-5 md:p-6 animate-in zoom-in-95 duration-200 text-left"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4 shrink-0">
              <div className="flex items-center gap-1.5 text-blue-600">
                <BrainCircuit className="w-4.5 h-4.5" />
                <h3 className="font-extrabold text-base text-slate-900">AI Relationship Coach</h3>
              </div>
              <button 
                onClick={() => setSelectedInsight(null)}
                className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-50 rounded-full transition-all"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-y-auto space-y-5 pr-0.5 text-left">
              {/* Original Message */}
              <div className="bg-slate-50 rounded-xl p-3 border border-slate-100">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Message Analyzed</span>
                <p className="text-slate-700 text-xs leading-relaxed font-semibold italic">"{selectedInsight.text}"</p>
              </div>

              {/* Space Advice Section */}
              <div className="space-y-1.5">
                <h4 className="font-bold text-slate-800 text-xs flex items-center gap-1">
                  🛡️ Relationship space advice
                </h4>
                <div className="bg-amber-50/60 border border-amber-100 p-3.5 rounded-xl text-xs text-yellow-950 leading-relaxed font-medium">
                  {selectedInsight.insight.spaceAdvice}
                </div>
              </div>

              {/* Coach-Recommended Replies */}
              <div className="space-y-2.5">
                <h4 className="font-bold text-slate-800 text-xs flex items-center gap-1">
                  💬 Mature suggested responses
                </h4>
                <div className="space-y-2.5">
                  {selectedInsight.insight.suggestions.map((suggestion, idx) => (
                    <div 
                      key={idx} 
                      className="group bg-indigo-50/40 border border-indigo-100/50 p-3.5 rounded-xl flex flex-col gap-1.5 hover:border-indigo-200 transition-colors"
                    >
                      <div className="flex justify-between items-center">
                        <span className="text-[10px] font-bold text-indigo-600 bg-indigo-100/60 px-2 py-0.5 rounded-full">
                          {suggestion.type}
                        </span>
                        <button 
                          onClick={() => {
                            setText(suggestion.reply);
                            setSelectedInsight(null);
                          }}
                          className="text-[10px] text-indigo-700 font-bold hover:text-indigo-900 flex items-center gap-0.5"
                        >
                          Use reply &rarr;
                        </button>
                      </div>
                      <p className="text-slate-800 text-xs leading-relaxed font-semibold">
                        "{suggestion.reply}"
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="border-t border-slate-100 pt-3 mt-5 flex justify-end shrink-0">
              <button 
                onClick={() => setSelectedInsight(null)} 
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold rounded-lg text-xs transition-colors active:scale-95"
              >
                Close Coaching
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Suggested Replies Popup Modal */}
      {suggestedRepliesMessage && (
        <div 
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in duration-200"
          onClick={() => setSuggestedRepliesMessage(null)}
        >
          <div 
            className="bg-white rounded-[1.5rem] shadow-2xl max-w-sm w-full max-h-[80vh] overflow-y-auto flex flex-col p-5 animate-in zoom-in-95 duration-200 text-left"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4 shrink-0">
              <div className="flex items-center gap-1.5 text-amber-600">
                <Sparkles className="w-4 h-4 text-amber-500 animate-pulse" />
                <h3 className="font-extrabold text-base text-slate-900">Suggested Replies</h3>
              </div>
              <button 
                onClick={() => setSuggestedRepliesMessage(null)}
                className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-50 rounded-full transition-all"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-y-auto space-y-4 pr-0.5 text-left">
              {/* Original Message */}
              <div className="bg-slate-50 rounded-xl p-3 border border-slate-100 mb-2">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Received Message</span>
                <p className="text-slate-700 text-xs leading-relaxed font-semibold italic">"{suggestedRepliesMessage.text}"</p>
              </div>

              {/* Loader or No suggestions warning */}
              {loadingSuggestionsId === suggestedRepliesMessage.id ? (
                <div className="flex flex-col items-center justify-center py-10 space-y-3">
                  <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
                  <p className="text-slate-500 text-xs font-semibold animate-pulse text-center">Gemini is writing custom suggestions...</p>
                </div>
              ) : suggestedRepliesMessage.suggestions.length === 0 ? (
                <div className="text-center py-6 text-slate-500 text-xs">
                  No suggested replies available for this message.
                </div>
              ) : (
                <div className="space-y-3 animate-in fade-in slide-in-from-bottom-2">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">Pick a reply to use</span>
                  {suggestedRepliesMessage.suggestions.map((suggestion, idx) => (
                    <button 
                      key={idx} 
                      onClick={() => {
                        setText(suggestion.reply);
                        setSuggestedRepliesMessage(null);
                      }}
                      className="w-full text-left bg-slate-50 hover:bg-indigo-50 border border-slate-200 hover:border-indigo-200 p-3.5 rounded-xl flex flex-col gap-1 transition-all duration-100 active:scale-[0.98] group"
                    >
                      <div className="flex justify-between items-center w-full">
                        <span className="text-[9px] font-extrabold text-indigo-600 bg-indigo-100/60 px-1.5 py-0.5 rounded-full group-hover:bg-indigo-100">
                          {suggestion.type}
                        </span>
                        <span className="text-[9px] text-slate-400 font-bold group-hover:text-indigo-600 transition-colors">
                          Tap to use &rarr;
                        </span>
                      </div>
                      <p className="text-slate-800 text-xs leading-relaxed font-semibold mt-1 group-hover:text-slate-900">
                        "{suggestion.reply}"
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="border-t border-slate-100 pt-3 mt-4 flex justify-end shrink-0">
              <button 
                onClick={() => setSuggestedRepliesMessage(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-extrabold transition-all duration-100 active:scale-95"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dynamic Photo/Video capturing popup panel */}
      <CameraModal 
        isOpen={isCameraOpen}
        initialMode={cameraInitialMode}
        onClose={() => setIsCameraOpen(false)}
        onSend={(base64) => sendMessage(undefined, base64)}
      />
    </div>
  );
};

const AudioPlayer = ({ data, isMine }: { data: string; isMine: boolean }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const waveformRef = useRef<HTMLDivElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);

  // Generate consistent waveform bar structures based on the specific message audio data
  const bars = React.useMemo(() => {
    let hash = 0;
    const str = data || "";
    for (let i = 0; i < str.length; i++) {
      hash = (hash * 31 + str.charCodeAt(i)) & 0xffffff;
    }
    const generated = [];
    const totalBars = 20; // High resolution layout
    for (let i = 0; i < totalBars; i++) {
      const val = Math.abs(Math.sin(hash + i * 1.5)) * 80 + 20;
      generated.push(Math.round(val));
    }
    return generated;
  }, [data]);

  useEffect(() => {
    if (audioRef.current) {
      setDuration(audioRef.current.duration || 0);
    }
  }, []);

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime);
    }
  };

  const handleLoadedMetadata = () => {
    if (audioRef.current) {
      setDuration(audioRef.current.duration || 0);
    }
  };

  const handleEnded = () => {
    setIsPlaying(false);
    setCurrentTime(0);
  };

  const toggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play().catch(err => console.error("Audio playback error:", err));
      setIsPlaying(true);
    }
  };

  const handleWaveformClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (!audioRef.current || !waveformRef.current || duration === 0) return;
    const rect = waveformRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const percentage = Math.min(Math.max(0, clickX / rect.width), 1);
    audioRef.current.currentTime = percentage * duration;
    setCurrentTime(percentage * duration);
  };

  const formatTime = (time: number) => {
    if (isNaN(time) || !isFinite(time)) return "0:00";
    const rounded = Math.floor(time);
    const m = Math.floor(rounded / 60);
    const s = rounded % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  const progressRatio = duration > 0 ? currentTime / duration : 0;

  return (
    <div className={cn("flex items-center space-x-3 rounded-full py-1.5 select-none", isMine ? "text-white" : "text-slate-800")}>
      <button 
        type="button"
        onClick={toggle} 
        className={cn(
          "w-9 h-9 rounded-full shrink-0 flex items-center justify-center transition-all shadow-sm active:scale-90 hover:scale-100", 
          isMine ? "bg-white text-indigo-600 hover:bg-indigo-50" : "bg-indigo-600 text-white hover:bg-indigo-700"
        )}
        title={isPlaying ? "Pause" : "Play"}
      >
        {isPlaying ? (
          <Pause className="w-3.5 h-3.5 fill-current" />
        ) : (
          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
        )}
      </button>

      {/* Seeking progress wave matching play position */}
      <div 
        ref={waveformRef}
        onClick={handleWaveformClick}
        className="flex-1 min-w-[130px] md:min-w-[160px] h-8 flex items-center cursor-pointer relative group/wave"
        title="Tap to skip"
      >
        <div className={cn(
          "absolute -inset-x-2 inset-y-0.5 rounded-lg opacity-0 group-hover/wave:opacity-10 transition-opacity pointer-events-none",
          isMine ? "bg-white" : "bg-indigo-600"
        )}></div>

        <div className="flex items-end justify-between w-full h-5 space-x-0.5 relative z-10">
          {bars.map((height, i) => {
            const barProgress = i / bars.length;
            const isPlayed = barProgress <= progressRatio;

            return (
              <div 
                key={i} 
                className={cn(
                  "w-[3px] rounded-full transition-all duration-100 origin-bottom",
                  isPlayed 
                    ? (isMine ? "bg-white h-full" : "bg-indigo-600 h-full scale-y-110") 
                    : (isMine ? "bg-white/35" : "bg-slate-300")
                )} 
                style={{ 
                  height: `${height}%`,
                }}
              ></div>
            );
          })}
        </div>
      </div>

      <span className={cn(
        "text-[10px] font-mono font-bold shrink-0 min-w-[50px] text-right tracking-tight opacity-90",
        isMine ? "text-indigo-100" : "text-slate-500"
      )}>
        {formatTime(currentTime)} / {formatTime(duration)}
      </span>

      <audio 
        ref={audioRef} 
        src={data} 
        preload="metadata"
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onDurationChange={handleLoadedMetadata}
        onEnded={handleEnded}
      />
    </div>
  );
};
