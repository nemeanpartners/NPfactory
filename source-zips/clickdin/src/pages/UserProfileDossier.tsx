import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { doc, getDoc, setDoc, onSnapshot, serverTimestamp, collection, query, orderBy, getDocs } from 'firebase/firestore';
import { 
  ArrowLeft, Calendar, Heart, MessageSquare, Shield, Gift, 
  FileText, Loader2, Sparkles, AlertCircle, Plus, Trash2, 
  Edit2, Check, X, CalendarDays, KeyRound
} from 'lucide-react';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { UserProfile } from '../types';

interface ParseResult {
  temperature: number;
  temperatureLabel: string;
  temperatureTagline: string;
  values: string;
  loveLanguages: string;
  communicationStyle: string;
  conflictTriggers: string;
  stressSigns: string;
  boundaries: string;
  supportPreferences: string;
  giftIdeas: string;
  giftFavourites: string;
  giftDislikes: string;
}

interface CustomDate {
  id: string;
  label: string;
  value: string;
}

// Default Templates to show as examples when empty, keeping it extremely clear
const PERSONAL_NOTES_TEMPLATE = `Likes:
- thoughtful gestures (like hand-made coffee)
- quiet board game nights

Dislikes:
- doesn't like expensive/flashy things
- late replies under stress`;

const EXAMPLE_DATES = [
  { id: 'ex-bday', label: 'Birthday', value: '2026-06-26' },
  { id: 'ex-anniv', label: 'Anniversary', value: '2026-06-18' },
  { id: 'ex1', label: 'First Met', value: '2026-06-12' },
];

