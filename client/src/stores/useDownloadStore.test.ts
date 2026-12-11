import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useDownloadStore } from './useDownloadStore';
import type { Track } from '../types/music';

vi.mock('../services/api', () => ({
  apiRequest: vi.fn().mockResolvedValue({}),
}));

vi.mock('../services/offlineStorage', () => ({
  getStorageEstimate: vi.fn().mockResolvedValue({
    usageBytes: 1024,
    quotaBytes: 102400,
    persisted: true,
    opfsSupported: false,
  }),
  listOfflineTracks: vi.fn().mockResolvedValue([]),
  removeOfflineTrack: vi.fn().mockResolvedValue(undefined),
  requestPersistentStorage: vi.fn().mockResolvedValue(true),
  saveOfflineTrack: vi.fn().mockResolvedValue(undefined),
}));

const ytTrack = (id: string): Track => ({
  id: `youtube:${id}`,
  provider: 'youtube',
  providerTrackId: id,
  title: `YT Song ${id}`,
  artist: 'Artist',
  album: 'Album',
  artwork: '',
  duration: 180,
  playbackType: 'youtube-embed',
  playbackAvailability: 'embed',
  downloadAvailability: 'unavailable',
  lyricsAvailability: false,
});

describe('useDownloadStore solo and playlist downloads', () => {
  beforeEach(() => {
    useDownloadStore.setState({
      offlineTracks: [],
      activeDownloads: {},
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(new Uint8Array([1, 2, 3, 4]), {
          status: 200,
          headers: { 'content-type': 'audio/mp4', 'content-length': '4' },
        })
      )
    );
  });

  it('downloads solo non-local tracks via /api/stream without rejecting', async () => {
    await useDownloadStore.getState().downloadTrack(ytTrack('abc12345'));
    expect(useDownloadStore.getState().activeDownloads['youtube:abc12345']).toBeUndefined();
    expect(fetch).toHaveBeenCalledWith(
      '/api/stream/youtube%3Aabc12345',
      expect.objectContaining({ credentials: 'include' })
    );
  });

  it('downloads playlist tracks in batches without silently failing on provider tracks', async () => {
    await useDownloadStore.getState().downloadPlaylist([ytTrack('p1'), ytTrack('p2')]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
