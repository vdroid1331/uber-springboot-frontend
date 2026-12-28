// Lets the installed app open without a connection. Only the app's own files are kept, never anything from the API.
const CACHE = 'app-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  const asset = url.origin === location.origin && url.pathname.startsWith('/assets/');
  if (request.method !== 'GET' || !(asset || request.mode === 'navigate')) return;
  const key = asset ? request : '/'; // every page is the same file
  const load = async () => {
    const response = await fetch(request);
    if (response.ok) await (await caches.open(CACHE)).put(key, response.clone());
    return response;
  };
  event.respondWith(
    asset
      ? caches.match(key).then((kept) => kept ?? load())
      : load().catch(async () => (await caches.match(key)) ?? Response.error()),
  );
});
