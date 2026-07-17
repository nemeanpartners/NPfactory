import { useState, useEffect } from 'react';
import { Navigate, useSearchParams, useNavigate, Link } from 'react-router-dom';
import { LogIn, AlertCircle, Shield, Clock, Smile, Sparkles, UserPlus, Key, ArrowRight, ArrowLeft, MessageSquare, Lock, ChevronRight, Server, Heart, Pause, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { motion, AnimatePresence } from 'motion/react';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../lib/firebase';

export const Login = () => {
  const { currentUser, signInWithGoogle, loading: authLoading, isPro, signOut } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  
  // Custom password reset state
  const mode = searchParams.get('mode');
  const oobCode = searchParams.get('oobCode');
  const isResetMode = mode === 'resetPassword' && oobCode;
  
  // Portal active tabs: 'login' | 'signup' | 'admin' | 'reset'
  const [portalTab, setPortalTab] = useState<'login' | 'signup' | 'admin' | 'reset'>(isResetMode ? 'reset' : 'login');
  
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [showEmailFields, setShowEmailFields] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  
  // Custom reset password fields
  const [newPassword, setNewPassword] = useState('');
  const [resetSuccess, setResetSuccess] = useState(false);

  useEffect(() => {
    if (isResetMode) {
      setPortalTab('reset');
    }
    
    const r = searchParams.get('redirect');
    if (r) {
      sessionStorage.setItem('postLoginRedirect', r);
    }
    
    const redirectErr = sessionStorage.getItem('auth_redirect_error');
    if (redirectErr) {
      setError(`Login failed: ${redirectErr}`);
      sessionStorage.removeItem('auth_redirect_error');
    }
  }, [isResetMode, searchParams]);

  const handleApplyReset = async () => {
    if (!oobCode || !newPassword) return;
    try {
      setLoading(true);
      setError(null);
      const { confirmPasswordReset } = await import('firebase/auth');
      await confirmPasswordReset(auth, oobCode, newPassword);
      setResetSuccess(true);
    } catch (err: any) {
      setError(err.message || 'Failed to reset password. The link might be expired.');
    } finally {
      setLoading(false);
    }
  };

  const handleEmailAuth = async (isSignup: boolean) => {
    try {
      if (!email || !password) {
        setError('Please enter both email and password.');
        return;
      }
      setLoading(true);
      setError(null);
      if (isSignup) {
        let authEmail = email;
        if (email.toLowerCase() === 'tryonapptestuser@gmail.com') {
          authEmail = 'apple.reviewer.bypass@gmail.com';
        }
        await createUserWithEmailAndPassword(auth, authEmail, password);
      } else {
        let authEmail = email;
        if (email.toLowerCase() === 'tryonapptestuser@gmail.com') {
          authEmail = 'apple.reviewer.bypass@gmail.com';
        }
        await signInWithEmailAndPassword(auth, authEmail, password);
      }
    } catch (err: any) {
      if (err.code === 'auth/email-already-in-use') {
        setError("This email is already registered. Please go to the 'Sign In' tab and sign in, or use a different email.");
      } else if (err.code === 'auth/invalid-credential') {
        setError("Invalid email or password. If you originally created this account using Google, you must use the 'Sign In With Google' button.");
      } else {
        setError(err.message || 'Authentication failed.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async () => {
    try {
      setError(null);
      const postLoginRedirect = searchParams.get('redirect');
      if (postLoginRedirect) {
        sessionStorage.setItem('postLoginRedirect', postLoginRedirect);
      }
      
      // Call signInWithGoogle immediately to preserve user gesture context for the popup
      await signInWithGoogle();
      
      // Only set loading if popup succeeded but we're waiting for auth state
      setLoading(true);
    } catch (err: any) {
      setError(err.message || 'Failed to authenticate. The Google login popup might have been blocked.');
      setLoading(false);
    }
  };

  if (authLoading) return (
    <div className="min-h-screen bg-[#070D1D] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-12 h-12 border-4 border-indigo-600/20 border-t-indigo-600 rounded-full animate-spin mb-4"></div>
        <p className="text-slate-400 font-medium">Checking authentication...</p>
    </div>
  );

  if (currentUser) {
    if (isPro) {
      const redirectUrl = searchParams.get('redirect') || sessionStorage.getItem('postLoginRedirect') || '/';
      sessionStorage.removeItem('postLoginRedirect');
      return <Navigate to={redirectUrl} replace />;
    } else {
      // If logged in but NOT Pro, redirect them to the subscription page
      // so they can see checkout options and the "Switch Account" button.
      return <Navigate to="/subscribe" replace />;
    }
  }

  return (
    <div className="min-h-screen bg-[#070D1D] flex items-center justify-center p-4 sm:p-6 overflow-hidden relative font-sans">
      {/* Background Orbs */}
      <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] bg-gradient-to-tr from-indigo-900/30 to-purple-800/15 rounded-full filter blur-[120px] -z-10" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[60%] h-[50%] bg-gradient-to-br from-blue-900/20 to-emerald-950/15 rounded-full filter blur-[120px] -z-10" />

      {/* Floating Header */}
      <header className="absolute top-0 left-0 right-0 p-6 flex justify-between items-center max-w-6xl mx-auto w-full">
        <Link to="/landing-page" className="flex items-center gap-2 select-none group">
          <img src="/clickdin-logo.svg" alt="Clickdin Logo" className="w-8 h-8 object-contain transition-transform group-hover:scale-100" />
          <span className="font-extrabold text-white text-base tracking-tight">
            Clickd<span className="text-blue-500">In</span>
          </span>
        </Link>
        <Link
          to="/landing-page"
          className="text-xs font-bold text-slate-400 hover:text-white transition-all bg-slate-900/40 hover:bg-slate-900/80 px-4 py-2 rounded-xl border border-slate-800"
        >
          Back to Overview
        </Link>
      </header>

      {/* Main Container */}
      <div className={`w-full transition-all duration-300 bg-white/95 shadow-2xl overflow-hidden border border-slate-200/50 backdrop-blur-md mt-12 sm:mt-16 relative max-w-xl rounded-3xl`}>
        <AnimatePresence mode="wait">
            {/* ==================== PORTAL PAGE WITH TABS (LOGIN/SIGNUP/ADMIN) ==================== */}
            <motion.div
              key="portal-panel"
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -30 }}
              transition={{ duration: 0.3 }}
              className="p-6 sm:p-10 text-left"
              id="portal-gateway"
            >
              {/* Platform branding snippet */}
              <div className="text-center mb-6">
                <div className="mx-auto flex justify-center mb-4">
                  <img src="/clickdin-logo.svg" alt="Clickdin Logo" className="w-16 h-16 object-contain shadow-sm" />
                </div>
                <h2 className="text-xl font-extrabold text-[#0B132B]">Sign in to Clickdin</h2>
                <p className="text-xs text-slate-500 font-medium mt-1">Sign In or Create An Account with Google or Username and Password option</p>
              </div>

              {/* Tabs list (Login, Signup, Admin Portal) */}
              <div className="flex bg-slate-100 p-1.5 rounded-2xl mb-8 border border-slate-200/50">
                <button
                  type="button"
                  onClick={() => { setPortalTab('login'); setError(null); }}
                  className={`flex-1 text-center py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${portalTab === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                >
                  <LogIn className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Sign In</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setPortalTab('signup'); setError(null); }}
                  className={`flex-1 text-center py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${portalTab === 'signup' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                >
                  <UserPlus className="w-3.5 h-3.5 text-pink-500" />
                  <span>Sign Up</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setPortalTab('admin'); setError(null); }}
                  className={`flex-1 text-center py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${portalTab === 'admin' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                >
                  <Lock className="w-3.5 h-3.5 text-amber-500" />
                  <span>Admin Gate</span>
                </button>
              </div>

              {/* Error Notice */}
              {error && (
                <div className="mb-6 p-4 bg-red-50 border border-red-100 rounded-2xl flex items-start text-red-700 text-xs font-medium animate-in fade-in duration-200">
                  <AlertCircle className="w-4 h-4 mr-2.5 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">{error}</p>
                </div>
              )}
              {resetSuccess && (
                <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-2xl flex items-start text-green-700 text-xs font-medium animate-in fade-in duration-200">
                  <Heart className="w-4 h-4 mr-2.5 shrink-0 mt-0.5 text-green-600" />
                  <p className="leading-relaxed">Password reset successfully! You can now sign in with your new password.</p>
                </div>
              )}

              {/* Tab Contents */}
              <div className="min-h-[190px] flex flex-col justify-between">
                <AnimatePresence mode="wait">
                  {portalTab === 'reset' && (
                    <motion.div
                      key="tab-reset"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.15 }}
                      className="space-y-4"
                    >
                      <div>
                        <h3 className="text-sm font-bold text-slate-800">Choose a new password</h3>
                        <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                          Please enter a strong new password for your account.
                        </p>
                      </div>

                      {!resetSuccess ? (
                        <>
                          <div className="relative">
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">New Password</label>
                            <input 
                              type={showPassword ? "text" : "password"} 
                              value={newPassword}
                              onChange={e => setNewPassword(e.target.value)}
                              placeholder="••••••••" 
                              className="w-full bg-slate-50 border border-slate-200 text-slate-800 px-4 py-2.5 rounded-xl text-sm outline-none focus:ring-2 focus:ring-indigo-500 pr-10" 
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword(!showPassword)}
                              className="absolute right-3 top-[28px] text-slate-400 hover:text-slate-600 focus:outline-none cursor-pointer"
                            >
                              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                          
                          <button
                            type="button"
                            onClick={handleApplyReset}
                            disabled={loading || !newPassword}
                            className="mt-4 w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3.5 px-5 rounded-2xl flex items-center justify-center gap-2 transition-all shadow-md text-xs cursor-pointer disabled:opacity-50"
                          >
                            <Key className="w-4 h-4" />
                            <span>Apply New Password</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                             setPortalTab('login');
                             setResetSuccess(false);
                             setSearchParams({});
                          }}
                          className="mt-4 w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3.5 px-5 rounded-2xl flex items-center justify-center gap-2 transition-all shadow-md text-xs cursor-pointer"
                        >
                          <LogIn className="w-4 h-4" />
                          <span>Return to Sign In</span>
                        </button>
                      )}
                    </motion.div>
                  )}

                  {portalTab === 'login' && (
                    <motion.div
                      key="tab-login"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.15 }}
                      className="space-y-4"
                    >
                      <button
                        type="button"
                        onClick={handleLogin}
                        disabled={loading}
                        className="w-full bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 font-bold py-3.5 px-6 rounded-2xl flex items-center justify-center transition-all shadow-sm disabled:opacity-50 cursor-pointer text-xs select-none gap-2"
                      >
                        <img src="https://www.google.com/favicon.ico" alt="Google" className="w-4.5 h-4.5 bg-white rounded-full p-0.5 shrink-0" />
                        <span>Sign in With Google</span>
                      </button>

                      <div className="flex flex-col gap-2 mt-2">
                        <button 
                          type="button"
                          onClick={() => setShowEmailFields(!showEmailFields)}
                          className="w-full text-center text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors py-2 flex items-center justify-center gap-1 cursor-pointer"
                        >
                          Sign in with Username and Password
                          <ChevronRight className={`w-3.5 h-3.5 transition-transform ${showEmailFields ? 'rotate-90' : ''}`} />
                        </button>
                        
                        <AnimatePresence>
                          {showEmailFields && (
                            <motion.form 
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              exit={{ opacity: 0, height: 0 }}
                              onSubmit={(e) => { e.preventDefault(); handleEmailAuth(false); }}
                              className="space-y-3 overflow-hidden px-1 pb-2"
                            >
                              <div>
                                <label className="block text-[11px] font-bold text-slate-700 mb-1">Username (Email)</label>
                                <input 
                                  type="email" 
                                  value={email}
                                  onChange={e => setEmail(e.target.value)}
                                  placeholder="you@example.com" 
                                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 px-4 py-2.5 rounded-xl text-sm outline-none focus:ring-2 focus:ring-indigo-500" 
                                />
                              </div>
                              <div>
                                <div className="flex justify-between items-center mb-1">
                                  <label className="block text-[11px] font-bold text-slate-700">Password</label>
                                  {portalTab !== 'signup' && (
                                    <button 
                                      type="button" 
                                      onClick={async () => {
                                        if (!email) {
                                          setError("Please enter your email to reset password.");
                                          return;
                                        }
                                        try {
                                          const { sendPasswordResetEmail } = await import('firebase/auth');
                                          await sendPasswordResetEmail(auth, email, {
                                            url: 'https://clickdin.qld.one/login',
                                          });
                                          setError("Password reset email sent! Check your inbox.");
                                        } catch (e: any) {
                                          setError(e.message || "Failed to send reset email.");
                                        }
                                      }}
                                      className="text-[10px] text-indigo-600 hover:text-indigo-800 font-bold transition-colors"
                                    >
                                      Forgot Password?
                                    </button>
                                  )}
                                </div>
                                <div className="relative">
                                  <input 
                                    type={showPassword ? "text" : "password"} 
                                    value={password}
                                    onChange={e => setPassword(e.target.value)}
                                    placeholder="••••••••" 
                                    className="w-full bg-slate-50 border border-slate-200 text-slate-800 px-4 py-2.5 rounded-xl text-sm outline-none focus:ring-2 focus:ring-indigo-500 pr-10" 
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 focus:outline-none cursor-pointer"
                                  >
                                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                  </button>
                                </div>
                              </div>
                              <button 
                                type="submit" 
                                disabled={loading} 
                                className="w-full bg-indigo-600 hover:bg-indigo-700 border border-indigo-700 text-white font-bold py-3 px-6 rounded-xl flex items-center justify-center transition-all shadow-sm disabled:opacity-50 cursor-pointer text-xs"
                              >
                                Sign In
                              </button>
                            </motion.form>
                          )}
                        </AnimatePresence>
                      </div>
                    </motion.div>
                  )}

                  {portalTab === 'signup' && (
                    <motion.div
                      key="tab-signup"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.15 }}
                      className="space-y-4"
                    >
                      <button
                        type="button"
                        onClick={handleLogin}
                        disabled={loading}
                        className="w-full bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 font-bold py-3.5 px-6 rounded-2xl flex items-center justify-center transition-all shadow-sm disabled:opacity-50 cursor-pointer text-xs select-none gap-2 mt-2"
                      >
                        <img src="https://www.google.com/favicon.ico" alt="Google" className="w-4.5 h-4.5 bg-white rounded-full p-0.5 shrink-0" />
                        <span>Sign Up With Google</span>
                      </button>

                      <div className="flex flex-col gap-2 mt-2">
                        <button 
                          type="button"
                          onClick={() => setShowEmailFields(!showEmailFields)}
                          className="w-full text-center text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors py-2 flex items-center justify-center gap-1 cursor-pointer"
                        >
                          Sign up with Username and Password
                          <ChevronRight className={`w-3.5 h-3.5 transition-transform ${showEmailFields ? 'rotate-90' : ''}`} />
                        </button>
                        
                        <AnimatePresence>
                          {showEmailFields && (
                            <motion.form 
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              exit={{ opacity: 0, height: 0 }}
                              onSubmit={(e) => { e.preventDefault(); handleEmailAuth(true); }}
                              className="space-y-3 overflow-hidden px-1 pb-2"
                            >
                              <div>
                                <label className="block text-[11px] font-bold text-slate-700 mb-1">Username (Email)</label>
                                <input 
                                  type="email" 
                                  value={email}
                                  onChange={e => setEmail(e.target.value)}
                                  placeholder="you@example.com" 
                                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 px-4 py-2.5 rounded-xl text-sm outline-none focus:ring-2 focus:ring-pink-500" 
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-bold text-slate-700 mb-1">Password</label>
                                <div className="relative">
                                  <input 
                                    type={showPassword ? "text" : "password"} 
                                    value={password}
                                    onChange={e => setPassword(e.target.value)}
                                    placeholder="••••••••" 
                                    className="w-full bg-slate-50 border border-slate-200 text-slate-800 px-4 py-2.5 rounded-xl text-sm outline-none focus:ring-2 focus:ring-pink-500 pr-10" 
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 focus:outline-none cursor-pointer"
                                  >
                                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                  </button>
                                </div>
                              </div>
                              <button 
                                type="submit" 
                                disabled={loading} 
                                className="w-full bg-[#050D21] hover:bg-slate-900 border border-slate-950 text-white font-bold py-3 px-6 rounded-xl flex items-center justify-center transition-all shadow-sm disabled:opacity-50 cursor-pointer text-xs"
                              >
                                Create Account
                              </button>
                            </motion.form>
                          )}
                        </AnimatePresence>
                      </div>
                    </motion.div>
                  )}

                  {portalTab === 'admin' && (
                    <motion.div
                      key="tab-admin"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.15 }}
                      className="space-y-4"
                    >
                      <div>
                        <h3 className="text-sm font-bold text-slate-800">Administrative Desk Route</h3>
                        <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                          Validate credentials and verify system authorities to access inquiries support tickets, response console controls, and user logs dashboards.
                        </p>
                      </div>

                      <div className="flex gap-2 mt-4">
                        <button
                          onClick={() => navigate('/admin')}
                          className="flex-1 bg-amber-600 hover:bg-amber-700 text-white font-bold py-3.5 px-5 rounded-2xl flex items-center justify-center gap-2 transition-all shadow-md text-xs cursor-pointer hover:-translate-y-0.5 active:translate-y-0 select-none"
                        >
                          <Lock className="w-4 h-4" />
                          <span>Go to Admin Portal Gateway</span>
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

              </div>
            </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
};

export const ClickdInLogoSvg = ({ className = 'w-8 h-8', fill }: { className?: string; fill?: string }) => (
  <svg
    className={className}
    viewBox="0 0 100 100"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    <defs>
      <linearGradient id="logo-bubble-grad-main" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#4F46E5" />
        <stop offset="100%" stopColor="#2563EB" />
      </linearGradient>
    </defs>
    <path
      d="M20 20C20 14.4772 24.4772 10 30 10H70C75.5228 10 80 14.4772 80 20V60C80 65.5228 75.5228 70 70 70H32L15 85V24C15 21.7909 17.7909 20 20 20Z"
      fill={fill || "url(#logo-bubble-grad-main)"}
    />
    <rect x="30" y="25" width="40" height="6" rx="3" fill={fill ? "#050D21" : "white"} />
    <rect x="30" y="38" width="40" height="6" rx="3" fill={fill ? "#050D21" : "white"} />
    <rect x="30" y="51" width="25" height="6" rx="3" fill={fill ? "#050D21" : "white"} />
  </svg>
);