// Deterministic Optimal Local Analyzer Function for other cards (AI Vibe Meter, Communication style, etc.)
const analyzeMessagesLocal = (messages: any[], peerName: string, myUid: string): ParseResult => {
  const result: ParseResult = {
    temperature: 4, // Default warm score
    temperatureLabel: "WARM",
    temperatureTagline: "GOOD ENERGY.",
    values: "Not specified",
    loveLanguages: "Not specified",
    communicationStyle: "Not specified",
    conflictTriggers: "Not specified",
    stressSigns: "Not specified",
    boundaries: "Not specified",
    supportPreferences: "Not specified",
    giftIdeas: "Not specified",
    giftFavourites: "Not specified",
    giftDislikes: "Not specified"
  };

  if (!messages || messages.length === 0) {
    return result;
  }

  const peerMessages = messages.filter(m => m.senderId !== myUid);
  const allText = messages.map(m => m.text || "").join(" ");

  // 1. Calculate temperature based on message keywords
  let warmKeywords = 0;
  let coolKeywords = 0;
  let conflictKeywords = 0;

  const warmRegex = /love|thank|happy|great|perfect|awesome|amazing|sweet|good|haha|hehe|lol|laugh|heart|❤️|😊|🥰|😘|😍|👍|👌/gi;
  const coolRegex = /busy|later|ok|k|fine|slow\s+reply|can't\s+talk|brb/gi;
  const conflictRegex = /angry|shout|mad|upset|annoy|hurt|fight|ignore|hate|rude|why|stop/gi;

  const warmMatches = allText.match(warmRegex);
  const coolMatches = allText.match(coolRegex);
  const conflictMatches = allText.match(conflictRegex);

  if (warmMatches) warmKeywords = warmMatches.length;
  if (coolMatches) coolKeywords = coolMatches.length;
  if (conflictMatches) conflictKeywords = conflictMatches.length;

  if (warmKeywords > coolKeywords && warmKeywords > conflictKeywords) {
    if (warmKeywords > 15) {
      result.temperature = 8;
      result.temperatureLabel = "HOT";
      result.temperatureTagline = "HIGHLY PASSIONATE & LOVING.";
    } else {
      result.temperature = 4;
      result.temperatureLabel = "WARM";
      result.temperatureTagline = "GOOD ENERGY.";
    }
  } else if (conflictKeywords > warmKeywords) {
    result.temperature = 9;
    result.temperatureLabel = "HEATED";
    result.temperatureTagline = "TENSION DETECTED.";
  } else if (coolKeywords > warmKeywords) {
    result.temperature = 3;
    result.temperatureLabel = "COOL";
    result.temperatureTagline = "SLIGHTLY DISTANT OR BUSY.";
  } else {
    result.temperature = 5;
    result.temperatureLabel = "NEUTRAL";
    result.temperatureTagline = "STABLE CONNECTION.";
  }

  // 2. Extract Core Values
  const valueSentences: string[] = [];
  const sentences = allText.split(/[.!?]+/);
  sentences.forEach(s => {
    const clean = s.trim();
    if (/value|important\s+to\s+me|honesty|trust|respect|critical|integrity|loyalty/i.test(clean)) {
      if (clean.length > 10 && clean.length < 120) {
        valueSentences.push(clean);
      }
    }
  });
  if (valueSentences.length > 0) {
    result.values = valueSentences.slice(0, 2).join(". ");
  }

  // 3. Extract Love Languages
  const loveLangMatches: string[] = [];
  const loveLangs = ["words of affirmation", "quality time", "acts of service", "physical touch", "receiving gifts"];
  loveLangs.forEach(lang => {
    if (new RegExp(lang, "i").test(allText)) {
      loveLangMatches.push(lang.charAt(0).toUpperCase() + lang.slice(1));
    }
  });
  if (loveLangMatches.length > 0) {
    result.loveLanguages = loveLangMatches.join(", ");
  }

  // 4. Extract Communication style based on message lengths
  let totalLength = 0;
  peerMessages.forEach(m => totalLength += (m.text || "").length);
  const avgLen = peerMessages.length > 0 ? totalLength / peerMessages.length : 0;

  if (avgLen > 65) {
    result.communicationStyle = "Detailed & Expressive: Prefers long-form explanatory updates and deep thoughts.";
  } else if (avgLen > 1 && avgLen < 20) {
    result.communicationStyle = "Concise & Fast: Prefers direct instant lines, fast questions, and emoji feedback.";
  } else if (avgLen > 1) {
    result.communicationStyle = "Casual & Responsive: Keeps chat flow steady with balanced, natural-length updates.";
  }

  if (/call\s+me|phone|talk\s+on/i.test(allText)) {
    result.communicationStyle = (result.communicationStyle === "Not specified" ? "" : result.communicationStyle + " ") + "Prefers live calls over asynchronous typing.";
  }

  // 5. Conflict Triggers
  const triggers: string[] = [];
  sentences.forEach(s => {
    const clean = s.trim();
    if (/annoy|irritate|upset\s+when|hate\s+it\s+when|don't\s+like\s+when|bothers\s+me/i.test(clean)) {
      if (clean.length > 10 && clean.length < 100) {
        triggers.push(clean);
      }
    }
  });
  if (triggers.length > 0) {
    result.conflictTriggers = triggers.slice(0, 2).join(". ");
  }

  // 6. Stress Signs
  const stressList: string[] = [];
  sentences.forEach(s => {
    const clean = s.trim();
    if (/stress|busy|tired|overwhelm|exhausted|headache|deadline|exam|workload/i.test(clean)) {
      if (clean.length > 10 && clean.length < 100) {
        stressList.push(clean);
      }
    }
  });
  if (stressList.length > 0) {
    result.stressSigns = stressList.slice(0, 2).join(". ");
  }

  // 7. Boundaries
  const boundaryList: string[] = [];
  sentences.forEach(s => {
    const clean = s.trim();
    if (/boundary|need\s+space|don't\s+want|stop|please\s+don't|not\s+comfortable/i.test(clean)) {
      if (clean.length > 10 && clean.length < 100) {
        boundaryList.push(clean);
      }
    }
  });
  if (boundaryList.length > 0) {
    result.boundaries = boundaryList.slice(0, 2).join(". ");
  }

  // 8. Support Preferences
  const supportList: string[] = [];
  sentences.forEach(s => {
    const clean = s.trim();
    if (/help\s+me|comfort|cheer\s+me|support\s+me|listen|when\s+i'm\s+sad/i.test(clean)) {
      if (clean.length > 10 && clean.length < 100) {
        supportList.push(clean);
      }
    }
  });
  if (supportList.length > 0) {
    result.supportPreferences = supportList.slice(0, 2).join(". ");
  }

  // 9. Gift ideas
  const giftIdeas: string[] = [];
  const giftFavs: string[] = [];
  const giftDislikes: string[] = [];

  sentences.forEach(s => {
    const clean = s.trim();
    if (/gift|present|wishlist|buy\s+me/i.test(clean)) {
      if (clean.length > 10 && clean.length < 100) giftIdeas.push(clean);
    }
    if (/favorite|favourite|favorite\s+is|love\s+chocolates|love\s+flowers|fave/i.test(clean)) {
      if (clean.length > 10 && clean.length < 100) giftFavs.push(clean);
    }
    if (/hate|dislike|don't\s+like|allergic/i.test(clean)) {
      if (clean.length > 10 && clean.length < 100) giftDislikes.push(clean);
    }
  });

  if (giftIdeas.length > 0) result.giftIdeas = giftIdeas.slice(0, 2).join(". ");
  if (giftFavs.length > 0) result.giftFavourites = giftFavs.slice(0, 2).join(". ");
  if (giftDislikes.length > 0) result.giftDislikes = giftDislikes.slice(0, 2).join(". ");

  return result;
};

