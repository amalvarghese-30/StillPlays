import { useEffect, useRef, useState } from 'react';
import { Check, Download, Edit3, FileText, Music2, Save, Share2, Upload, X } from 'lucide-react';
import type { LyricsData, Track } from '../../types/music';
import { apiRequest } from '../../services/api';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { buildTrackShareUrl } from '../../utils/share';

interface LyricsPanelProps {
  track: Track;
}

export function LyricsPanel({ track }: LyricsPanelProps) {
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const seek = usePlayerStore((s) => s.seek);

  const [lyrics, setLyrics] = useState<LyricsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedLines, setSelectedLines] = useState<number[]>([]);
  const [cardOpen, setCardOpen] = useState(false);
  const [copiedCard, setCopiedCard] = useState(false);

  const activeLineRef = useRef<HTMLButtonElement | null>(null);
  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const plainContainerRef = useRef<HTMLDivElement | null>(null);
  const userScrolledUntilRef = useRef<number>(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setEditing(false);
    const qs = new URLSearchParams({
      title: track.title || '',
      artist: track.artist || '',
      duration: String(Math.round(track.duration || duration || 0)),
    });
    apiRequest<LyricsData>(`/api/songs/${encodeURIComponent(track.id)}/lyrics?${qs.toString()}`)
      .then((res) => {
        if (!cancelled) {
          setLyrics(res);
          setDraft(res.plainText || '');
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLyrics({ available: false, synced: false, source: track.provider });
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [track.id, track.provider, track.title, track.artist]);

  const currentMs = currentTime * 1000;
  let activeIdx = -1;
  if (lyrics?.synced && lyrics.lines) {
    for (let i = 0; i < lyrics.lines.length; i++) {
      if (currentMs >= lyrics.lines[i].timeMs) activeIdx = i;
      else break;
    }
  }

  useEffect(() => {
    if (Date.now() < userScrolledUntilRef.current) return;
    const el = activeLineRef.current;
    const container = listContainerRef.current;
    if (!el || !container) return;
    const targetTop = el.offsetTop - container.clientHeight / 2 + el.clientHeight / 2;
    container.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
  }, [activeIdx]);

  // Smooth proportional auto-scroll for plain-text lyrics without LRC timestamps
  const plainLines = !lyrics?.synced && lyrics?.plainText
    ? lyrics.plainText.split('\n').map((l) => l.trim()).filter(Boolean)
    : [];
  const totalDur = duration || track.duration || 0;
  const plainActiveIdx =
    plainLines.length > 0 && totalDur > 0
      ? Math.min(plainLines.length - 1, Math.floor((currentTime / totalDur) * plainLines.length))
      : -1;

  useEffect(() => {
    if (Date.now() < userScrolledUntilRef.current) return;
    const container = plainContainerRef.current;
    if (!container || plainLines.length === 0 || totalDur <= 0) return;
    const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
    if (maxScroll <= 0) return;
    const ratio = Math.max(0, Math.min(1, currentTime / totalDur));
    container.scrollTo({ top: maxScroll * ratio, behavior: 'smooth' });
  }, [plainActiveIdx, plainLines.length, totalDur, currentTime]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiRequest(`/api/songs/${encodeURIComponent(track.id)}/lyrics`, {
        method: 'PUT',
        body: JSON.stringify({ lyrics: draft, track }),
      });
      const updated = await apiRequest<LyricsData>(
        `/api/songs/${encodeURIComponent(track.id)}/lyrics`
      );
      setLyrics(updated);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const handleLrcImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setDraft(text);
    setEditing(true);
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-sw-muted">
        Loading lyrics...
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium text-sw-muted">
          <FileText className="h-3.5 w-3.5 text-violet-300" />
          <span>
            {lyrics?.synced
              ? 'Synchronized LRC'
              : lyrics?.available
                ? `Lyrics (${lyrics.source})`
                : 'No lyrics yet'}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {lyrics?.available && !editing && (
            <button
              type="button"
              onClick={() => {
                setSelectMode((v) => !v);
                setSelectedLines([]);
              }}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                selectMode
                  ? 'border-violet-400/50 bg-violet-500/20 text-violet-200'
                  : 'border-white/10 bg-white/5 text-sw-text hover:bg-white/10'
              }`}
            >
              <span className="inline-flex items-center gap-1">
                <Share2 className="h-3 w-3" /> {selectMode ? 'Cancel Card' : 'Lyric Card'}
              </span>
            </button>
          )}
          <label className="cursor-pointer rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-sw-text hover:bg-white/10">
            <span className="inline-flex items-center gap-1">
              <Upload className="h-3 w-3" /> Import .lrc
            </span>
            <input type="file" accept=".lrc,.txt" className="hidden" onChange={handleLrcImport} />
          </label>
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-sw-text hover:bg-white/10"
          >
            <span className="inline-flex items-center gap-1">
              <Edit3 className="h-3 w-3" /> {editing ? 'Cancel' : 'Edit'}
            </span>
          </button>
        </div>
      </div>

      {editing ? (
        <div className="flex flex-1 flex-col gap-3">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Paste plain lyrics or [00:12.50] synced LRC lines..."
            className="min-h-[240px] flex-1 rounded-2xl border border-white/10 bg-black/35 p-4 text-sm text-sw-text outline-none focus:border-violet-400"
          />
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Lyrics'}
          </button>
        </div>
      ) : lyrics?.synced && lyrics.lines ? (
        <div
          ref={listContainerRef}
          onWheel={() => {
            userScrolledUntilRef.current = Date.now() + 4500;
          }}
          onTouchMove={() => {
            userScrolledUntilRef.current = Date.now() + 4500;
          }}
          className="relative flex-1 space-y-3 overflow-y-auto pr-2 py-4"
        >
          {selectMode && (
            <div className="sticky top-0 z-10 flex items-center justify-between rounded-xl border border-violet-400/30 bg-[#12121a]/95 px-3 py-2 text-xs">
              <span className="text-violet-200">
                Select 1–4 lines ({selectedLines.length}/4)
              </span>
              <button
                type="button"
                disabled={selectedLines.length === 0}
                onClick={() => setCardOpen(true)}
                className="rounded-full bg-violet-600 px-3 py-1 font-semibold text-white disabled:opacity-40"
              >
                Create Card
              </button>
            </div>
          )}
          {lyrics.lines.map((line, i) => {
            const active = i === activeIdx;
            const isSelected = selectedLines.includes(i);
            return (
              <button
                key={`${line.timeMs}-${i}`}
                ref={active ? activeLineRef : undefined}
                type="button"
                onClick={() => {
                  if (selectMode) {
                    setSelectedLines((prev) =>
                      prev.includes(i)
                        ? prev.filter((x) => x !== i)
                        : prev.length < 4
                          ? [...prev, i].sort((a, b) => a - b)
                          : prev
                    );
                  } else {
                    seek(line.timeMs / 1000);
                  }
                }}
                className={`block w-full rounded-lg px-2 py-0.5 text-left font-display text-lg font-semibold leading-relaxed transition-all duration-300 sm:text-xl ${
                  isSelected
                    ? 'bg-violet-500/25 text-white ring-1 ring-violet-400/50'
                    : active
                      ? 'scale-[1.02] text-white'
                      : i < activeIdx
                        ? 'text-white/40 hover:text-white/75'
                        : 'text-white/55 hover:text-white/85'
                }`}
              >
                {line.text || '♪'}
              </button>
            );
          })}
        </div>
      ) : lyrics?.available && lyrics.plainText ? (
        <div
          ref={plainContainerRef}
          onWheel={() => {
            userScrolledUntilRef.current = Date.now() + 4500;
          }}
          onTouchMove={() => {
            userScrolledUntilRef.current = Date.now() + 4500;
          }}
          className="relative flex-1 space-y-2.5 overflow-y-auto pr-2 py-2"
        >
          {plainLines.map((line, i) => (
            <p
              key={`${i}-${line.slice(0, 12)}`}
              className={`font-display text-base font-semibold leading-relaxed transition-colors duration-300 sm:text-lg ${
                i === plainActiveIdx
                  ? 'text-white'
                  : i < plainActiveIdx
                    ? 'text-white/45'
                    : 'text-white/65'
              }`}
            >
              {line}
            </p>
          ))}
          {lyrics.attribution && (
            <p className="mt-6 text-xs text-sw-subtle">{lyrics.attribution}</p>
          )}
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center rounded-3xl border border-dashed border-white/10 bg-white/[0.02] p-8 text-center">
          <Music2 className="mb-3 h-10 w-10 text-violet-400/60" />
          <p className="font-display text-base font-semibold text-sw-text">
            Lyrics unavailable for this track
          </p>
          <p className="mt-1 max-w-xs text-xs text-sw-muted">
            Import an `.lrc` file or paste lyrics manually to enable synchronized highlighting.
          </p>
        </div>
      )}

      {cardOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-white/15 bg-gradient-to-br from-[#1f1333] via-[#121218] to-[#0b0b10] p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-violet-300">
                StillWorks Lyric Card
              </span>
              <button
                type="button"
                onClick={() => setCardOpen(false)}
                aria-label="Close lyric card"
                className="rounded-full p-1 text-white/60 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/35 p-4">
              <div className="mb-3 flex items-center gap-3">
                <img
                  src={track.artwork || '/stillworks-play-logo.webp'}
                  alt={track.title}
                  className="h-11 w-11 rounded-xl object-cover"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-white">{track.title}</p>
                  <p className="truncate text-xs text-white/65">{track.artist}</p>
                </div>
              </div>
              <div className="space-y-1.5 font-display text-base font-semibold leading-snug text-white">
                {selectedLines.map((idx) => (
                  <p key={idx}>{lyrics?.lines?.[idx]?.text || ''}</p>
                ))}
              </div>
            </div>
            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  const quote = selectedLines
                    .map((idx) => lyrics?.lines?.[idx]?.text || '')
                    .filter(Boolean)
                    .join('\n');
                  const firstMs = lyrics?.lines?.[selectedLines[0]]?.timeMs || 0;
                  const shareUrl = buildTrackShareUrl(track, Math.floor(firstMs / 1000));
                  await navigator.clipboard?.writeText(`"${quote}"\n— ${track.title}, ${track.artist}\n${shareUrl}`);
                  setCopiedCard(true);
                  window.setTimeout(() => setCopiedCard(false), 1800);
                }}
                className="flex flex-1 items-center justify-center gap-2 rounded-full bg-violet-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-violet-500"
              >
                {copiedCard ? <Check className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
                {copiedCard ? 'Copied Quote & Link' : 'Copy Lyric Card'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
