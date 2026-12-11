import { usePlayerStore } from '../../stores/usePlayerStore';
import { usePreferencesStore } from '../../stores/usePreferencesStore';

interface StillWorksLogoProps {
  compact?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export function StillWorksLogo({ compact = false, size = 'md' }: StillWorksLogoProps) {
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const reducedMotion = usePreferencesStore((s) => s.prefs.reducedMotion);

  const dims =
    size === 'lg' ? 'h-16 w-16 rounded-2xl' : size === 'sm' ? 'h-8 w-8 rounded-lg' : 'h-10 w-10 rounded-xl';

  return (
    <div className="flex items-center gap-3 select-none">
      <div
        className={`relative shrink-0 overflow-hidden border border-white/15 bg-white/95 shadow-md transition-transform duration-500 ${dims} ${
          !reducedMotion ? 'sw-logo-animated' : ''
        }`}
      >
        <img
          src="/stillworks-play-logo.webp"
          alt="StillWorks Play"
          className="h-full w-full object-cover"
        />
        {isPlaying && !reducedMotion && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[inherit] ring-2 ring-violet-400/50 animate-pulse"
          />
        )}
      </div>
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div className="font-display text-base font-bold tracking-tight text-sw-text">
            StillWorks
          </div>
          <div className="text-[10px] font-semibold uppercase tracking-[0.26em] text-violet-300/90">
            Play
          </div>
        </div>
      )}
    </div>
  );
}
