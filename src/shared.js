import React, { useCallback, useEffect, useRef, useState } from 'react';

export const API_BASE = 'https://bahbah-backend-production-7ef2.up.railway.app';

export const OTHER_API_BASE = 'https://noss-kofta-production-d57f.up.railway.app';

export const OTHER_RESTAURANT_NAME = 'نص كفتة';

export const RESTAURANT_NAME = 'بحبح برجر';

export const RESTAURANT_PHONE = '01042281510';

export const SESSION_KEY = 'bahbahCashierSession';

export const readSession = () => {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY)) || null; }
  catch { return null; }
};

export const saveSession = (session) => {
  try { localStorage.setItem(SESSION_KEY, JSON.stringify(session)); } catch {}
};

export const clearSession = () => {
  try { localStorage.removeItem(SESSION_KEY); } catch {}
};

export const ACCOUNTANT_SESSION_KEY = 'bahbahAccountantSession';

export const readAccountantSession = () => {
  try { return JSON.parse(localStorage.getItem(ACCOUNTANT_SESSION_KEY)) || null; }
  catch { return null; }
};

export const saveAccountantSession = (session) => {
  try { localStorage.setItem(ACCOUNTANT_SESSION_KEY, JSON.stringify(session)); } catch {}
};

export const clearAccountantSession = () => {
  try { localStorage.removeItem(ACCOUNTANT_SESSION_KEY); } catch {}
};

export let chatAudioCtx = null;

export const unlockChatAudio = () => {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!chatAudioCtx) chatAudioCtx = new AudioCtx();
    if (chatAudioCtx.state === 'suspended') chatAudioCtx.resume();
  } catch {}
};

export const playChatSound = () => {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!chatAudioCtx) chatAudioCtx = new AudioCtx();
    if (chatAudioCtx.state === 'suspended') chatAudioCtx.resume();
    const ctx = chatAudioCtx;
    const chime = (start, freq, dur) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.connect(gain);
      gain.connect(ctx.destination);
      const t0 = ctx.currentTime + start;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.5, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    };
    // نغمتان سريعتان عاليتان (1319 ثم 1760 هرتز) — مختلفة تماماً عن جرس الأوردرات
    chime(0, 1319, 0.16); chime(0.15, 1760, 0.26);
  } catch {}
};

export const OFFLINE_SITE = 'bahbah';

export const BRIDGE_URL = 'http://127.0.0.1:3791';

export const OFFLINE_MENU_KEY = 'bahbahOfflineMenu';

export const OFFLINE_QUEUE_KEY = 'bahbahOfflineQueue';

export const OFFLINE_CUSTOMERS_KEY = 'bahbahOfflineCustomers';

export const OFFLINE_PROMOS_KEY = 'bahbahOfflinePromos';

export const OFFLINE_SHIFT_KEY = 'bahbahOfflineShift';

export const OFFLINE_SYNC_INTERVAL_MS = 60000;

export const offlineFormatTempNo = (n) => `OF-${String(n).padStart(3, '0')}`;

export const offlineDayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const offlineReadJson = (key, fallback) => { try { const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback; } catch { return fallback; } };

export const offlineWriteJson = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };

export const readOfflineMenu = () => offlineReadJson(OFFLINE_MENU_KEY, null);

export const writeOfflineMenu = (menu) => { offlineWriteJson(OFFLINE_MENU_KEY, { ...menu, savedAt: new Date().toISOString() }); };

export const readOfflineCustomers = () => offlineReadJson(OFFLINE_CUSTOMERS_KEY, []);

export const cacheOfflineCustomer = (c) => {
  if (!c?.phone) return;
  const list = readOfflineCustomers().filter((x) => x.phone !== c.phone);
  list.unshift({ phone: c.phone, name: c.name || '', address: c.address || '', zoneName: c.zoneName || '', locationUrl: c.locationUrl || '' });
  offlineWriteJson(OFFLINE_CUSTOMERS_KEY, list.slice(0, 500));
};

export const findOfflineCustomer = (phone) => readOfflineCustomers().find((x) => x.phone === phone) || null;

export const readOfflinePromos = () => offlineReadJson(OFFLINE_PROMOS_KEY, []);

export const cacheOfflinePromo = (entry) => {
  const list = readOfflinePromos().filter((x) => x.code !== entry.code);
  list.unshift(entry);
  offlineWriteJson(OFFLINE_PROMOS_KEY, list.slice(0, 50));
};

export const findOfflinePromo = (code, itemsTotal) => readOfflinePromos().find((x) => x.code === String(code || '').trim().toUpperCase() && Number(x.itemsTotal) === Number(itemsTotal)) || null;

export const saveOfflineShift = (shift) => { if (shift?._id) offlineWriteJson(OFFLINE_SHIFT_KEY, { _id: shift._id, openedBy: shift.openedBy, openedAt: shift.openedAt }); };

export const readBrowserQueue = () => offlineReadJson(OFFLINE_QUEUE_KEY, []);

export const writeBrowserQueue = (q) => offlineWriteJson(OFFLINE_QUEUE_KEY, q);

export const browserNextTempNo = () => {
  const day = offlineDayKey();
  const key = `${OFFLINE_QUEUE_KEY}-counter`;
  const cur = offlineReadJson(key, { day: '', last: 0 });
  const next = (cur.day === day ? cur.last : 0) + 1;
  offlineWriteJson(key, { day, last: next });
  return offlineFormatTempNo(next);
};

export const bridgeFetch = async (path, options = {}) => {
  const { timeoutMs = 2000, ...rest } = options;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(`${BRIDGE_URL}${path}`, { ...rest, signal: ctrl.signal, headers: { 'Content-Type': 'application/json', ...(rest.headers || {}) } });
  } finally { clearTimeout(t); }
};

