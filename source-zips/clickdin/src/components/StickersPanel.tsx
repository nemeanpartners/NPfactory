import React, { useState, useEffect, useRef } from 'react';
import { Smile, Upload, Image as ImageIcon, Trash2, Loader2, Sparkles, X } from 'lucide-react';
import { collection, addDoc, getDocs, deleteDoc, doc, serverTimestamp, onSnapshot, query, orderBy } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { UserProfile } from '../types';
import { handleFirestoreError } from '../lib/error';
import { OperationType } from '../types';

interface StickersPanelProps {
  currentUser: any;
  onSelectSticker: (stickerId: string, stickerData: string) => void;
  onClose: () => void;
}

interface CustomSticker {
  id: string;
  stickerData: string;
  name?: string;
}

// High-fidelity beautiful SVG sticker designs (Messenger-like aesthetic)
export const DEFAULT_STICKERS = [
  {
    id: 'default_star_eyes',
    name: 'Star Smile',
    svg: `
      <svg viewBox="0 0 100 100" className="w-full h-full">
        <defs>
          <radialGradient id="faceGrad" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#fff8cd"/>
            <stop offset="70%" stop-color="#ffde43"/>
            <stop offset="100%" stop-color="#ffb100"/>
          </radialGradient>
          <filter id="shadow" x="-10%" y="-10%" width="120%" height="120%">
            <feDropShadow dx="0" dy="2" stdDeviation="2" flood-opacity="0.15"/>
          </filter>
        </defs>
        <circle cx="50" cy="50" r="44" fill="url(#faceGrad)" filter="url(#shadow)" />
        {/* Star Eyes */}
        <path d="M30 40 L34 48 L42 49 L36 55 L38 63 L30 58 L22 63 L24 55 L18 49 L26 48 Z" fill="#4f46e5" />
        <path d="M70 40 L74 48 L82 49 L76 55 L78 63 L70 58 L62 63 L64 55 L58 49 L66 48 Z" fill="#4f46e5" />
        {/* Blush Cheeks */}
        <circle cx="22" cy="54" r="6" fill="#f43f5e" opacity="0.4" />
        <circle cx="78" cy="54" r="6" fill="#f43f5e" opacity="0.4" />
        {/* Smile */}
        <path d="M35 63 C 42 74, 58 74, 65 63" fill="none" stroke="#312e81" stroke-width="4.5" stroke-linecap="round" />
      </svg>
    `
  },
  {
    id: 'default_heart_eyes',
    name: 'Love Cheeks',
    svg: `
      <svg viewBox="0 0 100 100" className="w-full h-full">
        <defs>
          <radialGradient id="faceGrad2" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#fff5f5"/>
            <stop offset="70%" stop-color="#fecdd3"/>
            <stop offset="100%" stop-color="#fda4af"/>
          </radialGradient>
        </defs>
        <circle cx="50" cy="50" r="44" fill="url(#faceGrad2)" />
        {/* Heart Eyes */}
        <path d="M32 34 C26 34, 23 39, 23 44 C23 53, 32 60, 32 60 C32 60, 41 53, 41 44 C41 39, 38 34, 32 34 Z" fill="#e11d48" />
        <path d="M68 34 C62 34, 59 39, 59 44 C59 53, 68 60, 68 60 C68 60, 77 53, 77 44 C77 39, 74 34, 68 34 Z" fill="#e11d48" />
        {/* Smile */}
        <path d="M38 66 C 44 71, 56 71, 62 66" fill="none" stroke="#4c0519" stroke-width="4" stroke-linecap="round" />
        {/* Sparkles */}
        <circle cx="50" cy="22" r="2" fill="#fff" />
        <circle cx="20" cy="28" r="1.5" fill="#fff" />
      </svg>
    `
  },
  {
    id: 'default_lit_fire',
    name: 'Lit Fire',
    svg: `
      <svg viewBox="0 0 100 100" className="w-full h-full">
        <defs>
          <linearGradient id="fireGrad" x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stop-color="#ea580c"/>
            <stop offset="50%" stop-color="#f97316"/>
            <stop offset="100%" stop-color="#facc15"/>
          </linearGradient>
          <linearGradient id="innerFire" x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stop-color="#dc2626"/>
            <stop offset="100%" stop-color="#f97316"/>
          </linearGradient>
        </defs>
        {/* Outer body */}
        <path d="M50 10 C62 34, 84 40, 84 64 C84 84, 68 94, 50 94 C32 94, 16 84, 16 64 C16 42, 34 28, 50 10 Z" fill="url(#fireGrad)" />
        {/* Inner Flame */}
        <path d="M50 32 C58 48, 70 54, 70 70 C70 82, 60 88, 50 88 C40 88, 30 82, 30 70 C30 54, 42 48, 50 32 Z" fill="url(#innerFire)" />
        {/* Little Face on Fire */}
        <circle cx="42" cy="70" r="3" fill="#fff" />
        <circle cx="58" cy="70" r="3" fill="#fff" />
        <path d="M46 76 C48 78, 52 78, 54 76" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" />
      </svg>
    `
  },
  {
    id: 'default_heart_bloom',
    name: 'Sweet Heart',
    svg: `
      <svg viewBox="0 0 100 100" className="w-full h-full">
        <defs>
          <linearGradient id="heartGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#ff6b6b"/>
            <stop offset="100%" stop-color="#ff007f"/>
          </linearGradient>
        </defs>
        <path d="M50 84 C10 60, 4 20, 50 20 C96 20, 90 60, 50 84 Z" fill="url(#heartGrad)" />
        {/* Sparkling lines */}
        <path d="M16 16 L24 24" stroke="#fecdd3" stroke-width="3" stroke-linecap="round" />
        <path d="M84 16 L76 24" stroke="#fecdd3" stroke-width="3" stroke-linecap="round" />
        <path d="M50 10 L50 16" stroke="#fecdd3" stroke-width="3" stroke-linecap="round" />
        {/* Cute Face */}
        <circle cx="36" cy="46" r="3" fill="#fff" />
        <circle cx="64" cy="46" r="3" fill="#fff" />
        <path d="M46 54 Q50 50, 54 54" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" />
      </svg>
    `
  },
  {
    id: 'default_sparkle_star',
    name: 'Sparkle Star',
    svg: `
      <svg viewBox="0 0 100 100" className="w-full h-full">
        <defs>
          <linearGradient id="starGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fbbf24"/>
            <stop offset="100%" stop-color="#f59e0b"/>
          </linearGradient>
        </defs>
        {/* 4 Point Magic Star */}
        <path d="M50 6 C52 38, 62 48, 94 50 C62 52, 52 62, 50 94 C48 62, 38 52, 6 50 C38 48, 48 38, 50 6 Z" fill="url(#starGrad)" />
        {/* Mini sparkles */}
        <circle cx="78" cy="22" r="4" fill="#fbbf24" />
        <circle cx="22" cy="78" r="4" fill="#f59e0b" />
        {/* Star Face */}
        <circle cx="45" cy="50" r="2.5" fill="#fff" />
        <circle cx="55" cy="50" r="2.5" fill="#fff" />
        <path d="M47 55 Q50 53, 53 55" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" />
      </svg>
    `
  },
  {
    id: 'default_cute_cat',
    name: 'Cute Cat',
    svg: `
      <svg viewBox="0 0 100 100" className="w-full h-full">
        <defs>
          <linearGradient id="catGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#f8fafc"/>
            <stop offset="100%" stop-color="#cbd5e1"/>
          </linearGradient>
        </defs>
        {/* Ears */}
        <polygon points="20,15 36,40 16,36" fill="#cbd5e1" />
        <polygon points="22,18 34,38 18,34" fill="#fda4af" />
        <polygon points="80,15 64,40 84,36" fill="#cbd5e1" />
        <polygon points="78,18 66,38 82,34" fill="#fda4af" />
        {/* Face */}
        <ellipse cx="50" cy="54" rx="36" ry="32" fill="url(#catGrad)" />
        {/* Eyes */}
        <path d="M30 46 C32 44, 38 44, 40 46" fill="none" stroke="#334155" stroke-width="3.5" stroke-linecap="round" />
        <path d="M60 46 C62 44, 68 44, 70 46" fill="none" stroke="#334155" stroke-width="3.5" stroke-linecap="round" />
        {/* Blush */}
        <circle cx="24" cy="56" r="4.5" fill="#f43f5e" opacity="0.3" />
        <circle cx="76" cy="56" r="4.5" fill="#f43f5e" opacity="0.3" />
        {/* Nose & Mouth */}
        <path d="M48 54 Q50 56, 52 54" fill="none" stroke="#334155" stroke-width="2.5" stroke-linecap="round" />
        <path d="M46 59 Q50 62, 54 59" fill="none" stroke="#334155" stroke-width="2" stroke-linecap="round" />
      </svg>
    `
  },
  {
    id: 'default_party_hat',
    name: 'Party Hat',
    svg: `
      <svg viewBox="0 0 100 100" className="w-full h-full">
        <defs>
          <linearGradient id="coneGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#a855f7"/>
            <stop offset="100%" stop-color="#6366f1"/>
          </linearGradient>
        </defs>
        {/* Cone */}
        <polygon points="50,16 76,80 24,80" fill="url(#coneGrad)" />
        {/* Pom Pom */}
        <circle cx="50" cy="12" r="6" fill="#fca5a5" />
        <circle cx="50" cy="12" r="4" fill="#f87171" />
        {/* Stripes */}
        <path d="M40 40 L60 44" stroke="#fbcfe8" stroke-width="4" stroke-linecap="round" />
        <path d="M34 56 L66 60" stroke="#fdec0a" stroke-width="4" stroke-linecap="round" />
        {/* Hat Face */}
        <circle cx="43" cy="68" r="2" fill="#fff" />
        <circle cx="57" cy="68" r="2" fill="#fff" />
        <path d="M47 72 Q50 74, 53 72" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" />
      </svg>
    `
  },
  {
    id: 'default_thumbs_up',
    name: 'Good Job',
    svg: `
      <svg viewBox="0 0 100 100" className="w-full h-full">
        <defs>
          <linearGradient id="handGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#60a5fa"/>
            <stop offset="100%" stop-color="#2563eb"/>
          </linearGradient>
        </defs>
        {/* Thumbs up outline/body */}
        <path d="M16 60 L24 60 C24 45, 34 32, 40 24 C44 18, 48 10, 52 14 C56 18, 54 28, 52 35 L74 35 C82 35, 86 40, 84 46 C86 50, 84 54, 82 56 C84 60, 82 64, 80 66 C82 70, 78 74, 72 74 L42 74 C34 74, 24 70, 16 64 Z" fill="url(#handGrad)" />
        {/* Detail cuff lines */}
        <rect x="12" y="52" width="10" height="24" rx="2" fill="#1d4ed8" />
        {/* Glowing sparkles */}
        <path d="M40 8 L44 14" stroke="#60a5fa" stroke-width="2.5" stroke-linecap="round" />
        <path d="M78 22 L84 26" stroke="#60a5fa" stroke-width="2.5" stroke-linecap="round" />
      </svg>
    `
  }
];

