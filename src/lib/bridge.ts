import type { EkaBridgeApi } from '@shared/ekaApi';

declare global {
  interface Window {
    eka?: EkaBridgeApi;
  }
}

export function getEkaBridge(): EkaBridgeApi {
  if (typeof window !== 'undefined' && window.eka) {
    return window.eka;
  }
  throw new Error(
    'Eka native desktop bridge (window.eka) is unavailable. Launch Eka Calendar through Electron (npm run dev or npm start).',
  );
}

export function hasEkaBridge(): boolean {
  return typeof window !== 'undefined' && Boolean(window.eka);
}
