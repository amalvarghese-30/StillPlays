export interface AmbientPalette {
  primary: [number, number, number];
  secondary: [number, number, number];
  tertiary: [number, number, number];
  accentHex: string;
}

const DEFAULT_PALETTE: AmbientPalette = {
  primary: [110, 44, 178],
  secondary: [30, 32, 92],
  tertiary: [122, 34, 86],
  accentHex: '#9333ea',
};

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color);
  };
  return [f(0), f(8), f(4)];
}

function rgbToHex(rgb: [number, number, number]): string {
  return (
    '#' +
    rgb
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
  );
}

function fallbackPaletteFromUrl(seedStr: string): AmbientPalette {
  if (!seedStr) return DEFAULT_PALETTE;
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  const h1 = hash % 360;
  const h2 = (h1 + 48) % 360;
  const h3 = (h1 + 312) % 360;
  const primary = hslToRgb(h1, 0.56, 0.38);
  const secondary = hslToRgb(h2, 0.48, 0.24);
  const tertiary = hslToRgb(h3, 0.52, 0.3);
  return {
    primary,
    secondary,
    tertiary,
    accentHex: rgbToHex(hslToRgb(h1, 0.72, 0.58)),
  };
}

const paletteCache = new Map<string, AmbientPalette>();

function sampleImagePalette(srcUrl: string, fallbackSeed: string): Promise<AmbientPalette | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => resolve(null), 3000);

    img.onload = () => {
      clearTimeout(timer);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 24;
        canvas.height = 24;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, 24, 24);
        const { data } = ctx.getImageData(0, 0, 24, 24);

        const buckets: Array<[number, number, number, number]> = [];
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];
          if (a < 128) continue;
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const lum = (max + min) / 2;
          if (lum < 18 || lum > 240) continue;
          const sat = max === min ? 0 : (max - min) / (1 - Math.abs((2 * lum) / 255 - 1));
          buckets.push([r, g, b, sat + 0.12]);
        }

        if (buckets.length < 4) {
          resolve(fallbackPaletteFromUrl(fallbackSeed));
          return;
        }

        buckets.sort((a, b) => b[3] - a[3]);
        const top1 = buckets[0];
        const top2 = buckets[Math.floor(buckets.length * 0.32)];
        const top3 = buckets[Math.floor(buckets.length * 0.65)];

        const primary: [number, number, number] = [
          Math.min(255, Math.round(top1[0] * 0.92)),
          Math.min(255, Math.round(top1[1] * 0.92)),
          Math.min(255, Math.round(top1[2] * 0.92)),
        ];
        const secondary: [number, number, number] = [
          Math.round(top2[0] * 0.68),
          Math.round(top2[1] * 0.68),
          Math.round(top2[2] * 0.68),
        ];
        const tertiary: [number, number, number] = [
          Math.round(top3[0] * 0.74),
          Math.round(top3[1] * 0.74),
          Math.round(top3[2] * 0.74),
        ];

        resolve({
          primary,
          secondary,
          tertiary,
          accentHex: rgbToHex([
            Math.min(255, Math.round(top1[0] * 1.18)),
            Math.min(255, Math.round(top1[1] * 1.18)),
            Math.min(255, Math.round(top1[2] * 1.18)),
          ]),
        });
      } catch {
        resolve(null);
      }
    };

    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };

    img.src = srcUrl;
  });
}

export async function extractPaletteFromArtwork(imageUrl?: string): Promise<AmbientPalette> {
  if (!imageUrl) return DEFAULT_PALETTE;
  const cached = paletteCache.get(imageUrl);
  if (cached) return cached;

  try {
    let palette = await sampleImagePalette(imageUrl, imageUrl);
    if (!palette && imageUrl.startsWith('https://')) {
      const proxied = `/api/artwork/proxy?url=${encodeURIComponent(imageUrl)}`;
      palette = await sampleImagePalette(proxied, imageUrl);
    }
    const finalPalette = palette || fallbackPaletteFromUrl(imageUrl);
    paletteCache.set(imageUrl, finalPalette);
    return finalPalette;
  } catch {
    const fb = fallbackPaletteFromUrl(imageUrl);
    paletteCache.set(imageUrl, fb);
    return fb;
  }
}
