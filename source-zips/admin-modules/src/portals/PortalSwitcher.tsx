import * as React from 'react';
import { User } from 'firebase/auth';
import { UserProfile, WhiteLabelConfig } from '../types';
import { COLOR_THEMES } from '../constants';
import { cn } from '../lib/utils';
import { Compass, Store, Settings, ChevronRight } from 'lucide-react';
import { motion } from 'motion/react';
import { toast } from 'sonner';

export const PortalSwitcher = ({ profile, user, whiteLabel, onSelectPortal }: { 
  profile: UserProfile | null, 
  user: User,
  whiteLabel: WhiteLabelConfig,
  onSelectPortal: (portal: 'customer' | 'cafe' | 'admin') => void 
}) => {
  const isSuperAdmin = profile?.role === 'admin' || profile?.uid === 'YvvwnGJoTab0bZg5YACGrhmq1U53' || profile?.uid === 'KrqBOrYSNZbKFkkgZ3t3Qsm2uH13' || user.uid === 'YvvwnGJoTab0bZg5YACGrhmq1U53' || user.uid === 'KrqBOrYSNZbKFkkgZ3t3Qsm2uH13' || user.email === 'rj.kobella@gmail.com' || user.email === 'christinakobella@gmail.com';
  const theme = COLOR_THEMES[whiteLabel.accentColor as keyof typeof COLOR_THEMES] || COLOR_THEMES.stone;

  return (
    <div className="max-w-4xl mx-auto p-6 sm:py-16 text-center">
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-12"
      >
        <span className={cn("uppercase text-xs tracking-widest font-bold px-3 py-1.5 rounded-full border", theme.text, theme.border + "/50", theme.lightBg)}>
          Welcome to {whiteLabel.appName || 'Cafe Express'} Hub
        </span>
        <h2 className="text-4xl sm:text-5xl font-serif font-bold text-stone-900 mt-4 tracking-tight">
          Select Your Interactive Gateway
        </h2>
        <p className="text-stone-500 mt-3 max-w-lg mx-auto text-sm sm:text-base">
          Connecting local food and beverage creators directly with hungry customers on a unified real-time grid.
        </p>
      </motion.div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Customer Portal Card */}
        <motion.div 
          whileHover={{ y: -5 }}
          className="bg-white p-8 rounded-3xl border border-stone-100 shadow-sm flex flex-col justify-between text-left hover:shadow-lg transition-transform cursor-pointer"
          onClick={() => onSelectPortal('customer')}
        >
          <div>
            <div className={cn("w-12 h-12 text-white rounded-2xl flex items-center justify-center mb-6 shadow-md", theme.bg)}>
              <Compass size={24} />
            </div>
            <h3 className="text-xl font-serif font-bold text-stone-900 mb-2">Customer Portal</h3>
            <p className="text-stone-505 text-sm leading-relaxed">
              Browse gorgeous menu boards across partnered cafes, construct orders, pay, and track live kitchen preparation status updates.
            </p>
          </div>
          <button className={cn("mt-8 flex items-center gap-1.5 font-bold text-xs uppercase tracking-wider group cursor-pointer", theme.text)}>
            Start Ordering
            <ChevronRight size={14} className="group-hover:translate-x-1 transition-transform" />
          </button>
        </motion.div>

        {/* Cafe Worker / Partner Portal Card */}
        <motion.div 
          whileHover={{ y: -5 }}
          className="bg-white p-8 rounded-3xl border border-stone-100 shadow-sm flex flex-col justify-between text-left hover:shadow-lg transition-transform cursor-pointer"
          onClick={() => onSelectPortal('cafe')}
        >
          <div>
            <div className={cn("w-12 h-12 text-white rounded-2xl flex items-center justify-center mb-6 shadow-md", theme.bg)}>
              <Store size={24} />
            </div>
            <h3 className="text-xl font-serif font-bold text-stone-900 mb-2">Cafe Vendor Portal</h3>
            <p className="text-stone-505 text-sm leading-relaxed">
              Register/list your unique micro-bistro, add custom menu items, set prices, and fulfill live incoming order tickets instantly.
            </p>
          </div>
          <button className={cn("mt-8 flex items-center gap-1.5 font-bold text-xs uppercase tracking-wider group cursor-pointer", theme.text)}>
            Enter Cafe KDS
            <ChevronRight size={14} className="group-hover:translate-x-1 transition-transform" />
          </button>
        </motion.div>

        {/* Super Admin Systems Card */}
        <motion.div 
          whileHover={{ y: -5 }}
          className={cn(
            "p-8 rounded-3xl border flex flex-col justify-between text-left transition-transform relative overflow-hidden",
            isSuperAdmin 
              ? "bg-stone-950 border-stone-900 text-white shadow-xl cursor-pointer" 
              : "bg-stone-50/50 border-stone-100 text-stone-400 cursor-not-allowed opacity-50"
          )}
          onClick={() => {
            if (isSuperAdmin) {
              onSelectPortal('admin');
            } else {
              toast.error("Access Restricted. Super Admin credentials are required.");
            }
          }}
        >
          <div>
            <div className={cn(
              "w-12 h-12 rounded-2xl flex items-center justify-center mb-6 shadow-md",
              isSuperAdmin ? "bg-amber-400 text-stone-950" : "bg-stone-200 text-stone-400"
            )}>
              <Settings size={24} />
            </div>
            <h3 className={cn("text-xl font-serif font-bold mb-2", isSuperAdmin ? "text-white" : "text-stone-400")}>
              Super Admin Suite
            </h3>
            <p className={cn("text-sm leading-relaxed", isSuperAdmin ? "text-stone-400" : "text-stone-300")}>
              Oversee all local cafes as physical cards, modify store configurations, edit user roles, delete cafes, and access bird's-eye metrics.
            </p>
          </div>
          <div>
            {isSuperAdmin ? (
              <button className="mt-8 flex items-center gap-1.5 font-bold text-xs uppercase tracking-wider text-amber-400 group cursor-pointer">
                Open Admin Console
                <ChevronRight size={14} className="group-hover:translate-x-1 transition-transform" />
              </button>
            ) : (
              <span className="mt-8 block text-[10px] font-bold uppercase tracking-widest text-stone-400">
                Super Admin Only
              </span>
            )}
          </div>
        </motion.div>
      </div>

      <div className="mt-12 text-stone-400 text-xs">
        Logged in as user-ID: <code className="bg-stone-100 p-1 rounded font-mono text-stone-600">{user.uid}</code>
      </div>
    </div>
  );
};
