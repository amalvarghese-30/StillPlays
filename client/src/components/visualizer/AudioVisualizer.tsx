import { useEffect, useRef } from 'react';
import type { VisualizerStyle } from '../../types/music';
import { audioEngine } from '../../player/AudioEngine';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { usePreferencesStore } from '../../stores/usePreferencesStore';

interface AudioVisualizerProps {
  mode: VisualizerStyle;
  active?: boolean;
  className?: string;
}

export function AudioVisualizer({ mode, active = true, className = '' }: AudioVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const playbackStatus = usePlayerStore((s) => s.playbackStatus);
  const palette = usePlayerStore((s) => s.ambientPalette);
  const reducedMotion = usePreferencesStore((s) => s.prefs.reducedMotion);
  const enabled = usePreferencesStore((s) => s.prefs.visualizerEnabled);

  const hasWebAudio = audioEngine.hasRealAnalyser();
  const isAnimating = isPlaying || playbackStatus === 'buffering' || playbackStatus === 'loading';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !active || !enabled || mode === 'ambient') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastDraw = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        canvas.width = Math.max(1, Math.floor(rect.width * dpr));
        canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      }
    };
    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);
    window.addEventListener('resize', resize);

    const render = (ts: number) => {
      if (document.hidden) {
        rafId = requestAnimationFrame(render);
        return;
      }
      if (lastDraw && ts - lastDraw < 42) {
        rafId = requestAnimationFrame(render);
        return;
      }
      lastDraw = ts;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const accent = `rgb(${palette.primary.join(',')})`;
      const highlight = palette.accentHex || '#a855f7';

      const freq = audioEngine.getFrequencyData();
      const time = audioEngine.getTimeDomainData();
      const realAudio = Boolean(freq && audioEngine.hasRealAnalyser());

      if (mode === 'spectrum') {
        const bars = 40;
        const gap = w / bars;
        const barW = Math.max(2, gap * 0.56);

        for (let i = 0; i < bars; i++) {
          let norm = 0.08;
          if (realAudio && freq) {
            const idx = Math.min(freq.length - 1, Math.floor((i / bars) * (freq.length * 0.72)));
            norm = freq[idx] / 255;
          } else if (isAnimating && !reducedMotion) {
            // Honest artwork-driven ambient harmonic motion when audio isn't exposed to Web Audio
            norm =
              0.18 +
              0.24 * Math.abs(Math.sin(ts * 0.0022 + i * 0.35)) +
              0.12 * Math.cos(ts * 0.0013 - i * 0.2);
          }

          const barH = Math.max(4 * dpr, norm * h * 0.86);
          const x = i * gap + (gap - barW) / 2;
          const y = h - barH;

          const grad = ctx.createLinearGradient(x, y, x, h);
          grad.addColorStop(0, highlight);
          grad.addColorStop(1, accent);
          ctx.fillStyle = grad;

          if (typeof ctx.roundRect === 'function') {
            ctx.beginPath();
            ctx.roundRect(x, y, barW, barH, barW / 2);
            ctx.fill();
          } else {
            ctx.fillRect(x, y, barW, barH);
          }
        }
      } else if (mode === 'waveform') {
        ctx.beginPath();
        ctx.lineWidth = 2.5 * dpr;
        ctx.strokeStyle = highlight;
        const points = 96;

        for (let i = 0; i <= points; i++) {
          const x = (i / points) * w;
          let amp = 0;
          if (realAudio && time) {
            const idx = Math.min(time.length - 1, Math.floor((i / points) * time.length));
            amp = (time[idx] - 128) / 128;
          } else if (isAnimating && !reducedMotion) {
            amp =
              0.32 * Math.sin(ts * 0.003 + i * 0.18) * Math.sin((i / points) * Math.PI);
          }
          const y = h / 2 + amp * (h * 0.38);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      } else if (mode === 'circular') {
        const cx = w / 2;
        const cy = h / 2;
        const baseR = Math.min(w, h) * 0.35;
        const spokes = 48;
        const spinOffset = isAnimating && !reducedMotion ? ts * 0.0005 : 0;

        for (let i = 0; i < spokes; i++) {
          const angle = (i / spokes) * Math.PI * 2 - Math.PI / 2 + spinOffset;
          let norm = 0.08;
          if (realAudio && freq) {
            const idx = Math.min(freq.length - 1, Math.floor((i / spokes) * (freq.length * 0.68)));
            norm = freq[idx] / 255;
          } else if (isAnimating && !reducedMotion) {
            norm = 0.16 + 0.28 * Math.abs(Math.sin(ts * 0.0024 + i * 0.42));
          }
          const r1 = baseR;
          const r2 = baseR + norm * Math.min(w, h) * 0.14;

          ctx.beginPath();
          ctx.lineWidth = 2.5 * dpr;
          ctx.lineCap = 'round';
          ctx.strokeStyle = i % 2 === 0 ? highlight : 'rgba(255,255,255,0.65)';
          ctx.moveTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1);
          ctx.lineTo(cx + Math.cos(angle) * r2, cy + Math.sin(angle) * r2);
          ctx.stroke();
        }
      }

      if (!reducedMotion && isAnimating) {
        rafId = requestAnimationFrame(render);
      }
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, [active, enabled, isAnimating, mode, palette, reducedMotion]);

  if (!enabled || mode === 'ambient') {
    return null;
  }

  return (
    <div className={`relative ${className}`}>
      <canvas ref={canvasRef} className="h-full w-full" />
      <div className="pointer-events-none absolute bottom-1 right-2 text-[10px] font-medium text-white/45">
        {hasWebAudio ? 'Live Web Audio FFT' : 'Artwork Ambient Motion'}
      </div>
    </div>
  );
}
