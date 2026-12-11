import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import './index.css';

function Root() {
  const [needRefresh, setNeedRefresh] = useState(false);
  const [updateFn, setUpdateFn] = useState<(() => Promise<void>) | null>(null);

  useState(() => {
    const updateSW = registerSW({
      onNeedRefresh() {
        setUpdateFn(() => updateSW);
        setNeedRefresh(true);
      },
    });
  });

  return (
    <>
      <App />
      {needRefresh && updateFn && (
        <div className="fixed bottom-24 right-4 z-50 flex items-center gap-3 rounded-2xl border border-violet-400/30 bg-sw-graphite px-4 py-3 text-xs text-white shadow-2xl">
          <span>New StillWorks Play update ready.</span>
          <button
            type="button"
            onClick={() => void updateFn()}
            className="rounded-full bg-violet-600 px-3 py-1 font-semibold hover:bg-violet-500"
          >
            Reload
          </button>
        </div>
      )}
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>
);
