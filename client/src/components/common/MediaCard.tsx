import { Play } from 'lucide-react';
import type { ProviderId } from '../../types/music';

interface MediaCardProps {
  title: string;
  subtitle: string;
  artwork?: string;
  provider?: ProviderId;
  rounded?: 'square' | 'circle';
  onClick: () => void;
}

export function MediaCard({
  title,
  subtitle,
  artwork,
  rounded = 'square',
  onClick,
}: MediaCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-36 shrink-0 flex-col text-left sm:w-44"
    >
      <div
        className={`relative aspect-square w-full overflow-hidden bg-sw-graphite shadow-artwork transition-transform duration-300 group-hover:-translate-y-1 ${
          rounded === 'circle' ? 'rounded-full' : 'rounded-2xl'
        }`}
      >
        {artwork ? (
          <img
            src={artwork}
            alt={title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-violet-900/50 via-indigo-950 to-black text-xl font-bold text-violet-200/80">
            {title.slice(0, 2).toUpperCase()}
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
        <div className="absolute bottom-3 right-3 flex h-10 w-10 translate-y-2 items-center justify-center rounded-full bg-violet-500 text-white opacity-0 shadow-lg transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100">
          <Play className="h-4 w-4 translate-x-0.5 fill-current" />
        </div>
      </div>
      <p
        className={`mt-2.5 truncate text-sm font-semibold text-sw-text ${
          rounded === 'circle' ? 'text-center' : ''
        }`}
      >
        {title}
      </p>
      <p
        className={`truncate text-xs text-sw-muted ${
          rounded === 'circle' ? 'text-center' : ''
        }`}
      >
        {subtitle}
      </p>
    </button>
  );
}
