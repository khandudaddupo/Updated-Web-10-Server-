// ═══════════════════════════════════════════════════════
// RED HAT PANEL — Service Worker
// Push Notifications + Offline Cache + OTP Alerts
// ═══════════════════════════════════════════════════════

const CACHE_NAME = 'redhat-panel-v2';
const OFFLINE_URLS = [
  '/',
  '/index.html',
  '/style.css',
  '/app.js',
  '/logo.jpg',
  '/manifest.json'
];

// Install: cache core assets
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(OFFLINE_URLS);
    })
  );
  self.skipWaiting();
});

// Activate: clean old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
      );
    })
  );
  self.clients.claim();
});

// Fetch: network-first for API, cache-first for assets
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  
  // Skip Firebase API calls - always fetch live
  if (url.hostname.includes('firebasedatabase.app') || 
      url.hostname.includes('firebaseio.com') ||
      url.hostname.includes('clerk')) {
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      const fetchPromise = fetch(event.request).then((response) => {
        if (response && response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, clone);
          });
        }
        return response;
      }).catch(() => cached);
      
      return cached || fetchPromise;
    })
  );
});

// Push notification handler
self.addEventListener('push', (event) => {
  let data = { title: 'Red Hat Panel', body: 'New update available' };
  
  if (event.data) {
    try {
      data = event.data.json();
    } catch (e) {
      data.body = event.data.text();
    }
  }

  const options = {
    body: data.body || 'New notification',
    icon: '/logo.jpg',
    badge: '/logo.jpg',
    vibrate: [200, 100, 200, 100, 200],
    tag: data.tag || 'redhat-' + Date.now(),
    renotify: true,
    requireInteraction: data.priority === 'high',
    data: {
      url: data.url || '/',
      type: data.type || 'general'
    },
    actions: [
      { action: 'open', title: '📱 Open Panel' },
      { action: 'dismiss', title: '✕ Dismiss' }
    ]
  };

  event.waitUntil(
    self.registration.showNotification(data.title || 'Red Hat Panel', options)
  );
});

// Notification click handler
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  if (event.action === 'dismiss') return;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // Focus existing window if available
      for (const client of clientList) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          client.focus();
          client.postMessage({
            type: 'notification-click',
            data: event.notification.data
          });
          return;
        }
      }
      // Open new window
      return clients.openWindow(event.notification.data.url || '/');
    })
  );
});

// Message handler for posting notifications from main thread
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SHOW_NOTIFICATION') {
    const { title, body, tag, priority, url } = event.data;
    self.registration.showNotification(title || '🔔 Red Hat Panel', {
      body: body,
      icon: '/logo.jpg',
      badge: '/logo.jpg',
      vibrate: priority === 'high' ? [300, 150, 300, 150, 300] : [200, 100, 200],
      tag: tag || 'sms-' + Date.now(),
      renotify: true,
      requireInteraction: priority === 'high',
      silent: false,
      data: { url: url || '/', type: 'sms' },
      actions: [
        { action: 'open', title: '📱 View' },
        { action: 'dismiss', title: '✕' }
      ]
    });
  }
});