export const useOfflineSync = (authFetch, shift, onUploaded) => {
  const [online, setOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [syncing, setSyncing] = useState(false);
  const [pending, setPending] = useState([]);
  const [bridgeRunning, setBridgeRunning] = useState(true);
  const [lastSyncError, setLastSyncError] = useState('');
  const busyRef = useRef(false);
  const onlineCheckRef = useRef(null);
  const pendingRefreshRef = useRef(null);
  const authFetchRef = useRef(authFetch); authFetchRef.current = authFetch;
  const shiftRef = useRef(shift); shiftRef.current = shift;
  const onUploadedRef = useRef(onUploaded); onUploadedRef.current = onUploaded;

  const refreshPending = useCallback(() => {
    if (pendingRefreshRef.current) return pendingRefreshRef.current;
    const run = (async () => {
    let list = [];
    try {
      const r = await bridgeFetch(`/queue?site=${OFFLINE_SITE}`);
      if (r.ok) { const d = await r.json(); list = d.orders || []; setBridgeRunning(true); }
    } catch { setBridgeRunning(false); }
    const browser = readBrowserQueue().filter((o) => o.status === 'queued' || o.status === 'failed');
    const merged = [...list, ...browser];
    setPending(merged);
    return merged;
    })();
    pendingRefreshRef.current = run;
    run.finally(() => { if (pendingRefreshRef.current === run) pendingRefreshRef.current = null; });
    return run;
  }, []);

  // النت شغال فعلاً؟ navigator.onLine لوحده مش كفاية — لازم السيرفر يرد
  const checkOnline = useCallback(() => {
    if (onlineCheckRef.current) return onlineCheckRef.current;
    const run = (async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) { setOnline(false); return false; }
    // نبضة خفيفة على /api/health (من غير قاعدة بيانات) وبمهلة 10 ثواني ومحاولتين،
    // عشان بطء السيرفر لحظة ما يتحسبش أوفلاين والنت شغال.
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 8000);
        const r = await fetch(`${API_BASE}/api/health`, { cache: 'no-store', signal: ctrl.signal });
        clearTimeout(t);
        if (r.ok) { setOnline(true); return true; }
      } catch {}
    }
    setOnline(false); return false;
    })();
    onlineCheckRef.current = run;
    run.finally(() => { if (onlineCheckRef.current === run) onlineCheckRef.current = null; });
    return run;
  }, []);

  const uploadOne = useCallback(async (queued) => {
    const payload = queued.payload || {};
    const res = await authFetchRef.current('/api/orders/offline-sync', {
      method: 'POST',
      body: JSON.stringify({ ...payload, clientUuid: queued.clientUuid, tempNo: queued.tempNo, offlineCreatedAt: queued.createdAt, shiftId: payload.shiftId || shiftRef.current?._id || undefined }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'الرفع فشل');
    const real = data.order || data;
    return { real, realNo: real.orderId || data.orderId, duplicate: !!data.duplicate, promoApplied: data.promoApplied || 0 };
  }, []);

  const syncNow = useCallback(async () => {
    if (busyRef.current) return;
    const isOnline = await checkOnline();
    if (!isOnline) { await refreshPending(); return; }
    busyRef.current = true; setSyncing(true);
    try {
      const list = await refreshPending();
      for (const q of list) {
        try {
          const { real, realNo } = await uploadOne(q);
          try { await bridgeFetch(`/queue/${encodeURIComponent(q.clientUuid)}/uploaded`, { method: 'POST', body: JSON.stringify({ realOrderId: real._id || '', realOrderNo: realNo }) }); } catch {}
          writeBrowserQueue(readBrowserQueue().filter((o) => o.clientUuid !== q.clientUuid));
          if (onUploadedRef.current) onUploadedRef.current({ ...real, tempNo: q.tempNo });
        } catch (e) {
          setLastSyncError(e.message || 'الرفع فشل');
          try { await bridgeFetch(`/queue/${encodeURIComponent(q.clientUuid)}/failed`, { method: 'POST', body: JSON.stringify({ error: String(e.message || 'upload failed') }) }); } catch {}
          break; // الترتيب مهم: لو واحد فشل، وقّف وحاول تاني بعد 60 ثانية
        }
      }
    } finally { busyRef.current = false; setSyncing(false); await refreshPending(); }
  }, [checkOnline, refreshPending, uploadOne]);

  useEffect(() => {
    checkOnline();
    refreshPending();
    const onNet = () => { checkOnline().then((ok) => { if (ok) syncNow(); }); };
    window.addEventListener('online', onNet);
    window.addEventListener('offline', onNet);
    const hb = setInterval(() => { checkOnline(); }, 15000);
    const iv = setInterval(() => { syncNow(); }, OFFLINE_SYNC_INTERVAL_MS);
    return () => { window.removeEventListener('online', onNet); window.removeEventListener('offline', onNet); clearInterval(hb); clearInterval(iv); };
  }, [checkOnline, refreshPending, syncNow]);

  // احفظ أوردر أوفلاين: في البرنامج المحلي الأول، ولو مش شغال في المتصفح مع تحذير
  const queueOfflineOrder = useCallback(async (payload) => {
    const clientUuid = (window.crypto?.randomUUID ? window.crypto.randomUUID() : `of-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
    const createdAt = new Date().toISOString();
    const queued = { clientUuid, site: OFFLINE_SITE, payload: { ...payload, clientRef: clientUuid }, status: 'queued', createdAt };
    let tempNo = null; let inBridge = false; let bridgeWarn = false;
    try {
      const r = await bridgeFetch('/queue', { method: 'POST', timeoutMs: 900, body: JSON.stringify({ clientUuid, site: OFFLINE_SITE, payload: queued.payload, createdAt }) });
      if (r.ok) { const d = await r.json(); tempNo = d.tempNo || d.order?.tempNo; inBridge = true; }
    } catch { bridgeWarn = true; }
    if (!tempNo) { tempNo = browserNextTempNo(); bridgeWarn = true; }
    const finalQueued = { ...queued, tempNo };
    if (!inBridge) writeBrowserQueue([...readBrowserQueue(), finalQueued]);
    setBridgeRunning(!bridgeWarn);
    // الطباعة لا تنتظر تحديث قائمة الانتظار: أظهر الطلب فورًا وحدّث في الخلفية
    setPending((prev) => (prev.some((q) => q.clientUuid === clientUuid) ? prev : [...prev, finalQueued]));
    void refreshPending();
    return { ...finalQueued, bridgeWarn };
  }, [refreshPending]);

  return { online, syncing, pending, bridgeRunning, lastSyncError, checkOnline, syncNow, queueOfflineOrder, refreshPending };
};

export const authRequest = async (token, path, options = {}, onUnauthorized) => {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers || {})
    }
  });
  if (res.status === 401) {
    if (onUnauthorized) onUnauthorized();
    throw new Error('unauthorized');
  }
  return res;
};

export const loginRequest = async (username, password) => {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  let data = {};
  try { data = await res.json(); } catch {}
  if (!res.ok) throw new Error(data.error || 'بيانات الدخول غلط!');
  return data;
};

export const translations = {
  ar: {
    home: "الرئيسية", menu: "المنيو", cart: "السلة", admin: "الإدارة", all: "الكل",
    orderNow: "اطلب دلوقتي 🍔", ourMenu: "قائمة العظمة (المنيو)", bestOffers: "العروض النارية 🔥",
    seeMore: "عرض الكل ➔", hotlineText: "الخط الساخن",
    rights: "جميع الحقوق محفوظة © 2026 بحبح برجر - Bahbah Burger",
    addToCart: "أضف للسلة 🛒", customizeBox: "صمم بوكس الأحلام ⚙️", details: "اختيار و تخصيص",
    emptyCart: "السلة فاضية خالص!", backToMenu: "رجعني للمنيو", total: "إجمالي الطلب:",
    whatsappOrder: "📲 إرسال الطلب عبر الواتساب", delete: "حذف", edit: "تعديل", save: "حفظ", cancel: "إلغاء",
    addItem: "➕ إضافة صنف جديد للمنيو", addCat: "➕ إضافة قسم جديد",
    catManage: "📁 تنظيم وترتيب أقسام المنيو", itemManage: "🍔 إدارة وتعديل أصناف البرجر",
    siteSettings: "🖼️ تخصيص اللوجو والواجهة",
  },
  en: {
    home: "Home", menu: "Menu", cart: "Cart", admin: "Admin", all: "All",
    orderNow: "Order Now 🍔", ourMenu: "Our Menu", bestOffers: "Hot Offers 🔥", seeMore: "See All ➔",
    hotlineText: "HOTLINE", addToCart: "Add to Cart 🛒", customizeBox: "Customize Box ⚙️",
    details: "Customize & Order", emptyCart: "Your cart is empty!", backToMenu: "Back to menu",
    total: "Total:", whatsappOrder: "📲 Send Order via WhatsApp", delete: "Delete", edit: "Edit",
    save: "Save", cancel: "Cancel", addItem: "➕ Add New Item", addCat: "➕ Add Category",
    catManage: "📁 Manage Menu Categories", itemManage: "🍔 Manage Menu Items",
    siteSettings: "🖼️ Control Website Settings",
  }
};

export const getDiscountedPrice = (price, discountPercent) => {
  if (!discountPercent || discountPercent <= 0) return price;
  return Math.round(price * (1 - discountPercent / 100));
};

export const discountLabel = (o) => (o?.discountType === 'amount' ? `${Number(o.discountAmount) || 0} ج` : `${Number(o.discountPercent) || 0}%`);

export const normalizePhoneDigits = (v) => String(v || '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '');

export const normalizeEgPhoneInput = (v) => {
  let d = normalizePhoneDigits(v);
  if (d.startsWith('0020')) d = '0' + d.slice(4);
  else if (d.startsWith('20') && d.length >= 12) d = '0' + d.slice(2);
  return d.slice(0, 11);
};

export const isEgMobile = (p) => /^01[0125]\d{8}$/.test(p);

export const supportsWebp = (() => {
  try { return document.createElement('canvas').toDataURL('image/webp').startsWith('data:image/webp'); } catch (e) { return false; }
})();

export const shrinkImage = (blobOrUrl, maxW, maxH, quality = 0.78) => new Promise((resolve, reject) => {
  const url = typeof blobOrUrl === 'string' ? blobOrUrl : URL.createObjectURL(blobOrUrl);
  const img = new Image();
  img.onload = () => {
    let w = img.width; let h = img.height;
    const ratio = Math.min(1, maxW / w, maxH / h);
    w = Math.round(w * ratio); h = Math.round(h * ratio);
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    canvas.getContext('2d').drawImage(img, 0, 0, w, h);
    if (typeof blobOrUrl !== 'string') URL.revokeObjectURL(url);
    resolve(canvas.toDataURL(supportsWebp ? 'image/webp' : 'image/jpeg', quality));
  };
  img.onerror = () => reject(new Error('image load failed'));
  img.src = url;
});

export const pad2 = (n) => String(n).padStart(2, '0');

export const dateKeyOf = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

export const deliveryEtaOf = (zone, activeOrders) => {
  const base = Math.min(Math.max(Number(zone?.etaMinutes) || 30, 5), 120);
  const low = Math.min(base + 5 * Math.max(0, Number(activeOrders) || 0), 90);
  return { low, high: Math.min(low + 15, 90) };
};

export const dayKeyOf = (v) => {
  const d = new Date(v);
  const dd = new Date(d.getFullYear(), d.getMonth(), d.getDate() - (d.getHours() < 6 ? 1 : 0));
  return `${dd.getFullYear()}-${String(dd.getMonth() + 1).padStart(2, '0')}-${String(dd.getDate()).padStart(2, '0')}`;
};

export const dayLabelOf = (v) => new Date(v).toLocaleDateString('ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

export const PAY_LABELS = { cash: 'كاش', visa: 'فيزا', instapay: 'انستا باي', wallet: 'محفظة' };

export const typeLabel = (o) => (o.orderType === 'delivery' ? '🛵 توصيل' : o.orderType === 'talabat' ? `🛍️ طلبات${o.talabatNo ? ' #' + o.talabatNo : ''}` : '🏪 استلام');

export const paySplit = (list) => {
  const payments = {}; let talabat = 0; let talabatCash = 0; let talabatCashInDrawer = 0; let talabatVisa = 0; let discounts = 0;
  list.forEach(o => {
    discounts += Number(o.discountAmount) || 0;
    const amount = Number(o.grandTotal) || 0;
    if (o.orderType === 'talabat') {
      talabat += amount;
      if (o.paymentMethod === 'cash') { talabatCash += amount; talabatCashInDrawer += amount; payments.cash = (payments.cash || 0) + amount; }
      else { talabatVisa += amount; }
      return;
    }
    const fee = o.orderType === 'delivery' ? (Number(o.deliveryFee) || 0) : 0;
    const parts = (Array.isArray(o.paymentSplit) && o.paymentSplit.length) ? o.paymentSplit : [{ method: o.paymentMethod || 'cash', amount }];
    parts.forEach(p => {
      const m = p.method || 'cash';
      payments[m] = (payments[m] || 0) + (m === 'cash' ? Math.max(0, (Number(p.amount) || 0) - fee) : (Number(p.amount) || 0));
    });
  });
  return { payments, talabat, talabatCash, talabatCashInDrawer, talabatVisa, discounts };
};

export const sumOrders = (list) => ({
  count: list.length,
  total: list.reduce((sum, o) => sum + (o.orderType === 'delivery' ? Math.max(0, (Number(o.grandTotal) || 0) - (Number(o.deliveryFee) || 0)) : (Number(o.grandTotal) || 0)), 0),
  delivery: list.reduce((sum, o) => sum + (Number(o.deliveryFee) || 0), 0),
  ...paySplit(list)
});

export const money = (n) => `${Math.round((Number(n) || 0) * 100) / 100} ج`;

export const fmtDT = (v) => (v ? new Date(v).toLocaleString('ar-EG') : '-');

export const TYPE_LABELS = { pickup: 'استلام', delivery: 'توصيل', talabat: 'طلبات' };

export const toLocalInput = (d) => {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

export const legacyReport = (c) => ({
  from: c.from || c.openedAt, to: c.closedAt, count: c.count || 0, total: c.total || 0, delivery: c.delivery || 0,
  discounts: c.discounts || 0, talabat: c.talabat || 0, payments: c.payments || {}, cancelled: c.cancelled || 0,
  categories: [], byType: {}, byCashier: {}, movements: [], orders: c.orders || []
});

export const makePrint = (title, report, meta = {}) => ({ title, report, meta, createdAt: new Date().toISOString() });

export const printForClosed = (c, title = 'تقفيل وردية (Z)') => makePrint(title, c.report || legacyReport(c), {
  closedBy: c.closedBy, closedAt: c.closedAt, countedCash: c.countedCash, expectedCash: c.expectedCash, difference: c.difference, notes: c.notes
});

export const lowestPrice = (item) => {
  if (item.price > 0) return item.price;
  return posGroupsOf(item).filter(g => g.min > 0).reduce((s, g) => {
    const prices = (g.options || []).map(o => Number(o.price) || 0);
    return s + (prices.length ? Math.min(...prices) : 0);
  }, 0);
};

export const stripMoney = (m) => String(m).replace(/\s*\(\s*\+?\s*\d+(?:\.\d+)?\s*ج\s*\)/g, '').replace(/^[^:]*:\s*/, '').trim();

export const qrEncode = (text, eccName = 'M') => {
  const ECC = { L: { fmt: 1, i: 0 }, M: { fmt: 0, i: 1 } }[eccName] || { fmt: 0, i: 1 };
  const ECC_PER_BLOCK = [[-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18], [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26]][ECC.i];
  const NUM_BLOCKS = [[-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4], [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5]][ECC.i];
  const bytes = Array.from(new TextEncoder().encode(String(text)));
  const rawModules = (v) => {
    let r = (16 * v + 128) * v + 64;
    if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; }
    return r;
  };
  const dataCap = (v) => Math.floor(rawModules(v) / 8) - ECC_PER_BLOCK[v] * NUM_BLOCKS[v];
  let ver = 0;
  for (let v = 1; v <= 10; v++) { const need = 4 + (v < 10 ? 8 : 16) + bytes.length * 8; if (Math.ceil(need / 8) <= dataCap(v)) { ver = v; break; } }
  if (!ver) return null;

  // ---- بيانات البتات ----
  const bits = [];
  const put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  put(4, 4); put(bytes.length, ver < 10 ? 8 : 16); bytes.forEach(b => put(b, 8));
  const capBits = dataCap(ver) * 8;
  put(0, Math.min(4, capBits - bits.length));
  while (bits.length % 8) bits.push(0);
  for (let pad = 0xEC; bits.length < capBits; pad ^= 0xEC ^ 0x11) put(pad, 8);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) { let b = 0; for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j]; data.push(b); }

  // ---- Reed-Solomon ----
  const exp = new Array(512), log = new Array(256);
  for (let i = 0, x = 1; i < 255; i++) { exp[i] = x; log[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11D; }
  for (let i = 255; i < 512; i++) exp[i] = exp[i - 255];
  const gmul = (a, b) => (a && b ? exp[log[a] + log[b]] : 0);
  const rsGen = (deg) => { let g = [1]; for (let i = 0; i < deg; i++) { const n = new Array(g.length + 1).fill(0); for (let j = 0; j < g.length; j++) { n[j] ^= g[j]; n[j + 1] ^= gmul(g[j], exp[i]); } g = n; } return g; };
  const rsRem = (d, deg) => { const g = rsGen(deg); const r = new Array(deg).fill(0); for (const b of d) { const f = b ^ r.shift(); r.push(0); for (let i = 0; i < deg; i++) r[i] ^= gmul(g[i + 1], f); } return r; };

  const nb = NUM_BLOCKS[ver], eccLen = ECC_PER_BLOCK[ver];
  const rawCw = Math.floor(rawModules(ver) / 8);
  const shortBlocks = nb - (rawCw % nb), shortLen = Math.floor(rawCw / nb);
  const blocks = []; let k = 0;
  for (let i = 0; i < nb; i++) {
    const len = shortLen - eccLen + (i < shortBlocks ? 0 : 1);
    const d = data.slice(k, k + len); k += len;
    blocks.push({ d, e: rsRem(d, eccLen) });
  }
  const all = [];
  for (let i = 0; i <= shortLen - eccLen; i++) blocks.forEach(b => { if (i < b.d.length) all.push(b.d[i]); });
  for (let i = 0; i < eccLen; i++) blocks.forEach(b => all.push(b.e[i]));

  // ---- المصفوفة ----
  const size = ver * 4 + 17;
  const mod = Array.from({ length: size }, () => new Array(size).fill(false));
  const fn = Array.from({ length: size }, () => new Array(size).fill(false));
  const setF = (x, y, dark) => { if (x >= 0 && x < size && y >= 0 && y < size) { mod[y][x] = dark; fn[y][x] = true; } };
  for (let i = 0; i < size; i++) { setF(6, i, i % 2 === 0); setF(i, 6, i % 2 === 0); }
  const finder = (cx, cy) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)); setF(cx + dx, cy + dy, d !== 2 && d !== 4); } };
  finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
  if (ver > 1) {
    const n = Math.floor(ver / 7) + 2;
    const step = Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2;
    const pos = [6]; for (let p = size - 7; pos.length < n; p -= step) pos.splice(1, 0, p);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) continue;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) setF(pos[i] + dx, pos[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  }
  const drawFormat = (mask) => {
    const d = (ECC.fmt << 3) | mask; let r = d;
    for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const f = ((d << 10) | r) ^ 0x5412;
    const bit = (i) => ((f >>> i) & 1) !== 0;
    for (let i = 0; i <= 5; i++) setF(8, i, bit(i));
    setF(8, 7, bit(6)); setF(8, 8, bit(7)); setF(7, 8, bit(8));
    for (let i = 9; i < 15; i++) setF(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) setF(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) setF(8, size - 15 + i, bit(i));
    setF(8, size - 8, true);
  };
  drawFormat(0);
  if (ver >= 7) {
    let r = ver; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25);
    const v = (ver << 12) | r;
    for (let i = 0; i < 18; i++) { const dark = ((v >>> i) & 1) !== 0; const a = size - 11 + (i % 3), b = Math.floor(i / 3); setF(a, b, dark); setF(b, a, dark); }
  }
  // ---- توزيع البتات ----
  let bi = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
      const x = right - j, upward = ((right + 1) & 2) === 0, y = upward ? size - 1 - vert : vert;
      if (!fn[y][x] && bi < all.length * 8) { mod[y][x] = ((all[bi >>> 3] >>> (7 - (bi & 7))) & 1) !== 0; bi++; }
    }
  }
  const maskFn = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x, y) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
    (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0];
  const applyMask = (m) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && maskFn[m](x, y)) mod[y][x] = !mod[y][x]; };
  const penalty = () => {
    let p = 0;
    for (let pass = 0; pass < 2; pass++) for (let a = 0; a < size; a++) {
      let run = 1;
      for (let b = 1; b < size; b++) {
        const cur = pass ? mod[b][a] : mod[a][b], prev = pass ? mod[b - 1][a] : mod[a][b - 1];
        if (cur === prev) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1;
      }
    }
    for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) { const c = mod[y][x]; if (c === mod[y][x + 1] && c === mod[y + 1][x] && c === mod[y + 1][x + 1]) p += 3; }
    let dark = 0; for (const row of mod) for (const c of row) if (c) dark++;
    p += Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10;
    return p;
  };
  let best = 0, bestP = Infinity;
  for (let m = 0; m < 8; m++) { applyMask(m); drawFormat(m); const p = penalty(); if (p < bestP) { bestP = p; best = m; } applyMask(m); }
  applyMask(best); drawFormat(best);
  return mod;
};

export const orderMapUrl = (order) => {
  const direct = String(order?.locationUrl || '').trim();
  if (direct && /^https?:\/\//i.test(direct)) return direct;
  const lat = Number(order?.location?.lat), lng = Number(order?.location?.lng);
  if (Number.isFinite(lat) && Number.isFinite(lng)) return `https://www.google.com/maps?q=${lat},${lng}`;
  return '';
};

export const dayTime = (v) => (v ? new Date(v).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }) : '-');

// فصل الكاش لسطرين كاملين: «كاش» (العادي بس) و«كاش طلبات» (اللي دخل الدرج فعلاً من طلبات).
// talabatCashInDrawer جاي من السيرفر وبيساوي الجزء اللي اتحط في payments.cash من طلبات، فالمجموع = payments.cash بالظبط.
// تقارير قديمة مخزّنة من غير الحقل: بنقرّب بـ talabatCash، وبنقصّه عند إجمالي الكاش عشان «كاش» مينزلش تحت الصفر والمجموع يفضل مظبوط.
export const cashSplitOf = (v) => {
  const n = (x) => Number(x) || 0;
  const cash = n((v.payments || {}).cash);
  const raw = v.talabatCashInDrawer !== undefined ? n(v.talabatCashInDrawer) : n(v.talabatCash);
  const talabatInDrawer = Math.min(Math.max(0, raw), Math.max(0, cash));
  return { cash: cash - talabatInDrawer, talabatInDrawer };
};

export const dayLines = (v, drawer) => {
  const n = (x) => Number(x) || 0;
  const p = v.payments || {};
  const split = cashSplitOf(v);
  const L = [['عدد الأوردرات', v.count || 0], ['إجمالي المبيعات', money(v.total)], ['أجرة توصيل (مش في المبيعات)', money(v.delivery)]];
  if (n(v.discounts) > 0) L.push(['خصومات', money(v.discounts)]);
  L.push(['كاش', money(split.cash)]);
  if (split.talabatInDrawer > 0) L.push(['كاش طلبات', money(split.talabatInDrawer)]);
  L.push(['فيزا', money(p.visa || 0)], ['انستا باي', money(p.instapay || 0)], ['محفظة', money(p.wallet || 0)]);
  if (n(v.talabatVisa) > 0) L.push(['طلبات فيزا', money(v.talabatVisa)]);
  const advances = n(v.advancesTotal);
  const otherExpenses = v.otherExpensesTotal !== undefined ? n(v.otherExpensesTotal) : Math.max(0, n(v.expensesTotal) - advances);
  const detail = Array.isArray(v.expensesDetail) ? v.expensesDetail : [];
  L.push(['السلف', money(advances)]);
  // تفصيل السلف بالاسم زي تقفيل الشيفت: «· سلفة أحمد» — لو السبب مكتوب فيه سلفة أصلاً منكررهاش
  detail.filter((e) => e.isAdvance).forEach((e) => {
    const reason = String(e.reason || '').trim();
    L.push([`· ${/سلف/.test(reason) ? reason : `سلفة ${reason}`.trim()}`, money(e.amount)]);
  });
  L.push(['مصروفات (من الدرج)', money(otherExpenses)]);
  detail.filter((e) => !e.isAdvance).forEach((e) => {
    L.push([`· ${String(e.reason || '').trim()}${e.by ? ` (${e.by})` : ''}`, money(e.amount)]);
  });
  L.push(['إجمالي المصروفات والسلف', money(n(v.expensesTotal) || advances + otherExpenses)]);
  if (n(v.cancelled) > 0) L.push([`ملغي (${v.cancelled})`, money(v.cancelledTotal)]);
  if (drawer) { L.push(['رصيد الافتتاح', money(v.openingCash)], ['المتوقع في الدرج', money(v.expectedCash)]); }
  return L;
};

export const dayShiftSub = (s) => s.adminNoShift ? `${s.openedBy} · من غير وردية` : `${s.openedBy} · ${dayTime(s.openedAt)} ← ${s.isOpen ? 'لسه مفتوح' : dayTime(s.closedAt)}`;
// ملخص اليوم المختصر: صافي كاش الشيفتين (اللي اتضاف للدرج بعد المصروفات) والمتوقع في الدرج آخر اليوم — زي نص كفتة بالظبط
export const dayCashSummary = (d) => {
  const sh = d.shifts || [];
  const net = sh.reduce((sum, s) => sum + (Number(s.expectedCash) || 0) - (Number(s.openingCash) || 0), 0);
  const last = sh.length ? (Number(sh[sh.length - 1].expectedCash) || 0) : 0;
  return { net, last };
};

export const dayText = (d) => {
  const out = [`📅 تقرير يوم ${d.day} — ${RESTAURANT_NAME}`];
  (d.shifts || []).forEach((s) => {
    out.push('', `${s.label} (${dayShiftSub(s)})`);
    dayLines(s, true).forEach(([a, b]) => out.push(`${a}: ${b}`));
  });
  if (d.outside) out.push('', `⚠️ ${d.outside.count} أوردر (${money(d.outside.total)}) من غير وردية، محسوبين في الإجمالي`);
  out.push('', '━━━━━━━━', 'إجمالي اليوم');
  dayLines(d.totals || {}, false).forEach(([a, b]) => out.push(`${a}: ${b}`));
  const c = dayCashSummary(d);
  out.push(`صافي كاش الشيفتين: ${money(c.net)}`, `المتوقع في الدرج آخر اليوم: ${money(c.last)}`);
  return out.join('\n');
};

export const LIGHT_THEME_CSS = (() => {
  const rule = (attr, css) => `.pos-light[class*="${attr}"], .pos-light [class*="${attr}"] { ${css} !important; }`;
  return [
    rule('bg-[#050304]', 'background-color:#eceff3'),
    rule('bg-[#100609]', 'background-color:#ffffff'),
    rule('bg-[#180A0E]', 'background-color:#f3f4f6'),
    rule('bg-[#2a120a]', 'background-color:#ffe4d3'),
    rule('bg-[#2b1208]', 'background-color:#fff0e6'),
    rule('bg-red-950', 'background-color:#fee2e2'),
    rule('bg-zinc-800', 'background-color:#e4e4e7'),
    rule('bg-zinc-700', 'background-color:#d4d4d8'),
    rule('bg-zinc-600', 'background-color:#c4c4cc'),
    rule('border-[#1F0A0E]', 'border-color:#d4d4d8'),
    rule('text-white', 'color:#111827'),
    rule('text-zinc-200', 'color:#374151'),
    rule('text-zinc-300', 'color:#374151'),
    rule('text-zinc-400', 'color:#52525b'),
    rule('text-zinc-500', 'color:#71717a'),
    rule('text-zinc-600', 'color:#71717a'),
    rule('text-[#FFB800]', 'color:#b45309'),
    rule('text-orange-200', 'color:#9a3412'),
    rule('text-green-400', 'color:#15803d'),
    rule('text-red-400', 'color:#dc2626'),
    rule('text-red-300', 'color:#dc2626'),
    rule('text-yellow-400', 'color:#a16207'),
    // الأزرار الملونة تفضل نصها أبيض
    rule('bg-[#FF4500]', 'color:#ffffff'),
    rule('bg-green-6', 'color:#ffffff'),
    rule('bg-green-7', 'color:#ffffff'),
    rule('bg-red-6', 'color:#ffffff'),
    rule('bg-red-7', 'color:#ffffff'),
    rule('bg-blue-6', 'color:#ffffff'),
    // الأزرار الشفافة الملونة
    rule('bg-[#FF4500]/', 'color:#9a3412'),
    '.pos-light input::placeholder, .pos-light textarea::placeholder { color:#9ca3af !important; }',
    '.pos-light { color-scheme: light; }'
  ].join('\n');
})();

export const periodLocalYMD = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const periodBizToday = () => { const n = new Date(); if (n.getHours() < 6) n.setDate(n.getDate() - 1); return periodLocalYMD(n); };

export const periodAddDays = (key, n) => { const d = new Date(`${key}T12:00:00`); d.setDate(d.getDate() + n); return periodLocalYMD(d); };

export const periodWeekday = (key) => { try { return new Date(`${key}T12:00:00`).toLocaleDateString('ar-EG', { weekday: 'long' }); } catch (e) { return ''; } };

export const periodTime = (v) => (v ? new Date(v).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }) : '-');

