import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Bookmark, Heart, Play, Trash2 } from 'lucide-react';
import type {
  AlbumDetails,
  AlbumSummary,
  ArtistDetails,
  ArtistSummary,
  ExternalPlaylistDetails,
  Track,
} from '../types/music';
import { apiRequest } from '../services/api';
import { usePlayerStore } from '../stores/usePlayerStore';
import { MediaCard } from '../components/common/MediaCard';
import { TrackRow } from '../components/common/TrackRow';
import { PlaylistPickerModal } from '../components/common/PlaylistPickerModal';

export function AlbumsPage() {
  const [saved, setSaved] = useState<AlbumSummary[]>([]);
  const [local, setLocal] = useState<AlbumSummary[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    apiRequest<{ saved: AlbumSummary[]; local: AlbumSummary[] }>('/api/albums')
      .then((d) => {
        setSaved(d.saved);
        setLocal(d.local);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-8 pb-8">
      <h1 className="font-display text-3xl font-extrabold">Albums</h1>

      {saved.length > 0 && (
        <section>
          <h2 className="mb-4 font-display text-xl font-bold">Saved Albums</h2>
          <div className="flex flex-wrap gap-5">
            {saved.map((a) => (
              <MediaCard
                key={a.id}
                title={a.title}
                subtitle={a.artist}
                artwork={a.artwork}
                provider={a.provider}
                onClick={() => navigate(`/album/${encodeURIComponent(a.id)}`)}
              />
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-4 font-display text-xl font-bold">Local Library Albums</h2>
        {local.length === 0 ? (
          <p className="rounded-3xl border border-dashed border-white/10 p-8 text-center text-sm text-sw-muted">
            No local albums yet. Save albums from Search or upload local music in Admin Studio.
          </p>
        ) : (
          <div className="flex flex-wrap gap-5">
            {local.map((a) => (
              <MediaCard
                key={a.id}
                title={a.title}
                subtitle={a.artist}
                artwork={a.artwork}
                provider={a.provider}
                onClick={() => navigate(`/album/${encodeURIComponent(a.id)}`)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function AlbumDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [album, setAlbum] = useState<AlbumDetails | null>(null);
  const [pickerTrack, setPickerTrack] = useState<Track | null>(null);
  const playTrack = usePlayerStore((s) => s.playTrack);

  useEffect(() => {
    if (!id) return;
    apiRequest<{ album: AlbumDetails }>(`/api/albums/${encodeURIComponent(id)}`)
      .then((d) => setAlbum(d.album))
      .catch(() => {});
  }, [id]);

  const toggleSave = async () => {
    if (!album) return;
    if (album.saved) {
      await apiRequest(`/api/albums/${encodeURIComponent(album.id)}/save`, { method: 'DELETE' });
      setAlbum({ ...album, saved: false });
    } else {
      await apiRequest(`/api/albums/${encodeURIComponent(album.id)}/save`, { method: 'POST' });
      setAlbum({ ...album, saved: true });
    }
  };

  if (!album) return <div className="py-12 text-center text-sm text-sw-muted">Loading album...</div>;

  return (
    <div className="space-y-8 pb-8">
      <div className="sw-glass-panel flex flex-col gap-6 rounded-3xl p-6 sm:flex-row sm:items-end">
        <img
          src={album.artwork || '/stillworks-play-logo.webp'}
          alt={album.title}
          className="h-44 w-44 shrink-0 rounded-2xl object-cover shadow-artwork"
        />
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">Album</p>
          <h1 className="font-display text-3xl font-extrabold">{album.title}</h1>
          <p className="text-sm text-sw-muted">
            {album.artist} {album.releaseYear ? `• ${album.releaseYear}` : ''} • {album.tracks.length} tracks
          </p>
          <div className="flex flex-wrap gap-2.5 pt-2">
            {album.tracks.length > 0 && (
              <button
                type="button"
                onClick={() => void playTrack(album.tracks[0], album.tracks)}
                className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2 text-xs font-semibold text-black"
              >
                <Play className="h-3.5 w-3.5 fill-current" /> Play Album
              </button>
            )}
            <button
              type="button"
              onClick={() => void toggleSave()}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold ${
                album.saved ? 'bg-violet-600 text-white' : 'bg-white/10 hover:bg-white/20'
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" /> {album.saved ? 'Saved' : 'Save Album'}
            </button>
          </div>
        </div>
      </div>

      <div className="sw-surface-card rounded-3xl p-3">
        {album.tracks.map((t, idx) => (
          <TrackRow
            key={t.id}
            track={t}
            index={idx}
            queueContext={album.tracks}
            onAddToPlaylist={setPickerTrack}
          />
        ))}
      </div>

      <PlaylistPickerModal track={pickerTrack} onClose={() => setPickerTrack(null)} />
    </div>
  );
}

export function ArtistsPage() {
  const [saved, setSaved] = useState<ArtistSummary[]>([]);
  const [local, setLocal] = useState<ArtistSummary[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    apiRequest<{ saved: ArtistSummary[]; local: ArtistSummary[] }>('/api/artists')
      .then((d) => {
        setSaved(d.saved);
        setLocal(d.local);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-8 pb-8">
      <h1 className="font-display text-3xl font-extrabold">Artists</h1>
      {saved.length > 0 && (
        <section>
          <h2 className="mb-4 font-display text-xl font-bold">Followed Artists</h2>
          <div className="flex flex-wrap gap-6">
            {saved.map((a) => (
              <MediaCard
                key={a.id}
                title={a.name}
                subtitle={a.followersText || 'Artist'}
                artwork={a.artwork}
                rounded="circle"
                onClick={() => navigate(`/artist/${encodeURIComponent(a.id)}`)}
              />
            ))}
          </div>
        </section>
      )}
      <section>
        <h2 className="mb-4 font-display text-xl font-bold">Local Library Artists</h2>
        {local.length === 0 ? (
          <p className="rounded-3xl border border-dashed border-white/10 p-8 text-center text-sm text-sw-muted">
            No local artists yet. Search and follow artists across StillWorks Play.
          </p>
        ) : (
          <div className="flex flex-wrap gap-6">
            {local.map((a) => (
              <MediaCard
                key={a.id}
                title={a.name}
                subtitle={a.followersText || 'Local'}
                artwork={a.artwork}
                rounded="circle"
                onClick={() => navigate(`/artist/${encodeURIComponent(a.id)}`)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function ArtistDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [artist, setArtist] = useState<ArtistDetails | null>(null);
  const [pickerTrack, setPickerTrack] = useState<Track | null>(null);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const navigate = useNavigate();

  useEffect(() => {
    if (!id) return;
    apiRequest<{ artist: ArtistDetails }>(`/api/artists/${encodeURIComponent(id)}`)
      .then((d) => setArtist(d.artist))
      .catch(() => {});
  }, [id]);

  const toggleSave = async () => {
    if (!artist) return;
    if (artist.saved) {
      await apiRequest(`/api/artists/${encodeURIComponent(artist.id)}/save`, { method: 'DELETE' });
      setArtist({ ...artist, saved: false });
    } else {
      await apiRequest(`/api/artists/${encodeURIComponent(artist.id)}/save`, { method: 'POST' });
      setArtist({ ...artist, saved: true });
    }
  };

  if (!artist) return <div className="py-12 text-center text-sm text-sw-muted">Loading artist...</div>;

  return (
    <div className="space-y-8 pb-8">
      <div className="sw-glass-panel flex flex-col gap-6 rounded-3xl p-6 sm:flex-row sm:items-center">
        <img
          src={artist.artwork || '/stillworks-play-logo.webp'}
          alt={artist.name}
          className="h-36 w-36 shrink-0 rounded-full object-cover shadow-artwork"
        />
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">Artist</p>
          <h1 className="font-display text-3xl font-extrabold">{artist.name}</h1>
          {artist.followersText && <p className="text-xs text-sw-muted">{artist.followersText}</p>}
          <div className="flex flex-wrap gap-2.5 pt-2">
            {artist.topTracks.length > 0 && (
              <button
                type="button"
                onClick={() => void playTrack(artist.topTracks[0], artist.topTracks)}
                className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2 text-xs font-semibold text-black"
              >
                <Play className="h-3.5 w-3.5 fill-current" /> Play Top Tracks
              </button>
            )}
            <button
              type="button"
              onClick={() => void toggleSave()}
              className={`rounded-full px-4 py-2 text-xs font-semibold ${
                artist.saved ? 'bg-violet-600 text-white' : 'bg-white/10 hover:bg-white/20'
              }`}
            >
              {artist.saved ? 'Following' : 'Follow Artist'}
            </button>
          </div>
        </div>
      </div>

      {artist.topTracks.length > 0 && (
        <section>
          <h2 className="mb-3 font-display text-xl font-bold">Popular Tracks</h2>
          <div className="sw-surface-card rounded-3xl p-3">
            {artist.topTracks.map((t, idx) => (
              <TrackRow
                key={t.id}
                track={t}
                index={idx}
                queueContext={artist.topTracks}
                onAddToPlaylist={setPickerTrack}
              />
            ))}
          </div>
        </section>
      )}

      {artist.albums.length > 0 && (
        <section>
          <h2 className="mb-4 font-display text-xl font-bold">Discography</h2>
          <div className="flex gap-4 overflow-x-auto pb-2">
            {artist.albums.map((a) => (
              <MediaCard
                key={a.id}
                title={a.title}
                subtitle={a.releaseYear ? String(a.releaseYear) : 'Album'}
                artwork={a.artwork}
                provider={a.provider}
                onClick={() => navigate(`/album/${encodeURIComponent(a.id)}`)}
              />
            ))}
          </div>
        </section>
      )}

      {artist.similarArtists.length > 0 && (
        <section>
          <h2 className="mb-4 font-display text-xl font-bold">Similar Artists</h2>
          <div className="flex gap-5 overflow-x-auto pb-2">
            {artist.similarArtists.map((sa) => (
              <MediaCard
                key={sa.id}
                title={sa.name}
                subtitle="Artist"
                artwork={sa.artwork}
                rounded="circle"
                onClick={() => navigate(`/artist/${encodeURIComponent(sa.id)}`)}
              />
            ))}
          </div>
        </section>
      )}

      <PlaylistPickerModal track={pickerTrack} onClose={() => setPickerTrack(null)} />
    </div>
  );
}

export function ExternalPlaylistDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [pl, setPl] = useState<ExternalPlaylistDetails | null>(null);
  const [pickerTrack, setPickerTrack] = useState<Track | null>(null);
  const playTrack = usePlayerStore((s) => s.playTrack);

  useEffect(() => {
    if (!id) return;
    apiRequest<{ playlist: ExternalPlaylistDetails }>(
      `/api/external-playlists/${encodeURIComponent(id)}`
    )
      .then((d) => setPl(d.playlist))
      .catch(() => {});
  }, [id]);

  if (!pl) return <div className="py-12 text-center text-sm text-sw-muted">Loading playlist...</div>;

  return (
    <div className="space-y-8 pb-8">
      <div className="sw-glass-panel flex flex-col gap-6 rounded-3xl p-6 sm:flex-row sm:items-end">
        <img
          src={pl.artwork || '/stillworks-play-logo.webp'}
          alt={pl.title}
          className="h-44 w-44 shrink-0 rounded-2xl object-cover shadow-artwork"
        />
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">
            Playlist
          </p>
          <h1 className="font-display text-3xl font-extrabold">{pl.title}</h1>
          <p className="text-sm text-sw-muted">
            {pl.author} • {pl.tracks.length} tracks
          </p>
          {pl.tracks.length > 0 && (
            <button
              type="button"
              onClick={() => void playTrack(pl.tracks[0], pl.tracks)}
              className="mt-2 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2 text-xs font-semibold text-black"
            >
              <Play className="h-3.5 w-3.5 fill-current" /> Play All
            </button>
          )}
        </div>
      </div>

      <div className="sw-surface-card rounded-3xl p-3">
        {pl.tracks.map((t, idx) => (
          <TrackRow
            key={t.id}
            track={t}
            index={idx}
            queueContext={pl.tracks}
            onAddToPlaylist={setPickerTrack}
          />
        ))}
      </div>

      <PlaylistPickerModal track={pickerTrack} onClose={() => setPickerTrack(null)} />
    </div>
  );
}

export function LikedSongsPage() {
  const [songs, setSongs] = useState<Track[]>([]);
  const [pickerTrack, setPickerTrack] = useState<Track | null>(null);
  const playTrack = usePlayerStore((s) => s.playTrack);

  useEffect(() => {
    apiRequest<{ songs: Track[] }>('/api/songs?filter=liked')
      .then((d) => setSongs(d.songs))
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-3xl font-extrabold">Liked Songs</h1>
          <p className="mt-1 text-sm text-sw-muted">{songs.length} saved tracks</p>
        </div>
        {songs.length > 0 && (
          <button
            type="button"
            onClick={() => void playTrack(songs[0], songs)}
            className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2 text-xs font-semibold text-black"
          >
            <Play className="h-3.5 w-3.5 fill-current" /> Play Liked
          </button>
        )}
      </div>

      {songs.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-white/10 p-10 text-center">
          <Heart className="mx-auto mb-3 h-10 w-10 text-rose-400/60" />
          <p className="font-display text-base font-semibold">No liked songs yet</p>
          <p className="mt-1 text-xs text-sw-muted">
            Tap the heart icon while listening to build your personal collection.
          </p>
        </div>
      ) : (
        <div className="sw-surface-card rounded-3xl p-3">
          {songs.map((t, idx) => (
            <TrackRow
              key={t.id}
              track={t}
              index={idx}
              queueContext={songs}
              onAddToPlaylist={setPickerTrack}
            />
          ))}
        </div>
      )}

      <PlaylistPickerModal track={pickerTrack} onClose={() => setPickerTrack(null)} />
    </div>
  );
}

export function HistoryPage({ recentOnly = false }: { recentOnly?: boolean }) {
  const [items, setItems] = useState<Array<{ id: string; playedAt: string; track: Track }>>([]);
  const [pickerTrack, setPickerTrack] = useState<Track | null>(null);

  const load = () => {
    apiRequest<{ history: Array<{ id: string; playedAt: string; track: Track }> }>(
      `/api/history?limit=${recentOnly ? 25 : 100}`
    )
      .then((d) => setItems(d.history))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, [recentOnly]);

  const clear = async () => {
    await apiRequest('/api/history', { method: 'DELETE' });
    setItems([]);
  };

  const uniqueTracks: Track[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (recentOnly && seen.has(item.track.id)) continue;
    seen.add(item.track.id);
    uniqueTracks.push(item.track);
  }

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-3xl font-extrabold">
          {recentOnly ? 'Recently Played' : 'Listening History'}
        </h1>
        {items.length > 0 && !recentOnly && (
          <button
            type="button"
            onClick={() => void clear()}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/15"
          >
            <Trash2 className="h-3.5 w-3.5" /> Clear History
          </button>
        )}
      </div>

      {uniqueTracks.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-white/10 p-10 text-center text-sm text-sw-muted">
          No listening activity recorded yet. Start playing a track to see it here.
        </div>
      ) : (
        <div className="sw-surface-card rounded-3xl p-3">
          {uniqueTracks.map((t, idx) => (
            <TrackRow
              key={`${t.id}-${idx}`}
              track={t}
              index={idx}
              queueContext={uniqueTracks}
              onAddToPlaylist={setPickerTrack}
            />
          ))}
        </div>
      )}

      <PlaylistPickerModal track={pickerTrack} onClose={() => setPickerTrack(null)} />
    </div>
  );
}
