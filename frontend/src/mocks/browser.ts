import { setupWorker } from 'msw/browser';
import { buildMockHandlers } from '@/mocks/handlers';

export const worker = setupWorker(...buildMockHandlers());

export async function startMockServiceWorker(): Promise<void> {
  await worker.start({
    onUnhandledRequest: 'bypass',
    serviceWorker: {
      url: '/mockServiceWorker.js',
    },
  });
}
