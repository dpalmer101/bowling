// The deploy replaces this with the commit, so each release has its own complete cache and versions never mix.
const VERSION = 'dev';
const CACHE = `bowling-${VERSION}`;
const FILES = [
  './',
  'css/style.css',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon.svg',
  'js/brand.js',
  'js/core/backup.js',
  'js/core/game.js',
  'js/core/physics/dimensions.js',
  'js/core/physics/sim.js',
  'js/core/rules/frames.js',
  'js/core/rules/match.js',
  'js/core/rules/stats.js',
  'js/core/settings.js',
  'js/core/throws.js',
  'js/input/controls.js',
  'js/library.js',
  'js/main.js',
  'js/render/director.js',
  'js/render/quality.js',
  'js/render/renderer.js',
  'js/render/shaders.js',
  'js/render/shapes.js',
  'js/sound.js',
  'js/themes/arcade.js',
  'js/themes/classic.js',
  'js/themes/frozen.js',
  'js/themes/index.js',
  'js/themes/jungle.js',
  'js/themes/kit.js',
  'js/themes/lettering.js',
  'js/themes/posters.js',
  'js/ui/dialogs.js',
  'js/ui/hud.js',
  'js/ui/menu.js',
  'js/ui/results.js',
  'js/ui/scrollbar.js',
  'js/ui/settings.js',
  'js/ui/stats.js',
  'js/ui/theme-picker.js',
  'js/util/dom.js',
  'js/util/math.js',
  'js/util/store.js',
  'js/util/units.js',
  'manifest.webmanifest',
];

self.addEventListener('install', event => {
  const files = FILES.map(file => new Request(file, { cache: 'reload' }));
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(files)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  // Other apps on the same address keep their own caches.
  const old = key => key.startsWith('bowling-') && key !== CACHE;
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(old).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  event.respondWith(caches.open(CACHE)
    .then(cache => cache.match(event.request, { ignoreSearch: true }))
    .then(found => found ?? fetch(event.request)));
});
