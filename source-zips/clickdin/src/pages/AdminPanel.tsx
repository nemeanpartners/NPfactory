import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate, Link } from 'react-router-dom';
import { collection, query, getDocs, doc, updateDoc, deleteDoc, orderBy, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Shield, Users, Mail, MessageSquare, Check, RefreshCw, Send, Trash2, ArrowLeft, LogOut, CheckCircle, Clock, AlertTriangle } from 'lucide-react';
import { ClickdInLogoSvg } from './Login';

interface Ticket {
  id: string;
  name: string;
  email: string;
  message: string;
  status: 'pending' | 'replied';
  createdAt: any;
  reply?: string;
  repliedAt?: any;
  collectionName: 'tickets' | 'public_inquiries';
}

export const AdminPanel = () => {
  const { currentUser, signOut, signInWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [totalUsers, setTotalUsers] = useState<number | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [loadingTickets, setLoadingTickets] = useState(true);
  
  // Login states for Admin Verification page
  const [adminLoginLoading, setAdminLoginLoading] = useState(false);
  const [adminLoginError, setAdminLoginError] = useState<string | null>(null);

  // Selected ticket for reply action
  const [activeTicket, setActiveTicket] = useState<Ticket | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replySubmitting, setReplySubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Hardcoded Admin UID requirement and developer testing account
  const ADMIN_UID = 'oezDT1hVlpWlOFq7SaxlS0NLZ8q2';
  const isAdmin = currentUser && (currentUser.uid === ADMIN_UID || currentUser.email === 'christinalucas1216@gmail.com');

  // Google sign in trigger for admin portal
  const handleAdminGoogleSignIn = async () => {
    try {
      setAdminLoginLoading(true);
      setAdminLoginError(null);
      await signInWithGoogle();
    } catch (err: any) {
      console.error('Admin Google sign-in failed:', err);
      setAdminLoginError(err.message || 'Verification login failed. Please try again.');
    } finally {
      setAdminLoginLoading(false);
    }
  };

  // Sign out helper
  const handleAdminSignOut = async () => {
    try {
      await signOut();
      navigate('/login');
    } catch (err) {
      console.error('Failed to logout admin', err);
    }
  };

  // Load ticket details and registered users counts
  useEffect(() => {
    if (!isAdmin) return;

    // Fetch total registered users list
    const fetchUsersCount = async () => {
      try {
        setLoadingUsers(true);
        const usersSnap = await getDocs(collection(db, 'users'));
        setTotalUsers(usersSnap.size);
      } catch (err) {
        console.error('Failed to retrieve registered users count:', err);
      } finally {
        setLoadingUsers(false);
      }
    };
    fetchUsersCount();

    // Listen to real-time additions of contact support tickets and public inquiries
    let inAppTickets: Ticket[] = [];
    let publicInquiries: Ticket[] = [];

    const updateMergedTickets = () => {
      const merged = [...inAppTickets, ...publicInquiries].sort((a, b) => {
        const secondsA = a.createdAt?.seconds || (a.createdAt?.toDate ? a.createdAt.toDate().getTime() / 1000 : Date.now() / 1000);
        const secondsB = b.createdAt?.seconds || (b.createdAt?.toDate ? b.createdAt.toDate().getTime() / 1000 : Date.now() / 1000);
        return secondsB - secondsA;
      });
      setTickets(merged);
      setLoadingTickets(false);
    };

    const ticketsQuery = query(collection(db, 'tickets'), orderBy('createdAt', 'desc'));
    const unsubscribeTickets = onSnapshot(ticketsQuery, (snapshot) => {
      inAppTickets = snapshot.docs.map(docSnap => ({
        id: docSnap.id,
        collectionName: 'tickets' as const,
        ...docSnap.data()
      } as Ticket));
      updateMergedTickets();
    }, (error) => {
      console.error('Error listening to tickets stream:', error);
      setLoadingTickets(false);
    });

    const publicQuery = query(collection(db, 'public_inquiries'), orderBy('createdAt', 'desc'));
    const unsubscribePublic = onSnapshot(publicQuery, (snapshot) => {
      publicInquiries = snapshot.docs.map(docSnap => ({
        id: docSnap.id,
        collectionName: 'public_inquiries' as const,
        ...docSnap.data()
      } as Ticket));
      updateMergedTickets();
    }, (error) => {
      console.error('Error listening to public inquiries stream:', error);
      setLoadingTickets(false);
    });

    return () => {
      unsubscribeTickets();
      unsubscribePublic();
    };
  }, [isAdmin]);

  // Reply ticketing action
  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket || !replyText.trim()) return;

    try {
      setReplySubmitting(true);
      const ticketRef = doc(db, activeTicket.collectionName, activeTicket.id);
      
      await updateDoc(ticketRef, {
        status: 'replied',
        reply: replyText.trim(),
        repliedAt: serverTimestamp()
      });

      // Send email reply to user
      try {
        await fetch('/api/email/reply', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            name: activeTicket.name,
            email: activeTicket.email,
            originalMessage: activeTicket.message,
            reply: replyText.trim(),
          }),
        });
      } catch (emailErr) {
        console.error("Error sending admin reply email:", emailErr);
      }

      setSuccessMsg(`Reply recorded and transmitted to ticket client: ${activeTicket.email}`);
      setReplyText('');
      setActiveTicket(null);
      
      // Clear success notification after a few seconds
      setTimeout(() => setSuccessMsg(null), 5000);
    } catch (err) {
      console.error('Failed to submit ticket reply:', err);
      alert('Error updating DB ticket details.');
    } finally {
      setReplySubmitting(false);
    }
  };

  // Delete ticket record
  const handleDeleteTicket = async (ticketId: string, collectionName: 'tickets' | 'public_inquiries') => {
    if (!confirm('Are you certain you wish to delete this support inquiries ticket record?')) return;
    try {
      await deleteDoc(doc(db, collectionName, ticketId));
      if (activeTicket?.id === ticketId) {
        setActiveTicket(null);
      }
    } catch (err) {
      console.error('Error deleting ticket logs:', err);
    }
  };

  // RENDER ACCESS CONTROL BLOCKERS
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-[#F8F9FD] flex flex-col items-center justify-center p-6 text-center select-none" id="admin_gate_login_required">
        <div className="bg-white border border-slate-200/80 p-8 rounded-3xl shadow-xl max-w-sm w-full space-y-6">
          <div className="w-14 h-14 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center mx-auto border border-blue-100">
            <Shield className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-bold text-[#0B132B]">Admin Verification</h2>
            <p className="text-xs leading-relaxed text-slate-500">
              This terminal provides direct query and console support panels. Connect with Google to verify administrative authorization.
            </p>
          </div>

          {adminLoginError && (
            <div className="p-3 bg-red-50 border border-red-100 text-red-700 text-xs rounded-xl font-semibold text-left">
              {adminLoginError}
            </div>
          )}

          <div className="space-y-3 pt-2">
            <button
              onClick={handleAdminGoogleSignIn}
              disabled={adminLoginLoading}
              className="w-full bg-[#050D21] hover:bg-slate-900 text-white font-bold py-3.5 px-4 rounded-xl flex items-center justify-center transition-all cursor-pointer shadow-md text-xs disabled:bg-slate-400 gap-2.5"
              id="admin_google_login_gate_btn"
            >
              {adminLoginLoading ? (
                <div className="flex items-center gap-2">
                  <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span>Verifying OAuth...</span>
                </div>
              ) : (
                <>
                  <svg className="w-4 h-4 bg-white rounded-full p-0.5 shrink-0" viewBox="0 0 24 24" fill="none">
                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22c-.22-.67-.35-1.37-.35-2.1z" fill="#FBBC05" />
                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" fill="#EA4335" />
                  </svg>
                  <span>Authentication via Google</span>
                </>
              )}
            </button>

            <Link
              to="/login"
              className="w-full bg-white hover:bg-slate-50 text-slate-600 border border-slate-200 font-bold py-3 px-4 rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 shadow-sm"
            >
              <ArrowLeft className="w-4 h-4 text-slate-400" />
              <span>Back to Login Gateway</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#F8F9FD] flex flex-col items-center justify-center p-6 text-center select-none" id="admin_gate_forbidden">
        <div className="bg-white border border-red-100 p-8 rounded-3xl shadow-xl max-w-sm w-full space-y-6">
          <div className="w-14 h-14 bg-red-50 text-red-600 rounded-2xl flex items-center justify-center mx-auto border border-red-100">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-bold text-red-800">Administrator Access Denied</h2>
            <p className="text-xs leading-relaxed text-slate-500">
              Your logged-in identity (<span className="font-bold text-slate-700">{currentUser.email}</span>) does not possess authority to access this system administrator route.
            </p>
          </div>
          <div className="flex gap-3">
            <button
              onClick={handleAdminSignOut}
              className="flex-1 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold py-3 px-4 rounded-xl text-xs transition-all shadow-sm flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-4 h-4 text-red-500" />
              <span>Sign Out</span>
            </button>
            <Link
              to="/"
              className="flex-1 bg-slate-900 hover:bg-slate-800 text-white font-bold py-3 px-4 rounded-xl text-xs transition-all shadow-sm flex items-center justify-center text-center"
            >
              Back to App
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Active Admin Dashboard UI
  const pendingCount = tickets.filter(t => t.status === 'pending').length;

  return (
    <div className="min-h-screen bg-[#F8F9FD] flex flex-col font-sans" id="clickdin_admin_dashboard">
      
      {/* Top Admin Header */}
      <header className="bg-[#050D21] text-white px-6 py-4 flex items-center justify-between shadow-md">
        <div className="flex items-center gap-3">
          <ClickdInLogoSvg className="w-8 h-8" />
          <div className="text-left">
            <h1 className="font-extrabold text-base tracking-tight leading-none bg-gradient-to-r from-blue-400 to-indigo-300 bg-clip-text text-transparent">
              ClickdIn Console
            </h1>
            <span className="text-[9.5px] font-bold text-slate-400 tracking-widest uppercase">
              System Admin
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:block text-right pr-1">
            <p className="text-xs font-bold text-slate-200">{currentUser.displayName || 'Support Manager'}</p>
            <p className="text-[10px] font-medium text-slate-400">{currentUser.email}</p>
          </div>
          
          <Link
            to="/"
            className="text-xs font-bold bg-slate-800/80 hover:bg-slate-700 text-white px-3.5 py-2.5 rounded-xl transition-all border border-slate-700 flex items-center gap-1.5 shadow-sm"
            title="Return to the ClickdIn Chat Application"
          >
            <span>Exit Console</span>
          </Link>

          <button
            onClick={handleAdminSignOut}
            className="p-2.5 bg-slate-800/80 hover:bg-red-950 hover:text-red-300 rounded-xl transition-all cursor-pointer border border-slate-700 text-slate-300"
            title="Sign Out Admin Session"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Admin Console Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Left Column: Metrics & Inquiries List */}
        <div className="lg:col-span-8 space-y-6">
          
          {/* Metrics Row */}
          <div className="grid grid-cols-3 gap-4">
            
            {/* Total Registered Users */}
            <div className="bg-white border border-slate-200/80 p-5 rounded-2xl shadow-sm text-left relative overflow-hidden flex flex-col justify-between">
              <div>
                <Users className="w-5 h-5 text-blue-500 mb-2" />
                <h4 className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider leading-none">Registered Users</h4>
              </div>
              <p className="text-2xl font-black text-slate-800 mt-2">
                {loadingUsers ? (
                  <span className="text-xs font-bold text-slate-400">Loading...</span>
                ) : (
                  totalUsers ?? 0
                )}
              </p>
            </div>

            {/* Total Tickets */}
            <div className="bg-white border border-slate-200/80 p-5 rounded-2xl shadow-sm text-left relative overflow-hidden flex flex-col justify-between">
              <div>
                <MessageSquare className="w-5 h-5 text-indigo-500 mb-2" />
                <h4 className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider leading-none">Total Inquiries</h4>
              </div>
              <p className="text-2xl font-black text-slate-800 mt-2">
                {loadingTickets ? (
                  <span className="text-xs font-bold text-slate-400">Loading...</span>
                ) : (
                  tickets.length
                )}
              </p>
            </div>

            {/* Pending Tickets */}
            <div className="bg-white border border-slate-200/80 p-5 rounded-2xl shadow-sm text-left relative overflow-hidden flex flex-col justify-between">
              <div>
                <Clock className="w-5 h-5 text-amber-500 mb-2" />
                <h4 className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider leading-none">Pending Tickets</h4>
              </div>
              <p className={`text-2xl font-black mt-2 ${pendingCount > 0 ? 'text-amber-600' : 'text-slate-800'}`}>
                {loadingTickets ? (
                  <span className="text-xs font-bold text-slate-400">Loading...</span>
                ) : (
                  pendingCount
                )}
              </p>
            </div>
          </div>

          {/* Success Banner */}
          {successMsg && (
            <div className="p-3 bg-emerald-50 text-emerald-800 border border-emerald-100 rounded-xl text-xs font-bold flex items-center gap-2" id="admin_success_banner">
              <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Tickets List Card Container */}
          <div className="bg-white border border-slate-200/80 rounded-2xl shadow-sm flex flex-col">
            <div className="px-5 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <div className="text-left">
                <h3 className="font-extrabold text-slate-800 text-sm">Customer Support Inquiries</h3>
                <p className="text-[10.5px] text-slate-400 font-semibold">Real-time SaaS feedback and ticket entries</p>
              </div>
              <span className="text-xs font-bold bg-indigo-50 border border-indigo-100 text-indigo-700 px-2.5 py-1 rounded-full">
                Tickets Feed
              </span>
            </div>

            <div className="divide-y divide-slate-100 overflow-y-auto max-h-[500px]">
              {loadingTickets ? (
                <div className="py-12 text-center text-slate-400 text-xs font-bold">
                  Loading support inquiries tickets...
                </div>
              ) : tickets.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-xs font-bold">
                  No tickets have been registered through the landing page yet.
                </div>
              ) : (
                tickets.map((t) => {
                  const dateStr = t.createdAt ? new Date(t.createdAt.seconds * 1000).toLocaleString() : 'Just now';
                  const isSelected = activeTicket?.id === t.id;
                  return (
                    <div 
                      key={t.id} 
                      className={`p-5 flex flex-col md:flex-row md:items-start justify-between gap-4 transition-all hover:bg-slate-50/50 ${
                        isSelected ? 'bg-blue-50/30' : ''
                      }`}
                    >
                      <div className="space-y-2 text-left flex-1 max-w-xl">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-extrabold text-xs text-slate-800">{t.name}</span>
                          <span className="text-[10px] text-slate-400 font-semibold">•</span>
                          <span className="text-[11px] text-slate-500 font-medium">{t.email}</span>
                          
                          {/* Collection Source Badge */}
                          {t.collectionName === 'public_inquiries' ? (
                            <span className="text-[9px] font-black bg-blue-50 text-blue-700 border border-blue-100 px-2 py-0.5 rounded-full select-none uppercase tracking-wider">
                              Public Guest Inquiry
                            </span>
                          ) : (
                            <span className="text-[9px] font-black bg-indigo-50 text-indigo-700 border border-indigo-100 px-2 py-0.5 rounded-full select-none uppercase tracking-wider">
                              In-App Ticket
                            </span>
                          )}

                          {/* Status Badge */}
                          {t.status === 'replied' ? (
                            <span className="text-[9px] font-black bg-emerald-50 text-emerald-700 border border-emerald-100 px-2 py-0.5 rounded-full select-none flex items-center gap-1 uppercase tracking-wider">
                              <Check className="w-2.5 h-2.5 text-emerald-600" /> Replied
                            </span>
                          ) : (
                            <span className="text-[9px] font-black bg-amber-50 text-amber-700 border border-amber-100 px-2 py-0.5 rounded-full select-none flex items-center gap-1 uppercase tracking-wider">
                              <Clock className="w-2.5 h-2.5 text-amber-600" /> Unresolved
                            </span>
                          )}
                        </div>

                        <p className="text-slate-600 text-xs leading-relaxed break-words font-medium">
                          {t.message}
                        </p>

                        {/* Stored Reply details if present */}
                        {t.reply && (
                          <div className="mt-3 p-3 bg-slate-50 border border-slate-100 rounded-xl space-y-1">
                            <h5 className="text-[10px] font-bold text-slate-700 flex items-center gap-1">
                              <CheckCircle className="w-3 h-3 text-emerald-500" /> Support Desk Response:
                            </h5>
                            <p className="text-[11px] text-slate-500 italic leading-normal">
                              "{t.reply}"
                            </p>
                          </div>
                        )}

                        <div className="text-[9.5px] font-bold text-slate-400 tracking-wide pt-1">
                          Received: {dateStr}
                        </div>
                      </div>

                      {/* Control buttons */}
                      <div className="flex md:flex-col items-center gap-2 justify-end shrink-0 pt-1 md:pt-0">
                        <button
                          onClick={() => {
                            setActiveTicket(t);
                            setReplyText(t.reply || '');
                          }}
                          className={`text-xs font-bold py-1.5 px-3 rounded-lg transition-all border whitespace-nowrap cursor-pointer ${
                            t.status === 'replied'
                              ? 'bg-white hover:bg-slate-100 text-slate-600 border-slate-200'
                              : 'bg-indigo-600 hover:bg-indigo-700 text-white border-transparent'
                          }`}
                        >
                          {t.status === 'replied' ? 'Edit Response' : 'Formulate Reply'}
                        </button>
                        <button
                          onClick={() => handleDeleteTicket(t.id, t.collectionName)}
                          className="p-1.5 hover:bg-red-50 hover:text-red-600 rounded-lg text-slate-400 transition-all cursor-pointer border border-transparent hover:border-red-100"
                          title="Purge Ticket Log"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Active Inquiries Reply Desk */}
        <div className="lg:col-span-4 lg:sticky lg:top-24 h-fit">
          <div className="bg-white border border-slate-200/80 rounded-2xl shadow-sm p-6 text-left space-y-6">
            <h3 className="font-extrabold text-slate-800 text-sm pb-3 border-b border-slate-100 flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#2563EB]" /> Support Reply Desk
            </h3>

            {activeTicket ? (
              <form onSubmit={handleSendReply} className="space-y-4">
                <div className="space-y-1">
                  <span className="text-[9.5px] font-black text-slate-400 uppercase tracking-widest block">Recipient Ticket Client</span>
                  <p className="text-xs font-bold text-slate-800">{activeTicket.name}</p>
                  <p className="text-[11px] text-slate-500">{activeTicket.email}</p>
                </div>

                <div className="space-y-1.5 pt-2">
                  <label htmlFor="desk_reply_text" className="text-[9.5px] font-black text-slate-400 uppercase tracking-widest block">
                    Formulate Electronic Reply Description
                  </label>
                  <textarea
                    id="desk_reply_text"
                    required
                    rows={6}
                    placeholder="Type official admin support response here..."
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-blue-500 transition-all font-medium resize-none"
                  />
                </div>

                <div className="flex gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTicket(null);
                      setReplyText('');
                    }}
                    className="flex-1 bg-white hover:bg-slate-50 text-slate-600 font-bold py-2 px-3 border border-slate-200 rounded-xl text-xs transition-all text-center cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={replySubmitting}
                    className="flex-1 bg-[#050D21] hover:bg-slate-900 text-white font-bold py-2 px-3 rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:bg-slate-400 shadow-sm"
                  >
                    {replySubmitting ? (
                      <span>Saving...</span>
                    ) : (
                      <>
                        <span>Submit Response</span>
                        <Send className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </form>
            ) : (
              <div className="py-12 text-center text-slate-400 text-xs font-semibold">
                Click "Formulate Reply" on any ticket in the feed logs to compose an official administrative response.
              </div>
            )}
          </div>
        </div>

      </main>

    </div>
  );
};
