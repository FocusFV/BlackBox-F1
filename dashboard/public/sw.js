// Service Worker oficial de Blackbox F1 PWA
const CACHE_NAME = 'blackbox-f1-v2';
const PRECACHE_ASSETS = ['/', '/favicon.png', '/manifest.json'];

self.addEventListener('install', (event) => {
	event.waitUntil(
		caches.open(CACHE_NAME).then((cache) => {
			return cache.addAll(PRECACHE_ASSETS).catch(() => {});
		})
	);
	self.skipWaiting();
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches.keys().then((cacheNames) => {
			return Promise.all(
				cacheNames
					.filter((name) => name !== CACHE_NAME)
					.map((name) => caches.delete(name))
			);
		})
	);
	self.clients.claim();
});

self.addEventListener('fetch', (event) => {
	const req = event.request;
	if (req.method !== 'GET' || !req.url.startsWith('http')) {
		return;
	}

	// Nunca interceptar streams SSE, peticiones cross-origin (Railway, OpenF1, Jolpica, Ads) ni rutas /api/
	const url = new URL(req.url);
	const accept = req.headers.get('accept') || '';
	if (
		url.origin !== self.location.origin ||
		url.pathname.startsWith('/api/') ||
		accept.includes('text/event-stream')
	) {
		return;
	}

	// Solo manejar navegación offline con fallback al shell precacheado
	if (req.mode === 'navigate') {
		event.respondWith(
			fetch(req).catch(() => caches.match('/'))
		);
	}
});

// Notificaciones Push (Push Notifications)
self.addEventListener('push', (event) => {
	if (event.data) {
		const data = event.data.json();
		self.registration.showNotification(data.title || 'Blackbox F1', {
			body: data.body || 'Alerta de carrera en vivo',
			icon: '/icons/icon-192x192.png',
		});
	}
});
