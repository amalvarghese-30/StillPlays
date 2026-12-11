import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Disc3, Download, HardDrive, Heart, ListMusic, Mic2, Play } from 'lucide-react';
import type { PlaylistSummary, Track } from '../types/music';
import { apiRequest } from '../services/api';
import { usePlayerStore } from '../stores/usePlayerStore';
import { useDownloadStore } from '../stores/useDownloadStore';
import { TrackRow } from '../components/common/TrackRow';
import { PlaylistPickerModal } from '../components/common/PlaylistPickerModal';
import { ImportPlaylistSection } from '../components/playlists/ImportPlaylistSection';

export function LibraryPage() {
  const [localSongs, setLocalSongs] = useState<Track[]>([]);
  const [likedSongs, setLikedSongs] = useState<Track[]>([]);
  const [playlists, setPlaylists] = useState<PlaylistSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [pickerTrack, setPickerTrack] = useState<Track | null>(null);

  const offlineCount = useDownloadStore((s) => s.offlineTracks.length);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const navigate = useNavigate();

  useEffect(() => {
    Promise.all([
      apiRequest<{ songs: Track[] }>('/api/songs?filter=local').catch(() => ({ songs: [] })),
      apiRequest<{ songs: Track[] }>('/api/songs?filter=liked').catch(() => ({ songs: [] })),
      apiRequest<{ playlists: PlaylistSummary[] }>('/api/playlists').catch(() => ({
        playlists: [],
      })),
    ]).then(([localRes, likedRes, plRes]) => {
      setLocalSongs(localRes.songs);
      setLikedSongs(likedRes.songs);
      setPlaylists(plRes.playlists);
      setLoading(false);
    });
  }, []);

  return (
    <div className="space-y-8 pb-8">
      <div>
        <h1 className="font-display text-3xl font-extrabold">Your Library</h1>
        <p className="mt-1 text-sm text-sw-muted">
          Personal playlists, saved music, offline downloads, and local audio files.
        </p>
      </div>

      {/* Quick Access Library Tiles */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <button
          type="button"
          onClick={() => navigate('/liked')}
          className="sw-surface-card flex flex-col gap-2 rounded-3xl p-4 text-left hover:bg-white/10"
        >
          <Heart className="h-5 w-5 text-rose-400" />
          <p className="font-display text-sm font-bold">Liked Songs</p>
          <p className="text-xs text-sw-muted">{likedSongs.length} tracks</p>
        </button>

        <button
          type="button"
          onClick={() => navigate('/playlists')}
          className="sw-surface-card flex flex-col gap-2 rounded-3xl p-4 text-left hover:bg-white/10"
        >
          <ListMusic className="h-5 w-5 text-violet-400" />
          <p className="font-display text-sm font-bold">Playlists</p>
          <p className="text-xs text-sw-muted">{playlists.length} playlists</p>
        </button>

        <button
          type="button"
          onClick={() => navigate('/offline')}
          className="sw-surface-card flex flex-col gap-2 rounded-3xl p-4 text-left hover:bg-white/10"
        >
          <Download className="h-5 w-5 text-emerald-400" />
          <p className="font-display text-sm font-bold">Offline Downloads</p>
          <p className="text-xs text-sw-muted">{offlineCount} saved offline</p>
        </button>

        <button
          type="button"
          onClick={() => navigate('/albums')}
          className="sw-surface-card flex flex-col gap-2 rounded-3xl p-4 text-left hover:bg-white/10"
        >
          <Disc3 className="h-5 w-5 text-sky-400" />
          <p className="font-display text-sm font-bold">Albums</p>
          <p className="text-xs text-sw-muted">Saved & local</p>
        </button>

        <button
          type="button"
          onClick={() => navigate('/artists')}
          className="sw-surface-card flex flex-col gap-2 rounded-3xl p-4 text-left hover:bg-white/10"
        >
          <Mic2 className="h-5 w-5 text-amber-400" />
          <p className="font-display text-sm font-bold">Artists</p>
          <p className="text-xs text-sw-muted">Followed & local</p>
        </button>
      </div>

      <ImportPlaylistSection onImported={() => navigate('/playlists')} />

      {/* Local Music Library Section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-violet-300" />
            <h2 className="font-display text-xl font-bold">
              StillWorks Local Library ({localSongs.length})
            </h2>
          </div>
          {localSongs.length > 0 && (
            <button
              type="button"
              onClick={() => void playTrack(localSongs[0], localSongs)}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-black"
            >
              <Play className="h-3.5 w-3.5 fill-current" /> Play All
            </button>
          )}
        </div>

        {loading ? (
          <div className="h-32 animate-pulse rounded-3xl bg-white/5" />
        ) : localSongs.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/10 p-8 text-center">
            <p className="text-sm font-medium">No local music files uploaded yet.</p>
            <p className="mt-1 text-xs text-sw-muted">
              Upload MP3, FLAC, WAV, AAC, M4A, OGG, or OPUS tracks in Admin Studio for full lossless
              streaming, Web Audio EQ, and offline downloads.
            </p>
          </div>
        ) : (
          <div className="sw-surface-card rounded-3xl p-3">
            {localSongs.map((t, idx) => (
              <TrackRow
                key={t.id}
                track={t}
                index={idx}
                queueContext={localSongs}
                onAddToPlaylist={setPickerTrack}
              />
            ))}
          </div>
        )}
      </section>

      <PlaylistPickerModal track={pickerTrack} onClose={() => setPickerTrack(null)} />
    </div>
  );
}
