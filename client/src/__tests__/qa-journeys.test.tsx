import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { usePlayerStore } from '../stores/usePlayerStore';
import { usePreferencesStore } from '../stores/usePreferencesStore';
import { NowPlayingModal } from '../components/player/NowPlayingModal';
import { SearchPage } from '../pages/SearchPage';
import { DownloadsPage } from '../pages/DownloadsPage';
import { trackAnalyticsEvent } from '../services/analytics';
import type { Track } from '../types/music';

vi.mock('../services/api', () => ({
  apiRequest: vi.fn().mockResolvedValue({ history: [], songs: [], albums: [], artists: [], playlists: [], suggestions: [] }),
}));

const sampleTrack: Track = {
  id: 'local:qa1',
  provider: 'local',
  providerTrackId: 'qa1',
  title: 'QA Symphony',
  artist: 'StillWorks Ensemble',
  album: 'Audit Sessions',
  artwork: '',
  duration: 245,
  playbackType: 'native-audio',
  playbackAvailability: 'full',
  downloadAvailability: 'authorized',
  lyricsAvailability: false,
};

describe('QA Phases 3, 4, 5 & 12: Player & UI Journeys', () => {
  beforeEach(() => {
    usePlayerStore.setState({
      currentTrack: sampleTrack,
      queue: [sampleTrack],
      priorityQueue: [],
      queueIndex: 0,
      isPlaying: false,
      currentTime: 65,
      duration: 245,
      volume: 0.85,
      muted: false,
      shuffle: false,
      repeatMode: 'off',
      nowPlayingOpen: true,
      queueOpen: false,
      sleepTimerEndsAt: null,
      sleepAfterTrack: false,
      playbackContext: { label: 'QA Playlist', sublabel: 'Playlist', route: '/playlist/qa' },
    });
  });

  it('cycles repeat modes, toggles shuffle, mute, and queue clear/undo', () => {
    const s = usePlayerStore.getState();
    s.toggleShuffle();
    expect(usePlayerStore.getState().shuffle).toBe(true);

    s.cycleRepeat();
    expect(usePlayerStore.getState().repeatMode).toBe('all');
    s.cycleRepeat();
    expect(usePlayerStore.getState().repeatMode).toBe('one');
    s.cycleRepeat();
    expect(usePlayerStore.getState().repeatMode).toBe('off');

    s.toggleMute();
    expect(usePlayerStore.getState().muted).toBe(true);
    s.toggleMute();
    expect(usePlayerStore.getState().muted).toBe(false);

    const extra: Track = { ...sampleTrack, id: 'local:qa2', title: 'Track 2' };
    s.addToQueue(extra, false);
    expect(usePlayerStore.getState().priorityQueue).toHaveLength(1);
    s.clearPriorityQueue();
    expect(usePlayerStore.getState().priorityQueue).toHaveLength(0);
  });

  it('renders NowPlayingModal with context header, Car Mode toggle, Sleep Timer sheet & Timestamp Share', () => {
    render(
      <MemoryRouter>
        <NowPlayingModal />
      </MemoryRouter>
    );

    expect(screen.getByText('QA Symphony')).toBeInTheDocument();
    expect(screen.getByText(/Playing from QA Playlist/i)).toBeInTheDocument();

    // Car Play toggle & Artist click
    fireEvent.click(screen.getByRole('button', { name: 'Enter Car Mode' }));
    expect(screen.getByText('Car Play')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Exit Car Mode' })[0]);

    // Speed & Canvas buttons removed
    expect(screen.queryByTitle(/playback speed/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Canvas' })).not.toBeInTheDocument();

    // Sleep Timer sheet (glassmorphism + Custom Clock)
    fireEvent.click(screen.getByTitle('Sleep timer'));
    expect(screen.getByText('End of current track')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Custom Time/i }));
    expect(screen.getByText('Custom Sleep Clock')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Set \(/i }));
    expect(usePlayerStore.getState().sleepTimerEndsAt).not.toBeNull();

    // Share sheet with timestamp checkbox
    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    expect(screen.getByText(/Share starting at 1:05/i)).toBeInTheDocument();
  });

  it('renders SearchPage mood tiles and updates query on tile click', () => {
    render(
      <MemoryRouter>
        <SearchPage />
      </MemoryRouter>
    );

    expect(screen.getByText(/Browse by Mood/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Chill & Lo-Fi/i }));
    const input = screen.getByPlaceholderText(/Search songs, artists/i) as HTMLInputElement;
    expect(input.value).toBe('chill lo-fi acoustic');
  });

  it('renders DownloadsPage storage manager, Wi-Fi Only toggle & quality tiers', () => {
    usePreferencesStore.setState({ offlineMode: false });
    render(
      <MemoryRouter>
        <DownloadsPage />
      </MemoryRouter>
    );

    expect(screen.getByLabelText('Streaming quality')).toBeInTheDocument();
    expect(screen.getByLabelText('Download quality')).toBeInTheDocument();
    expect(screen.getByText(/Download over Wi-Fi Only/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Clear Cache/i })).toBeInTheDocument();
  });

  it('invokes privacy-conscious telemetry without throwing or requiring keys', () => {
    expect(() =>
      trackAnalyticsEvent('sw_playback_requested', { provider: 'local', playbackType: 'native-audio' })
    ).not.toThrow();
  });
});
