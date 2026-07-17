import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { CheckCircle, ShieldAlert, LoaderCircle, Sparkles, MessageSquare, ShieldCheck, ArrowRight, LogIn } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { isNativeIOSWrapper } from '../lib/nativeBridge';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';

export const PaymentSuccess = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { currentUser, loading, refreshProfile } = useAuth();
  const [stage, setStage] = useState<'verifying' | 'success' | 'error' | 'redirecting'>('verifying');
  const [errorMsg, setErrorMsg] = useState('');
  const [countdown, setCountdown] = useState(5);
  const [returningToApp, setReturningToApp] = useState(false);
  const shouldReturnToApp = searchParams.get('return') === 'app';
  const inNativeWrapper = isNativeIOSWrapper();

  useEffect(() => {
    console.log('[PaymentSuccess] authLoading:', loading, 'user?.uid:', currentUser?.uid);
    if (loading) return;

    const verifyPayment = async () => {
      let sessionId = searchParams.get('session_id');
      console.log('[PaymentSuccess] session_id from URL:', sessionId);
      
      if (!sessionId) {
        sessionId = sessionStorage.getItem('pending_subscription_session');
        console.log('[PaymentSuccess] session_id from storage:', sessionId);
      }

      if (!sessionId) {
        sessionId = 'manual_activation';
      }

      try {
        if (sessionId !== 'manual_activation') {
          console.log('[PaymentSuccess] calling backend to verify session:', sessionId);
          const res = await fetch(`/api/billing/checkout-session/${sessionId}`);
          if (!res.ok) {
            throw new Error('Failed to verify session with server.');
          }
          const sessionData = await res.json();
          console.log('[PaymentSuccess] checkout session metadata:', sessionData.session?.metadata);
          
          if (sessionData.session?.payment_status !== 'paid') {
            throw new Error('Payment was not successful or is still pending.');
          }
        } else {
          if (!currentUser) {
            throw new Error('User not logged in for manual activation.');
          }
          const userRef = doc(db, 'users', currentUser.uid);
          const userSnap = await getDoc(userRef);
          if (!userSnap.exists()) {
            throw new Error('User profile not found.');
          }
        }

        if (currentUser) {
          const userRef = doc(db, 'users', currentUser.uid);
          const nameParts = (currentUser.displayName || 'Unknown').split(' ');
          const firstName = nameParts[0];
          const lastName = nameParts.slice(1).join(' ');

          await setDoc(userRef, {
            displayName: currentUser.displayName || 'Unknown',
            firstName: firstName,
            lastName: lastName,
            email: currentUser.email || '',
            photoURL: currentUser.photoURL || '',
            isPro: true,
            subscriptionActive: true,
            subscriptionStatus: 'active',
            subscription: {
              status: 'active',
              paymentDate: Date.now(),
              renewalDate: Date.now() + (30 * 24 * 60 * 60 * 1000), // 30 days
              sessionId: sessionId
            }
          }, { merge: true });
          console.log('[PaymentSuccess] Premium status successfully written directly to Firestore!');
        }

        sessionStorage.removeItem('pending_subscription_session');
        sessionStorage.removeItem('clickin_external_checkout_pending');

        if (refreshProfile) {
          try {
            await refreshProfile();
          } catch (e) {
            console.error('[PaymentSuccess] Failed to refresh profile:', e);
          }
        }

        setStage('success');
      } catch (err: any) {
        console.error('Subscription error:', err);
        setErrorMsg(err.message || 'Failed to activate subscription.');
        setStage('error');
      }
    };

    verifyPayment();
  }, [currentUser, loading, searchParams]);

  const handleReturnToApp = () => {
    const target = `${window.location.pathname}${window.location.search}`;
    setReturningToApp(true);
    window.location.href = `clickdin://return?target=${encodeURIComponent(target)}`;
  };

  // Handle countdown and auto-redirection
  useEffect(() => {
    if (stage !== 'success') return;

    if (shouldReturnToApp && !inNativeWrapper) {
      return;
    }

    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setStage('redirecting');
          navigate('/', { replace: true });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [stage, navigate, shouldReturnToApp, inNativeWrapper]);

  useEffect(() => {
    if (stage !== 'success' || !shouldReturnToApp || inNativeWrapper) {
      return;
    }

    const timer = window.setTimeout(() => {
      handleReturnToApp();
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [stage, shouldReturnToApp, inNativeWrapper, handleReturnToApp]);

  return (
    <div className="min-h-screen bg-[#070D1D] flex items-center justify-center p-4">
      {/* Background radial glow */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(99,102,241,0.08)_0%,transparent_60%)] pointer-events-none" />

      <div className="w-full max-w-lg bg-[#0F172A] border border-[#1E293B] rounded-3xl p-8 text-center shadow-2xl relative overflow-hidden">
        {/* Subtle decorative top colored bar */}
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-emerald-500 via-indigo-500 to-blue-500" />

        {stage === 'verifying' && (
          <div className="py-6">
            <div className="relative flex justify-center items-center mb-6">
              <div className="absolute w-24 h-24 rounded-full border-2 border-indigo-500/20 animate-pulse" />
              <LoaderCircle className="w-16 h-16 text-indigo-500 animate-spin" />
            </div>
            <h2 className="text-2xl font-bold text-white mb-2 tracking-tight">Verifying Subscription...</h2>
            <p className="text-slate-400 text-sm max-w-sm mx-auto">
              We are finalizing your payment with Stripe and setting up your premium environment. Please do not close this window.
            </p>
          </div>
        )}

        {(stage === 'success' || stage === 'redirecting') && (
          <div className="py-2">
            {/* Success icon with pulsing green ring */}
            <div className="relative flex justify-center items-center mb-6">
              <div className="absolute w-24 h-24 rounded-full bg-emerald-500/10 animate-ping duration-1000" />
              <div className="absolute w-20 h-20 rounded-full bg-emerald-500/20 animate-pulse" />
              <CheckCircle className="w-16 h-16 text-emerald-500 relative z-10" />
            </div>

            <h2 className="text-2xl font-bold text-white mb-1 tracking-tight">Payment Successful!</h2>
            <p className="text-emerald-400/90 font-medium text-sm mb-6 flex items-center justify-center gap-1.5">
              <Sparkles className="w-4 h-4 animate-bounce" /> ClickdIn Premium is Active
            </p>

            {/* Premium features checklist box */}
            <div className="bg-[#1E293B]/50 border border-[#334155] rounded-2xl p-5 mb-8 text-left max-w-sm mx-auto">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-indigo-400 mb-3">Premium benefits unlocked:</h3>
              <ul className="space-y-3">
                <li className="flex items-start gap-2.5 text-sm text-slate-300">
                  <Sparkles className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>AI Insights:</strong> Advanced dossier auto-categorization & detailed profiles</span>
                </li>
                <li className="flex items-start gap-2.5 text-sm text-slate-300">
                  <MessageSquare className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Unlimited Lines:</strong> Start unlimited conversations without any thresholds</span>
                </li>
                <li className="flex items-start gap-2.5 text-sm text-slate-300">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Priority Channel:</strong> Accelerated message routing and premier status flag</span>
                </li>
              </ul>
            </div>

            {currentUser ? (
              <div className="space-y-4">
                {shouldReturnToApp && !inNativeWrapper ? (
                  <div className="pt-2 max-w-xs mx-auto space-y-3">
                    <p className="text-sm text-slate-400">
                      Your payment completed in Safari. Return to the Clickdin app to continue.
                    </p>
                    <button
                      onClick={handleReturnToApp}
                      className="w-full bg-blue-600 hover:bg-blue-500 text-white rounded-full py-3.5 px-6 font-bold text-sm transition-all shadow-lg hover:shadow-blue-500/25 flex items-center justify-center gap-2"
                    >
                      Return to Clickdin App <ArrowRight className="w-4 h-4" />
                    </button>
                    {returningToApp && (
                      <p className="text-xs text-slate-500">
                        If the app did not open automatically, switch back to Clickdin manually.
                      </p>
                    )}
                  </div>
                ) : (
                  <>
                {/* User badge */}
                <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-indigo-500/10 rounded-full border border-indigo-500/20">
                  {currentUser.photoURL ? (
                    <img src={currentUser.photoURL} alt="Avatar" className="w-5 h-5 rounded-full object-cover" referrerpolicy="no-referrer" />
                  ) : (
                    <div className="w-5 h-5 bg-indigo-600 rounded-full flex items-center justify-center text-[10px] font-bold text-white">
                      {currentUser.displayName?.charAt(0) || 'U'}
                    </div>
                  )}
                  <span className="text-xs font-medium text-indigo-300">{currentUser.displayName || 'Subscribed user'}</span>
                </div>

                <div className="pt-2 max-w-xs mx-auto">
                  <button
                    onClick={() => navigate('/', { replace: true })}
                    className="w-full bg-blue-600 hover:bg-blue-500 text-white rounded-full py-3.5 px-6 font-bold text-sm transition-all shadow-lg hover:shadow-blue-500/25 flex items-center justify-center gap-2 hover:-translate-y-0.5 active:translate-y-0"
                  >
                    Enter ClickdIn Now <ArrowRight className="w-4 h-4" />
                  </button>
                  <p className="text-xs text-slate-500 mt-3 animate-pulse">
                    Auto-redirecting to dashboard in {countdown}s...
                  </p>
                </div>
                  </>
                )}
              </div>
            ) : (
              <div className="space-y-4 max-w-xs mx-auto">
                <p className="text-sm text-slate-400 mb-2">
                  Please sign in with your Google Account to access your new premium subscription features.
                </p>
                <Link
                  to={`/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`}
                  className="w-full bg-indigo-600 hover:bg-indigo-500 text-white rounded-full py-3.5 px-6 font-bold text-sm transition-all shadow-lg hover:shadow-indigo-500/25 flex items-center justify-center gap-2 hover:-translate-y-0.5 active:translate-y-0"
                >
                  <LogIn className="w-4 h-4" /> Sign In to Access <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            )}
          </div>
        )}

        {stage === 'error' && (
          <div className="py-4">
            <div className="relative flex justify-center items-center mb-6">
              <div className="absolute w-24 h-24 rounded-full bg-red-500/10 animate-pulse" />
              <ShieldAlert className="w-16 h-16 text-red-500 relative z-10" />
            </div>
            <h2 className="text-2xl font-bold text-white mb-2 tracking-tight">Activation Failed</h2>
            <p className="text-slate-400 text-sm mb-6 max-w-sm mx-auto">{errorMsg}</p>
            <div className="flex flex-col gap-2.5 max-w-xs mx-auto">
              <button 
                onClick={() => navigate('/')} 
                className="w-full bg-slate-800 hover:bg-slate-700 text-white rounded-full py-3 px-6 font-bold text-sm transition-colors"
              >
                Return Home
              </button>
              <button 
                onClick={() => setStage('verifying')} 
                className="w-full bg-indigo-600 hover:bg-indigo-500 text-white rounded-full py-3 px-6 font-bold text-sm transition-colors"
              >
                Retry Verification
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};


