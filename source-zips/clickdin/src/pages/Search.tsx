import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { collection, query, getDocs, doc, setDoc, onSnapshot, serverTimestamp, where, orderBy } from 'firebase/firestore';
import { UserPlus, Check, Clock, Search as SearchIcon, MessageSquare } from 'lucide-react';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { UserProfile, FriendRequest, OperationType } from '../types';
import { handleFirestoreError } from '../lib/error';
import { cn } from '../components/MainLayout';

export const Search = () => {
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!currentUser) return;
    
    const fetchUsers = async () => {
      try {
        const snap = await getDocs(collection(db, 'users'));
        const usersList = snap.docs.map(d => ({ uid: d.id, ...d.data() } as UserProfile));
        setAllUsers(usersList);
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'users');
      } finally {
        setLoading(false);
      }
    };
    fetchUsers();

    // Listen to friend requests involving me
    const q = query(
      collection(db, 'friend_requests'),
      // cannot use OR easily without composite index, so let's separate queries or fetch all where 'to' is me and 'from' is me
      // Because we used 'to' or 'from' in rules, we might need composite indexes for OR, or just fetch 'to'==me and 'from'==me separately
    );
    
    const unsubscribeTo = onSnapshot(query(collection(db, 'friend_requests'), where('to', '==', currentUser.uid)), (snap) => {
      const parsed = snap.docs.map(d => ({ id: d.id, ...d.data() } as FriendRequest));
      setRequests(prev => {
        const others = prev.filter(p => !parsed.find(n => n.id === p.id) && p.to !== currentUser.uid);
        return [...others, ...parsed];
      });
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'friend_requests'));
    
    const unsubscribeFrom = onSnapshot(query(collection(db, 'friend_requests'), where('from', '==', currentUser.uid)), (snap) => {
      const parsed = snap.docs.map(d => ({ id: d.id, ...d.data() } as FriendRequest));
      setRequests(prev => {
        const others = prev.filter(p => !parsed.find(n => n.id === p.id) && p.from !== currentUser.uid);
        return [...others, ...parsed];
      });
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'friend_requests'));

    return () => {
      unsubscribeTo();
      unsubscribeFrom();
    };
  }, [currentUser]);

  const filteredUsers = searchTerm.trim() === '' ? [] : allUsers.filter(u => {
    if (u.uid === currentUser?.uid) return false;
    const term = searchTerm.toLowerCase();
    const fullName = `${u.firstName || ''} ${u.lastName || ''}`.trim().toLowerCase();
    const displayName = (u.displayName || '').toLowerCase();
    const email = (u.email || '').toLowerCase();
    return displayName.includes(term) || email.includes(term) || fullName.includes(term);
  });

  const sendRequest = async (toUid: string) => {
    if (!currentUser) return;
    try {
      const requestId = `${currentUser.uid}_${toUid}`;
      await setDoc(doc(db, 'friend_requests', requestId), {
        from: currentUser.uid,
        to: toUid,
        status: 'pending',
        createdAt: serverTimestamp()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'friend_requests');
    }
  };

  return (
    <div className="ios-safe-top-page flex-1 flex flex-col bg-white min-h-0 h-full">
      <div className="border-b border-slate-200 px-6 py-4 flex items-center h-20 shrink-0 shadow-sm z-10 w-full animate-in fade-in duration-300">
        <Link to="/" className="md:hidden mr-4 p-2 -ml-2 text-slate-500 hover:text-slate-700 bg-slate-50 rounded-xl">
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </Link>
        <h1 className="text-xl font-bold text-slate-900">Search Users</h1>
      </div>
      
      <div className="flex-1 overflow-y-auto p-6 max-w-4xl w-full mx-auto space-y-8">
        <section>
          <div className="flex mb-6">
            <div className="relative flex-1">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
                <SearchIcon className="w-5 h-5" />
              </span>
              <input 
                type="text" 
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Search by name or email..."
                className="w-full bg-slate-100 border-none rounded-xl py-3 pl-10 pr-4 text-sm focus:ring-2 focus:ring-indigo-500/20 transition-all outline-none text-slate-800"
              />
            </div>
          </div>

          <div className="space-y-4">
            {filteredUsers.length === 0 && !loading && searchTerm && (
              <p className="text-slate-500 text-center py-8">No users found matching "{searchTerm}"</p>
            )}
            {loading && (
              <p className="text-slate-500 text-center py-8">Loading users...</p>
            )}
            {filteredUsers.map(u => {
              const reqToThem = requests.find(r => r.from === currentUser?.uid && r.to === u.uid);
              const reqFromThem = requests.find(r => r.to === currentUser?.uid && r.from === u.uid);
              
              const isAccepted = reqToThem?.status === 'accepted' || reqFromThem?.status === 'accepted';
              const isPending = reqToThem?.status === 'pending';

              return (
                <div key={u.uid} className="flex items-center justify-between p-3 border border-slate-100 rounded-xl hover:bg-slate-50 transition-colors shadow-sm">
                  <div className="flex items-center gap-4">
                    <img src={u.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(u.displayName)}&background=4f46e5&color=fff`} alt={u.displayName} className="w-12 h-12 rounded-full shadow-sm" />
                    <div>
                      <h3 className="text-sm font-semibold text-slate-800">{u.displayName}</h3>
                      <p className="text-xs text-slate-400">{u.email}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {isAccepted && (
                      <button 
                        onClick={() => {
                          const sortedIds = [currentUser!.uid, u.uid].sort();
                          const convId = sortedIds.join('_');
                          navigate(`/c/${convId}`);
                        }}
                        className="flex items-center text-indigo-600 bg-indigo-50 hover:bg-indigo-100 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all border border-indigo-100 shadow-sm"
                        title="Chat with friend"
                      >
                        <MessageSquare className="w-3.5 h-3.5 mr-1" /> Chat
                      </button>
                    )}
                    {isAccepted ? (
                      <span className="flex items-center text-green-600 bg-green-50 px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider">
                        <Check className="w-3.5 h-3.5 mr-1" strokeWidth={3} /> Friends
                      </span>
                    ) : isPending ? (
                      <span className="flex items-center text-indigo-600 bg-indigo-50 px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider">
                        <Clock className="w-3.5 h-3.5 mr-1" strokeWidth={3} /> Pending
                      </span>
                    ) : (
                      <button 
                        onClick={() => sendRequest(u.uid!)}
                        className="flex items-center text-indigo-600 bg-indigo-50 hover:bg-indigo-100 px-4 py-2 rounded-lg text-sm font-semibold transition-colors"
                      >
                        <UserPlus className="w-4 h-4 mr-2" /> Add
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
