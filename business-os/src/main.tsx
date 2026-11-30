import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { store } from './core/store';
import { memoryBackend, openIndexedDb } from './core/db';
import './ui/styles.css';

async function boot() {
  let warning: string | null = null;
  try {
    await store.init(await openIndexedDb());
    // Ask the browser not to evict our data under storage pressure (best effort; Safari decides itself).
    navigator.storage?.persist?.().catch(() => undefined);
  } catch (e) {
    console.error(e);
    warning = 'Η μόνιμη αποθήκευση δεν είναι διαθέσιμη σε αυτό το πρόγραμμα περιήγησης (π.χ. ιδιωτική περιήγηση). Τα δεδομένα θα χαθούν όταν κλείσει η σελίδα — κάντε εξαγωγή αντιγράφου.';
    await store.init(memoryBackend());
  }
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App storageWarning={warning} />
    </StrictMode>,
  );
}

boot();

// Offline support: register the service worker in production builds only.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW registration failed', e));
  });
}
