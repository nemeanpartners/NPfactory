import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  LoaderCircle,
  MailCheck,
  ShieldAlert,
} from 'lucide-react';
import {
  applyActionCode,
  checkActionCode,
  confirmPasswordReset,
  verifyPasswordResetCode,
} from 'firebase/auth';
import { auth } from '../lib/firebase';

const firebaseHostedActionBase = 'https://studio-3622430220-3c7ab.firebaseapp.com/__/auth/action';

type ActionStage = 'loading' | 'ready' | 'success' | 'error';

const getFallbackUrl = (searchParams: URLSearchParams) => {
  const query = searchParams.toString();
  return query ? `${firebaseHostedActionBase}?${query}` : firebaseHostedActionBase;
};

const getSafeContinueUrl = (value: string | null) => {
  if (!value) return null;

  try {
    const parsed = new URL(value, window.location.origin);
    if (parsed.origin !== window.location.origin) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
};

export const AuthAction = () => {
  const [searchParams] = useSearchParams();
  const [stage, setStage] = useState<ActionStage>('loading');
  const [message, setMessage] = useState('Checking your secure action link...');
  const [email, setEmail] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const mode = searchParams.get('mode');
  const oobCode = searchParams.get('oobCode');
  const fallbackUrl = useMemo(() => getFallbackUrl(searchParams), [searchParams]);
  const continueUrl = useMemo(
    () => getSafeContinueUrl(searchParams.get('continueUrl')),
    [searchParams],
  );

  useEffect(() => {
    let cancelled = false;

    const fail = (nextMessage: string) => {
      if (cancelled) return;
      setStage('error');
      setMessage(nextMessage);
    };

    const succeed = (nextMessage: string) => {
      if (cancelled) return;
      setStage('success');
      setMessage(nextMessage);
    };

    const run = async () => {
      if (!mode || !oobCode) {
        fail('This email action link is missing required security data. Request a new email and try again.');
        return;
      }

      try {
        if (mode === 'resetPassword') {
          const verifiedEmail = await verifyPasswordResetCode(auth, oobCode);
          if (cancelled) return;
          setEmail(verifiedEmail);
          setStage('ready');
          setMessage('Enter your new password to finish resetting your account.');
          return;
        }

        if (mode === 'verifyEmail') {
          await applyActionCode(auth, oobCode);
          succeed('Your email address has been verified. You can return to login and continue.');
          return;
        }

        if (mode === 'recoverEmail') {
          const info = await checkActionCode(auth, oobCode);
          await applyActionCode(auth, oobCode);
          const restoredEmail = info?.data?.email;
          succeed(
            restoredEmail
              ? `Your email address has been restored to ${restoredEmail}.`
              : 'Your email address has been restored successfully.',
          );
          return;
        }

        window.location.assign(fallbackUrl);
      } catch (error: any) {
        fail(error?.message || 'This action link is invalid or expired. Request a new email and try again.');
      }
    };

    run();

    return () => {
      cancelled = true;
    };
  }, [fallbackUrl, mode, oobCode]);

  const handlePasswordReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!oobCode) {
      setStage('error');
      setMessage('This reset link is missing its security code. Request a new reset email and try again.');
      return;
    }

    if (newPassword.length < 6) {
      setStage('error');
      setMessage('Use a password with at least 6 characters.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setStage('error');
      setMessage('Your password confirmation does not match.');
      return;
    }

    try {
      setSubmitting(true);
      setStage('ready');
      setMessage('Saving your new password...');
      await confirmPasswordReset(auth, oobCode, newPassword);
      setStage('success');
      setMessage('Your password has been reset successfully. Return to login and sign in with your new password.');
    } catch (error: any) {
      setStage('error');
      setMessage(error?.message || 'Failed to reset your password. Request a new reset email and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const icon = (() => {
    if (stage === 'success') return <CheckCircle2 className="w-6 h-6 text-emerald-600" />;
    if (stage === 'error') return <ShieldAlert className="w-6 h-6 text-red-600" />;
    if (mode === 'verifyEmail') return <MailCheck className="w-6 h-6 text-indigo-600" />;
    if (mode === 'resetPassword') return <KeyRound className="w-6 h-6 text-indigo-600" />;
    return <LoaderCircle className="w-6 h-6 text-indigo-600 animate-spin" />;
  })();

  return (
    <div className="min-h-screen bg-[#070D1D] flex items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] bg-gradient-to-tr from-indigo-900/30 to-purple-800/15 rounded-full filter blur-[120px] -z-10" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[60%] h-[50%] bg-gradient-to-br from-blue-900/20 to-emerald-950/15 rounded-full filter blur-[120px] -z-10" />

      <div className="w-full max-w-lg rounded-3xl bg-white/95 backdrop-blur-md border border-slate-200/60 shadow-2xl p-6 sm:p-8">
        <Link
          to="/login"
          className="inline-flex items-center gap-2 text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Login
        </Link>

        <div className="mt-5 flex items-center justify-center w-14 h-14 rounded-2xl bg-slate-100 mx-auto">
          {icon}
        </div>

        <div className="text-center mt-4">
          <h1 className="text-2xl font-extrabold text-slate-900">
            {mode === 'resetPassword' ? 'Reset Your Password' : 'Secure Account Action'}
          </h1>
          {email && (
            <p className="mt-2 text-sm font-semibold text-slate-500">
              Account: <span className="text-slate-700">{email}</span>
            </p>
          )}
        </div>

        <div
          className={`mt-6 rounded-2xl border px-4 py-3 text-sm leading-relaxed ${
            stage === 'error'
              ? 'bg-red-50 border-red-100 text-red-700'
              : stage === 'success'
                ? 'bg-emerald-50 border-emerald-100 text-emerald-700'
                : 'bg-slate-50 border-slate-200 text-slate-600'
          }`}
        >
          <div className="flex items-start gap-2">
            {stage === 'error' ? <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> : null}
            <p>{message}</p>
          </div>
        </div>

        {mode === 'resetPassword' && stage === 'ready' && (
          <form onSubmit={handlePasswordReset} className="mt-6 space-y-4">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">New Password</label>
              <input
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                placeholder="At least 6 characters"
                className="w-full bg-slate-50 border border-slate-200 text-slate-800 px-4 py-3 rounded-2xl text-sm outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Confirm Password</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="Retype your password"
                className="w-full bg-slate-50 border border-slate-200 text-slate-800 px-4 py-3 rounded-2xl text-sm outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold py-3 rounded-2xl transition-colors cursor-pointer"
            >
              {submitting ? 'Resetting Password...' : 'Save New Password'}
            </button>
          </form>
        )}

        {stage !== 'ready' && (
          <div className="mt-6 flex flex-col gap-3">
            <Link
              to={continueUrl || '/login'}
              className="w-full text-center bg-slate-900 hover:bg-slate-950 text-white font-bold py-3 rounded-2xl transition-colors"
            >
              {continueUrl ? 'Continue to App' : 'Return to Login'}
            </Link>
            {stage === 'error' && (
              <a
                href={fallbackUrl}
                className="w-full text-center bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-3 rounded-2xl transition-colors"
              >
                Open Firebase Fallback
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