export const UserProfileDossier = () => {
  const { conversationId } = useParams();
  const { currentUser } = useAuth();
  
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [savingNotes, setSavingNotes] = useState(false);
  const [savingDates, setSavingDates] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const [peerUser, setPeerUser] = useState<UserProfile | null>(null);
  const [profileData, setProfileData] = useState<any>(null);
  const [localAnalysis, setLocalAnalysis] = useState<ParseResult | null>(null);

  // Editable Form states
  const [isEditingNotes, setIsEditingNotes] = useState(false);
  const [editedNotes, setEditedNotes] = useState("");

  const [isEditingDates, setIsEditingDates] = useState(false);
  const [editedBirthday, setEditedBirthday] = useState("");
  const [editedAnniversary, setEditedAnniversary] = useState("");
  const [editedCustomDates, setEditedCustomDates] = useState<CustomDate[]>([]);

  // 1. Fetch peer user metadata
  useEffect(() => {
    if (!currentUser || !conversationId) return;

    const fetchPeer = async () => {
      try {
        const cSnap = await getDoc(doc(db, 'conversations', conversationId));
        let peerId: string | undefined;
        if (cSnap.exists()) {
          const participants = cSnap.data().participants as string[];
          peerId = participants.find(id => id !== currentUser.uid);
        }

        // Fallback: extract from conversationId
        if (!peerId && conversationId.includes('_')) {
          peerId = conversationId.split('_').find(id => id !== currentUser.uid);
        }

        if (peerId) {
          const uSnap = await getDoc(doc(db, 'users', peerId));
          if (uSnap.exists()) {
            setPeerUser({ uid: uSnap.id, ...uSnap.data() } as UserProfile);
          } else {
            setError("Contact profile not found");
          }
        } else {
          setError("Conversation not found");
        }
      } catch (err) {
        console.error("Error loading peer metadata:", err);
        setError("Failed to load contact information.");
      }
    };

    fetchPeer();
  }, [currentUser, conversationId]);

  // 2. Fetch cached dossier document from Firestore
  useEffect(() => {
    if (!currentUser || !conversationId || !peerUser) return;

    setLoading(true);
    const pRef = doc(db, 'conversations', conversationId, 'profiles', peerUser.uid!);
    
    const unsubscribe = onSnapshot(pRef, (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setProfileData(data);
      } else {
        setProfileData(null);
      }
      setLoading(false);
    }, (err) => {
      console.error("Error loading dossier profile data:", err);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [currentUser, conversationId, peerUser]);

  // Synchronize internal editable state back to Firestore values
  useEffect(() => {
    if (profileData) {
      if (!isEditingNotes) {
        setEditedNotes(profileData.personalNotes || "");
      }
      if (!isEditingDates) {
        setEditedBirthday(profileData.birthday || "");
        setEditedAnniversary(profileData.anniversary || "");
        setEditedCustomDates(profileData.customDates || []);
      }
    }
  }, [profileData, isEditingNotes, isEditingDates]);

  // 3. Automatic silent local parsing & frequency-capped background AI Sync (at most once every 5 days)
  useEffect(() => {
    if (loading || !currentUser || !conversationId || !peerUser) return;

    const runAutomatedAnalysis = async () => {
      try {
        // A. Load messages
        const msgsQuery = query(
          collection(db, 'conversations', conversationId, 'messages'),
          orderBy('createdAt', 'desc')
        );
        const msgsSnap = await getDocs(msgsQuery);
        const recentMsgs = msgsSnap.docs.map(d => ({
          senderId: d.data().senderId,
          text: d.data().text || ''
        })).reverse();

        // B. Generate local rule-based analysis immediately to avoid spinning screens
        const localResult = analyzeMessagesLocal(recentMsgs, peerUser.displayName, currentUser.uid);
        setLocalAnalysis(localResult);

        // C. Check if we actually need a background AI refresh (5 days limit)
        let needsAISync = false;
        
        const currentUserSnap = await getDoc(doc(db, 'users', currentUser.uid));
        const currentUserData = currentUserSnap.exists() ? currentUserSnap.data() : null;
        const isSubscribed = currentUserData?.subscription?.status === 'active' || currentUserData?.isPro === true;

        if (isSubscribed) {
          if (!profileData) {
            needsAISync = true;
          } else if (profileData.updatedAt) {
            const lastSyncDate = profileData.updatedAt.toDate ? profileData.updatedAt.toDate() : new Date();
            const differenceMs = Date.now() - lastSyncDate.getTime();
            const differenceDays = differenceMs / (1000 * 60 * 60 * 24);
            if (differenceDays >= 5) {
              needsAISync = true;
            }
          }
        }

        if (needsAISync && !syncing) {
          // Trigger the background API silently
          setSyncing(true);
          const response = await fetch('/api/generate-profile', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              messages: recentMsgs,
              peerName: peerUser.displayName,
              peerId: peerUser.uid,
              myName: currentUser.displayName || 'Me'
            })
          });

          if (response.ok) {
            const generatedProfile = await response.json();
            const pRef = doc(db, 'conversations', conversationId, 'profiles', peerUser.uid!);
            
            // Critical guard: Grab current state first to prevent overwriting manual overrides!
            const currentSnap = await getDoc(pRef);
            const currentData = currentSnap.exists() ? currentSnap.data() : {};

            // Strip out AI generated manual cards. They MUST strictly be editable, template-based.
            const { 
              birthday, 
              anniversary, 
              personalNotes, 
              customDates, 
              ...aiProperties 
            } = generatedProfile;

            await setDoc(pRef, {
              ...currentData,
              ...aiProperties,
              // Strictly preserve whatever is there, or let them remain empty till manual input
              birthday: currentData.birthday !== undefined ? currentData.birthday : "",
              anniversary: currentData.anniversary !== undefined ? currentData.anniversary : "",
              personalNotes: currentData.personalNotes !== undefined ? currentData.personalNotes : "",
              customDates: currentData.customDates !== undefined ? currentData.customDates : [],
              updatedAt: serverTimestamp()
            });
          }
        }
      } catch (err) {
        console.warn("Silent background dossier sync bypassed:", err);
      } finally {
        setSyncing(false);
      }
    };

    runAutomatedAnalysis();
  }, [loading, conversationId, peerUser, profileData]);

  // Compute merged representation across local rule-based optimal analyzer & Firestore cached AI (Strictly AI properties)
  const displayProfile = {
    temperature: profileData?.temperature ?? localAnalysis?.temperature ?? 4,
    temperatureLabel: profileData?.temperatureLabel ?? localAnalysis?.temperatureLabel ?? "WARM",
    temperatureTagline: profileData?.temperatureTagline ?? localAnalysis?.temperatureTagline ?? "GOOD ENERGY.",
    values: (profileData?.values && profileData.values !== 'Not specified') ? profileData.values : (localAnalysis?.values ?? "Not specified"),
    loveLanguages: (profileData?.loveLanguages && profileData.loveLanguages !== 'Not specified') ? profileData.loveLanguages : (localAnalysis?.loveLanguages ?? "Not specified"),
    communicationStyle: (profileData?.communicationStyle && profileData.communicationStyle !== 'Not specified') ? profileData.communicationStyle : (localAnalysis?.communicationStyle ?? "Not specified"),
    conflictTriggers: (profileData?.conflictTriggers && profileData.conflictTriggers !== 'Not specified') ? profileData.conflictTriggers : (localAnalysis?.conflictTriggers ?? "Not specified"),
    stressSigns: (profileData?.stressSigns && profileData.stressSigns !== 'Not specified') ? profileData.stressSigns : (localAnalysis?.stressSigns ?? "Not specified"),
    boundaries: (profileData?.boundaries && profileData.boundaries !== 'Not specified') ? profileData.boundaries : (localAnalysis?.boundaries ?? "Not specified"),
    supportPreferences: (profileData?.supportPreferences && profileData.supportPreferences !== 'Not specified') ? profileData.supportPreferences : (localAnalysis?.supportPreferences ?? "Not specified"),
    giftIdeas: (profileData?.giftIdeas && profileData.giftIdeas !== 'Not specified') ? profileData.giftIdeas : (localAnalysis?.giftIdeas ?? "Not specified"),
    giftFavourites: (profileData?.giftFavourites && profileData.giftFavourites !== 'Not specified') ? profileData.giftFavourites : (localAnalysis?.giftFavourites ?? "Not specified"),
    giftDislikes: (profileData?.giftDislikes && profileData.giftDislikes !== 'Not specified') ? profileData.giftDislikes : (localAnalysis?.giftDislikes ?? "Not specified"),
  };

  // Safe manual card save handlers
  const handleSaveNotes = async () => {
    if (!currentUser || !conversationId || !peerUser) return;
    setSavingNotes(true);
    try {
      const pRef = doc(db, 'conversations', conversationId, 'profiles', peerUser.uid!);
      await setDoc(pRef, {
        personalNotes: editedNotes.trim(),
        updatedAt: serverTimestamp()
      }, { merge: true });
      setIsEditingNotes(false);
    } catch (err) {
      console.error("Error saving notes:", err);
      setError("Failed to save personal notes.");
    } finally {
      setSavingNotes(false);
    }
  };

  const handleSaveDates = async () => {
    if (!currentUser || !conversationId || !peerUser) return;
    setSavingDates(true);
    try {
      const pRef = doc(db, 'conversations', conversationId, 'profiles', peerUser.uid!);
      
      // Clean custom dates of empty values
      const cleanCustom = editedCustomDates
        .filter(d => d.label.trim() !== "" || d.value.trim() !== "")
        .map(d => ({
          id: d.id,
          label: d.label.trim(),
          value: d.value.trim()
        }));

      await setDoc(pRef, {
        birthday: editedBirthday.trim(),
        anniversary: editedAnniversary.trim(),
        customDates: cleanCustom,
        updatedAt: serverTimestamp()
      }, { merge: true });
      setIsEditingDates(false);
    } catch (err) {
      console.error("Error saving specific dates:", err);
      setError("Failed to save historic dates.");
    } finally {
      setSavingDates(false);
    }
  };

  const addCustomDateRow = () => {
    setEditedCustomDates([
      ...editedCustomDates,
      { id: Date.now().toString(), label: "Important Date", value: "" }
    ]);
  };

  const removeCustomDateRow = (id: string) => {
    setEditedCustomDates(editedCustomDates.filter(d => d.id !== id));
  };

  const updateCustomDateValue = (id: string, field: 'label' | 'value', val: string) => {
    setEditedCustomDates(editedCustomDates.map(item => {
      if (item.id === id) {
        return { ...item, [field]: val };
      }
      return item;
    }));
  };

  const renderTempBar = (score: number) => {
    const percentage = Math.min(100, Math.max(0, ((score - 1) / 9) * 100));
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between text-[11px] font-extrabold text-slate-400">
          <span>Cool (1)</span>
          <span>Hot (10)</span>
        </div>
        <div className="relative h-4 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
          <div className="absolute inset-0 bg-gradient-to-r from-blue-400 via-yellow-400 to-red-500"></div>
          <div 
            className="absolute top-0 bottom-0 right-0 bg-slate-100/90 border-l border-slate-300 transition-all duration-700" 
            style={{ left: `${percentage}%` }}
          />
        </div>
      </div>
    );
  };

  if (loading && !peerUser) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-slate-50 min-h-screen">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600 mb-2" />
        <p className="text-sm font-semibold text-slate-500">Loading relationship profile...</p>
      </div>
    );
  }

  // Determine actual display variables for Manual Cards
  const hasNotesSaved = profileData?.personalNotes && profileData.personalNotes.trim() !== "";
  const displayNotes = hasNotesSaved ? profileData.personalNotes : PERSONAL_NOTES_TEMPLATE;

  const hasBirthdaySaved = profileData?.birthday && profileData.birthday.trim() !== "";
  const displayBirthday = hasBirthdaySaved ? profileData.birthday : "2026-06-26";

  const hasAnniversarySaved = profileData?.anniversary && profileData.anniversary.trim() !== "";
  const displayAnniversary = hasAnniversarySaved ? profileData.anniversary : "2026-06-18";

  const customDatesList = (profileData?.customDates && profileData.customDates.length > 0) 
    ? profileData.customDates 
    : (hasBirthdaySaved || hasAnniversarySaved) ? [] : [
        { id: 'ex1', label: 'First Met', value: '2026-06-15' }
      ];

  const hasAnyDatesSaved = hasBirthdaySaved || hasAnniversarySaved || (profileData?.customDates && profileData.customDates.length > 0);

  return (
    <div className="flex-1 flex flex-col bg-slate-50 min-h-0 h-full overflow-y-auto">
      {/* Top Header Banner with safe spacious padding to avoid cutoff */}
      <div className="bg-white border-b border-slate-200 px-6 md:px-10 py-6 md:py-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shrink-0 shadow-sm">
        <div className="flex items-center gap-4">
          <Link
            to={`/c/${conversationId}`}
            className="p-3 bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-slate-800 rounded-2xl transition-all border border-slate-100"
            title="Back to chat"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          {peerUser && (
            <div className="flex items-center gap-3">
              <img
                src={peerUser.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(peerUser.displayName)}&background=f472b6&color=fff`}
                alt={peerUser.displayName}
                className="w-12 h-12 rounded-full object-cover border-2 border-indigo-100 shadow-sm"
              />
              <div>
                <h1 className="text-lg md:text-xl font-extrabold text-slate-905 leading-tight">
                  {peerUser.displayName} • Dossier
                </h1>
                <p className="text-[11px] font-black text-indigo-600 flex items-center gap-1 mt-0.5 tracking-wider uppercase">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                  AI RELATIONS INTELLIGENCE
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Quiet non-abusable AI Status Tracker */}
        <div className="flex items-center">
          {syncing ? (
            <div className="flex items-center gap-2 px-3 py-1.5 bg-indigo-50 text-indigo-700 rounded-full text-[11px] font-extrabold shadow-sm">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
              <span>Analyzing Chat...</span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50/50 text-indigo-600 rounded-full text-[10px] font-black uppercase tracking-wider border border-indigo-100/30">
              <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse"></div>
              <span>AI Engine Active</span>
            </div>
          )}
        </div>
      </div>

      {/* Main Body Grid containing dossier cards */}
      <div className="p-4 md:p-8 max-w-5xl mx-auto w-full space-y-6">
        {error && (
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-3 text-amber-800 max-w-xl mx-auto">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-bold font-sans">Advisory Notice</p>
              <p className="mt-0.5 leading-relaxed font-sans font-medium">{error}</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          
          {/* Card 1: Emotional Temperature Visualizer (Auto-computed) */}
          <div className="bg-white border border-slate-200/80 rounded-3xl p-6 shadow-sm flex flex-col justify-between min-h-[180px]">
            <div className="flex items-center justify-between mb-4">
              <span className="text-[10px] font-black tracking-wider text-slate-400 uppercase">Current Emotional Temperature</span>
              <span className="p-1 px-2.5 bg-indigo-50 text-indigo-700 rounded-full font-sans text-[10px] font-black uppercase tracking-widest text-[9px]">AI VIBE METER</span>
            </div>
            <div className="flex items-baseline gap-2 mb-2">
              <span className="text-4xl font-extrabold text-slate-900 tracking-tight">{displayProfile.temperature}</span>
              <div>
                <h3 className="text-sm font-black text-indigo-600 leading-none">{displayProfile.temperatureLabel}</h3>
                <p className="text-[10px] font-semibold text-slate-400 tracking-wider uppercase mt-1">
                  {displayProfile.temperatureTagline}
                </p>
              </div>
            </div>
            {renderTempBar(displayProfile.temperature)}
            <p className="text-[10px] text-slate-400 font-bold tracking-wider uppercase mt-3">
              Mock dynamically fetched temperature on a scale of 1-10.
            </p>
          </div>

          {/* Card 2: Specific & Important Dates (Editable) */}
          <div className="bg-white border border-slate-200/80 rounded-3xl p-6 shadow-sm flex flex-col justify-between transition-all">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xs font-black tracking-wider text-slate-400 uppercase flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-indigo-500" />
                  Specific Dates
                </h2>

                {/* Edit Button Toggle */}
                {!isEditingDates && (
                  <button 
                    onClick={() => {
                      setEditedBirthday(profileData?.birthday || "");
                      setEditedAnniversary(profileData?.anniversary || "");
                      setEditedCustomDates(profileData?.customDates || []);
                      setIsEditingDates(true);
                    }}
                    className="flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:text-indigo-800 transition-colors bg-indigo-50 hover:bg-indigo-100/80 px-2.5 py-1 rounded-xl"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    Edit
                  </button>
                )}
              </div>

              {isEditingDates ? (
                /* Specific Dates Edit Mode Form */
                <div className="space-y-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase block">Birthday</label>
                    <input 
                      type="text"
                      className="w-full text-xs font-semibold px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 placeholder-slate-400"
                      placeholder="e.g. October 12 or 2026-06-26"
                      value={editedBirthday}
                      onChange={(e) => setEditedBirthday(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase block">Anniversary</label>
                    <input 
                      type="text"
                      className="w-full text-xs font-semibold px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 placeholder-slate-400"
                      placeholder="e.g. June 18 or 2026-06-18"
                      value={editedAnniversary}
                      onChange={(e) => setEditedAnniversary(e.target.value)}
                    />
                  </div>

                  {/* Add Custom / Important Dates Dynamic Rows */}
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] font-bold text-slate-400 uppercase block">Important Dates</label>
                      <button 
                        type="button"
                        onClick={addCustomDateRow}
                        className="text-[10px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-0.5"
                      >
                        <Plus className="w-3 h-3" /> Add Date
                      </button>
                    </div>

                    {editedCustomDates.length === 0 ? (
                      <p className="text-[11px] text-slate-400 font-medium italic">No special dynamic dates added yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {editedCustomDates.map((item) => (
                          <div key={item.id} className="flex items-center gap-2">
                            <input 
                              type="text"
                              className="flex-1 text-xs font-semibold px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                              placeholder="Label (e.g. First Met)"
                              value={item.label}
                              onChange={(e) => updateCustomDateValue(item.id, 'label', e.target.value)}
                            />
                            <input 
                              type="text"
                              className="flex-1 text-xs font-semibold px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                              placeholder="Date (e.g. 2026-06-15)"
                              value={item.value}
                              onChange={(e) => updateCustomDateValue(item.id, 'value', e.target.value)}
                            />
                            <button 
                              type="button"
                              onClick={() => removeCustomDateRow(item.id)}
                              className="p-1 px-2 text-rose-500 hover:text-rose-700 bg-rose-50 rounded-lg"
                              title="Delete row"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Save / Cancel buttons */}
                  <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                    <button 
                      onClick={() => setIsEditingDates(false)}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs rounded-xl transition"
                    >
                      Cancel
                    </button>
                    <button 
                      onClick={handleSaveDates}
                      disabled={savingDates}
                      className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl transition shadow-sm flex items-center gap-1"
                    >
                      {savingDates ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin" />
                          Saving...
                        </>
                      ) : (
                        <>
                          <Check className="w-3 h-3" />
                          Save Dates
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                /* View Mode */
                <div className="space-y-4">
                  {!hasAnyDatesSaved && (
                    <div className="px-3 py-2 bg-indigo-50/50 border border-indigo-100 rounded-xl flex items-start gap-2 mb-2 text-indigo-700 pointer-events-none">
                      <Sparkles className="w-4 h-4 mt-0.5 shrink-0" />
                      <p className="text-[10px] font-bold leading-relaxed">
                        Currently showing example placeholders. Click Edit to customize dates!
                      </p>
                    </div>
                  )}

                  <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                    <span className="text-xs font-bold text-slate-500">Birthday:</span>
                    <span className={`text-xs font-extrabold ${hasBirthdaySaved ? 'text-slate-900' : 'text-slate-400 italic'}`}>
                      {displayBirthday}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                    <span className="text-xs font-bold text-slate-500">Anniversary:</span>
                    <span className={`text-xs font-extrabold ${hasAnniversarySaved ? 'text-slate-900' : 'text-slate-400 italic'}`}>
                      {displayAnniversary}
                    </span>
                  </div>

                  {customDatesList.map(dt => (
                    <div key={dt.id} className="flex items-center justify-between py-1.5 border-b border-slate-100 animate-in fade-in duration-200">
                      <span className="text-xs font-bold text-slate-500">{dt.label}:</span>
                      <span className={`text-xs font-extrabold ${hasAnyDatesSaved ? 'text-slate-900' : 'text-slate-400 italic'}`}>
                        {dt.value}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {!isEditingDates && (
              <p className="text-[10px] text-slate-400 font-bold tracking-wider uppercase mt-4">
                Editable timeline records for milestones and anniversaries.
              </p>
            )}
          </div>

          {/* Card 3: Core Values & Love Languages (Auto-computed) */}
          <div className="bg-white border border-slate-200/80 rounded-3xl p-6 shadow-sm">
            <h2 className="text-xs font-black tracking-wider text-slate-400 uppercase mb-4 flex items-center gap-2">
              <Heart className="w-4 h-4 text-pink-500" />
              Core Values & Love Languages
            </h2>
            <div className="space-y-4">
              <div>
                <span className="text-[10px] font-bold text-slate-400 block uppercase mb-1">Values:</span>
                <p className="text-xs leading-relaxed text-slate-800 font-semibold">{displayProfile.values}</p>
              </div>
              <div className="pt-2 border-t border-slate-50">
                <span className="text-[10px] font-bold text-slate-400 block uppercase mb-1">Love Languages:</span>
                <p className="text-xs leading-relaxed text-slate-800 font-semibold">{displayProfile.loveLanguages}</p>
              </div>
            </div>
          </div>

          {/* Card 4: Communication & Conflict (Auto-computed) */}
          <div className="bg-white border border-slate-200/80 rounded-3xl p-6 shadow-sm">
            <h2 className="text-xs font-black tracking-wider text-slate-400 uppercase mb-4 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-blue-500" />
              Communication & Conflict
            </h2>
            <div className="space-y-3">
              <div>
                <span className="text-[10px] font-bold text-slate-400 block uppercase">Overall Style:</span>
                <p className="text-xs font-semibold text-slate-800 leading-relaxed mt-0.5">{displayProfile.communicationStyle}</p>
              </div>
              <div className="pt-2 border-t border-slate-50">
                <span className="text-[10px] font-bold text-slate-400 block uppercase">Conflict Trigger Patterns:</span>
                <p className="text-xs font-semibold text-slate-800 leading-relaxed mt-0.5">{displayProfile.conflictTriggers}</p>
              </div>
              <div className="pt-2 border-t border-slate-50">
                <span className="text-[10px] font-bold text-slate-400 block uppercase">Stress Signs:</span>
                <p className="text-xs font-semibold text-slate-800 leading-relaxed mt-0.5">{displayProfile.stressSigns}</p>
              </div>
            </div>
          </div>

          {/* Card 5: Needs & Boundaries (Auto-computed) */}
          <div className="bg-white border border-slate-200/80 rounded-3xl p-6 shadow-sm">
            <h2 className="text-xs font-black tracking-wider text-slate-400 uppercase mb-4 flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-500" />
              Needs & Boundaries
            </h2>
            <div className="space-y-4">
              <div>
                <span className="text-[10px] font-bold text-slate-400 block uppercase mb-1">Boundaries:</span>
                <p className="text-xs leading-relaxed text-slate-800 font-semibold">{displayProfile.boundaries}</p>
              </div>
              <div className="pt-2 border-t border-slate-50">
                <span className="text-[10px] font-bold text-slate-400 block uppercase mb-1">Support Preferences:</span>
                <p className="text-xs leading-relaxed text-slate-800 font-semibold">{displayProfile.supportPreferences}</p>
              </div>
            </div>
          </div>

          {/* Card 6: Gift Vault & Tastes (Auto-computed) */}
          <div className="bg-white border border-slate-200/80 rounded-3xl p-6 shadow-sm">
            <h2 className="text-xs font-black tracking-wider text-slate-400 uppercase mb-4 flex items-center gap-2">
              <Gift className="w-4 h-4 text-purple-500" />
              Gift Vault & Tastes
            </h2>
            <div className="space-y-3">
              <div>
                <span className="text-[10px] font-bold text-slate-400 block uppercase">Ideas:</span>
                <p className="text-xs font-semibold text-slate-800 leading-relaxed mt-0.5">{displayProfile.giftIdeas}</p>
              </div>
              <div className="pt-2 border-t border-slate-50">
                <span className="text-[10px] font-bold text-slate-400 block uppercase">Favourites:</span>
                <p className="text-xs font-semibold text-slate-800 leading-relaxed mt-0.5">{displayProfile.giftFavourites}</p>
              </div>
              <div className="pt-2 border-t border-slate-50">
                <span className="text-[10px] font-bold text-slate-400 block uppercase">Dislikes / Triggers:</span>
                <p className="text-xs font-semibold text-slate-800 leading-relaxed mt-0.5">{displayProfile.giftDislikes}</p>
              </div>
            </div>
          </div>

          {/* Card 7: Personal Notes (Purely Manual, No AI extraction) */}
          <div className="bg-white border border-slate-200/80 rounded-3xl p-6 shadow-sm md:col-span-2">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xs font-black tracking-wider text-slate-400 uppercase flex items-center gap-2">
                <FileText className="w-4 h-4 text-orange-500" />
                Personal Notes
              </h2>

              {!isEditingNotes && (
                <button 
                  onClick={() => {
                    setEditedNotes(hasNotesSaved ? profileData.personalNotes : PERSONAL_NOTES_TEMPLATE);
                    setIsEditingNotes(true);
                  }}
                  className="flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:text-indigo-800 transition-colors bg-indigo-50 hover:bg-indigo-100/80 px-2.5 py-1 rounded-xl"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  Edit Notes
                </button>
              )}
            </div>

            {isEditingNotes ? (
              /* Notes Edit Form */
              <div className="space-y-3 animate-in fade-in duration-200">
                <p className="text-[10px] font-semibold text-slate-400 italic">
                  Tip: Copy/paste or structure as "Likes" and "Dislikes" as you wish. 
                </p>
                <textarea 
                  className="w-full text-xs font-semibold p-4 bg-slate-50 border border-slate-200 rounded-2xl h-44 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 font-mono leading-relaxed"
                  value={editedNotes}
                  onChange={(e) => setEditedNotes(e.target.value)}
                  placeholder="Likes:&#10;- Coffee&#10;&#10;Dislikes:&#10;- Expensive things"
                />
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button 
                    onClick={() => setIsEditingNotes(false)}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs rounded-xl transition"
                  >
                    Cancel
                  </button>
                  <button 
                    onClick={handleSaveNotes}
                    disabled={savingNotes}
                    className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl transition shadow-sm flex items-center gap-1"
                  >
                    {savingNotes ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <Check className="w-3 h-3" />
                        Save Notes
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              /* Notes View Mode */
              <div className="space-y-3">
                {!hasNotesSaved && (
                  <div className="px-3 py-2.5 bg-indigo-50/50 border border-indigo-100 rounded-2xl flex items-start gap-2 text-indigo-700 pointer-events-none mb-1">
                    <Sparkles className="w-4 h-4 mt-0.5 shrink-0" />
                    <p className="text-[10px] font-bold leading-relaxed">
                      Now displaying template examples. Edit to customize private likes and dislikes!
                    </p>
                  </div>
                )}
                <div className="bg-slate-50 border border-slate-100 p-5 rounded-2xl">
                  <p className={`text-xs leading-relaxed font-semibold ${hasNotesSaved ? 'text-slate-800' : 'text-slate-400 italic'} whitespace-pre-wrap`}>
                    {displayNotes}
                  </p>
                </div>
              </div>
            )}
          </div>

        </div>
      </div>
    </div>
  );
};
