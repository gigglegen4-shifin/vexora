import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Instagram,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  ShieldCheck,
} from 'lucide-react';
import { useVexora } from '../../context/VexoraContext';
import { VEXORA_BRAND } from '../../types/vexora';

interface PasscodeStatus {
  envConfigured: boolean;
  claimed: boolean;
  needsSetup: boolean;
}

export function AuthScreen() {
  const { signInWithPasscode, setupOwnerPasscode } = useVexora();
  const [loading, setLoading] = useState(false);
  const [statusLoading, setStatusLoading] = useState(true);
  const [passStatus, setPassStatus] = useState<PasscodeStatus | null>(null);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/auth/passcode/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PasscodeStatus | null) => {
        if (active && data) setPassStatus(data);
      })
      .catch(() => {
        // Ignore transient status fetch failure
      })
      .finally(() => {
        if (active) setStatusLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const trimmed = passcode.trim();
    if (!trimmed) {
      setError('Please enter the access password.');
      return;
    }
    if (passStatus?.needsSetup) {
      if (trimmed.length < 4) {
        setError('Password must be at least 4 characters.');
        return;
      }
      if (trimmed !== confirmPasscode.trim()) {
        setError('Passwords do not match.');
        return;
      }
    }
    setLoading(true);
    try {
      if (passStatus?.needsSetup) {
        await setupOwnerPasscode(trimmed);
      } else {
        await signInWithPasscode(trimmed);
      }
      setPasscode('');
      setConfirmPasscode('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Incorrect password. Access denied.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#080808] text-white flex flex-col relative overflow-hidden">
      {/* Premium ambient lighting & subtle architectural grid */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.04]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #FFD000 1px, transparent 1px), linear-gradient(to bottom, #FFD000 1px, transparent 1px)',
          backgroundSize: '64px 64px',
        }}
      />
      <div className="pointer-events-none absolute top-[-180px] left-1/2 -translate-x-1/2 w-[680px] h-[460px] rounded-full bg-[#FFD000]/12 blur-[140px]" />
      <div className="pointer-events-none absolute bottom-[-160px] right-[-80px] w-[420px] h-[340px] rounded-full bg-[#FFD000]/6 blur-[120px]" />

      {/* Minimal Header */}
      <header className="relative z-10 max-w-6xl w-full mx-auto px-6 py-6 flex items-center justify-between">
        <div className="inline-flex items-center gap-2.5 select-none">
          <div className="w-8 h-8 rounded-lg bg-[#FFD000] text-[#080808] flex items-center justify-center font-display font-extrabold text-sm tracking-tight shadow-[0_0_20px_rgba(255,208,0,0.3)]">
            VX
          </div>
          <div className="flex flex-col leading-none">
            <span className="font-display font-extrabold text-[15px] tracking-[0.16em] text-white">
              VEXORA
            </span>
            <span className="text-[9px] font-medium tracking-[0.24em] text-[#FFD000] mt-0.5">
              ULTIMATE
            </span>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-neutral-400">
          <ShieldCheck className="w-3.5 h-3.5 text-[#FFD000]" />
          <span>Private Vault</span>
        </div>
      </header>

      {/* Centered Single-Password Unlock Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 py-10">
        <div className="w-full max-w-[440px]">
          <div className="rounded-3xl border border-[#2A2A2A] bg-[#111111]/92 backdrop-blur-2xl p-8 sm:p-10 shadow-[0_32px_90px_rgba(0,0,0,0.85)] relative overflow-hidden">
            {/* Subtle top accent line */}
            <div className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-[#FFD000]/70 to-transparent" />

            {/* Brand Emblem */}
            <div className="flex flex-col items-center text-center mb-8">
              <div className="w-16 h-16 rounded-2xl bg-[#0A0A0A] border border-[#FFD000]/40 flex items-center justify-center shadow-[0_0_40px_rgba(255,208,0,0.18)] mb-5">
                {passStatus?.needsSetup ? (
                  <KeyRound className="w-7 h-7 text-[#FFD000]" />
                ) : (
                  <Lock className="w-7 h-7 text-[#FFD000]" />
                )}
              </div>
              <p className="text-[11px] font-semibold tracking-[0.26em] text-[#FFD000] uppercase mb-2">
                {VEXORA_BRAND.tagline}
              </p>
              <h1 className="font-display font-extrabold text-3xl text-white tracking-tight">
                {passStatus?.needsSetup ? 'Set Access Password' : 'Unlock VEXORA'}
              </h1>
              <p className="text-sm text-neutral-400 mt-2 max-w-xs leading-relaxed">
                {passStatus?.needsSetup
                  ? 'Create your private access password once to secure the workspace.'
                  : 'Enter your access password to open your AI creative workspace and cloud vault.'}
              </p>
            </div>

            {statusLoading ? (
              <div className="py-8 flex flex-col items-center justify-center gap-3 text-xs text-neutral-400">
                <Loader2 className="w-5 h-5 animate-spin text-[#FFD000]" />
                <span>Checking vault security...</span>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <label
                    htmlFor="vexora-access-password"
                    className="block text-xs font-semibold uppercase tracking-[0.14em] text-neutral-400"
                  >
                    {passStatus?.needsSetup ? 'Create Password' : 'Access Password'}
                  </label>
                  <div className="relative">
                    <input
                      id="vexora-access-password"
                      type={showPass ? 'text' : 'password'}
                      autoFocus
                      autoComplete={passStatus?.needsSetup ? 'new-password' : 'current-password'}
                      value={passcode}
                      onChange={(e) => {
                        setPasscode(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder="••••••••"
                      className="w-full rounded-xl bg-[#080808] border border-[#2C2C2C] px-4 py-3.5 pr-12 text-center font-mono text-lg tracking-[0.35em] text-white placeholder:text-neutral-600 focus:outline-none focus:border-[#FFD000] focus:ring-2 focus:ring-[#FFD000]/20 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      aria-label={showPass ? 'Hide password' : 'Show password'}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white cursor-pointer"
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {passStatus?.needsSetup && (
                  <div className="space-y-2">
                    <label
                      htmlFor="vexora-access-password-confirm"
                      className="block text-xs font-semibold uppercase tracking-[0.14em] text-neutral-400"
                    >
                      Confirm Password
                    </label>
                    <input
                      id="vexora-access-password-confirm"
                      type={showPass ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPasscode}
                      onChange={(e) => {
                        setConfirmPasscode(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder="••••••••"
                      className="w-full rounded-xl bg-[#080808] border border-[#2C2C2C] px-4 py-3.5 text-center font-mono text-lg tracking-[0.35em] text-white placeholder:text-neutral-600 focus:outline-none focus:border-[#FFD000] focus:ring-2 focus:ring-[#FFD000]/20 transition-all"
                    />
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-center text-xs font-medium text-red-300"
                  >
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full mt-1 py-3.5 px-5 rounded-xl bg-[#FFD000] text-[#080808] font-display font-extrabold text-sm tracking-[0.06em] uppercase hover:bg-[#FFDC40] active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-[0_10px_30px_rgba(255,208,0,0.22)]"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Verifying...</span>
                    </>
                  ) : (
                    <>
                      <span>{passStatus?.needsSetup ? 'Save Password & Enter' : 'Unlock VEXORA'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            )}

            <p className="mt-7 pt-5 border-t border-[#222222] text-center text-[11px] text-neutral-500 leading-relaxed">
              Verified server-side with protected session cookies. Private files remain locked until unlocked.
            </p>
          </div>
        </div>
      </main>

      {/* Clean Brand Footer */}
      <footer className="relative z-10 max-w-6xl w-full mx-auto px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-neutral-500">
        <span>© 2026 {VEXORA_BRAND.fullName}</span>
        <div className="flex items-center gap-4">
          <a
            href={VEXORA_BRAND.instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 hover:text-[#FFD000] transition-colors"
          >
            <Instagram className="w-3.5 h-3.5" />
            <span>{VEXORA_BRAND.instagram}</span>
          </a>
          <a
            href={VEXORA_BRAND.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 hover:text-[#FFD000] transition-colors"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>WhatsApp</span>
          </a>
          <a
            href={VEXORA_BRAND.emailUrl}
            className="inline-flex items-center gap-1.5 hover:text-[#FFD000] transition-colors"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Support</span>
          </a>
        </div>
      </footer>
    </div>
  );
}
