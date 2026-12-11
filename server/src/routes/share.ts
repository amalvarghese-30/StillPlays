import fs from 'node:fs';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { env } from '../config/env.js';
import type { ProviderId } from '../models/Song.js';
import { Song } from '../models/Song.js';
import { providerRegistry } from '../providers/ProviderRegistry.js';
import { requireAuth } from '../middleware/auth.js';

function escapeHtmlAttr(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function resolveSharedTrackMeta(
  provider: string,
  providerTrackId: string,
  query: Record<string, string | undefined>
) {
  let title = (query.t || '').trim();
  let artist = (query.a || '').trim();
  let album = (query.al || '').trim();
  let artwork = (query.img || '').trim();
  let duration = Number(query.d || 0) || 0;

  if (!title || !artwork) {
    if (provider === 'local') {
      const song = await Song.findById(providerTrackId).lean().catch(() => null);
      if (song) {
        title = title || song.title;
        artist = artist || song.artist;
        album = album || song.album || 'StillWorks Play';
        artwork = artwork || song.artwork || '';
        duration = duration || song.duration || 0;
      }
    } else {
      const prov = providerRegistry.get(provider as ProviderId);
      const details = prov ? await prov.getSongDetails(providerTrackId).catch(() => null) : null;
      if (details) {
        title = title || details.title;
        artist = artist || details.artist;
        album = album || details.album || 'StillWorks Play';
        artwork = artwork || details.artwork || '';
        duration = duration || details.duration || 0;
      }
    }
  }

  const resolvedTitle = title || 'Listen on StillWorks Play';
  const resolvedArtist = artist || 'StillWorks Music';
  const resolvedArtwork = artwork
    ? artwork.startsWith('http')
      ? artwork
      : `${env.publicOrigin}${artwork.startsWith('/') ? '' : '/'}${artwork}`
    : `${env.publicOrigin}/icons/icon-512x512.png`;

  return {
    title: resolvedTitle,
    artist: resolvedArtist,
    album: album || 'StillWorks Play',
    artwork: resolvedArtwork,
    duration,
  };
}

export async function shareRoutes(app: FastifyInstance): Promise<void> {
  app.get('/share/track/:provider/:providerTrackId', async (request, reply) => {
    const { provider, providerTrackId } = request.params as {
      provider: string;
      providerTrackId: string;
    };
    const query = (request.query || {}) as Record<string, string | undefined>;
    const meta = await resolveSharedTrackMeta(provider, providerTrackId, query);

    const shareUrl = `${env.publicOrigin}/share/track/${encodeURIComponent(provider)}/${encodeURIComponent(providerTrackId)}`;
    const ogTitle = escapeHtmlAttr(`${meta.title} — ${meta.artist}`);
    const ogDesc = escapeHtmlAttr(`Listen to ${meta.title} by ${meta.artist} on StillWorks Play`);
    const ogImage = escapeHtmlAttr(meta.artwork);
    const ogUrl = escapeHtmlAttr(shareUrl);

    const ogTags = [
      `<meta property="og:type" content="music.song" />`,
      `<meta property="og:site_name" content="StillWorks Play" />`,
      `<meta property="og:title" content="${ogTitle}" />`,
      `<meta property="og:description" content="${ogDesc}" />`,
      `<meta property="og:image" content="${ogImage}" />`,
      `<meta property="og:image:secure_url" content="${ogImage}" />`,
      `<meta property="og:image:width" content="512" />`,
      `<meta property="og:image:height" content="512" />`,
      `<meta property="og:url" content="${ogUrl}" />`,
      `<meta name="twitter:card" content="summary_large_image" />`,
      `<meta name="twitter:title" content="${ogTitle}" />`,
      `<meta name="twitter:description" content="${ogDesc}" />`,
      `<meta name="twitter:image" content="${ogImage}" />`,
    ].join('\n    ');

    const indexPath = path.join(env.clientDistDir, 'index.html');
    if (fs.existsSync(indexPath)) {
      let html = fs.readFileSync(indexPath, 'utf8');
      html = html.replace('</head>', `    ${ogTags}\n  </head>`);
      return reply
        .header('Content-Type', 'text/html; charset=utf-8')
        .header('Cache-Control', 'no-cache, no-store, must-revalidate')
        .send(html);
    }

    return reply
      .header('Content-Type', 'text/html; charset=utf-8')
      .send(`<!doctype html><html><head><title>${ogTitle}</title>${ogTags}</head><body>StillWorks Play</body></html>`);
  });

  app.get(
    '/api/share/track/:provider/:providerTrackId',
    { preHandler: [requireAuth] },
    async (request) => {
      const { provider, providerTrackId } = request.params as {
        provider: string;
        providerTrackId: string;
      };
      const query = (request.query || {}) as Record<string, string | undefined>;

      if (provider !== 'local') {
        const prov = providerRegistry.get(provider as ProviderId);
        const details = prov ? await prov.getSongDetails(providerTrackId).catch(() => null) : null;
        if (details) {
          return { track: details };
        }
      }

      const meta = await resolveSharedTrackMeta(provider, providerTrackId, query);
      return {
        track: {
          id: provider === 'local' ? providerTrackId : `${provider}:${providerTrackId}`,
          provider,
          providerTrackId,
          title: meta.title,
          artist: meta.artist,
          album: meta.album,
          artwork: meta.artwork,
          duration: meta.duration,
          playbackType: provider === 'local' ? 'native-audio' : 'direct-audio',
          playbackAvailability: 'full',
          downloadAvailability: provider === 'local' ? 'allowed' : 'unavailable',
          lyricsAvailability: 'unavailable',
        },
      };
    }
  );
}