export const StickersPanel: React.FC<StickersPanelProps> = ({ currentUser, onSelectSticker, onClose }) => {
  const [activeTab, setActiveTab] = useState<'built-in' | 'custom'>('built-in');
  const [customStickers, setCustomStickers] = useState<CustomSticker[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Read custom stickers in real-time
  useEffect(() => {
    if (!currentUser) return;
    
    const path = `users/${currentUser.uid}/stickers`;
    const q = query(collection(db, path), orderBy('createdAt', 'desc'));
    
    const unsub = onSnapshot(q, (snap) => {
      const list: CustomSticker[] = [];
      snap.forEach((docSnap) => {
        list.push({
          id: docSnap.id,
          ...docSnap.data()
        } as CustomSticker);
      });
      setCustomStickers(list);
    }, (err) => {
      console.error("Error fetching custom stickers:", err);
    });

    return () => unsub();
  }, [currentUser]);

  // Handle uploading/importing an image file, resizing it via Canvas to keep it small and performant
  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentUser) return;

    setIsUploading(true);
    try {
      const resizedBase64 = await resizeImage(file, 160, 160);
      
      const path = `users/${currentUser.uid}/stickers`;
      await addDoc(collection(db, path), {
        stickerData: resizedBase64,
        createdAt: serverTimestamp(),
        name: file.name.substring(0, 30) || 'Imported'
      });
      
      setActiveTab('custom');
    } catch (err) {
      console.error("Error creating sticker doc:", err);
      alert("Failed to import sticker image. Please try again.");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Helper to shrink image to keep base64 representation tiny
  const resizeImage = (file: File, maxWidth: number, maxHeight: number): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (readerEvent) => {
        const image = new Image();
        image.onload = () => {
          const canvas = document.createElement('canvas');
          let width = image.width;
          let height = image.height;

          if (width > height) {
            if (width > maxWidth) {
              height = Math.round((height * maxWidth) / width);
              width = maxWidth;
            }
          } else {
            if (height > maxHeight) {
              width = Math.round((width * maxHeight) / height);
              height = maxHeight;
            }
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error("Canvas context is unavailable"));
            return;
          }
          ctx.drawImage(image, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/png', 0.85);
          resolve(dataUrl);
        };
        image.onerror = (e) => reject(e);
        image.src = readerEvent.target?.result as string;
      };
      reader.onerror = (e) => reject(e);
      reader.readAsDataURL(file);
    });
  };

  // Delete a custom sticker (user ownership)
  const handleDeleteCustomSticker = async (e: React.MouseEvent, stickerId: string) => {
    e.stopPropagation();
    if (!currentUser) return;
    if (!window.confirm("Delete this imported sticker?")) return;

    try {
      const path = `users/${currentUser.uid}/stickers`;
      await deleteDoc(doc(db, path, stickerId));
    } catch (err) {
      console.error("Error deleting sticker:", err);
    }
  };

  return (
    <div className="flex flex-col h-72 bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden animate-in slide-in-from-bottom-2 duration-155">
      {/* Target Picker Header */}
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-slate-100 bg-slate-50/80">
        <div className="flex items-center gap-1.5 text-xs text-indigo-950 font-extrabold uppercase tracking-wide">
          <Smile className="w-4 h-4 text-indigo-600 animate-bounce" />
          <span>Sticker Drawer</span>
        </div>
        <button 
          type="button"
          onClick={onClose} 
          className="p-1 hover:bg-slate-200 rounded-full transition-colors cursor-pointer text-slate-400 hover:text-slate-700"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Segmented Tabbing Control */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-slate-100 bg-white shrink-0">
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('built-in')}
            className={`px-3 py-1 text-xs font-bold rounded-lg transition-all ${activeTab === 'built-in' ? 'bg-indigo-50 text-indigo-700 font-extrabold' : 'text-slate-500 hover:text-slate-800'}`}
          >
            Built-In Pack
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('custom')}
            className={`px-3 py-1 text-xs font-bold rounded-lg transition-all flex items-center gap-1 ${activeTab === 'custom' ? 'bg-indigo-50 text-indigo-700 font-extrabold' : 'text-slate-500 hover:text-slate-800'}`}
          >
            My Stickers
            {customStickers.length > 0 && (
              <span className="bg-indigo-200 text-indigo-800 text-[9px] px-1.5 py-0.2 rounded-full font-extrabold">
                {customStickers.length}
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading}
          className="flex items-center gap-1 px-2.5 py-1 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 shadow-md shadow-emerald-500/10 text-white rounded-lg text-[10px] font-extrabold transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
        >
          {isUploading ? (
            <Loader2 className="w-3 h-3 animate-spin" />
          ) : (
            <Upload className="w-3 h-3" />
          )}
          <span>Import Sticker</span>
        </button>
        <input 
          type="file" 
          ref={fileInputRef} 
          onChange={handleImportFile} 
          accept="image/*" 
          className="hidden" 
        />
      </div>

      {/* Grid Content Scroller */}
      <div className="flex-1 overflow-y-auto p-3.5 bg-slate-50/50">
        {activeTab === 'built-in' ? (
          <div className="grid grid-cols-4 gap-3.5">
            {DEFAULT_STICKERS.map((sticker) => (
              <button
                key={sticker.id}
                type="button"
                onClick={() => onSelectSticker(sticker.id, sticker.svg)}
                className="group flex flex-col items-center justify-center p-1.5 rounded-xl bg-white border border-slate-100 hover:border-indigo-200 hover:shadow-md hover:scale-110 active:scale-95 cursor-pointer transition-all w-full aspect-square"
                title={sticker.name}
              >
                <div 
                  className="w-12 h-12 object-contain"
                  dangerouslySetInnerHTML={{ __html: sticker.svg }}
                />
              </button>
            ))}
          </div>
        ) : (
          <div>
            {customStickers.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center text-slate-400">
                <div className="w-10 h-10 rounded-full bg-slate-100/80 flex items-center justify-center mb-1.5">
                  <ImageIcon className="w-5 h-5 text-slate-400" />
                </div>
                <p className="text-[11px] font-bold">No custom stickers imported</p>
                <p className="text-[10px] opacity-80 mt-0.5">Click the Import button above to add custom PNGs/GIFs!</p>
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-3.5">
                {customStickers.map((sticker) => (
                  <div
                    key={sticker.id}
                    onClick={() => onSelectSticker(sticker.id, sticker.stickerData)}
                    className="relative group aspect-square flex flex-col items-center justify-center p-1.5 rounded-xl bg-white border border-slate-100 hover:border-indigo-200 hover:shadow-md hover:scale-110 active:scale-95 cursor-pointer transition-all w-full"
                  >
                    <img 
                      src={sticker.stickerData} 
                      alt={sticker.name || 'imported sticker'} 
                      className="w-12 h-12 object-contain rounded-md" 
                    />
                    
                    {/* Trash Delete Overlay */}
                    <button
                      type="button"
                      onClick={(e) => handleDeleteCustomSticker(e, sticker.id)}
                      className="absolute -top-1.5 -right-1.5 p-1 bg-red-100 hover:bg-red-200 text-red-600 rounded-full transition-colors shadow-sm cursor-pointer opacity-0 group-hover:opacity-100"
                      title="Delete Sticker"
                    >
                      <Trash2 className="w-2.5 h-2.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
