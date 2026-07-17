import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MessageSquare, Shield, Activity, Search, ChevronRight, Lock, ArrowRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export const LandingPage = () => {
  const { currentUser } = useAuth();
  const navigate = useNavigate();

  const handleSubscribeClick = (e: React.MouseEvent) => {
    e.preventDefault();
    navigate('/subscribe?checkout=true');
  };

  return (
    <div className="h-full overflow-y-auto overflow-x-hidden bg-[#FCFDFE] text-[#0A122A] font-sans selection:bg-blue-100 selection:text-blue-900">
      
      {/* Navbar */}
      <nav className="flex items-center justify-between px-6 lg:px-12 py-6 w-full max-w-7xl mx-auto sticky top-0 bg-[#FCFDFE]/80 backdrop-blur-md z-50">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-8 h-8 text-blue-600 fill-blue-600/20" />
          <span className="text-2xl font-extrabold tracking-tight">Clickdin by <span className="text-blue-600">Nemean Partners</span></span>
        </div>
        <div className="hidden md:flex items-center gap-8 font-medium text-slate-600">
          <a href="#features" className="hover:text-blue-600 transition-colors">Features</a>
          <a href="#philosophy" className="hover:text-blue-600 transition-colors">Philosophy</a>
        </div>
        <div className="flex items-center gap-4">
          <Link to="/login" className="inline-flex font-semibold text-slate-700 hover:text-blue-600 transition-colors">
            Log in
          </Link>
          <Link to="/welcome" className="bg-[#0A122A] hover:bg-slate-900 text-white px-6 py-2.5 rounded-full font-bold transition-transform active:scale-95 shadow-sm">
            Get the App
          </Link>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative px-6 lg:px-12 pt-20 pb-32 max-w-7xl mx-auto flex flex-col items-center text-center">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-blue-50 via-[#FCFDFE] to-[#FCFDFE]"></div>
        
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-blue-700 font-semibold text-sm mb-8 border border-blue-100 shadow-sm animate-in fade-in slide-in-from-bottom-2 duration-700">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500"></span>
          </span>
          Clickdin by Nemean Partners is now live
        </div>

        <h1 className="text-5xl md:text-7xl font-extrabold tracking-tight leading-[1.1] max-w-4xl text-transparent bg-clip-text bg-gradient-to-br from-[#0A122A] to-slate-700 animate-in fade-in slide-in-from-bottom-4 duration-700 delay-100">
          Thoughtful communication, without the noise.
        </h1>
        
        <p className="mt-8 text-xl text-slate-500 max-w-2xl leading-relaxed font-medium animate-in fade-in slide-in-from-bottom-4 duration-700 delay-300">
          Reclaim your focus. Secure, end-to-end encrypted messaging designed for deep work, meaningful relationships, and absolute privacy.
        </p>

        <div className="mt-12 flex flex-col items-center gap-4 animate-in fade-in slide-in-from-bottom-4 duration-700 delay-500">
          <div className="flex flex-col sm:flex-row items-center gap-4">
            <Link to="/subscribe?checkout=true" className="bg-blue-600 hover:bg-blue-700 text-white px-8 py-4 rounded-full font-bold text-lg transition-all shadow-[0_8px_30px_rgb(37,99,235,0.3)] hover:shadow-[0_8px_30px_rgb(37,99,235,0.4)] hover:-translate-y-0.5 active:translate-y-0 active:scale-95 flex items-center gap-2">
              Subscribe now <ArrowRight className="w-5 h-5" />
            </Link>
            <a href="#features" className="px-8 py-4 rounded-full font-bold text-lg text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition-all flex items-center gap-2 shadow-sm">
              Learn more
            </a>
          </div>
          <p className="text-sm text-slate-500 font-medium">
            Already have an account?{' '}
            <Link to="/login" className="text-blue-600 hover:text-blue-800 font-bold underline">
              Log in here
            </Link>
          </p>
        </div>
        
        <div className="mt-20 w-full max-w-5xl rounded-3xl overflow-hidden border border-slate-200 shadow-2xl bg-white animate-in fade-in slide-in-from-bottom-8 duration-1000 delay-700 transform perspective-1000 md:rotate-x-12 scale-[0.98] hover:scale-100 hover:rotate-x-0 transition-all">
          <div className="h-10 bg-slate-50 border-b border-slate-200 flex items-center px-4 gap-2">
            <div className="w-3 h-3 rounded-full bg-red-400"></div>
            <div className="w-3 h-3 rounded-full bg-amber-400"></div>
            <div className="w-3 h-3 rounded-full bg-green-400"></div>
            <div className="ml-4 h-6 w-64 bg-white border border-slate-200 rounded text-[11px] text-slate-400 flex items-center px-3 font-mono">clickdin.app</div>
          </div>
          <div className="aspect-[16/9] bg-[#f8fafc] flex">
             <div className="w-64 border-r border-slate-200 bg-white hidden md:flex flex-col p-4">
                <div className="h-8 bg-slate-100 rounded-lg w-full mb-6"></div>
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 rounded-full bg-blue-100"></div>
                  <div className="flex-1 space-y-2">
                    <div className="h-3 w-1/2 bg-slate-200 rounded"></div>
                    <div className="h-2 w-3/4 bg-slate-100 rounded"></div>
                  </div>
                </div>
                <div className="flex items-center gap-3 mb-4 opacity-50">
                  <div className="w-10 h-10 rounded-full bg-purple-100"></div>
                  <div className="flex-1 space-y-2">
                    <div className="h-3 w-1/3 bg-slate-200 rounded"></div>
                    <div className="h-2 w-2/3 bg-slate-100 rounded"></div>
                  </div>
                </div>
                <div className="flex items-center gap-3 mb-4 opacity-50">
                  <div className="w-10 h-10 rounded-full bg-green-100"></div>
                  <div className="flex-1 space-y-2">
                    <div className="h-3 w-1/2 bg-slate-200 rounded"></div>
                    <div className="h-2 w-4/5 bg-slate-100 rounded"></div>
                  </div>
                </div>
             </div>
             <div className="flex-1 flex flex-col items-center justify-center p-8">
                <div className="text-center mb-8">
                  <div className="w-16 h-16 bg-blue-600 rounded-2xl mx-auto shadow-xl flex items-center justify-center mb-4">
                     <Lock className="w-8 h-8 text-white" />
                  </div>
                  <h3 className="text-xl font-bold text-slate-800">Encrypted transmission</h3>
                  <p className="text-slate-500 text-sm mt-1">Establishing secure connection...</p>
                </div>
             </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="py-24 bg-white relative border-t border-slate-100">
        <div className="max-w-7xl mx-auto px-6 lg:px-12">
          <div className="mb-16 max-w-2xl">
            <h2 className="text-4xl font-extrabold tracking-tight text-[#0A122A] mb-4">Designed for clarity.</h2>
            <p className="text-lg text-slate-500 leading-relaxed font-medium">Clickdin by Nemean Partners strips away the addictive mechanics of modern social platforms and gives you pure, unadulterated communication.</p>
          </div>

          <div className="grid md:grid-cols-3 gap-10">
            <FeatureCard 
              icon={<Shield className="w-6 h-6 text-indigo-600" />}
              title="Ironclad Privacy"
              desc="End-to-end encryption ensures that your messages, photos, and files are only seen by you and your intended recipients."
              color="bg-indigo-50"
            />
            <FeatureCard 
              icon={<Activity className="w-6 h-6 text-rose-600" />}
              title="No Read Receipts"
              desc="Respond when you have the mental space. We deliberately removed read receipts to eliminate artificial urgency."
              color="bg-rose-50"
            />
            <FeatureCard 
              icon={<Search className="w-6 h-6 text-emerald-600" />}
              title="Deep Search"
              desc="Find exactly what you're looking for. Our indexing engine allows you to securely search through years of conversation in milliseconds."
              color="bg-emerald-50"
            />
          </div>
        </div>
      </section>

      {/* Philosophy Section */}
      <section id="philosophy" className="py-24 bg-[#0A122A] text-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-12 flex flex-col lg:flex-row items-center gap-16">
          <div className="flex-1 space-y-8">
            <h2 className="text-4xl lg:text-5xl font-extrabold tracking-tight leading-tight">
              A space for <br/><span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-400">meaningful connection.</span>
            </h2>
            <p className="text-lg text-slate-300 leading-relaxed max-w-xl">
              We built Clickdin by Nemean Partners because we believe communication should be a tool, not an inbox to groom. We don't mine your data, we don't serve ads, and we don't want you spending your entire day in our app.
            </p>
            <ul className="space-y-4">
              {[
                "No infinite scrolling feeds",
                "No algorithmic timelines",
                "No attention-hijacking mechanics"
              ].map((item, i) => (
                <li key={i} className="flex items-center gap-3">
                  <div className="w-6 h-6 rounded-full bg-blue-500/20 flex items-center justify-center">
                    <ChevronRight className="w-4 h-4 text-blue-400" />
                  </div>
                  <span className="font-medium text-slate-200">{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex-1 w-full max-w-md">
            <div className="aspect-square rounded-3xl bg-gradient-to-tr from-slate-800 to-slate-900 border border-slate-700 shadow-2xl relative overflow-hidden flex items-center justify-center">
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-blue-500/20 blur-3xl rounded-full"></div>
              
              <div className="relative">
                <div className="absolute -top-10 -right-8 w-32 h-24 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-2xl rounded-br-sm shadow-xl flex items-center justify-center transform rotate-12">
                   <div className="flex gap-2">
                     <div className="w-2 h-2 rounded-full bg-white"></div><div className="w-2 h-2 rounded-full bg-white"></div><div className="w-2 h-2 rounded-full bg-white"></div>
                   </div>
                </div>
                <div className="relative z-10 w-40 h-28 bg-gradient-to-br from-blue-500 to-blue-700 rounded-3xl rounded-bl-sm shadow-2xl flex items-center justify-center transform -rotate-6">
                   <div className="flex gap-2.5">
                     <div className="w-2.5 h-2.5 rounded-full bg-white"></div><div className="w-2.5 h-2.5 rounded-full bg-white"></div><div className="w-2.5 h-2.5 rounded-full bg-white"></div>
                   </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
      


      {/* Security & Trust */}
      <section className="py-24 bg-white border-t border-slate-100">
        <div className="max-w-7xl mx-auto px-6 lg:px-12">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-extrabold tracking-tight text-[#0A122A]">Enterprise-grade security.</h2>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100">
              <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center mb-4">
                 <Shield className="w-5 h-5 text-blue-600" />
              </div>
              <h4 className="font-bold text-slate-800 mb-2">Zero-Knowledge Proof</h4>
              <p className="text-sm text-slate-500 font-medium">We mathematically cannot decrypt your messages or share your keys.</p>
            </div>
            <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100">
              <div className="w-10 h-10 rounded-xl bg-purple-100 flex items-center justify-center mb-4">
                 <Lock className="w-5 h-5 text-purple-600" />
              </div>
              <h4 className="font-bold text-slate-800 mb-2">PFS Encryption</h4>
              <p className="text-sm text-slate-500 font-medium">Perfect Forward Secrecy ensures past communications are never compromised.</p>
            </div>
            <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center mb-4">
                 <Activity className="w-5 h-5 text-emerald-600" />
              </div>
              <h4 className="font-bold text-slate-800 mb-2">No Tracking Pixels</h4>
              <p className="text-sm text-slate-500 font-medium">We strip all tracking elements from images and links shared inside the app.</p>
            </div>
            <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100">
              <div className="w-10 h-10 rounded-xl bg-rose-100 flex items-center justify-center mb-4">
                 <Search className="w-5 h-5 text-rose-600" />
              </div>
              <h4 className="font-bold text-slate-800 mb-2">Local Indexing</h4>
              <p className="text-sm text-slate-500 font-medium">Your search index is built and stored entirely on your own local device.</p>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-32 relative overflow-hidden flex flex-col items-center justify-center text-center px-6">
        <div className="absolute inset-0 bg-blue-600"></div>
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff1a_1px,transparent_1px),linear-gradient(to_bottom,#ffffff1a_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)]"></div>
        
        <h2 className="relative z-10 text-4xl md:text-5xl font-extrabold text-white tracking-tight mb-8">
          Ready to quiet the noise?
        </h2>
        <p className="relative z-10 text-xl text-blue-100 max-w-2xl font-medium mb-10">
          Subscribe now to unlock AI-powered insights, smart rewrites, relationship dossiers, and suggested replies.
        </p>
        <a 
          href="#"
          onClick={handleSubscribeClick}
          className="relative z-10 bg-white text-blue-600 hover:bg-slate-50 px-10 py-4 rounded-full font-bold text-lg transition-transform active:scale-95 shadow-2xl"
        >
          Subscribe Now
        </a>
      </section>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 py-12 px-6 lg:px-12">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6 delay-1000">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-6 h-6 text-blue-600" />
            <span className="font-extrabold tracking-tight text-lg text-[#0A122A]">Clickdin by Nemean Partners</span>
          </div>
          <div className="text-slate-500 text-sm font-medium">
            &copy; {new Date().getFullYear()} Clickdin by Nemean Partners. All rights reserved.
          </div>
          <div className="flex gap-6 text-sm font-medium text-slate-500">
            <Link to="/privacy-policy" className="hover:text-[#0A122A] transition-colors">Privacy</Link>
            <Link to="/terms" className="hover:text-[#0A122A] transition-colors">Terms</Link>
            <Link to="/contact" className="hover:text-[#0A122A] transition-colors">Contact Us</Link>
          </div>
        </div>
      </footer>

    </div>
  );
};

const FeatureCard = ({ icon, title, desc, color }: { icon: React.ReactNode, title: string, desc: string, color: string }) => (
  <div className="bg-[#FCFDFE] p-8 rounded-3xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow">
    <div className={`w-12 h-12 rounded-2xl ${color} flex items-center justify-center mb-6`}>
      {icon}
    </div>
    <h3 className="text-xl font-bold text-[#0A122A] mb-3">{title}</h3>
    <p className="text-slate-500 leading-relaxed font-medium">{desc}</p>
  </div>
);

const TestimonialCard = ({ quote, author, role }: { quote: string, author: string, role: string }) => (
  <div className="bg-white p-8 rounded-3xl border border-slate-100 shadow-sm flex flex-col justify-between">
    <p className="text-slate-600 font-medium leading-relaxed mb-8">"{quote}"</p>
    <div className="flex items-center gap-4 text-left">
      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-slate-200 to-slate-300"></div>
      <div>
        <div className="font-bold text-[#0A122A] text-sm">{author}</div>
        <div className="text-slate-400 text-xs font-medium">{role}</div>
      </div>
    </div>
  </div>
);
