import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, Link2, Sparkles } from 'lucide-react';
import { useAuthStore } from '../../stores/useAuthStore';
import { usePreferencesStore } from '../../stores/usePreferencesStore';
import { apiRequest } from '../../services/api';
import type { PlaylistSummary } from '../../types/music';

interface ImportPlaylistSectionProps {
  onImported?: (playlist: PlaylistSummary) => void;
}

function SpotifyGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm4.59 14.42a.62.62 0 0 1-.86.21c-2.35-1.44-5.31-1.76-8.79-.96a.62.62 0 1 1-.28-1.22c3.81-.87 7.08-.5 9.72 1.11.3.18.39.57.21.86zm1.22-2.73a.78.78 0 0 1-1.07.26c-2.69-1.65-6.79-2.13-9.97-1.16a.78.78 0 1 1-.45-1.49c3.64-1.1 8.16-.57 11.23 1.32.36.22.48.7.26 1.07zm.11-2.84C14.7 8.94 9.38 8.76 6.3 9.7a.94.94 0 1 1-.54-1.79c3.53-1.07 9.41-.86 13.12 1.34a.94.94 0 0 1-.96 1.6z" />
    </svg>
  );
}

function YouTubeGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M21.58 7.19a2.75 2.75 0 0 0-1.94-1.94C17.93 4.78 12 4.78 12 4.78s-5.93 0-7.64.47a2.75 2.75 0 0 0-1.94 1.94C2 8.91 2 12.5 2 12.5s0 3.59.42 5.31a2.75 2.75 0 0 0 1.94 1.94c1.71.47 7.64.47 7.64.47s5.93 0 7.64-.47a2.75 2.75 0 0 0 1.94-1.94C22 16.09 22 12.5 22 12.5s0-3.59-.42-5.31zM10 15.5v-6l5.2 3-5.2 3z" />
    </svg>
  );
}

function AppleMusicGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M18.5 3.2L9.5 5v10.27a3.25 3.25 0 1 0 1.75 2.88V9.22l6-1.2v5.9a3.25 3.25 0 1 0 1.75 2.88V3.2h-.5z" />
    </svg>
  );
}

function YTMusicGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 15.5a5.5 5.5 0 1 1 0-11 5.5 5.5 0 0 1 0 11zm-2-8v5l4.33-2.5L10 9.5z" />
    </svg>
  );
}

function JioSaavnGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm3.2 14.3c-.64.86-1.66 1.3-2.85 1.3-1.74 0-3.05-.92-3.45-2.37l1.82-.54c.23.75.8 1.2 1.63 1.2.62 0 1.12-.22 1.37-.59.22-.33.24-.75-.02-1.15-.29-.44-.85-.7-1.9-1.06-1.35-.47-2.46-1.12-2.46-2.74 0-1.6 1.26-2.75 3.06-2.75 1.52 0 2.66.74 3.18 2.02l-1.73.67c-.28-.64-.78-.98-1.48-.98-.68 0-1.16.38-1.16.95 0 .59.48.87 1.57 1.25 1.58.55 2.79 1.25 2.79 2.9 0 .82-.3 1.56-.87 2.29z" />
    </svg>
  );
}

const FLOATING_LOGOS = [
  { id: 'sp-1', Icon: SpotifyGlyph, color: 'text-emerald-400/25', x: '4%', y: '10%', size: 'h-20 w-20', skew: '-skew-x-12 -rotate-12', dx: 18, dy: 14, dur: 9 },
  { id: 'yt-1', Icon: YouTubeGlyph, color: 'text-rose-500/25', x: '82%', y: '14%', size: 'h-24 w-24', skew: 'skew-y-6 rotate-12', dx: -22, dy: 16, dur: 11 },
  { id: 'am-1', Icon: AppleMusicGlyph, color: 'text-pink-400/25', x: '22%', y: '68%', size: 'h-16 w-16', skew: 'skew-x-12 -rotate-6', dx: 16, dy: -18, dur: 10 },
  { id: 'ytm-1', Icon: YTMusicGlyph, color: 'text-red-400/25', x: '68%', y: '64%', size: 'h-20 w-20', skew: '-skew-y-12 rotate-6', dx: -16, dy: -14, dur: 12 },
  { id: 'js-1', Icon: JioSaavnGlyph, color: 'text-teal-400/25', x: '48%', y: '16%', size: 'h-14 w-14', skew: 'skew-x-6 rotate-12', dx: 12, dy: 18, dur: 8.5 },
  { id: 'sp-2', Icon: SpotifyGlyph, color: 'text-emerald-300/15', x: '90%', y: '72%', size: 'h-16 w-16', skew: 'skew-y-12 -rotate-12', dx: -14, dy: -12, dur: 13 },
  { id: 'am-2', Icon: AppleMusicGlyph, color: 'text-violet-300/20', x: '8%', y: '42%', size: 'h-14 w-14', skew: '-skew-x-6 rotate-12', dx: 14, dy: 12, dur: 9.5 },
];

