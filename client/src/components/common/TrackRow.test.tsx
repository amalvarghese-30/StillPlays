import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TrackRow } from './TrackRow';
import { usePlayerStore } from '../../stores/usePlayerStore';
import type { Track } from '../../types/music';

vi.mock('../../services/api', () => ({
  apiRequest: vi.fn().mockResolvedValue({}),
}));

const track: Track = {
  id: 'local:test1',
  provider: 'local',
  providerTrackId: 'test1',
  title: 'Midnight Groove',
  artist: 'StillWorks Band',
  album: 'Sessions',
  artwork: '',
  duration: 210,
  playbackType: 'native-audio',
  playbackAvailability: 'full',
  downloadAvailability: 'authorized',
  lyricsAvailability: false,
};

describe('TrackRow interactions', () => {
  it('renders track title and artist and adds to priority queue on click', () => {
    usePlayerStore.setState({ priorityQueue: [] });
    render(<TrackRow track={track} />);

    expect(screen.getByText('Midnight Groove')).toBeInTheDocument();
    expect(screen.getByText(/StillWorks Band/)).toBeInTheDocument();

    const queueBtn = screen.getByRole('button', { name: 'Add to queue' });
    fireEvent.click(queueBtn);
    expect(usePlayerStore.getState().priorityQueue.some((t) => t.id === track.id)).toBe(true);
  });
});
