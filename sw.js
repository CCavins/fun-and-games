/* Migration worker for the old GitHub Pages address.
 * The arcade now lives on Firebase Hosting. When a browser still holding the
 * old offline copy checks for updates, this replaces it: clear every saved
 * release and unregister, so the next visit loads the redirect page at the
 * site root (index.html), which carries the player's scores to the new home. */
self.addEventListener('install', event => {
  event.waitUntil(self.skipWaiting())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.map(key => caches.delete(key)))
    await self.registration.unregister()
  })())
})
