import { useEffect, useState } from 'react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { usePreferencesStore } from '../../stores/usePreferencesStore';
import { audioEngine } from '../../player/AudioEngine';

export function LiveAmbientBackground() {
  const palette = usePlayerStore((s) => s.ambientPalette);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const nowPlayingOpen = usePlayerStore((s) => s.nowPlayingOpen);
  const prefs = usePreferencesStore((s) => s.prefs);
  const [bassPulse, setBassPulse] = useState(0);

  // Subtle bass-reactive pulse ONLY when Now Playing is open, playing, and tab is visible (battery-safe)
  useEffect(() => {
    if (!prefs.visualizerEnabled || prefs.reducedMotion || !isPlaying || !nowPlayingOpen) {
      setBassPulse(0);
      return;
    }

    let rafId = 0;
    let lastUpdate = 0;

    const tick = (ts: number) => {
      if (document.hidden) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      if (ts - lastUpdate > 110) {
        lastUpdate = ts;
        const freq = audioEngine.getFrequencyData();
        if (freq && freq.length > 8) {
          let sum = 0;
          for (let i = 0; i < 8; i++) sum += freq[i];
          const avg = sum / (8 * 255);
          setBassPulse(avg);
        } else {
          // Mild artwork-driven breathing when audio stream doesn't expose Web Audio FFT
          setBassPulse(0.18 + Math.sin(ts * 0.0014) * 0.08);
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, nowPlayingOpen, prefs.reducedMotion, prefs.visualizerEnabled]);

  if (!prefs.visualizerEnabled) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-sw-obsidian transition-colors duration-700"
      />
    );
  }

  const intensity = Math.max(0.1, Math.min(1, prefs.backgroundIntensity / 100));
  const c1 = palette.primary.join(', ');
  const c2 = palette.secondary.join(', ');
  const c3 = palette.tertiary.join(', ');
  const pulseScale = 1 + bassPulse * 0.08;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-sw-obsidian transition-colors duration-1000"
    >
      {/* Primary artwork-driven light field (soft radial gradient without costly full-screen GPU blur passes) */}
      <div
        className={`absolute -left-[18%] -top-[18%] h-[68vh] w-[68vw] rounded-full transition-[background,opacity] duration-[1400ms] ease-out ${
          !prefs.reducedMotion && nowPlayingOpen ? 'sw-ambient-drift-a' : ''
        }`}
        style={{
          background: `radial-gradient(circle at center, rgba(${c1}, ${0.38 * intensity}), transparent 70%)`,
          transform: `scale(${pulseScale})`,
        }}
      />

      {/* Secondary midnight depth field */}
      <div
        className={`absolute -bottom-[20%] -right-[16%] h-[72vh] w-[72vw] rounded-full transition-[background,opacity] duration-[1400ms] ease-out ${
          !prefs.reducedMotion && nowPlayingOpen ? 'sw-ambient-drift-b' : ''
        }`}
        style={{
          background: `radial-gradient(circle at center, rgba(${c2}, ${0.46 * intensity}), transparent 72%)`,
        }}
      />

      {/* Tertiary warm/violet accent glow */}
      <div
        className="absolute left-[26%] top-[28%] h-[48vh] w-[48vw] rounded-full transition-[background,opacity] duration-[1600ms] ease-out"
        style={{
          background: `radial-gradient(circle at center, rgba(${c3}, ${0.24 * intensity + bassPulse * 0.1}), transparent 68%)`,
        }}
      />

      {/* Subtle grain + cinematic dark scrim for effortless text contrast */}
      <div className="sw-grain absolute inset-0 opacity-35" />
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(8,7,13,0.42) 0%, rgba(8,7,13,0.68) 55%, rgba(8,7,13,0.88) 100%)',
        }}
      />
    </div>
  );
}
