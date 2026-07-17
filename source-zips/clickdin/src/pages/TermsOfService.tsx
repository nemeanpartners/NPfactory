import React from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, ArrowLeft } from 'lucide-react';

export const TermsOfService = () => {
  return (
    <div className="h-full overflow-y-auto bg-[#FCFDFE] text-[#0A122A] font-sans selection:bg-blue-100 selection:text-blue-900">
      <nav className="flex items-center justify-between px-6 lg:px-12 py-6 w-full max-w-7xl mx-auto sticky top-0 bg-[#FCFDFE]/80 backdrop-blur-md z-50">
        <Link to="/landing-page" className="flex items-center gap-2 hover:opacity-80 transition-opacity">
          <MessageSquare className="w-8 h-8 text-blue-600 fill-blue-600/20" />
          <span className="text-2xl font-extrabold tracking-tight">Clickdin by <span className="text-blue-600">Nemean Partners</span></span>
        </Link>
        <div className="flex items-center gap-4">
          <Link to="/landing-page" className="flex items-center gap-2 font-medium text-slate-600 hover:text-blue-600 transition-colors">
            <ArrowLeft className="w-4 h-4" /> Back to Home
          </Link>
        </div>
      </nav>

      <main className="max-w-3xl mx-auto px-6 py-16 md:py-24">
        <h1 className="text-4xl font-extrabold tracking-tight mb-8">Terms of Service</h1>
        
        <div className="prose prose-slate prose-blue max-w-none">
          <p className="text-lg text-slate-600 mb-8 font-medium">
            Last updated: {new Date().toLocaleDateString()}
          </p>

          <section className="mb-10">
            <h2 className="text-2xl font-bold mb-4">1. Acceptance of Terms</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              By accessing and using Clickdin by Nemean Partners, you accept and agree to be bound by the terms and provision of this agreement.
            </p>
          </section>

          <section className="mb-10">
            <h2 className="text-2xl font-bold mb-4">2. Description of Service</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Clickdin by Nemean Partners provides a messaging service featuring end-to-end encryption. You are responsible for all activities that occur under your account.
            </p>
          </section>

          <section className="mb-10">
            <h2 className="text-2xl font-bold mb-4">3. User Conduct</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              You agree not to use the service for any illegal or unauthorized purpose.
            </p>
          </section>

          <section className="mb-10">
            <h2 className="text-2xl font-bold mb-4">4. Intellectual Property</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              All content provided on Clickdin by Nemean Partners, outside of user-generated messages, is the property of Clickdin by Nemean Partners.
            </p>
          </section>

          <section className="mb-10">
            <h2 className="text-2xl font-bold mb-4">5. Modifications to Service</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Clickdin by Nemean Partners reserves the right to modify or discontinue, temporarily or permanently, the service with or without notice.
            </p>
          </section>
        </div>
      </main>

      <footer className="bg-slate-50 border-t border-slate-200 py-8 px-6 text-center">
        <p className="text-slate-500 font-medium">
          &copy; {new Date().getFullYear()} Clickdin by Nemean Partners. All rights reserved.
        </p>
      </footer>
    </div>
  );
};
