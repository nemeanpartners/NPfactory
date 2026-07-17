import React from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, ArrowLeft } from 'lucide-react';

export const PrivacyPolicy = () => {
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
        <h1 className="text-4xl font-extrabold tracking-tight mb-8">Privacy Policy</h1>
        
        <div className="prose prose-slate prose-blue max-w-none">
          <p className="text-lg text-slate-600 mb-8 font-medium">
            Last updated: {new Date().toLocaleDateString()}
          </p>

          <section className="mb-10">
            <h2 className="text-2xl font-bold mb-4">1. Introduction</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              At Clickdin by Nemean Partners, your privacy isn't an afterthought—it's the core of our platform. We built this service to facilitate secure, encrypted, and thoughtful communication. This policy outlines how we handle your data with the utmost respect.
            </p>
          </section>

          <section className="mb-10">
            <h2 className="text-2xl font-bold mb-4">2. Information We Collect</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              We collect minimal information necessary to operate the service:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-4">
              <li><strong>Account Information:</strong> Your email address and basic profile information when you register.</li>
              <li><strong>Messages:</strong> All messages are end-to-end encrypted. We cannot read the contents of your messages.</li>
              <li><strong>Usage Data:</strong> Basic technical logs to ensure the security and reliability of our platform.</li>
            </ul>
          </section>

          <section className="mb-10">
            <h2 className="text-2xl font-bold mb-4">3. End-to-End Encryption</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Clickdin by Nemean Partners uses end-to-end encryption by default. This means that only you and the person you're communicating with can read what's sent. Nobody else, including Clickdin by Nemean Partners staff, can access your content.
            </p>
          </section>

          <section className="mb-10">
            <h2 className="text-2xl font-bold mb-4">4. Third-Party Sharing</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              We do not sell, rent, or trade your personal information. We never share your data with advertisers. We may only share information when legally required, and even then, we cannot share encrypted message contents because we do not have the keys.
            </p>
          </section>

          <section className="mb-10">
            <h2 className="text-2xl font-bold mb-4">5. Your Data Rights</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              You have the right to access, modify, or completely delete your account and all associated metadata at any time from your settings panel.
            </p>
          </section>
          
          <section className="mb-10">
             <h2 className="text-2xl font-bold mb-4">6. Contact Us</h2>
             <p className="text-slate-600 leading-relaxed mb-4">
               For any privacy-related inquiries, please contact us via the support portal within the Clickdin by Nemean Partners app.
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
