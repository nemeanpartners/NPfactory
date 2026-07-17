import React, { useState, useEffect } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { isNativeIOSWrapper, openNativeExternalBrowser } from '../lib/nativeBridge';
import { ShieldCheck, Check, LoaderCircle, Zap } from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';

export const PaymentsPage = () => {
    const { currentUser, loading, signOut } = useAuth();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const [selectedPlan, setSelectedPlan] = useState<'Starter' | 'Professional' | 'Enterprise'>('Professional');
    const [isProcessing, setIsProcessing] = useState(false);
    const [checkoutMessage, setCheckoutMessage] = useState('');
    const [hasAttemptedAutoCheckout, setHasAttemptedAutoCheckout] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');

    const canceled = searchParams.get('canceled');

    const [isPro, setIsPro] = useState<boolean | null>(null);

    useEffect(() => {
        if (!currentUser) {
            setIsPro(false);
            return;
        }
        
        const fetchUserProfile = async () => {
            try {
                const userRef = doc(db, 'users', currentUser.uid);
                const snap = await getDoc(userRef);
                if (snap.exists()) {
                    const data = snap.data();
                    setIsPro(!!data.isPro);
                } else {
                    setIsPro(false);
                }
            } catch (err) {
                console.error("Failed to fetch user profile for payments:", err);
                setIsPro(false);
            }
        };
        fetchUserProfile();
    }, [currentUser]);

    useEffect(() => {
        if (isPro) {
            navigate('/', { replace: true });
        }
    }, [isPro, navigate]);

    useEffect(() => {
        const autoCheckoutPlan = searchParams.get('checkout');
        if (autoCheckoutPlan && currentUser && !isProcessing && isPro === false) {
            // We set the selected plan and then immediately checkout.
            // But we need to use a ref or just call handleCheckout with the plan.
            // handleCheckout isn't in scope here, so we will define handleCheckout first,
            // or just move this effect down.
        }
    }, [searchParams, currentUser, isProcessing, isPro]);

    const handleCheckout = async (planToCheckout?: string) => {
        if (!currentUser) {
            navigate(`/login?redirect=/subscribe?checkout=${planToCheckout || selectedPlan}`);
            return;
        }

        setIsProcessing(true);
        setErrorMsg('');
        setCheckoutMessage('');

        const useExternalSafariCheckout = isNativeIOSWrapper();

        let newWindow: Window | null = null;
        let isInIframe = false;
        try {
            isInIframe = window.top !== window.self;
        } catch (e) {
            isInIframe = true;
        }

        if (isInIframe && !useExternalSafariCheckout) {
            newWindow = window.open('', '_blank');
            if (newWindow) {
                newWindow.document.write('Loading secure checkout...');
            } else {
                setErrorMsg('Please allow popups to open Stripe Checkout, or open this app in a new tab.');
                setIsProcessing(false);
                return;
            }
        }

        try {
            const res = await fetch('/api/billing/checkout-session', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    plan: planToCheckout || selectedPlan,
                    interval: 'monthly',
                    userId: currentUser.uid,
                    userEmail: currentUser.email || ''
                })
            });

            if (!res.ok) {
                let errData;
                try {
                    errData = await res.json();
                } catch (e) {
                    throw new Error('Server returned an invalid response (not JSON)');
                }
                throw new Error(errData?.error || 'Failed to create checkout session');
            }

            const data = await res.json();

            if (useExternalSafariCheckout) {
                const opened = openNativeExternalBrowser(data.url);
                if (!opened) {
                    throw new Error('Unable to open Safari for secure checkout.');
                }
                sessionStorage.setItem('clickin_external_checkout_pending', '1');
                setCheckoutMessage('Complete your purchase in Safari. When payment finishes, tap Return to Clickdin to come back to the app.');
                setIsProcessing(false);
                return;
            }
            
            if (isInIframe && newWindow) {
                newWindow.location.href = data.url;
            } else if (!isInIframe) {
                window.location.href = data.url;
            }
            
            // We intentionally don't reset isProcessing here if successful 
            // so the button stays in "Processing" while redirecting.
        } catch (error: any) {
            console.error('Checkout error:', error);
            if (newWindow) newWindow.close();
            setErrorMsg(error.message);
            setIsProcessing(false);
        }
    };

    useEffect(() => {
        const autoCheckoutPlan = searchParams.get('checkout');
        
        if (autoCheckoutPlan && !loading && !currentUser) {
            // Auto redirect to login if they wanted to checkout
            navigate(`/login?redirect=/subscribe?checkout=${autoCheckoutPlan}`, { replace: true });
            return;
        }

        if (autoCheckoutPlan && currentUser && !isProcessing && isPro === false && !hasAttemptedAutoCheckout) {
            setHasAttemptedAutoCheckout(true);
            const planToUse = autoCheckoutPlan === 'true' ? 'Professional' : autoCheckoutPlan;
            setSelectedPlan(planToUse as any);
            handleCheckout(planToUse);
        }
    }, [searchParams, currentUser, isProcessing, isPro, hasAttemptedAutoCheckout, loading, navigate]);

    if (loading) return (
        <div className="min-h-screen bg-[#FCFDFE] flex items-center justify-center">
            <LoaderCircle className="w-12 h-12 text-blue-600 animate-spin" />
        </div>
    );

    const plans = [
        {
            name: 'Professional',
            description: 'For power users',
            priceMonthly: 8.99,
            priceYearly: 8.99,
            features: ['Advanced analytics', 'Unlimited connections', 'Priority support', 'AI Insights'],
            popular: true
        }
    ];

    return (
        <div className="min-h-screen overflow-y-auto bg-slate-50 py-12 px-4 sm:px-6 lg:px-8 pb-32">
            <div className="max-w-7xl mx-auto">
                <div className="text-center">
                    <ShieldCheck className="w-16 h-16 text-blue-600 mx-auto mb-4" />
                    <h2 className="text-3xl font-extrabold text-slate-900 sm:text-4xl">
                        Upgrade to Premium
                    </h2>
                    <p className="mt-4 text-lg text-slate-600">
                        Unlock powerful features and take your experience to the next level.
                    </p>
                    
                    {isPro === false && (
                        <div className="mt-6 inline-flex flex-col sm:flex-row items-center gap-2 bg-blue-50 text-blue-800 px-6 py-3 rounded-2xl text-sm font-semibold border border-blue-200 shadow-sm">
                            <span>{currentUser ? `Currently logged in as ${currentUser.email}. Want to switch accounts?` : "Already have an account or active subscription?"}</span>
                            <button
                                onClick={async () => {
                                    if (currentUser) {
                                        await signOut();
                                    }
                                    navigate('/login');
                                }}
                                className="text-blue-600 hover:text-blue-800 font-bold underline cursor-pointer bg-transparent border-none p-0 inline"
                            >
                                {currentUser ? "Sign out and log into another account" : "Log in here first to verify your status"}
                            </button>
                        </div>
                    )}
                    
                    {canceled && (
                        <div className="mt-4 inline-flex items-center gap-2 bg-amber-50 text-amber-700 px-4 py-2 rounded-full text-sm font-medium border border-amber-200">
                            Payment was canceled. You can try again below.
                        </div>
                    )}
                    {checkoutMessage && (
                        <div className="mt-4 inline-flex items-center gap-2 bg-blue-50 text-blue-700 px-4 py-2 rounded-full text-sm font-medium border border-blue-200 max-w-xl">
                            {checkoutMessage}
                        </div>
                    )}
                    {errorMsg && (
                        <div className="mt-4 inline-flex items-center gap-2 bg-red-50 text-red-700 px-4 py-2 rounded-full text-sm font-medium border border-red-200">
                            {errorMsg}
                        </div>
                    )}
                </div>

                <div className="mt-12 flex justify-center">
                    <div className="inline-flex items-center gap-2 bg-indigo-50 text-indigo-700 px-4 py-2 rounded-full text-sm font-semibold border border-indigo-200">
                        Special Offer: Go Pro Today
                    </div>
                </div>

                <div className="mt-8 max-w-md mx-auto">
                    {plans.map((plan) => (
                        <div 
                            key={plan.name} 
                            onClick={() => setSelectedPlan(plan.name as any)}
                            className={`relative flex flex-col p-8 rounded-3xl bg-white cursor-pointer transition-all border-2 border-blue-600 shadow-xl ring-4 ring-blue-600/10`}
                        >
                            {plan.popular && (
                                <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-blue-600 text-white text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wide">
                                    Most Popular
                                </div>
                            )}
                            <h3 className="text-xl font-semibold text-slate-900">{plan.name}</h3>
                            <p className="mt-2 text-slate-500 text-sm">{plan.description}</p>
                            <p className="mt-6 flex items-baseline gap-x-2">
                                <span className="text-5xl font-extrabold tracking-tight text-slate-900">
                                    ${plan.priceMonthly}
                                </span>
                                <span className="text-sm font-semibold leading-6 text-slate-500">
                                    /mo
                                </span>
                            </p>
                            <ul className="mt-8 space-y-3 text-sm leading-6 text-slate-600 flex-1">
                                {plan.features.map((feature) => (
                                    <li key={feature} className="flex gap-x-3">
                                        <Check className="h-6 w-5 flex-none text-blue-600" aria-hidden="true" />
                                        {feature}
                                    </li>
                                ))}
                            </ul>
                            
                            <button
                                onClick={(e) => { e.stopPropagation(); setSelectedPlan(plan.name as any); handleCheckout(); }}
                                disabled={isProcessing}
                                className={`mt-8 w-full block rounded-full py-3.5 px-3 text-center text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 transition-all ${
                                    selectedPlan === plan.name
                                        ? 'bg-blue-600 text-white hover:bg-blue-700 shadow-md focus-visible:outline-blue-600'
                                        : 'bg-slate-50 text-slate-900 hover:bg-slate-100 ring-1 ring-inset ring-slate-200'
                                }`}
                            >
                                {isProcessing && selectedPlan === plan.name ? (
                                    <span className="flex items-center justify-center gap-2">
                                        <LoaderCircle className="w-4 h-4 animate-spin" />
                                        Processing...
                                    </span>
                                ) : currentUser ? 'Get Subscription Now' : 'Sign in to subscribe'}
                            </button>
                        </div>
                    ))}
                </div>
                
                <div className="mt-16 text-center">
                    <a href="/" className="text-sm font-semibold text-slate-500 hover:text-slate-800 transition-colors">
                        Return to Dashboard
                    </a>
                </div>
                
                {errorMsg && (
                    <div className="mt-6 max-w-md mx-auto p-4 bg-red-50 text-red-700 rounded-xl text-center text-sm border border-red-200">
                        {errorMsg}
                    </div>
                )}
            </div>
        </div>
    );
};
