import { WhiteLabelConfig } from './types';

export const CATEGORIES = ['Coffee', 'Tea', 'Breakfast', 'Lunch', 'Pastries', 'Desserts'];

export const COLOR_THEMES = {
  stone: {
    name: 'Mineral Obsidian',
    bg: 'bg-stone-900',
    hoverBg: 'hover:bg-stone-800',
    text: 'text-stone-900',
    border: 'border-stone-205',
    lightBg: 'bg-stone-50',
    ring: 'focus:ring-stone-900',
    badge: 'bg-stone-900 text-white',
    rawBg: 'bg-stone-950',
    accentText: 'text-stone-500'
  },
  amber: {
    name: 'Warm Espresso',
    bg: 'bg-amber-600',
    hoverBg: 'hover:bg-amber-700',
    text: 'text-amber-600',
    border: 'border-amber-100',
    lightBg: 'bg-amber-50',
    ring: 'focus:ring-amber-500',
    badge: 'bg-amber-500 text-white',
    rawBg: 'bg-amber-600',
    accentText: 'text-amber-600'
  },
  emerald: {
    name: 'Organic Sage',
    bg: 'bg-emerald-600',
    hoverBg: 'hover:bg-emerald-700',
    text: 'text-emerald-600',
    border: 'border-emerald-100',
    lightBg: 'bg-emerald-50',
    ring: 'focus:ring-emerald-500',
    badge: 'bg-emerald-500 text-white',
    rawBg: 'bg-emerald-600',
    accentText: 'text-emerald-600'
  },
  rose: {
    name: 'Boutique Rose',
    bg: 'bg-rose-600',
    hoverBg: 'hover:bg-rose-700',
    text: 'text-rose-600',
    border: 'border-rose-100',
    lightBg: 'bg-rose-50',
    ring: 'focus:ring-rose-500',
    badge: 'bg-rose-500 text-white',
    rawBg: 'bg-rose-600',
    accentText: 'text-rose-600'
  },
  indigo: {
    name: 'Bayside Blue',
    bg: 'bg-indigo-600',
    hoverBg: 'hover:bg-indigo-700',
    text: 'text-indigo-600',
    border: 'border-indigo-100',
    lightBg: 'bg-indigo-50',
    ring: 'focus:ring-indigo-500',
    badge: 'bg-indigo-500 text-white',
    rawBg: 'bg-indigo-650',
    accentText: 'text-indigo-650'
  },
  violet: {
    name: 'Lavender Matcha',
    bg: 'bg-violet-600',
    hoverBg: 'hover:bg-violet-700',
    text: 'text-violet-600',
    border: 'border-violet-100',
    lightBg: 'bg-violet-50',
    ring: 'focus:ring-violet-500',
    badge: 'bg-violet-550 text-white',
    rawBg: 'bg-violet-600',
    accentText: 'text-violet-600'
  }
};

export const DEFAULT_WHITE_LABEL: WhiteLabelConfig = {
  singleCafeMode: false,
  defaultCafeId: null,
  appName: 'Cafe Express',
  accentColor: 'stone'
};

export const PRESET_IMAGES = [
  { name: 'Cozy Coffeehouse', url: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=600&q=80' },
  { name: 'Modern Espresso Bar', url: 'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=600&q=80' },
  { name: 'Parisian Bistro', url: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=600&q=80' },
  { name: 'Botanical Matcha Lounge', url: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=600&q=80' },
  { name: 'Urban Roast Yard', url: 'https://images.unsplash.com/photo-1453614512568-c4024d13c247?auto=format&fit=crop&w=600&q=80' }
];
