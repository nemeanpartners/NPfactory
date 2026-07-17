import React from 'react';
import { Outlet, useLocation, NavLink } from 'react-router-dom';
import { MessageSquare, Settings } from 'lucide-react';
import { Conversations } from '../pages/Conversations';
import { cn } from './MainLayout';

export const MessagesLayout = () => {
  const location = useLocation();
  const isChatRoute = location.pathname.startsWith('/c/');
  const isSearchRoute = location.pathname.startsWith('/search');
  const isSettingsRoute = location.pathname.startsWith('/settings');

  // On mobile (less than md), hide sidebar if view is chat, search or settings
  const shouldHideSidebarOnMobile = isChatRoute || isSearchRoute || isSettingsRoute;
  
  // On mobile (less than md), show right pane on chat, search or settings. Hide otherwise.
  const shouldShowRightOnMobile = isChatRoute || isSearchRoute || isSettingsRoute;

  return (
    <div className="flex-1 flex min-h-0 bg-white">
      {/* Left Sidebar - Conversations List + Tab Bar */}
      <div className={`w-full md:w-80 lg:w-[350px] flex-shrink-0 flex flex-col border-r border-slate-200 ${shouldHideSidebarOnMobile ? 'hidden md:flex' : 'flex'}`}>
        <div className="flex-1 overflow-y-auto min-h-0">
          <Conversations hideHeader={true} />
        </div>

        {/* Bottom NavBar inline under the chats list */}
        <nav className="h-20 bg-white border-t border-slate-100 flex items-center justify-around px-4 shadow-[0_-2px_10px_-4px_rgba(0,0,0,0.05)] w-full shrink-0 relative z-50">
          <NavItem to="/" icon={<MessageSquare />} label="MESSAGES" />
          <NavItem to="/settings" icon={<Settings />} label="SETTINGS" />
        </nav>
      </div>

      {/* Right Content - Chat or Empty State */}
      <div className={`flex-1 flex flex-col min-w-0 ${!shouldShowRightOnMobile ? 'hidden md:flex' : 'flex'} bg-slate-50`}>
        <Outlet />
      </div>
    </div>
  );
};

const NavItem = ({ to, icon, label }: { to: string; icon: React.ReactNode; label: string }) => (
  <NavLink
    to={to}
    className={({ isActive }) =>
      cn(
        "flex flex-col items-center justify-center p-2 rounded-2xl transition-colors cursor-pointer w-24",
        isActive ? "text-indigo-600 font-bold" : "text-slate-400 hover:text-slate-600"
      )
    }
  >
    {({ isActive }) => (
      <>
        {React.cloneElement(icon as React.ReactElement, {
          className: "w-5 h-5 mb-1",
        })}
        <span className="text-[10px] font-bold tracking-wider">{label}</span>
      </>
    )}
  </NavLink>
);
