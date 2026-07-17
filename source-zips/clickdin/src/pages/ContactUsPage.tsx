import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { 
  MessageSquare, 
  Shield, 
  Send, 
  ArrowLeft, 
  CheckCircle2, 
  Copy, 
  Check, 
  Clock, 
  Search, 
  HelpCircle, 
  FileText 
} from 'lucide-react';
import { db } from '../lib/firebase';
import { collection, doc, setDoc, getDoc, serverTimestamp } from 'firebase/firestore';

export const ContactUsPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // Navigation / Tab state
  const [activeTab, setActiveTab] = useState<'submit' | 'track'>('submit');

  // Submit Form state
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Status Tracking state
  const [trackingId, setTrackingId] = useState('');
  const [trackingEmail, setTrackingEmail] = useState('');
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingResult, setTrackingResult] = useState<any | null>(null);
  const [trackingError, setTrackingError] = useState<string | null>(null);

  // Copy state
  const [copied, setCopied] = useState(false);

  // Auto route to track if URL contains query params
  useEffect(() => {
    const id = searchParams.get('id');
    const emailParam = searchParams.get('email');
    if (id) {
      setTrackingId(id);
      setActiveTab('track');
      if (emailParam) {
        setTrackingEmail(emailParam);
        // Automatically trigger search
        handleAutoTrack(id, emailParam);
      }
    }
  }, [searchParams]);

  const handleAutoTrack = async (id: string, emailParam: string) => {
    try {
      setTrackingLoading(true);
      setTrackingError(null);
      const docRef = doc(db, 'public_inquiries', id.trim());
      const docSnap = await getDoc(docRef);

      if (!docSnap.exists()) {
        setTrackingError("No inquiry found matching this Tracking ID. Please verify and try again.");
        setTrackingResult(null);
      } else {
        const data = docSnap.data();
        if (data.email.toLowerCase().trim() !== emailParam.toLowerCase().trim()) {
          setTrackingError("Email address mismatch. Please provide the exact email address used during submission.");
          setTrackingResult(null);
        } else {
          setTrackingResult({ id: docSnap.id, ...data });
        }
      }
    } catch (err: any) {
      console.error("Error retrieving inquiry:", err);
      setTrackingError("Failed to fetch inquiry. Please check your network and try again.");
    } finally {
      setTrackingLoading(false);
    }
  };

  const handleCopyId = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) {
      setError("Please fill out all fields.");
      return;
    }

    try {
      setLoading(true);
      setError(null);

      // Create a document inside 'public_inquiries' collection in Firestore
      const inquiryRef = doc(collection(db, 'public_inquiries'));
      const id = inquiryRef.id;

      await setDoc(inquiryRef, {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        message: message.trim(),
        createdAt: serverTimestamp(),
        status: 'pending'
      });

      // Send confirmation email asynchronously (fails gracefully if SMTP is not configured)
      try {
        await fetch('/api/email/inquiry', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim().toLowerCase(),
            message: message.trim(),
          }),
        });
      } catch (emailErr) {
        console.error("Error sending inquiry confirmation email:", emailErr);
      }

      setSubmittedId(id);
      setSubmittedEmail(email.trim().toLowerCase());
      setSuccess(true);
      setName('');
      setEmail('');
      setMessage('');
    } catch (err: any) {
      console.error("Error submitting contact inquiry:", err);
      setError("Failed to submit inquiry. Please try again later.");
    } finally {
      setLoading(false);
    }
  };

  const handleTrackStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackingId.trim() || !trackingEmail.trim()) {
      setTrackingError("Please enter both the Tracking ID and Email Address.");
      return;
    }

    try {
      setTrackingLoading(true);
      setTrackingError(null);
      setTrackingResult(null);

      const docRef = doc(db, 'public_inquiries', trackingId.trim());
      const docSnap = await getDoc(docRef);

      if (!docSnap.exists()) {
        setTrackingError("No inquiry found matching this Tracking ID. Please verify the ID is correct.");
      } else {
        const data = docSnap.data();
        if (data.email.toLowerCase().trim() !== trackingEmail.trim().toLowerCase()) {
          setTrackingError("Email address mismatch. Please use the exact email provided when submitting.");
        } else {
          setTrackingResult({ id: docSnap.id, ...data });
        }
      }
    } catch (err: any) {
      console.error("Error seeking inquiry:", err);
      setTrackingError("Could not retrieve status. Ensure your tracking code is correct and try again.");
    } finally {
      setTrackingLoading(false);
    }
  };

  const startTrackingFromSuccess = () => {
    if (submittedId && submittedEmail) {
      setTrackingId(submittedId);
      setTrackingEmail(submittedEmail);
      setActiveTab('track');
      setSuccess(false);
      handleAutoTrack(submittedId, submittedEmail);
    }
  };

  return (
    <div className="h-screen overflow-y-auto bg-[#FCFDFE] text-[#0A122A] font-sans flex flex-col justify-between selection:bg-blue-100 selection:text-blue-900">
      {/* Header */}
      <header className="px-6 lg:px-12 py-6 border-b border-slate-100 bg-white shadow-sm shrink-0">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <Link to="/landing-page" className="flex items-center gap-2 font-black text-xl tracking-tight hover:opacity-90 transition-opacity">
            <span className="bg-gradient-to-tr from-blue-600 to-indigo-600 text-white w-8 h-8 rounded-xl flex items-center justify-center font-extrabold text-sm shadow-md">C</span>
            <span>Clickdin</span>
          </Link>

          <Link
            to="/landing-page"
            className="text-slate-600 hover:text-blue-600 font-semibold text-sm transition-colors flex items-center gap-1"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Home
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-xl">
          {success ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center shadow-lg animate-in zoom-in-95 duration-300">
              <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-100 flex items-center justify-center mx-auto text-emerald-600 mb-6">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h1 className="text-2xl font-black mb-1">Inquiry Registered!</h1>
              <p className="text-slate-500 font-medium text-sm leading-relaxed max-w-md mx-auto mb-6">
                Your message is safely stored in our central support desk. A support agent will review and issue a reply shortly.
              </p>

              {/* Unique Tracking Card */}
              {submittedId && (
                <div className="bg-slate-50 border border-slate-100 rounded-2xl p-5 mb-8 text-left space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-slate-450 uppercase tracking-wider">Inquiry Tracking Code</span>
                    <button
                      onClick={() => handleCopyId(submittedId)}
                      className="text-xs text-blue-600 hover:text-blue-700 font-bold flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="text-emerald-600">Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy ID</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="font-mono font-bold text-base text-slate-800 bg-white border border-slate-250/60 rounded-xl p-3 text-center tracking-wider select-all select-none">
                    {submittedId}
                  </div>
                  <p className="text-[11px] text-slate-400 font-medium text-center">
                    Copy and save this ID. You can plug it into our status checker to view the real-time response from the admin at any time!
                  </p>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-4 justify-center pt-2">
                <button
                  onClick={startTrackingFromSuccess}
                  className="px-6 py-3.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-2xl shadow-lg shadow-blue-600/20 transition-all hover:-translate-y-0.5 cursor-pointer flex items-center justify-center gap-2"
                >
                  <Search className="w-4 h-4" />
                  <span>Track Status Now</span>
                </button>
                <button
                  onClick={() => { setSuccess(false); setSubmittedId(null); }}
                  className="px-6 py-3.5 border border-slate-200 text-slate-700 font-bold rounded-2xl hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Send Another
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-lg animate-in fade-in slide-in-from-bottom-4 duration-500">
              {/* Navigation Tabs */}
              <div className="flex border-b border-slate-100 mb-8 pb-1">
                <button
                  onClick={() => { setActiveTab('submit'); setError(null); }}
                  className={`flex-1 pb-3 text-sm font-extrabold border-b-2 transition-all cursor-pointer ${activeTab === 'submit' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-400 hover:text-slate-600'}`}
                >
                  Submit Inquiry
                </button>
                <button
                  onClick={() => { setActiveTab('track'); setError(null); }}
                  className={`flex-1 pb-3 text-sm font-extrabold border-b-2 transition-all cursor-pointer ${activeTab === 'track' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-400 hover:text-slate-600'}`}
                >
                  Check Inquiry Status
                </button>
              </div>

              {activeTab === 'submit' ? (
                <>
                  <div className="mb-6">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-100 text-blue-600 font-bold text-xs tracking-wide uppercase mb-3">
                      <Shield className="w-3.5 h-3.5" /> Visitor Help Desk
                    </div>
                    <h1 className="text-2xl font-black tracking-tight mb-2 flex items-center gap-2">
                      Contact Us
                    </h1>
                    <p className="text-slate-500 font-medium text-sm leading-relaxed">
                      Have questions or need assistance? Fill out this secure visitor form. We generate a tracking ID so you can check replies anytime without an account!
                    </p>
                  </div>

                  <form onSubmit={handleSubmit} className="space-y-5">
                    {error && (
                      <div className="p-4 bg-red-50 border border-red-100 text-red-800 rounded-2xl text-xs font-bold animate-in fade-in">
                        {error}
                      </div>
                    )}

                    <div>
                      <label htmlFor="name" className="block text-[11px] font-extrabold text-slate-500 uppercase tracking-wider mb-2">
                        Your Name
                      </label>
                      <input
                        id="name"
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Enter your full name"
                        required
                        className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 text-sm text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white transition-all font-semibold placeholder-slate-400"
                      />
                    </div>

                    <div>
                      <label htmlFor="email" className="block text-[11px] font-extrabold text-slate-500 uppercase tracking-wider mb-2">
                        Email Address
                      </label>
                      <input
                        id="email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@example.com"
                        required
                        className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 text-sm text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white transition-all font-semibold placeholder-slate-400"
                      />
                    </div>

                    <div>
                      <label htmlFor="message" className="block text-[11px] font-extrabold text-slate-500 uppercase tracking-wider mb-2">
                        Message
                      </label>
                      <textarea
                        id="message"
                        rows={5}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="Please specify your questions, requests, or business inquiries in detail..."
                        required
                        className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 text-sm text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white transition-all font-semibold resize-none placeholder-slate-400"
                      />
                    </div>

                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={loading || !name.trim() || !email.trim() || !message.trim()}
                        className="w-full bg-[#0A122A] hover:bg-slate-900 disabled:bg-slate-300 text-white font-extrabold py-4 px-6 rounded-2xl transition-all flex items-center justify-center gap-2 shadow-lg shadow-slate-900/15 cursor-pointer disabled:cursor-not-allowed text-sm"
                      >
                        {loading ? (
                          <span>Sending Message...</span>
                        ) : (
                          <>
                            <Send className="w-4 h-4" />
                            <span>Submit Message</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </>
              ) : (
                <>
                  <div className="mb-6">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-100 text-indigo-600 font-bold text-xs tracking-wide uppercase mb-3">
                      <Clock className="w-3.5 h-3.5" /> Real-time status lookup
                    </div>
                    <h1 className="text-2xl font-black tracking-tight mb-2">
                      Track Inquiry Status
                    </h1>
                    <p className="text-slate-500 font-medium text-sm leading-relaxed">
                      Enter the secure Tracking ID generated at submission along with your Email to check on reply statuses and read official support feedback.
                    </p>
                  </div>

                  <form onSubmit={handleTrackStatus} className="space-y-5">
                    {trackingError && (
                      <div className="p-4 bg-red-50 border border-red-100 text-red-800 rounded-2xl text-xs font-bold animate-in fade-in">
                        {trackingError}
                      </div>
                    )}

                    <div>
                      <label htmlFor="trackingId" className="block text-[11px] font-extrabold text-slate-500 uppercase tracking-wider mb-2">
                        Inquiry Tracking ID
                      </label>
                      <input
                        id="trackingId"
                        type="text"
                        value={trackingId}
                        onChange={(e) => setTrackingId(e.target.value)}
                        placeholder="e.g. j7Vp9K3mR2d9S..."
                        required
                        className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 text-sm text-slate-950 font-mono focus:outline-none focus:border-indigo-600 focus:bg-white transition-all placeholder-slate-450"
                      />
                    </div>

                    <div>
                      <label htmlFor="trackingEmail" className="block text-[11px] font-extrabold text-slate-500 uppercase tracking-wider mb-2">
                        Registered Email Address
                      </label>
                      <input
                        id="trackingEmail"
                        type="email"
                        value={trackingEmail}
                        onChange={(e) => setTrackingEmail(e.target.value)}
                        placeholder="name@example.com"
                        required
                        className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 text-sm text-slate-900 focus:outline-none focus:border-indigo-600 focus:bg-white transition-all font-semibold placeholder-slate-400"
                      />
                    </div>

                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={trackingLoading || !trackingId.trim() || !trackingEmail.trim()}
                        className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white font-extrabold py-4 px-6 rounded-2xl transition-all flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/15 cursor-pointer disabled:cursor-not-allowed text-sm"
                      >
                        {trackingLoading ? (
                          <span>Fetching status...</span>
                        ) : (
                          <>
                            <Search className="w-4 h-4" />
                            <span>Check Status</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>

                  {/* Tracking Result Panel */}
                  {trackingResult && (
                    <div className="mt-8 border border-slate-200 rounded-2xl p-6 bg-slate-50/50 space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                        <span className="text-[10px] font-black uppercase text-slate-400 font-mono">
                          ID: {trackingResult.id.substring(0, 8)}...
                        </span>
                        {trackingResult.status === 'replied' ? (
                          <span className="text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-100 px-2.5 py-1 rounded-full select-none uppercase tracking-wider flex items-center gap-1">
                            <Check className="w-3 h-3 text-emerald-600" /> Resolved & Replied
                          </span>
                        ) : (
                          <span className="text-[10px] font-black bg-amber-50 text-amber-700 border border-amber-100 px-2.5 py-1 rounded-full select-none uppercase tracking-wider flex items-center gap-1">
                            <Clock className="w-3 h-3 text-amber-600" /> In Review
                          </span>
                        )}
                      </div>

                      <div className="space-y-3 text-left">
                        <div>
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Submitted Message</p>
                          <p className="text-slate-700 text-xs font-semibold leading-relaxed bg-white p-3 rounded-xl border border-slate-150">
                            {trackingResult.message}
                          </p>
                        </div>

                        {trackingResult.status === 'replied' && trackingResult.reply ? (
                          <div className="space-y-1.5">
                            <p className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider flex items-center gap-1">
                              <MessageSquare className="w-3 h-3" /> Support Team Response
                            </p>
                            <p className="text-slate-900 text-xs font-bold leading-relaxed bg-emerald-50/40 p-4 rounded-xl border border-emerald-100/50 italic">
                              "{trackingResult.reply}"
                            </p>
                            {trackingResult.repliedAt && (
                              <p className="text-[9px] text-slate-400 text-right font-medium">
                                Replied on {new Date(trackingResult.repliedAt.toDate ? trackingResult.repliedAt.toDate() : trackingResult.repliedAt).toLocaleString()}
                              </p>
                            )}
                          </div>
                        ) : (
                          <div className="bg-slate-100/70 border border-slate-200/50 rounded-xl p-4 flex gap-3">
                            <HelpCircle className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                            <div>
                              <p className="text-xs font-bold text-slate-700">Awaiting Response</p>
                              <p className="text-[11px] text-slate-500 leading-relaxed font-medium mt-0.5">
                                Our administrators have not replied to this ticket yet. You will get a notification here the moment a response is formulate. Please keep this ID handy!
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="px-6 py-6 border-t border-slate-100 bg-white shrink-0 text-center text-xs font-semibold text-slate-400">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <p>© 2026 Clickdin. All rights reserved.</p>
          <div className="flex gap-6">
            <Link to="/privacy-policy" className="hover:text-slate-600 transition-colors">Privacy Policy</Link>
            <Link to="/terms" className="hover:text-slate-600 transition-colors">Terms of Service</Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