export const periodDateTime = (v) => (v ? new Date(v).toLocaleString('ar-EG') : '-');

export const periodEsc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const periodCsvCell = (v) => { const s = String(v ?? ''); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

export const periodDownload = (filename, content, type) => {
  const blob = new Blob([content], { type: type || 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const xlsxCrcTable = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); t[n] = c >>> 0; } return t; })();

export const xlsxCrc32 = (bytes) => { let c = 0xFFFFFFFF; for (let i = 0; i < bytes.length; i++) c = xlsxCrcTable[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };

export const xlsxU16 = (n) => [n & 0xFF, (n >> 8) & 0xFF];

export const xlsxU32 = (n) => [n & 0xFF, (n >> 8) & 0xFF, (n >> 16) & 0xFF, (n >> 24) & 0xFF];

export const xlsxEnc = (s) => new TextEncoder().encode(s);

export const xlsxEsc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const xlsxCol = (n) => { let s = ''; n++; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };

export const xlsxZip = (files) => {
  const parts = []; const central = []; let offset = 0;
  for (const [name, content] of files) {
    const data = typeof content === 'string' ? xlsxEnc(content) : content;
    const crc = xlsxCrc32(data);
    const nameBytes = xlsxEnc(name);
    const local = new Uint8Array([...xlsxU32(0x04034b50), ...xlsxU16(20), ...xlsxU16(0x0800), ...xlsxU16(0), ...xlsxU16(0), ...xlsxU16(0), ...xlsxU32(crc), ...xlsxU32(data.length), ...xlsxU32(data.length), ...xlsxU16(nameBytes.length), ...xlsxU16(0), ...nameBytes, ...data]);
    parts.push(local);
    central.push({ name: nameBytes, crc, size: data.length, offset });
    offset += local.length;
  }
  const centralParts = []; let centralSize = 0;
  for (const c of central) {
    const h = new Uint8Array([...xlsxU32(0x02014b50), ...xlsxU16(20), ...xlsxU16(20), ...xlsxU16(0x0800), ...xlsxU16(0), ...xlsxU16(0), ...xlsxU16(0), ...xlsxU32(c.crc), ...xlsxU32(c.size), ...xlsxU32(c.size), ...xlsxU16(c.name.length), ...xlsxU16(0), ...xlsxU16(0), ...xlsxU16(0), ...xlsxU16(0), ...xlsxU32(0), ...xlsxU32(c.offset), ...c.name]);
    centralParts.push(h); centralSize += h.length;
  }
  const end = new Uint8Array([...xlsxU32(0x06054b50), ...xlsxU16(0), ...xlsxU16(0), ...xlsxU16(central.length), ...xlsxU16(central.length), ...xlsxU32(centralSize), ...xlsxU32(offset), ...xlsxU16(0)]);
  const total = parts.reduce((a, p) => a + p.length, 0) + centralSize + end.length;
  const out = new Uint8Array(total); let pos = 0;
  for (const p of [...parts, ...centralParts, end]) { out.set(p, pos); pos += p.length; }
  return out;
};

export const XLSX_STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFFF00"/><bgColor rgb="FFFFFF00"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9D9D9"/><bgColor rgb="FFD9D9D9"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/></border><border><left style="thin"/><right style="thin"/><top style="thin"/><bottom style="thin"/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="10"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0"/><xf numFmtId="0" fontId="1" fillId="1" borderId="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="2" fillId="0" borderId="0"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0"/><xf numFmtId="3" fontId="1" fillId="2" borderId="1"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1"/><xf numFmtId="1" fontId="0" fillId="0" borderId="0"/><xf numFmtId="1" fontId="1" fillId="2" borderId="1"/><xf numFmtId="3" fontId="1" fillId="0" borderId="0"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

export const buildXlsx = ({ sheetName, title, subtitle, headers, rows, widths, moneyCols, intCols, totals, summary, extraSections }) => {
  const moneySet = new Set(moneyCols || []);
  const intSet = new Set(intCols || []);
  const colCount = headers.length;
  const strings = new Map(); const stringList = []; let strRefs = 0;
  const strIdx = (s) => { const k = String(s ?? ''); strRefs++; if (!strings.has(k)) { strings.set(k, stringList.length); stringList.push(k); } return strings.get(k); };
  const numVal = (v) => Math.round((Number(v) || 0) * 100) / 100;
  const cellXml = (r, c, value, isTotal) => {
    const ref = `${xlsxCol(c)}${r}`;
    if (typeof value === 'number') {
      const style = isTotal ? (moneySet.has(c) ? 5 : intSet.has(c) ? 8 : 6) : (moneySet.has(c) ? 4 : intSet.has(c) ? 7 : 0);
      return `<c r="${ref}" s="${style}"><v>${numVal(value)}</v></c>`;
    }
    const style = isTotal ? 6 : 0;
    return `<c r="${ref}" t="s" s="${style}"><v>${strIdx(value)}</v></c>`;
  };
  const rowXml = (r, cells, isTotal) => `<row r="${r}">${cells.map((v, c) => cellXml(r, c, v, isTotal)).join('')}</row>`;
  const outRows = [];
  outRows.push(`<row r="1"><c r="A1" t="s" s="3"><v>${strIdx(title)}</v></c></row>`);
  outRows.push(`<row r="2"><c r="A2" t="s"><v>${strIdx(subtitle)}</v></c></row>`);
  outRows.push(`<row r="4">${headers.map((h, c) => `<c r="${xlsxCol(c)}4" t="s" s="2"><v>${strIdx(h)}</v></c>`).join('')}</row>`);
  let rr = 5;
  for (const row of rows) { outRows.push(rowXml(rr, row, false)); rr++; }
  if (totals) { outRows.push(rowXml(rr, totals, true)); rr++; }
  if (summary && summary.length) {
    rr++;
    for (const s of summary) {
      outRows.push(`<row r="${rr}"><c r="A${rr}" t="s" s="1"><v>${strIdx(s.label)}</v></c><c r="${xlsxCol(colCount - 1)}${rr}" s="9"><v>${numVal(s.value)}</v></c></row>`);
      rr++;
    }
  }
  if (extraSections && extraSections.length) {
    for (const sec of extraSections) {
      rr++;
      outRows.push(`<row r="${rr}"><c r="A${rr}" t="s" s="3"><v>${strIdx(sec.title)}</v></c></row>`);
      rr++;
      outRows.push(`<row r="${rr}">${sec.headers.map((h, c) => `<c r="${xlsxCol(c)}${rr}" t="s" s="2"><v>${strIdx(h)}</v></c>`).join('')}</row>`);
      rr++;
      for (const row of (sec.rows || [])) { outRows.push(rowXml(rr, row, false)); rr++; }
    }
  }
  const safeName = String(sheetName || 'Sheet1').replace(/[\\/?*\[\]:]/g, '').slice(0, 31) || 'Sheet1';
  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetViews><sheetView showGridLines="0" rightToLeft="1"/></sheetViews><cols>${(widths || []).map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${outRows.join('')}</sheetData></worksheet>`;
  const sharedXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${strRefs}" uniqueCount="${stringList.length}">${stringList.map((s) => `<si><t xml:space="preserve">${xlsxEsc(s)}</t></si>`).join('')}</sst>`;
  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xlsxEsc(safeName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`;
  return xlsxZip([
    ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
    ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', workbookXml],
    ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/worksheets/sheet1.xml', sheetXml],
    ['xl/sharedStrings.xml', sharedXml],
    ['xl/styles.xml', XLSX_STYLES],
  ]);
};

export const downloadXlsxFile = (filename, bytes) => {
  const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const cmbNum = (v) => Number(v) || 0;

export const cmbMergePayments = (a, b) => {
  const out = { ...(a || {}) };
  for (const [k, v] of Object.entries(b || {})) out[k] = cmbNum(out[k]) + cmbNum(v);
  return out;
};

export const cmbMergeTotals = (a, b) => ({
  count: cmbNum(a?.count) + cmbNum(b?.count),
  total: cmbNum(a?.total) + cmbNum(b?.total),
  delivery: cmbNum(a?.delivery) + cmbNum(b?.delivery),
  discounts: cmbNum(a?.discounts) + cmbNum(b?.discounts),
  talabat: cmbNum(a?.talabat) + cmbNum(b?.talabat),
  talabatCash: cmbNum(a?.talabatCash) + cmbNum(b?.talabatCash),
  talabatCashInDrawer: cmbNum(a?.talabatCashInDrawer) + cmbNum(b?.talabatCashInDrawer),
  talabatVisa: cmbNum(a?.talabatVisa) + cmbNum(b?.talabatVisa),
  cancelled: cmbNum(a?.cancelled) + cmbNum(b?.cancelled),
  cancelledTotal: cmbNum(a?.cancelledTotal) + cmbNum(b?.cancelledTotal),
  payments: cmbMergePayments(a?.payments, b?.payments),
  advancesTotal: cmbNum(a?.advancesTotal) + cmbNum(b?.advancesTotal),
  advancesCount: cmbNum(a?.advancesCount) + cmbNum(b?.advancesCount),
  expensesTotal: cmbNum(a?.expensesTotal) + cmbNum(b?.expensesTotal),
  otherExpensesTotal: cmbNum(a?.otherExpensesTotal) + cmbNum(b?.otherExpensesTotal),
  depositsTotal: cmbNum(a?.depositsTotal) + cmbNum(b?.depositsTotal),
});

export const cmbMergeDay = (a, b) => {
  const days = { ...a };
  for (const k of ['count', 'total', 'delivery', 'discounts', 'talabat', 'talabatCash', 'talabatCashInDrawer', 'talabatVisa', 'cancelled', 'cancelledTotal', 'advancesTotal', 'advancesCount', 'expensesTotal', 'otherExpensesTotal', 'depositsTotal']) days[k] = cmbNum(a[k]) + cmbNum(b[k]);
  days.payments = cmbMergePayments(a.payments, b.payments);
  days.advances = [...(a.advances || []), ...(b.advances || [])];
  days.expenses = [...(a.expenses || []), ...(b.expenses || [])];
  days.deposits = [...(a.deposits || []), ...(b.deposits || [])];
  days.shifts = [...(a.shifts || []), ...(b.shifts || [])];
  const catMap = new Map();
  for (const c of [...(a.categories || []), ...(b.categories || [])]) {
    const cur = catMap.get(c.name) || { name: c.name, qty: 0, total: 0, items: [] };
    cur.qty += cmbNum(c.qty); cur.total += cmbNum(c.total);
    const im = new Map(cur.items.map((it) => [it.name, it]));
    for (const it of (c.items || [])) {
      const ex = im.get(it.name);
      if (ex) { ex.qty = cmbNum(ex.qty) + cmbNum(it.qty); ex.total = cmbNum(ex.total) + cmbNum(it.total); }
      else im.set(it.name, { name: it.name, qty: cmbNum(it.qty), total: cmbNum(it.total) });
    }
    cur.items = [...im.values()];
    catMap.set(c.name, cur);
  }
  days.categories = [...catMap.values()];
  return days;
};

export const mergePeriodReports = (a, b) => {
  if (!a) return b || null;
  if (!b) return a;
  const dayMap = new Map();
  for (const d of [...(a.days || []), ...(b.days || [])]) {
    const key = d.date;
    dayMap.set(key, dayMap.has(key) ? cmbMergeDay(dayMap.get(key), d) : { ...d });
  }
  const days = [...dayMap.values()].sort((x, y) => String(x.date).localeCompare(String(y.date)));
  const personMap = new Map();
  for (const p of [...(a.advancesByPerson || []), ...(b.advancesByPerson || [])]) {
    const cur = personMap.get(p.person) || { person: p.person, count: 0, total: 0, lastAt: null };
    cur.count += cmbNum(p.count); cur.total += cmbNum(p.total);
    if (!cur.lastAt || (p.lastAt && new Date(p.lastAt) > new Date(cur.lastAt))) cur.lastAt = p.lastAt;
    personMap.set(p.person, cur);
  }
  return {
    from: a.from < b.from ? a.from : b.from,
    to: a.to > b.to ? a.to : b.to,
    daysCount: days.length,
    generatedAt: new Date().toISOString(),
    totals: cmbMergeTotals(a.totals, b.totals),
    advances: [...(a.advances || []), ...(b.advances || [])],
    advancesByPerson: [...personMap.values()].sort((x, y) => y.total - x.total),
    expenses: [...(a.expenses || []), ...(b.expenses || [])],
    shifts: [...(a.shifts || []), ...(b.shifts || [])],
    days,
  };
};

export const mergeItemsRows = (itemsA, restaurantA, itemsB, restaurantB) => {
  const tag = (list, rest) => (list || []).map((it) => ({ ...it, restaurant: rest || it.restaurant || '' }));
  const rows = [...tag(itemsA, restaurantA), ...tag(itemsB, restaurantB)];
  rows.sort((x, y) => (x.code ?? Infinity) - (y.code ?? Infinity) || String(x.name || '').localeCompare(String(y.name || '')));
  return rows;
};

export const mergeChannels = (channelsA, restaurantA, channelsB, restaurantB) => {
  const hasA = (channelsA || []).length > 0;
  const hasB = (channelsB || []).length > 0;
  const both = hasA && hasB;
  const tag = (chs, rest) => (chs || []).map((c) => {
    const r = rest || c.restaurant || '';
    return { ...c, restaurant: r, label: both && r ? `${r} — ${c.label}` : c.label };
  });
  return [...tag(channelsA, restaurantA), ...tag(channelsB, restaurantB)];
};

export const POS_PAYS = [['cash', '💵 كاش'], ['visa', '💳 فيزا'], ['instapay', '📱 انستا باي'], ['wallet', '👛 محفظة']];

export const cashPartOf = (o) => {
  if (Array.isArray(o?.paymentSplit) && o.paymentSplit.length) return o.paymentSplit.filter(p => p.method === 'cash').reduce((a, p) => a + (Number(p.amount) || 0), 0);
  return o?.paymentMethod === 'cash' ? (Number(o.grandTotal) || 0) : 0;
};

export const payText = (o) => (Array.isArray(o?.paymentSplit) && o.paymentSplit.length)
  ? o.paymentSplit.map(p => `${PAY_LABELS[p.method] || p.method} ${p.amount}`).join(' + ')
  : (PAY_LABELS[o?.paymentMethod] || o?.paymentMethod || '');

export const splitLeft = (rows, total) => Math.round((Number(total) - rows.reduce((s, r) => s + (Number(r.amount) || 0), 0)) * 100) / 100;

export const splitError = (rows, total) => {
  if (rows.length < 2) return 'اختار طريقتين دفع على الأقل';
  const ms = rows.map(r => r.method);
  if (new Set(ms).size !== ms.length) return 'طريقة الدفع متكررة، اختار طرق مختلفة';
  if (rows.some(r => !(Number(r.amount) > 0))) return 'اكتب مبلغ لكل طريقة دفع';
  const left = splitLeft(rows, total);
  if (left !== 0) return left > 0 ? `لسه ناقص ${left} ج في التقسيم` : `التقسيم زيادة ${-left} ج عن الإجمالي`;
  return '';
};

export const readPosPresets = () => {
  try {
    const a = JSON.parse(localStorage.getItem('bahbahPosDiscounts'));
    if (Array.isArray(a) && a.length) return a.map(Number).filter(n => n > 0 && n <= 100).slice(0, 8);
  } catch (e) {}
  return [10, 15, 20, 30];
};

export const posGroupsOf = (item) => {
  let groups = [...(item.modifierGroups || [])];
  if (groups.length === 0 && (item.sizes?.length > 0 || item.addons?.length > 0)) {
    if (item.sizes?.length > 0) groups.push({ name: 'اختر الحجم', min: 1, max: 1, options: item.sizes });
    if (item.addons?.length > 0) groups.push({ name: 'الإضافات الاختيارية', min: 0, max: item.addons.length, options: item.addons });
  }
  return groups;
};