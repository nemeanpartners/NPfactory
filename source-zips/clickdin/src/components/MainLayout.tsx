import React from 'react';
import { Outlet } from 'react-router-dom';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: (string | undefined | null | false)[]) {
  return twMerge(clsx(inputs));
}

export const MainLayout = () => {
  return (
    <div className="app-shell flex flex-col bg-slate-50 min-h-dvh text-slate-900 font-sans h-dvh overflow-hidden">
      {/* Main Content */}
      <main className="flex-1 flex flex-col min-h-0 overflow-hidden">
        <Outlet />
      </main>
    </div>
  );
};
