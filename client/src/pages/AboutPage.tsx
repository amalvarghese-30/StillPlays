import { Headphones, Sparkles, Waves } from 'lucide-react';
import { StillWorksLogo } from '../components/brand/StillWorksLogo';

export function AboutPage() {
  return (
    <div className="space-y-8 pb-8">
      <div className="sw-glass-panel flex flex-col items-start gap-5 rounded-3xl p-6 sm:flex-row sm:items-center">
        <StillWorksLogo compact size="lg" />
        <div>
          <h1 className="font-display text-3xl font-extrabold">StillWorks Music</h1>
          <p className="mt-1 text-sm text-sw-muted">
            Your music. Your space. Your experience.
          </p>
        </div>
      </div>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="sw-glass-panel space-y-2 rounded-3xl p-5">
          <Waves className="h-5 w-5 text-violet-300" />
          <h2 className="font-display text-base font-bold">Live Ambient Engine</h2>
          <p className="text-xs leading-relaxed text-sw-muted">
            Dynamic artwork palette extraction with Ambient, Spectrum, Waveform, and Circular audio
            visualizers.
          </p>
        </div>

        <div className="sw-glass-panel space-y-2 rounded-3xl p-5">
          <Headphones className="h-5 w-5 text-violet-300" />
          <h2 className="font-display text-base font-bold">Studio Audio & EQ</h2>
          <p className="text-xs leading-relaxed text-sw-muted">
            5-band Equalizer, Bass Boost, Treble, Playback Speed, and seamless OS lock-screen Media
            Session controls.
          </p>
        </div>

        <div className="sw-glass-panel space-y-2 rounded-3xl p-5">
          <Sparkles className="h-5 w-5 text-violet-300" />
          <h2 className="font-display text-base font-bold">Installable PWA</h2>
          <p className="text-xs leading-relaxed text-sw-muted">
            Designed as a full-screen mobile and desktop application with offline vault playback.
          </p>
        </div>
      </section>

      <section className="sw-glass-panel space-y-3 rounded-3xl p-6 text-xs text-sw-muted">
        <h2 className="font-display text-lg font-bold text-sw-text">
          Now Playing Keyboard Shortcuts
        </h2>
        <div className="grid gap-2 sm:grid-cols-3">
          <div><kbd className="rounded bg-white/10 px-2 py-0.5">Space</kbd> Play / Pause</div>
          <div><kbd className="rounded bg-white/10 px-2 py-0.5">← / →</kbd> Seek -5s / +5s</div>
          <div><kbd className="rounded bg-white/10 px-2 py-0.5">M</kbd> Mute / Unmute</div>
          <div><kbd className="rounded bg-white/10 px-2 py-0.5">L</kbd> Toggle Lyrics</div>
          <div><kbd className="rounded bg-white/10 px-2 py-0.5">Q</kbd> Open Queue</div>
          <div><kbd className="rounded bg-white/10 px-2 py-0.5">Esc</kbd> Minimize Player</div>
        </div>
      </section>
    </div>
  );
}