export function ImportPlaylistSection({ onImported }: ImportPlaylistSectionProps) {
  const user = useAuthStore((s) => s.user);
  const reducedMotion = usePreferencesStore((s) => s.prefs.reducedMotion);
  const navigate = useNavigate();

  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{
    playlist: PlaylistSummary;
    matchedCount: number;
    sourceCount: number;
  } | null>(null);

  // Strictly visible only when the user is signed in
  if (!user) return null;

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim() || loading) return;
    setLoading(true);
    setError('');
    setResult(null);

    try {
      const res = await apiRequest<{
        playlist: PlaylistSummary;
        matchedCount: number;
        sourceCount: number;
      }>('/api/playlists/import', {
        method: 'POST',
        body: JSON.stringify({ url: url.trim() }),
      });
      setResult(res);
      setUrl('');
      onImported?.(res.playlist);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to import that playlist link.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="sw-glass-panel relative overflow-hidden rounded-3xl border border-violet-400/20 p-6 sm:p-8">
      {/* Distorted Floating Spread App Logos Background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -left-20 -top-20 h-64 w-64 rounded-full bg-violet-600/20 blur-3xl" />
        <div className="absolute -bottom-20 -right-20 h-64 w-64 rounded-full bg-fuchsia-600/20 blur-3xl" />
        {FLOATING_LOGOS.map(({ id, Icon, color, x, y, size, skew, dx, dy, dur }) => (
          <motion.div
            key={id}
            style={{ left: x, top: y }}
            className={`absolute ${color} ${skew} blur-[1px]`}
            animate={
              reducedMotion
                ? undefined
                : {
                    x: [0, dx, -dx * 0.6, 0],
                    y: [0, dy, -dy * 0.5, 0],
                    rotate: [0, 8, -6, 0],
                    scale: [1, 1.08, 0.96, 1],
                  }
            }
            transition={{
              duration: dur,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
          >
            <Icon className={size} />
          </motion.div>
        ))}
      </div>

      {/* Foreground Content */}
      <div className="relative z-10 max-w-2xl space-y-4">
        <div className="inline-flex items-center gap-2 rounded-full border border-violet-400/30 bg-violet-500/15 px-3 py-1 text-[11px] font-semibold text-violet-200">
          <Sparkles className="h-3.5 w-3.5" />
          Signed-In Account Feature
        </div>

        <div>
          <h2 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
            Import Playlist from Other Apps
          </h2>
          <p className="mt-1.5 text-sm text-sw-muted">
            Paste a public playlist link from Spotify, YouTube, YouTube Music, Apple Music, or
            JioSaavn — we will automatically match and save it directly into your StillWorks
            account.
          </p>
        </div>

        {/* Supported App Badges */}
        <div className="flex flex-wrap items-center gap-2 text-xs text-sw-muted">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.07] px-3 py-1">
            <SpotifyGlyph className="h-3.5 w-3.5 text-emerald-400" /> Spotify
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.07] px-3 py-1">
            <YouTubeGlyph className="h-3.5 w-3.5 text-rose-400" /> YouTube
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.07] px-3 py-1">
            <YTMusicGlyph className="h-3.5 w-3.5 text-red-400" /> YouTube Music
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.07] px-3 py-1">
            <AppleMusicGlyph className="h-3.5 w-3.5 text-pink-400" /> Apple Music
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.07] px-3 py-1">
            <JioSaavnGlyph className="h-3.5 w-3.5 text-teal-300" /> JioSaavn
          </span>
        </div>

        <form onSubmit={(e) => void handleImport(e)} className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Link2 className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-sw-subtle" />
            <input
              type="url"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://open.spotify.com/playlist/... or YouTube / Apple Music link"
              className="w-full rounded-2xl border border-white/15 bg-black/45 py-3 pl-11 pr-4 text-sm text-white outline-none transition placeholder:text-sw-subtle focus:border-violet-400"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-6 py-3 text-sm font-semibold text-white shadow-lg transition hover:brightness-110 disabled:opacity-60"
          >
            {loading ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                Importing...
              </>
            ) : (
              <>
                Import Playlist
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

        {error && (
          <div className="rounded-2xl border border-rose-400/30 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-200">
            {error}
          </div>
        )}

        {result && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/30 bg-emerald-500/15 px-4 py-3 text-xs text-emerald-200">
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              Imported <strong>{result.playlist.name}</strong> ({result.matchedCount}/
              {result.sourceCount} tracks added to your account)
            </span>
            <button
              type="button"
              onClick={() => navigate(`/playlist/${result.playlist.id}`)}
              className="rounded-full bg-white px-3.5 py-1 font-semibold text-black hover:scale-105"
            >
              Open Playlist
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
