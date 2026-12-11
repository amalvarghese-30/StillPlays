import { useState } from 'react';
import {
  ArrowRight,
  Check,
  Download,
  Headphones,
  Laptop,
  ListMusic,
  Lock,
  Music2,
  Radio,
  ShieldCheck,
  Sliders,
  Smartphone,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import { StillWorksLogo } from '../components/brand/StillWorksLogo';

const FEATURES = [
  {
    icon: WifiOff,
    title: 'Offline Songs & Playlists',
    desc: 'Save individual tracks or entire playlists to your device and listen anywhere without a connection.',
  },
  {
    icon: Headphones,
    title: 'Background & Lock-Screen Play',
    desc: 'Native Android Media3 audio service keeps music playing with lock-screen and Bluetooth controls.',
  },
  {
    icon: Music2,
    title: 'Synced Lyrics & Lyric Cards',
    desc: 'Tap any time-synced lyric line to jump straight to that moment, or share styled lyric quote cards.',
  },
  {
    icon: Sliders,
    title: 'Audio Studio & Crossfade',
    desc: '5-band equalizer, smooth 0–12s crossfade, gapless playback, and Quiet/Normal/Loud normalization.',
  },
  {
    icon: Sparkles,
    title: 'Dynamic Artwork Visuals',
    desc: 'Color-extracted ambient backdrops and 4 real-time visualizers with battery-saver mode.',
  },
  {
    icon: ListMusic,
    title: 'Queue, Car Mode & Sleep Timer',
    desc: 'Priority queue separation, simplified driving UI, sleep timers, and instant playlist importing.',
  },
];

export function AppDownloadPage() {
  const [downloadedTip, setDownloadedTip] = useState(false);

  return (
    <div className="min-h-dvh bg-[#07070b] text-white selection:bg-violet-500/30">
      {/* Subtle Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute -top-40 left-1/2 h-[480px] w-[720px] -translate-x-1/2 rounded-full bg-violet-700/20 blur-[130px]" />
        <div className="absolute bottom-0 right-0 h-[360px] w-[480px] rounded-full bg-indigo-700/15 blur-[120px]" />
      </div>

      {/* Top Bar */}
      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <a href="/" className="flex items-center gap-3">
          <StillWorksLogo size="md" />
          <div>
            <span className="font-display text-lg font-extrabold tracking-tight">
              StillWorks Play
            </span>
          </div>
        </a>
        <div className="flex items-center gap-3">
          <a
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white/90 transition hover:bg-white/10"
          >
            Open Web Player <ArrowRight className="h-3.5 w-3.5" />
          </a>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-5 pb-20 pt-8 sm:px-8 sm:pt-14">
        {/* Hero Section */}
        <section className="mx-auto max-w-3xl text-center">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-violet-400/30 bg-violet-500/10 px-3.5 py-1.5 text-xs font-semibold text-violet-200">
            <Radio className="h-3.5 w-3.5 text-violet-300" />
            v1.1.0 • Android APK &amp; Installable PWA
          </div>

          <h1 className="font-display text-4xl font-extrabold leading-tight tracking-tight sm:text-6xl">
            Calm, fast music streaming.{' '}
            <span className="bg-gradient-to-r from-violet-300 via-fuchsia-300 to-indigo-300 bg-clip-text text-transparent">
              Built for your space.
            </span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-white/70 sm:text-base">
            Your music. Your space. Your experience. Stream seamlessly, save tracks and playlists for
            offline listening, customize your sound with a built-in Audio Studio, and enjoy
            distraction-free background playback.
          </p>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <a
              href="/apk/download"
              download="StillWorks-Play.apk"
              onClick={() => setDownloadedTip(true)}
              className="inline-flex w-full items-center justify-center gap-2.5 rounded-full bg-violet-600 px-7 py-3.5 text-sm font-bold text-white shadow-lg shadow-violet-600/25 transition active:scale-95 hover:bg-violet-500 sm:w-auto"
            >
              <Download className="h-4 w-4" />
              Download Android APK (v1.1.0)
            </a>
            <a
              href="/"
              className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 px-7 py-3.5 text-sm font-semibold text-white transition active:scale-95 hover:bg-white/10 sm:w-auto"
            >
              <Laptop className="h-4 w-4 text-violet-300" />
              Launch Web App
            </a>
          </div>

          <p className="mt-3 text-xs text-white/45">
            Android 7.0+ (arm64 / universal) • ~5.3 MB • Free &amp; Ad-Free
          </p>

          {downloadedTip && (
            <div className="mx-auto mt-4 flex max-w-md items-center gap-2 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-2.5 text-left text-xs text-emerald-200">
              <Check className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                Download started! Open <strong>StillWorks-Play.apk</strong> from your notifications
                and allow “Install from this source” if prompted.
              </span>
            </div>
          )}
        </section>

        {/* Platform Cards */}
        <section className="mt-14 grid gap-4 md:grid-cols-3">
          <div className="rounded-3xl border border-violet-400/25 bg-white/[0.04] p-6 backdrop-blur-md">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-600/25 text-violet-300">
                <Smartphone className="h-5 w-5" />
              </div>
              <span className="rounded-full bg-violet-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-violet-200">
                Recommended
              </span>
            </div>
            <h2 className="font-display text-lg font-bold">Android App (.apk)</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-white/65">
              Native Media3 foreground playback, lock-screen controls, hardware Back navigation, and
              offline storage.
            </p>
            <ul className="mt-4 space-y-1.5 text-xs text-white/75">
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-emerald-400" /> Version 1.1.0 (build 2)
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-emerald-400" /> WebView crash recovery
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-emerald-400" /> Auto-updates web &amp; UI features
              </li>
            </ul>
            <a
              href="/apk/download"
              download="StillWorks-Play.apk"
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-violet-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-violet-500"
            >
              <Download className="h-3.5 w-3.5" /> Download APK
            </a>
          </div>

          <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-6">
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 text-white/80">
              <Smartphone className="h-5 w-5" />
            </div>
            <h2 className="font-display text-lg font-bold">iPhone &amp; iPad (PWA)</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-white/65">
              Install directly from Safari without an App Store download for a full-screen app
              experience.
            </p>
            <ol className="mt-4 space-y-1.5 text-xs text-white/75">
              <li>1. Open <strong>play.stillworks.in</strong> in Safari</li>
              <li>2. Tap the <strong>Share</strong> icon</li>
              <li>3. Choose <strong>Add to Home Screen</strong></li>
            </ol>
          </div>

          <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-6">
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 text-white/80">
              <Laptop className="h-5 w-5" />
            </div>
            <h2 className="font-display text-lg font-bold">Desktop (Windows / Mac)</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-white/65">
              Run StillWorks Play in your browser or install it as a standalone desktop app from
              Chrome or Edge.
            </p>
            <ol className="mt-4 space-y-1.5 text-xs text-white/75">
              <li>1. Open <strong>play.stillworks.in</strong></li>
              <li>2. Click the <strong>Install App</strong> icon in the address bar</li>
              <li>3. Launch anytime from your Dock or Start Menu</li>
            </ol>
          </div>
        </section>

        {/* Feature Grid */}
        <section className="mt-16">
          <div className="mb-8 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">
              Designed for Listening
            </p>
            <h2 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">
              Everything you need, nothing in the way
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div
                key={f.title}
                className="rounded-3xl border border-white/10 bg-white/[0.03] p-5 transition hover:border-violet-400/30 hover:bg-white/[0.05]"
              >
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-300">
                  <f.icon className="h-5 w-5" />
                </div>
                <h3 className="font-display text-base font-bold">{f.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-white/65">{f.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Footer */}
        <footer className="mt-16 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-8 text-xs text-white/50 sm:flex-row">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span>StillWorks Music • Private Self-Hosted Platform</span>
          </div>
          <div className="flex items-center gap-4">
            <a href="/" className="inline-flex items-center gap-1 hover:text-white">
              <Lock className="h-3.5 w-3.5" /> Sign In to Web Player
            </a>
            <a href="/apk/download" className="hover:text-violet-300">
              Direct APK
            </a>
          </div>
        </footer>
      </main>
    </div>
  );
}
