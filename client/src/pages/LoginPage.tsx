import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, ChevronDown, Lock, ShieldCheck, User } from 'lucide-react';
import { useAuthStore } from '../stores/useAuthStore';
import { apiRequest } from '../services/api';
import { StillWorksLogo } from '../components/brand/StillWorksLogo';

const SSO_ERROR_MESSAGES: Record<string, string> = {
  error: 'Google sign-in was cancelled or could not be verified. Please try again.',
  unconfigured: 'Google SSO is not configured on this server yet.',
  token_failed: 'Could not exchange Google authorization code. Please try again.',
  token_missing: 'Google did not return an access token. Please try again.',
  profile_failed: 'Could not load your Google profile. Please try again.',
  invalid_profile: 'Google profile is missing a verified email address.',
};

function GoogleIcon() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.24 1.26-.96 2.32-2.04 3.04l3.3 2.56c1.92-1.77 3.04-4.38 3.04-7.48 0-.72-.06-1.41-.19-2.08H12z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.75 0 5.06-.91 6.75-2.46l-3.3-2.56c-.91.61-2.08.98-3.45.98-2.65 0-4.9-1.79-5.7-4.2H2.89v2.64A10 10 0 0 0 12 22z"
      />
      <path
        fill="#4A90E2"
        d="M6.3 13.76A5.99 5.99 0 0 1 5.98 12c0-.61.11-1.2.32-1.76V7.6H2.89A10 10 0 0 0 2 12c0 1.61.39 3.14 1.09 4.4l3.21-2.64z"
      />
      <path
        fill="#FBBC05"
        d="M12 6.04c1.5 0 2.84.52 3.9 1.53l2.92-2.92C17.05 2.99 14.74 2 12 2A10 10 0 0 0 2.89 7.6l3.41 2.64c.8-2.41 3.05-4.2 5.7-4.2z"
      />
    </svg>
  );
}

export function LoginPage() {
  const login = useAuthStore((s) => s.login);
  const loading = useAuthStore((s) => s.loading);

  const [googleEnabled, setGoogleEnabled] = useState(true);
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [videoReady, setVideoReady] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 768;
  const videoSrc = isMobileViewport ? '/back-mobile.mp4' : '/back.mp4';

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = true;
    v.defaultMuted = true;
    void v.play().catch(() => {});
  }, [videoSrc]);

  const ssoError = useMemo(() => {
    const code = new URLSearchParams(window.location.search).get('sso');
    return code ? SSO_ERROR_MESSAGES[code] || 'Google sign-in failed. Please try again.' : '';
  }, []);

  useEffect(() => {
    apiRequest<{ googleEnabled: boolean }>('/api/auth/sso-status')
      .then((d) => setGoogleEnabled(d.googleEnabled))
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await login(username, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    }
  };

  const activeError = error || ssoError;

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-[#07070b] px-4 py-8 pt-safe pb-safe px-safe">
      {/* Full-screen looping background video (fast-start optimized) with 7% black tint & instant poster */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden bg-[#07070b]">
        <img
          src="/login-poster.jpg"
          alt=""
          className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-500 ${
            videoReady ? 'opacity-0' : 'opacity-100'
          }`}
        />
        <video
          ref={videoRef}
          autoPlay
          loop
          muted
          playsInline
          preload="metadata"
          poster="/login-poster.jpg"
          onLoadedData={() => setVideoReady(true)}
          onPlaying={() => setVideoReady(true)}
          onCanPlay={() => {
            const v = videoRef.current;
            if (v) {
              v.muted = true;
              void v.play().catch(() => {});
            }
          }}
          src={videoSrc}
          className={`h-full w-full object-cover object-center transition-opacity duration-500 ${
            videoReady ? 'opacity-100' : 'opacity-0'
          }`}
        />
        <div className="absolute inset-0 bg-black/[0.07]" />
      </div>

      {/* Apple Glassmorphism Login Modal */}
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.55, ease: 'easeOut' }}
        className="relative z-10 w-full max-w-md rounded-[2rem] border border-white/25 bg-white/[0.06] p-7 shadow-[0_24px_80px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.32)] backdrop-blur-[2.5px] backdrop-saturate-125 sm:p-9"
      >
        <div className="flex flex-col items-center text-center">
          <StillWorksLogo compact size="lg" />
          <h1 className="mt-5 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            StillWorks Play
          </h1>
          <p className="mt-1.5 text-sm text-sw-muted">
            Your music. Your space. Your experience.
          </p>
        </div>

        {activeError && (
          <div className="mt-6 rounded-2xl border border-rose-400/30 bg-rose-500/15 px-4 py-3 text-xs text-rose-200">
            {activeError}
          </div>
        )}

        {/* Primary Google SSO Section right below the logo */}
        <div className="mt-7 space-y-3">
          {googleEnabled ? (
            <a
              href="/api/auth/google"
              onClick={(e) => {
                const nativeBridge = (
                  window as unknown as {
                    StillWorksNative?: { startGoogleLogin?: () => void };
                  }
                ).StillWorksNative;
                if (nativeBridge?.startGoogleLogin) {
                  e.preventDefault();
                  nativeBridge.startGoogleLogin();
                }
              }}
              className="group flex w-full items-center justify-center gap-3 rounded-2xl border border-white/20 bg-white px-5 py-3.5 text-sm font-semibold text-neutral-900 shadow-[0_10px_30px_rgba(255,255,255,0.12)] transition duration-200 hover:-translate-y-0.5 hover:bg-neutral-100 hover:shadow-[0_14px_36px_rgba(139,92,246,0.28)] active:translate-y-0"
            >
              <GoogleIcon />
              <span>Sign in with Google</span>
              <ArrowRight className="h-4 w-4 text-neutral-500 transition-transform group-hover:translate-x-0.5" />
            </a>
          ) : (
            <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-center text-xs text-amber-200">
              Google SSO is currently unavailable. Use password sign-in below.
            </div>
          )}

          <div className="flex items-center justify-center gap-1.5 text-[11px] text-sw-subtle">
            <ShieldCheck className="h-3.5 w-3.5 text-violet-400" />
            <span>Sign in with Google SSO to unlock music streaming & playlists</span>
          </div>
        </div>

        {/* Collapsible Admin / Password fallback */}
        <div className="mt-6 border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={() => setShowAdminLogin((v) => !v)}
            className="flex w-full items-center justify-center gap-1.5 text-xs font-medium text-sw-muted transition hover:text-white"
          >
            <span>Admin or password sign-in</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-200 ${
                showAdminLogin ? 'rotate-180' : ''
              }`}
            />
          </button>

          {showAdminLogin && (
            <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-sw-muted">
                  Username or Email
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-sw-subtle" />
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="admin"
                    className="w-full rounded-2xl border border-white/10 bg-black/45 py-2.5 pl-10 pr-4 text-sm text-white outline-none transition focus:border-violet-400"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-sw-muted">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-sw-subtle" />
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full rounded-2xl border border-white/10 bg-black/45 py-2.5 pl-10 pr-4 text-sm text-white outline-none transition focus:border-violet-400"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 to-fuchsia-600 py-3 text-sm font-semibold text-white shadow-lg transition hover:brightness-110 disabled:opacity-60"
              >
                {loading ? 'Signing in...' : 'Sign in'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}
        </div>

        <p className="mt-5 text-center text-[11px] text-sw-subtle">
          play.stillworks.in
        </p>
      </motion.div>
    </div>
  );
}
