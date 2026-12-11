import { beforeEach, describe, expect, it, vi } from 'vitest';
import { usePlayerStore } from './usePlayerStore';
import type { Track } from '../types/music';

vi.mock('../services/api', () => ({
  apiRequest: vi.fn().mockResolvedValue({}),
}));

const sampleTrack = (id: string, title: string): Track => ({
  id,
  provider: 'local',
  providerTrackId: id,
  title,
  artist: 'StillWorks Artist',
  album: 'Test Album',
  artwork: '',
  duration: 180,
  playbackType: 'native-audio',
  playbackAvailability: 'full',
  downloadAvailability: 'authorized',
  lyricsAvailability: false,
});

describe('usePlayerStore micro-UX state', () => {
  beforeEach(() => {
    usePlayerStore.setState({
      currentTrack: sampleTrack('t1', 'Track One'),
      queue: [sampleTrack('t1', 'Track One'), sampleTrack('t2', 'Track Two')],
      priorityQueue: [],
      queueIndex: 0,
      playbackContext: null,
      sleepTimerEndsAt: null,
      sleepAfterTrack: false,
    });
  });

  it('separates priorityQueue (Next in Queue) from context queue', () => {
    const t3 = sampleTrack('t3', 'Priority Track');
    const t4 = sampleTrack('t4', 'Play Next Track');
    usePlayerStore.getState().addToQueue(t3, false);
    usePlayerStore.getState().addToQueue(t4, true);

    const state = usePlayerStore.getState();
    expect(state.priorityQueue.map((t) => t.id)).toEqual(['t4', 't3']);
    expect(state.queue.map((t) => t.id)).toEqual(['t1', 't2']);
  });

  it('sets and clears sleep timer presets including end-of-track', () => {
    usePlayerStore.getState().setSleepTimer('end-of-track');
    expect(usePlayerStore.getState().sleepAfterTrack).toBe(true);
    expect(usePlayerStore.getState().sleepTimerEndsAt).toBeNull();

    usePlayerStore.getState().setSleepTimer(15);
    expect(usePlayerStore.getState().sleepAfterTrack).toBe(false);
    expect(usePlayerStore.getState().sleepTimerEndsAt).toBeGreaterThan(Date.now());

    usePlayerStore.getState().setSleepTimer(null);
    expect(usePlayerStore.getState().sleepTimerEndsAt).toBeNull();
  });

  it('tracks playbackContext for Now Playing header', () => {
    usePlayerStore.getState().setPlaybackContext({
      label: 'Late Night Mix',
      sublabel: 'Playlist',
      route: '/playlist/123',
    });
    expect(usePlayerStore.getState().playbackContext?.label).toBe('Late Night Mix');
    expect(usePlayerStore.getState().playbackContext?.route).toBe('/playlist/123');
  });
});
