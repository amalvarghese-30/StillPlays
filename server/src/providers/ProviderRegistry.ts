import type { ProviderId } from '../models/Song.js';
import type { TrackDTO } from '../models/TrackSnapshot.js';
import { ProviderConfiguration } from '../models/ProviderConfiguration.js';
import type {
  MusicProvider,
  ProviderCapabilities,
  ProviderHealth,
} from './ProviderInterface.js';
import { YouTubeMusicProvider } from './youtube/YouTubeMusicProvider.js';
import { JioSaavnProvider } from './jiosaavn/JioSaavnProvider.js';
import { LocalMusicProvider } from './local/LocalMusicProvider.js';

class ProviderRegistry {
  private readonly providers = new Map<ProviderId, MusicProvider>();

  constructor() {
    this.providers.set('youtube', new YouTubeMusicProvider());
    this.providers.set('jiosaavn', new JioSaavnProvider());
    this.providers.set('local', new LocalMusicProvider());
  }

  get(id: ProviderId): MusicProvider | undefined {
    return this.providers.get(id);
  }

  getAll(): MusicProvider[] {
    return Array.from(this.providers.values());
  }

  getAllCapabilities(): ProviderCapabilities[] {
    return this.getAll().map((p) => p.getCapabilities());
  }

  async ensureDefaultConfigs(): Promise<void> {
    const defaults: Array<{ providerId: ProviderId; displayName: string; priority: number }> = [
      { providerId: 'youtube', displayName: 'YouTube Music', priority: 1 },
      { providerId: 'jiosaavn', displayName: 'JioSaavn', priority: 2 },
      { providerId: 'local', displayName: 'Local Library', priority: 3 },
    ];
    for (const d of defaults) {
      await ProviderConfiguration.updateOne(
        { providerId: d.providerId },
        { $setOnInsert: { ...d, enabled: true } },
        { upsert: true }
      );
    }
  }

  async getEnabledProviderIds(): Promise<ProviderId[]> {
    const configs = await ProviderConfiguration.find().sort({ priority: 1 });
    if (configs.length === 0) return ['youtube', 'jiosaavn', 'local'];
    return configs.filter((c) => c.enabled).map((c) => c.providerId);
  }

  async checkAllHealth(): Promise<ProviderHealth[]> {
    const results = await Promise.all(
      this.getAll().map(async (provider) => {
        const health = await provider.checkHealth();
        await ProviderConfiguration.updateOne(
          { providerId: provider.id },
          {
            $set: {
              lastHealthCheckAt: new Date(),
              lastHealthStatus: health.status,
              circuitState: health.circuitState,
              lastError: health.message || undefined,
            },
          }
        ).catch(() => {});
        return health;
      })
    );
    return results;
  }
}

export const providerRegistry = new ProviderRegistry();

/**
 * Deduplicate tracks conservatively across/within providers:
 * Never merge live, remix, acoustic, unplugged, slowed, reverb, or different language/version tracks,
 * and never merge tracks from different artists.
 */
const VARIANT_MARKERS =
  /\b(live|remix|acoustic|unplugged|instrumental|karaoke|slowed|reverb|lofi|lo-fi|mashup|cover|version|deluxe|radio edit|extended|sped up)\b/i;

function normalizeKeyPart(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function deduplicateTracks(tracks: TrackDTO[]): TrackDTO[] {
  const seenProviderIds = new Set<string>();
  const seenCrossProvider = new Set<string>();
  const output: TrackDTO[] = [];

  for (const track of tracks) {
    const uniqueId = `${track.provider}:${track.providerTrackId}`;
    if (seenProviderIds.has(uniqueId)) continue;
    seenProviderIds.add(uniqueId);

    // Keep tracks with distinct variant markers separate even if titles look similar
    const hasVariant = VARIANT_MARKERS.test(track.title);
    const titleKey = normalizeKeyPart(track.title);
    const artistKey = normalizeKeyPart(track.artist.split(',')[0] || track.artist);
    const langKey = normalizeKeyPart(track.genre || '');
    const crossKey = `${track.provider}:${titleKey}:${artistKey}:${langKey}:${hasVariant ? track.title.toLowerCase() : 'std'}`;

    if (seenCrossProvider.has(crossKey)) continue;
    seenCrossProvider.add(crossKey);
    output.push(track);
  }

  return output;
}
