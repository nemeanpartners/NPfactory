/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { Login } from './pages/Login';
import { MainLayout } from './components/MainLayout';
import { MessagesLayout } from './components/MessagesLayout';
import { Conversations } from './pages/Conversations';
import { Chat } from './pages/Chat';
import { Search } from './pages/Search';
import { Settings } from './pages/Settings';
import { UserProfileDossier } from './pages/UserProfileDossier';
import { LandingPage } from './pages/LandingPage';
import { Welcome } from './pages/Welcome';
import { AdminPanel } from './pages/AdminPanel';
import { PrivacyPolicy } from './pages/PrivacyPolicy';
import { TermsOfService } from './pages/TermsOfService';
import { AuthAction } from './pages/AuthAction';
import { PaymentSuccess } from './pages/PaymentSuccess';
import { PaymentsPage } from './pages/PaymentsPage';
import { ContactUsPage } from './pages/ContactUsPage';

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { currentUser } = useAuth();
  if (!currentUser) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

const AuthRouteSelector = () => {
  const { currentUser, loading, isPro } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#070D1D] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-12 h-12 border-4 border-indigo-600/20 border-t-indigo-600 rounded-full animate-spin mb-4"></div>
        <p className="text-slate-400 font-medium">Loading Clickdin...</p>
      </div>
    );
  }

  if (!currentUser) {
    return <LandingPage />;
  }

  if (!isPro) {
    return <Navigate to="/subscribe" replace />;
  }

  return <MainLayout />;
};

const NativeIntentHandler = () => {
  const { currentUser } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!currentUser) return;

    const navigateToConversation = (conversationId?: string | null) => {
      if (!conversationId) return;
      navigate(`/c/${conversationId}`);
      localStorage.removeItem('clickin_pending_conversation');
    };

    const pendingConversationId = localStorage.getItem('clickin_pending_conversation');
    navigateToConversation(pendingConversationId);

    const onNativeConversation = (event: Event) => {
      const customEvent = event as CustomEvent<{ conversationId?: string }>;
      navigateToConversation(customEvent.detail?.conversationId || null);
    };

    window.addEventListener('clickin-native-open-conversation', onNativeConversation as EventListener);
    return () => {
      window.removeEventListener('clickin-native-open-conversation', onNativeConversation as EventListener);
    };
  }, [currentUser, navigate]);

  return null;
};

const EmptyChat = () => (
  <div className="flex-1 flex flex-col items-center justify-center bg-white text-slate-400">
    <div className="mb-6 text-slate-300">
      <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10 3L11.5 8.5L17 10L11.5 11.5L10 17L8.5 11.5L3 10L8.5 8.5L10 3Z" />
        <path d="M19 14V20M16 17H22" strokeWidth="1.5" />
        <circle cx="15.5" cy="18.5" r="1" fill="currentColor" stroke="none" />
      </svg>
    </div>
    <h2 className="text-lg font-bold text-slate-600 mb-2">No chat conversation active</h2>
    <p className="max-w-sm text-center text-sm leading-relaxed text-slate-400">
      Pick an encrypted channel on the left sidebar, or open the "+" panel to trigger direct lines.
    </p>
  </div>
);

export default function App() {
  return (
    <AuthProvider>
      <Router>
        <NativeIntentHandler />
        <Routes>
          <Route path="/auth/action" element={<AuthAction />} />
          <Route path="/login" element={<Login />} />
          <Route path="/admin" element={<AdminPanel />} />
          <Route path="/landing-page" element={<LandingPage />} />
          <Route path="/welcome" element={<Welcome />} />
          <Route path="/privacy-policy" element={<PrivacyPolicy />} />
          <Route path="/terms" element={<TermsOfService />} />
          <Route path="/contact" element={<ContactUsPage />} />
          <Route path="/contact-us" element={<ContactUsPage />} />
          <Route path="/payment/success" element={<Navigate to="/payments/success" replace />} />
          <Route path="/payments/success" element={<PaymentSuccess />} />
          <Route path="/subscribe" element={<PaymentsPage />} />
          <Route path="/upgrade" element={<Navigate to="/subscribe" replace />} />
          <Route path="/payments" element={<Navigate to="/subscribe" replace />} />
          <Route
            path="/"
            element={
              <AuthRouteSelector />
            }
          >
            <Route element={<MessagesLayout />}>
              <Route index element={<EmptyChat />} />
              <Route path="c/:conversationId" element={<Chat />} />
              <Route path="c/:conversationId/profile" element={<UserProfileDossier />} />
              <Route path="search" element={<Search />} />
              <Route path="settings" element={<Settings />} />
            </Route>
          </Route>
        </Routes>
      </Router>
    </AuthProvider>
  );
}
