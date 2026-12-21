import React, { useEffect, useRef, useState, lazy, Suspense } from 'react';
import { Link, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { API_BASE, OFFLINE_SHIFT_KEY, RESTAURANT_PHONE, dayTime, deliveryEtaOf, getDiscountedPrice, isEgMobile, money, normalizeEgPhoneInput, offlineReadJson, playChatSound, stripMoney, translations, unlockChatAudio } from './shared';

// شاشات الموظفين بتتحمل عند الطلب بس (React.lazy) — العميل مش بينزّلها مع الباندل الأساسي
const CashierDashboard = lazy(() => import('./staff/CashierDashboard'));
const AdminDashboard = lazy(() => import('./staff/AdminPanel'));
const CampaignReportsPage = lazy(() => import('./staff/CampaignReports'));
const AccountantPage = lazy(() => import('./staff/AccountantPage'));
// ================= Service Worker — حفظ شكل صفحة الكاشير (app shell) عشان تفتح من غير نت =================
// بيسجّل sw.js مرة واحدة عند تحميل الصفحة. لو التسجيل فشل (متصفح قديم أو الصفحة مش https/localhost)
// التطبيق بيكمل شغال زي ما هو بالظبط — الأوفلاين والطابور والـ OF-001 زي ما هم.
(function registerPosServiceWorker() {
  try {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    if (!window.isSecureContext && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') return;
    const register = () => { try { navigator.serviceWorker.register('/sw.js').catch(() => {}); } catch {} };
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register);
  } catch {}
})();







const WHATSAPP_NUMBER = '201042281510';
//
// ================= الدخول والجلسات (كاشير / أدمن) =================






// جلسة العميل ("طلباتي") — مفتاح منفصل تماماً عن جلسة الكاشير/الأدمن
const CUSTOMER_SESSION_KEY = 'bahbahCustomerSession';
const readCustomerSession = () => {
  try { return JSON.parse(localStorage.getItem(CUSTOMER_SESSION_KEY)) || null; }
  catch { return null; }
};
const saveCustomerSession = (session) => {
  try { localStorage.setItem(CUSTOMER_SESSION_KEY, JSON.stringify(session)); } catch {}
};
const clearCustomerSession = () => {
  try { localStorage.removeItem(CUSTOMER_SESSION_KEY); } catch {}
};

// طلبات سابقة من غير دخول: أرقام الأوردرات المحفوظة في المتصفح + آخر رقم تليفون اتكتب
// (أرقام أوردرات بس — مفيش عنوان ولا أي بيانات عميل بتتخزن هنا)
const MY_ORDER_IDS_KEY = 'myOrderIds';
const MY_PHONE_KEY = 'myPhone';
const readMyOrderIds = () => {
  try { const v = JSON.parse(localStorage.getItem(MY_ORDER_IDS_KEY)); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; }
  catch { return []; }
};
const saveMyOrderId = (orderId) => {
  try {
    const id = String(orderId || '').trim();
    if (!id) return;
    const list = [id, ...readMyOrderIds().filter((x) => x !== id)].slice(0, 20);
    localStorage.setItem(MY_ORDER_IDS_KEY, JSON.stringify(list));
  } catch {}
};
const readMyPhone = () => {
  try { return localStorage.getItem(MY_PHONE_KEY) || ''; } catch { return ''; }
};
const saveMyPhone = (phone) => {
  try { if (phone) localStorage.setItem(MY_PHONE_KEY, phone); } catch {}
};

// توكن شات الضيف ("كول سنتر") — مفتاح منفصل تماماً عن جلسة الكاشير وجلسة العميل
const CHAT_SESSION_KEY = 'bahbahChat';
const readChatSession = () => {
  try { return JSON.parse(localStorage.getItem(CHAT_SESSION_KEY)) || null; }
  catch { return null; }
};
const saveChatSession = (session) => {
  try { localStorage.setItem(CHAT_SESSION_KEY, JSON.stringify(session)); } catch {}
};

// جلسة المحاسب — مفتاح منفصل تماماً عن جلسة الكاشير/الأدمن وجلسة العميل والشات




// نفس قواعد الرقم السري في السيرفر: 4-6 أرقام، ونرفض السهل التخمين
const isWeakCustomerPin = (p) => {
  const s = String(p || '');
  if (!/^\d{4,6}$/.test(s)) return true;
  if (/^(\d)\1+$/.test(s)) return true;
  return ['1234', '4321', '0000', '12345', '54321', '123456', '654321'].includes(s);
};

// صوت رسايل الشات (WebAudio — نغمة مختلفة تماماً عن جرس الأوردرات، وتشتغل بعد أول تفاعل مع الصفحة)





// ================= وضع الأوفلاين (شاشة الكاشير / POS) =================
// المنيو والأسعار والمناطق بيتخزنوا في المتصفح وبيتحدثوا كل ما النت موجود.
// الأوردرات الأوفلاين بتتخزن في البرنامج المحلي على جهاز الكاشير (SQLite عبر
// cashier-bridge على http://127.0.0.1:3791) فمبتضيعش لو المتصفح اتقفل أو اتمسح.
// لو البرنامج مش شغال، الأوردر بيتحفظ في المتصفح بس وبيطلع تحذير واضح.







 // إعادة محاولة الرفع كل 60 ثانية





// كاش المنيو: بيتكتب مع كل تحميل ناجح والنت موجود، وبيتقرأ لما النت يفصل


// عملاء محفوظين محلياً (من عمليات بحث نجحت والنت موجود)



// أكواد خصم اتأكد منها قبل كده والنت موجود (الكود + قيمة الأوردر اللي اتأكد عليها)



// الوردية المفتوحة وقت ضرب الأوردر (عشان الرفع يربطه بالوردية الصح حتى لو اتقفلت)

const readOfflineShift = () => offlineReadJson(OFFLINE_SHIFT_KEY, null);
// طابور المتصفح (احتياطي بس لو البرنامج المحلي مش شغال)


// رقم مؤقت احتياطي في المتصفح (نفس صيغة البرنامج: OF-001 من أول اليوم لكل مطعم)

// البرنامج المحلي (مهلة قصيرة عشان لو مش شغال منستناش)


// محرك مزامنة الأوفلاين لشاشة الكاشير: بيحدد النت بنبضة خفيفة على السيرفر
// (مش navigator.onLine بس)، وبيرفع الأوردرات المستنية بالترتيب (الأقدم الأول)
// كل 60 ثانية لحد ما تترفع كلها.












// عرض الخصم على الأوردر: "10%" أو "60 ج" حسب نوعه

// ================= الترجمة العربية للمنيو =================
// الأولوية: حقل عربي مكتوب في قاعدة البيانات (nameAr / descriptionAr) — لو فاضي،
 // نستخدم القاموس اللي تحت (مترجم من المنيو الحي بتاريخ 2026-11-19 — 55 صنف + 10 أقسام) —
// لو مفيش ترجمة خالص، نرجع للاسم الإنجليزي الأصلي عشان مفيش حاجة تظهر فاضية.
// القاموس مفتاحه الاسم الإنجليزي بعد التطبيع (trim + lowercase) لأن الأسماء في
// قاعدة البيانات فيها مسافات وحروف كبيرة/صغيرة مش ثابتة (مثال: "Mush Bun " و "Cheezy BOOM").
// دي شاشات العميل بس — الكاشير والمطبخ والأوردرات والواتساب بيفضلوا بالإنجليزي الأصلي.
const normMenuKey = (v) => String(v || "").trim().toLowerCase();
const ARABIC_CATEGORY_NAMES = {"smash burger": "سماش برجر", "chicken sandwiches": "ساندوتشات فراخ", "combo": "كومبو", "meals": "وجبات", "chicken tender nashville": "تشيكن تندر ناشفيل", "mac n' cheese": "ماك أند تشيز", "fries": "بطاطس", "appetizers": "مقبلات", "beverages": "مشروبات", "sauces": "صوصات"};
const ARABIC_ITEM_NAMES = {"secret sauce": "سيكريت صوص", "secret sauce combo": "سيكريت صوص كومبو", "3 pieces tender": "3 قطع تندر", "mac n' cheese": "ماك أند تشيز", "secret sauce meal": "وجبة سيكريت صوص", "fries": "بطاطس", "coleslaw": "كول سلو", "v cola": "في كولا", "mush bun": "مش بَن", "coco x": "كوكو إكس", "5 pieces tender": "5 قطع تندر", "beef mac n' cheese": "ماك أند تشيز باللحم", "cheezy boom combo": "تشيزي بوم كومبو", "cheezy boom meal": "وجبة تشيزي بوم", "cheese fries": "بطاطس بالجبنة", "toast": "توست", "v cola diet": "في كولا دايت", "coco sauce": "صوص كوكو", "cheezy boom": "تشيزي بوم", "coco fire": "كوكو فاير", "8 nashville": "8 قطع تندر ناشفيل", "chicken mac n' cheese": "ماك أند تشيز بالفراخ", "mush bun combo": "مش بَن كومبو", "mush bun meal": "وجبة مش بَن", "pickles": "مخلل", "water": "مياه", "cheese sauce": "صوص جبنة", "beef fries": "بطاطس باللحم", "texas boom": "تكساس بوم", "bahbah roll": "رول بحبح", "texas boom combo": "تكساس بوم كومبو", "texas boom meal": "وجبة تكساس بوم", "mozzarella sticks": "أصابع موتزاريلا", "texas sauce": "صوص تكساس", "coco fries": "بطاطس كوكو", "mini coco": "ميني كوكو", "ranch sauce": "صوص رانش", "cheesy coco": "تشيزي كوكو", "cheesy coco combo": "تشيزي كوكو كومبو", "cheesy coco meal": "وجبة تشيزي كوكو", "coco x meal": "وجبة كوكو إكس", "ketchup sauce": "صوص كاتشب", "كومبو": "كومبو", "coco x combo": "كوكو إكس كومبو", "coco fire meal": "وجبة كوكو فاير", "hot honey sauce": "صوص هوت هوني", "coco fire combo": "كوكو فاير كومبو", "bahbah roll meal": "وجبة رول بحبح", "brown sauce": "صوص بني", "bahbah roll combo": "رول بحبح كومبو", "double meal": "وجبة دبل", "bbq sauce": "صوص باربكيو", "tender meal": "وجبة تندر", "mayonnaise sauce": "صوص مايونيز"};
const ARABIC_ITEM_DESCRIPTIONS = {"secret sauce|smash burger": "عيش بريوش - لحم سماش - شريحة جبنة - صوص بحبح - مخلل - خس", "secret sauce combo|combo": "سيكريت بحبح + بطاطس + في كولا", "3 pieces tender|chicken tender nashville": "3 قطع تندر جامبو - توست - كول سلو - صوص كوكو", "secret sauce meal|meals": "1 ساندوتش بحبح - 1 تندر - كول سلو - بطاطس - صوص كوكو + في كولا", "mush bun|smash burger": "عيش بريوش - لحم سماش - صوص بني - مشروم طازة - شريحة جبنة - خس", "coco x|chicken sandwiches": "عيش بريوش - صدور فراخ مقلية - صوص بحبح - مخلل - كول سلو", "5 pieces tender|chicken tender nashville": "5 قطع تندر جامبو - صوص كوكو - كول سلو - توست", "cheezy boom combo|combo": "تشيزي بوم + بطاطس + في كولا", "cheezy boom meal|meals": "ساندوتش تشيزي - 1 تندر - كول سلو - بطاطس - صوص كوكو + في كولا", "toast|appetizers": "1 توست", "cheezy boom|smash burger": "عيش بريوش - لحم سماش - شريحة جبنة - صوص جبنة - أصابع موتزاريلا - مخلل - خس", "coco fire|chicken sandwiches": "عيش بريوش - صدور فراخ مقلية - صوص سريراتشا بالمايونيز - مخلل - خس", "8 nashville|chicken tender nashville": "8 قطع تندر جامبو - صوص كوكو - كول سلو - توست", "mush bun combo|combo": "مش بَن + بطاطس + في كولا", "mush bun meal|meals": "ساندوتش مشروم - 1 تندر - كول سلو - بطاطس - صوص كوكو + في كولا", "texas boom|smash burger": "عيش بريوش - لحم سماش - صوص تكساس - خس - شريحة جبنة - مخلل", "texas boom combo|combo": "تكساس بوم + بطاطس + في كولا", "texas boom meal|meals": "ساندوتش تكساس - 1 تندر - كول سلو - بطاطس - صوص كوكو + في كولا", "cheesy coco|chicken sandwiches": "عيش بريوش - صدور فراخ مقلية - صوص جبنة - مخلل - خس", "cheesy coco combo|combo": "تشيزي كوكو + بطاطس + في كولا", "cheesy coco meal|meals": "ساندوتش فراخ تشيزي - 1 تندر - بطاطس - صوص كوكو - كول سلو + في كولا", "coco x meal|meals": "ساندوتش كوكو إكس - 1 تندر جامبو - بطاطس - صوص كوكو - كول سلو + في كولا", "coco x combo|combo": "كوكو إكس + بطاطس + في كولا", "coco fire meal|meals": "ساندوتش كوكو فاير - 1 تندر جامبو - بطاطس - صوص كوكو - كول سلو + في كولا", "coco fire combo|combo": "كوكو فاير + بطاطس + في كولا", "bahbah roll meal|meals": "ساندوتش رول تورتيلا - 1 تندر جامبو - بطاطس - صوص كوكو - كول سلو + في كولا", "bahbah roll combo|combo": "رول بحبح + بطاطس + في كولا", "double meal|meals": "2 ساندوتش (كوكو إكس + سيكريت بحبح) - 2 بطاطس - 2 صوص - 2 كول سلو", "tender meal|meals": "3 قطع تندر جامبو - بطاطس - توست - صوص كوكو - كول سلو + في كولا"};
const ARABIC_MODIFIER_GROUP_NAMES = {"sandwich": "ساندوتش", "burger level": "حجم البرجر", "with out": "بدون", "spice level": "درجة الحراقة", "nashville oil": "زيت ناشفيل", "nashville": "ناشفيل", "tender": "تندر", "make it": "إضافة"};
const ARABIC_MODIFIER_OPTION_NAMES = {"original": "عادي", "hot": "حار", "x hot": "حار جداً", "single": "سنجل", "double": "دبل", "triple": "تريبل", "double burger": "برجر دبل", "triple burger": "برجر تريبل", "no cheese": "بدون جبنة", "no pickles": "بدون مخلل", "no lettuce": "بدون خس", "no sauce": "بدون صوص", "no coleslaw": "بدون كول سلو", "mild": "خفيف", "medium": "وسط", "extra hot": "إكسترا حار", "nashville oil": "زيت ناشفيل", "no nashville oil": "بدون زيت ناشفيل", "original tender": "تندر عادي", "spicy tender": "تندر حار", "3 mozzarella sticks": "3 أصابع موتزاريلا"};
const pickArText = (en, ar, dict) => {
  const s = String(ar || "").trim();
  if (s) return s;
  return (dict && dict[normMenuKey(en)]) || "";
};
const itemNameAr = (item, lang) => {
  if (!item) return "";
  if (lang !== "ar") return item.name || "";
  return pickArText(item.name, item.nameAr, ARABIC_ITEM_NAMES) || item.name || "";
};
const itemDescAr = (item, lang) => {
  if (!item) return "";
  if (lang !== "ar") return item.description || "";
  const db = String(item.descriptionAr || "").trim();
  if (db) return db;
  const byCat = ARABIC_ITEM_DESCRIPTIONS[normMenuKey(item.name) + "|" + normMenuKey(item.category)];
  return byCat || ARABIC_ITEM_DESCRIPTIONS[normMenuKey(item.name)] || item.description || "";
};
const catNameAr = (cat, lang) => {
  if (!cat) return "";
  if (lang !== "ar") return cat.name || "";
  return pickArText(cat.name, cat.nameAr, ARABIC_CATEGORY_NAMES) || cat.name || "";
};
const groupNameAr = (group, lang) => {
  if (!group) return "";
  const fixName = (n) => {
    const s = (n || "").trim();
    return s.toLowerCase() === "with out" ? "Without" : s;
  };
  if (lang !== "ar") return fixName(group.name);
  return pickArText(group.name, group.nameAr, ARABIC_MODIFIER_GROUP_NAMES) || fixName(group.name);
};
const optNameAr = (opt, lang) => {
  if (!opt) return "";
  if (lang !== "ar") return opt.name || "";
  return pickArText(opt.name, opt.nameAr, ARABIC_MODIFIER_OPTION_NAMES) || opt.name || "";
};
// صورة الصنف: لو مفيش صورة أو الصورة placeholder.com اعتبرها فاضية واعرض الصورة المحلية.
const itemImg = (img) => (img && !String(img).includes('via.placeholder.com')) ? img : '/item-placeholder.jpg';
// نص الاختيارات المحفوظ في الأوردر/السلة إنجليزي ("Group: Option (+5 ج)") —
// دي للعرض بس: نترجم اسم الخيار (stripMoney بيشيل اسم المجموعة والسعر أصلاً).
const localizeModifierOption = (text, lang) => {
  if (lang !== "ar") return stripMoney(text);
  return optNameAr({ name: stripMoney(text) }, lang);
};



// ================= تتبع مصدر الزيارة (UTM) =================
const ATTR_KEY = 'bahbahAttribution';
const captureAttribution = () => {
  try {
    const p = window.location.pathname;
    if (p === '/pos' || p === '/cashier' || p === '/secret-admin-dashboard' || p === '/reports' || p === '/accountant') return;
    const q = new URLSearchParams(window.location.search);
    const get = (k) => (q.get(k) || '').trim();
    const hasUtm = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid'].some(k => get(k));
    let ref = '';
    try { if (document.referrer && new URL(document.referrer).host !== window.location.host) ref = new URL(document.referrer).host; } catch (e) {}
    let old = null;
    try { old = JSON.parse(localStorage.getItem(ATTR_KEY)); } catch (e) {}
    const fresh = old && old.at && (Date.now() - old.at) < 30 * 86400000;
    if (hasUtm) {
      const rec = {
        source: get('utm_source') || (get('fbclid') ? 'facebook' : ''), medium: get('utm_medium'), campaign: get('utm_campaign'),
        content: get('utm_content'), term: get('utm_term'), fbclid: get('fbclid'), landingPage: p, referrer: ref, at: Date.now()
      };
      localStorage.setItem(ATTR_KEY, JSON.stringify(rec));
    } else if (!fresh) {
      localStorage.setItem(ATTR_KEY, JSON.stringify({ source: ref ? 'referral' : 'direct', landingPage: p, referrer: ref, at: Date.now() }));
    }
  } catch (e) {}
};
const readAttribution = () => {
  try {
    const a = JSON.parse(localStorage.getItem(ATTR_KEY));
    if (!a) return undefined;
    const { at, ...rest } = a;
    return rest;
  } catch (e) { return undefined; }
};


// ================= رقم التليفون: تنضيف + كشف الأرقام الوهمية =================

// تطبيع رقم مكتوب/ملصوق: +20 أو 0020 تتحول لـ 01 قبل القصّ لـ 11 رقم


const isFakeEgPhone = (p) => {
  if (!isEgMobile(p)) return false;
  const tail = p.slice(3);
  return /^(\d)\1+$/.test(tail) || /(\d)\1{6,}/.test(p) || '01234567890123456789'.includes(tail) || '98765432109876543210'.includes(tail) || /^(\d{2})\1{3}$/.test(tail) || /^(\d{4})\1$/.test(tail);
};
const mapsLinkOf = (loc) => `https://www.google.com/maps?q=${Number(loc.lat).toFixed(6)},${Number(loc.lng).toFixed(6)}`;

// ================= Meta Pixel: تتبع الأحداث =================
// بيبعت الحدث لفيسبوك (لو البكسل متحمل). مفيش أي بيانات شخصية بتتبعت (لا اسم ولا تليفون ولا عنوان).
// event_id واحد مولّد في المتصفح لكل حدث — بيتبعت للمتصفح (fbq) والسيرفر (CAPI) بنفس القيمة عشان ميتا تدمجهم ومتعدهمش مرتين.
const track = (event, data, eventId) => {
  try {
    const id = eventId || newEventId();
    if (window.fbq) window.fbq('track', event, data, { eventID: id });
    sendPixelToServer(event, id, data);
  } catch (e) {}
};
const newEventId = () => {
  try {
    if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
  } catch (e) {}
  return 'ev-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
};
const getPixelCookie = (name) => {
  try {
    const m = document.cookie.match(new RegExp('(?:^|; )' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '=([^;]*)'));
    return m ? decodeURIComponent(m[1]) : '';
  } catch (e) { return ''; }
};
// يبعت نسخة الحدث للسيرفر (CAPI) بنفس event_id — fire-and-forget، ومبيشتغلش من localhost
const sendPixelToServer = (eventName, eventId, customData) => {
  try {
    const host = window.location.hostname || '';
    if (host === 'localhost' || host === '127.0.0.1') return;
    fetch(`${API_BASE}/api/pixel/event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventName, eventId, fbp: getPixelCookie('_fbp'), fbc: getPixelCookie('_fbc'), fbclid: (readAttribution() || {}).fbclid || '', customData: customData || undefined, eventSourceUrl: window.location.href }),
    }).catch(() => {});
  } catch (e) {}
};
// Purchase من المتصفح بعد حفظ الأوردر — بنفس eventID بتاع السيرفر (purchase_<orderId>)
// عشان ميتا تدمج نسخة المتصفح ونسخة CAPI وتعدّها مرة واحدة، ويظهر فورًا في Test Events.
// بيتبعت fbq بس (مش /api/pixel/event — السيرفر بيرفض Purchase من العميل وبيبعته هو CAPI).
// مرة واحدة لكل أوردر: بنحفظ رقم الأوردر في localStorage عشان الريفريش/إعادة المحاولة متكررش الحدث.
const PURCHASE_FIRED_KEY = 'bahbahPurchaseFired';
const trackPurchaseOnce = (order) => {
  try {
    const orderId = String(order?.orderId || '');
    if (!orderId) return;
    let fired = [];
    try { fired = JSON.parse(localStorage.getItem(PURCHASE_FIRED_KEY)) || []; } catch (e) {}
    if (!Array.isArray(fired)) fired = [];
    if (fired.includes(orderId)) return;
    const items = Array.isArray(order.items) ? order.items : [];
    const data = {
      value: Number(order.grandTotal) || 0,
      currency: 'EGP',
      content_type: 'product',
      content_ids: items.map((it) => String(it.itemId || it._id || '')).filter(Boolean),
      num_items: items.reduce((sum, it) => sum + (Number(it.quantity) || 0), 0),
      order_id: orderId,
    };
    let tries = 0;
    const fire = () => {
      try {
        if (window.fbq) {
          window.fbq('track', 'Purchase', data, { eventID: `purchase_${orderId}` });
          try { localStorage.setItem(PURCHASE_FIRED_KEY, JSON.stringify([...fired, orderId].slice(-50))); } catch (e) {}
        } else if (++tries <= 10) {
          setTimeout(fire, 500);
        }
      } catch (e) {}
    };
    fire();
  } catch (e) {}
};

// ================= مواعيد الطلب (فتح / قفل) =================
const fmtTime = (hhmm) => {
  const [h, m] = String(hhmm || '00:00').split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'م' : 'ص'}`;
};

const useStoreStatus = () => {
  const [status, setStatus] = useState(null);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const r = await fetch(`${API_BASE}/api/store-status`, { cache: 'no-store' });
        const d = await r.json();
        if (alive) setStatus(d);
      } catch (e) {}
    };
    load();
    const t = setInterval(load, 60000);
    const onVis = () => { if (!document.hidden) load(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { alive = false; clearInterval(t); document.removeEventListener('visibilitychange', onVis); };
  }, []);
  return status;
};

// شريط «قفلنا دلوقتي»: سطر واحد قصير بس (من غير القمر المكرر — الرسالة نفسها فيها قمر)
const StoreClosedBanner = ({ status, lang }) => {
  if (!status || status.isOpen) return null;
  return (
    <div className="bg-gradient-to-l from-[#8d1710] via-[#ef321b] to-[#8d1710] text-white text-center px-4 py-2 text-sm font-black leading-snug whitespace-nowrap overflow-x-auto scrollbar-none">
      🌙 {lang === 'en' ? "We're closed now" : 'قفلنا دلوقتي'}
    </div>
  );
};

// رسالة القفل الكاملة (صفحة السلة): الإنجليزي ترجمة للرسالة الافتراضية بس، والرسالة المخصصة بتظهر زي ما هي
const closedMsgForLang = (msg, lang) => {
  if (lang !== 'en') return msg || '';
  if (!msg) return "We're closed now";
  if (msg.includes('قفلنا دلوقتي')) return "We're closed now — we'll reopen in the morning, see you at Bahbah Burger!";
  return msg;
};

// زراير سريعة في شاشة الكاشير


// لوحة الأدمن: المواعيد ورسالة القفل


// ================= عدّاد الكمية على كارت الصنف (بدل علامة +) =================
const CardQty = ({ item, cart, setCart, soldOut }) => {
  const count = (cart || []).filter(c => String(c._id) === String(item._id)).length;
  const hasOptions = (item.modifierGroups?.length > 0) || (item.sizes?.length > 0) || (item.addons?.length > 0);
  const box = "w-11 h-11 flex items-center justify-center shrink-0";

  if (soldOut) return <span className={`${box} rounded-full border border-[var(--bb-border)] text-base`}>⛔</span>;

  if (count === 0) {
    return <span className={`${box} rounded-full bg-[#FF4500] text-white text-2xl font-black shadow-lg shadow-orange-500/30 group-hover:bg-[#E03D00] transition active:scale-90`}>+</span>;
  }

  // صنف له اختيارات (حجم/إضافات): نعرض العدد بس، والدوس على الكارت يفتح الاختيارات ويضيف نسخة تانية
  if (hasOptions) {
    return (
      <span className="flex items-center gap-1.5 shrink-0" title="موجود في السلة">
        <span key={count} className="anim-pop bg-[#FF4500] text-white font-black text-xs sm:text-sm px-2 h-11 flex items-center justify-center min-w-[2.75rem] rounded-full shadow-lg shadow-orange-500/30">✓ {count}</span>
      </span>
    );
  }

  const stop = (e) => { e.stopPropagation(); e.preventDefault(); };
  const inc = (e) => {
    stop(e);
    track('AddToCart', { content_name: item.name, content_ids: [String(item._id)], content_type: 'product', value: getDiscountedPrice(item.price, item.discount), currency: 'EGP' });
    setCart([...cart, { ...item, cartId: Date.now() + Math.random(), price: getDiscountedPrice(item.price, item.discount) }]);
  };
  const dec = (e) => {
    stop(e);
    let idx = -1;
    for (let i = cart.length - 1; i >= 0; i--) { if (String(cart[i]._id) === String(item._id)) { idx = i; break; } }
    if (idx !== -1) { const next = [...cart]; next.splice(idx, 1); setCart(next); }
  };

  return (
    <span className="flex items-center rounded-full border border-[#FF4500] bg-[#FF4500]/10 overflow-hidden shrink-0" onClick={stop}>
      <span role="button" tabIndex={0} onClick={dec} className="w-11 h-11 flex items-center justify-center text-xl font-black text-[var(--bb-text)] hover:bg-[#FF4500] hover:text-white cursor-pointer select-none transition active:scale-90">−</span>
      <span key={count} className="min-w-[2rem] text-center font-black text-base text-[var(--bb-text)] anim-pop">{count}</span>
      <span role="button" tabIndex={0} onClick={inc} className="w-11 h-11 flex items-center justify-center text-xl font-black text-[var(--bb-text)] hover:bg-[#FF4500] hover:text-white cursor-pointer select-none transition active:scale-90">+</span>
    </span>
  );
};

// ================= وصف الصنف في الكارت: سطرين + زر «المكونات» يفتح الوصف كامل =================
const ItemDesc = ({ text, lang }) => {
  const [open, setOpen] = useState(false);
  if (!text) return null;
  const long = text.length > 60;
  return (
    <div>
      <p className={`text-[13px] text-[var(--bb-muted)] mt-1 sm:mt-2 leading-relaxed ${open ? '' : 'line-clamp-2'} min-h-[32px] sm:min-h-[40px]`}>{text}</p>
      {long && (
        <span role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); e.preventDefault(); setOpen(!open); }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(!open); } }} className="inline-block text-[11px] sm:text-xs text-[var(--bb-accent)] font-bold mt-0.5 underline underline-offset-2 cursor-pointer">
          {open ? (lang === 'en' ? 'Show less' : 'أقل') : (lang === 'en' ? 'Ingredients' : 'المكونات')}
        </span>
      )}
    </div>
  );
};

// ================= كارت الصنف (شبكة: الرئيسية / العروض / معاينة المنيو) =================
const ItemCard = ({ item, lang, handleOpenItemDetails, cart, setCart }) => {
  const basePrice = item.price > 0 ? item.price : (item.modifierGroups?.[1]?.options?.[0]?.price || 0);
  const price = getDiscountedPrice(basePrice, item.discount);
  const soldOut = item.available === false;
  const curr = lang === 'en' ? 'EGP' : 'ج.م';
  return (
    <article className={`anim-rise hover:-translate-y-1 bg-[var(--bb-surface)] border border-[var(--bb-border)] hover:border-[var(--bb-accent)] transition group flex flex-col overflow-hidden rounded-2xl ${soldOut ? 'opacity-60' : ''}`}>
      <button onClick={() => handleOpenItemDetails(item)} disabled={soldOut} className={`w-full text-left flex flex-col h-full ${soldOut ? 'cursor-not-allowed' : ''}`} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
        <div className="relative aspect-[4/3] overflow-hidden bg-[var(--bb-surface2)] shrink-0 w-full">
          {soldOut && <span className="absolute top-2 right-2 z-20 bg-red-600 text-white px-2 py-0.5 text-[10px] sm:text-xs font-black rounded-full">⛔ {lang === 'en' ? 'Sold out' : 'غير متاح'}</span>}
          {item.discount > 0 && <span className="absolute top-2 left-2 z-10 bg-[#FF4500] text-white px-3 py-1 text-xs sm:text-sm font-black shadow-lg rounded-full">{lang === 'en' ? `${item.discount}% OFF` : `خصم ${item.discount}%`}</span>}
          <img src={itemImg(item.image)} alt={itemNameAr(item, lang)} loading="lazy" decoding="async" className={`w-full h-full object-cover group-hover:scale-105 transition duration-500 ${soldOut ? 'grayscale' : ''}`} />
        </div>
        <div className="p-3 sm:p-4 flex flex-col flex-1 justify-between w-full">
          <div>
            <h3 className="text-sm sm:text-lg font-black text-[var(--bb-text)] truncate">{itemNameAr(item, lang)}</h3>
            <ItemDesc text={itemDescAr(item, lang)} lang={lang} />
          </div>
          <div className="flex items-center justify-between gap-2 mt-3 flex-wrap">
            <div className="text-[var(--bb-accent)] text-sm sm:text-xl font-black whitespace-nowrap" dir="ltr">
              {item.discount > 0 && basePrice > 0 ? (
                <span className="flex items-center gap-2">
                  <span>{lang === 'en' ? 'From' : 'من'} {price} {curr}</span>
                  <span className="text-xs sm:text-sm text-[var(--bb-muted)] line-through font-bold">{basePrice}</span>
                </span>
              ) : `${lang === 'en' ? 'From' : 'من'} ${basePrice} ${curr}`}
            </div>
            <CardQty item={item} cart={cart} setCart={setCart} soldOut={soldOut} />
          </div>
        </div>
      </button>
    </article>
  );
};

// ================= صف الصنف (صفحة المنيو): صورة + اسم + سعر + زر + =================
const ItemRow = ({ item, lang, handleOpenItemDetails, cart, setCart }) => {
  const basePrice = item.price > 0 ? item.price : (item.modifierGroups?.[1]?.options?.[0]?.price || 0);
  const price = getDiscountedPrice(basePrice, item.discount);
  const soldOut = item.available === false;
  const curr = lang === 'en' ? 'EGP' : 'ج.م';
  return (
    <article className={`bg-[var(--bb-surface)] border border-[var(--bb-border)] hover:border-[var(--bb-accent)] transition group rounded-2xl overflow-hidden ${soldOut ? 'opacity-60' : ''}`}>
      <button onClick={() => handleOpenItemDetails(item)} disabled={soldOut} className={`w-full flex gap-3 p-3 text-left ${soldOut ? 'cursor-not-allowed' : ''}`} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
        <span className="relative block w-24 h-24 sm:w-28 sm:h-28 shrink-0 rounded-xl overflow-hidden bg-[var(--bb-surface2)]">
          {item.discount > 0 && <span className="absolute top-1.5 left-1.5 z-10 bg-[#FF4500] text-white text-[10px] font-black px-2 py-0.5 rounded-full">-{item.discount}%</span>}
          <img src={itemImg(item.image)} alt={itemNameAr(item, lang)} loading="lazy" decoding="async" className={`w-full h-full object-cover ${soldOut ? 'grayscale' : ''}`} />
        </span>
        <span className="flex-1 min-w-0 flex flex-col justify-between py-0.5 text-start">
          <span className="block">
            <span className="block font-black text-[var(--bb-text)] text-base leading-snug truncate">{itemNameAr(item, lang)}</span>
            {itemDescAr(item, lang) ? <span className="block text-[var(--bb-muted)] text-xs leading-relaxed line-clamp-2 mt-0.5">{itemDescAr(item, lang)}</span> : null}
          </span>
          <span className="flex items-center justify-between gap-2 mt-2 flex-wrap">
            <span className="text-[var(--bb-accent)] font-black whitespace-nowrap" dir="ltr">
              {lang === 'en' ? 'From' : 'من'} {item.discount > 0 && basePrice > 0 ? price : basePrice} {curr}
              {item.discount > 0 && basePrice > 0 && <span className="text-xs text-[var(--bb-muted)] line-through font-bold ms-2">{basePrice}</span>}
            </span>
            <CardQty item={item} cart={cart} setCart={setCart} soldOut={soldOut} />
          </span>
        </span>
      </button>
    </article>
  );
};

// ================= صفحة العروض والخصومات (قسمين منفصلين) =================
// العروض: أصناف معلّمة «عرض» (isOffer) زي الوجبات المجمعة.
// الخصومات: أصناف عليها نسبة خصم بس ومش معلّمة عرض.
const OffersPage = ({ menuItems, lang, handleOpenItemDetails, cart, setCart }) => {
  const offers = (menuItems || []).filter(i => i.isOffer);
  const discounts = (menuItems || []).filter(i => (i.discount || 0) > 0 && !i.isOffer);
  const [tab, setTab] = useState('offers');
  const activeTab = tab === 'offers' && offers.length === 0 && discounts.length > 0 ? 'discounts'
    : tab === 'discounts' && discounts.length === 0 && offers.length > 0 ? 'offers' : tab;
  const list = activeTab === 'offers' ? offers : discounts;
  const tabBtn = (key, label, count) => (
    <button key={key} onClick={() => setTab(key)}
      className={`flex-1 sm:flex-none px-6 py-3 rounded-2xl font-black text-lg border transition ${activeTab === key
        ? 'bg-[var(--bb-accent)] text-white border-[var(--bb-accent)]'
        : 'bg-[var(--bb-surface)] text-[var(--bb-text)] border-[var(--bb-border)]'}`}>
      {label} <span className="text-sm opacity-80">({count})</span>
    </button>
  );
  return (
    <section className="min-h-screen">
      <div className="max-w-[1200px] mx-auto px-5 md:px-8 pt-10 md:pt-14 pb-40">
        <div className="text-[var(--bb-accent)] font-black italic text-xl">{lang === 'en' ? 'HOT DEALS' : 'عروض نار'}</div>
        <h1 className="text-4xl md:text-5xl font-black text-[var(--bb-text)] mt-1">{lang === 'en' ? 'Offers & Discounts' : 'العروض والخصومات'}</h1>
        <div className="flex gap-3 mt-6">
          {tabBtn('offers', lang === 'en' ? '🔥 Offers' : '🔥 العروض', offers.length)}
          {tabBtn('discounts', lang === 'en' ? '🏷️ Discounts' : '🏷️ الخصومات', discounts.length)}
        </div>
        <p className="mt-4 text-[var(--bb-muted)] font-bold">
          {activeTab === 'offers'
            ? (lang === 'en' ? 'Special bundles made for you.' : 'وجبات وعروض مجمعة معمولة عشانك.')
            : (lang === 'en' ? 'Discounted items — real prices, no tricks.' : 'أصناف بخصم حقيقي — أسعار حقيقية من غير لف ودوران.')}
        </p>
        {list.length === 0 ? (
          <div className="py-20 text-center text-[var(--bb-muted)] font-bold border border-[var(--bb-border)] rounded-2xl bg-[var(--bb-surface)] mt-8">
            {activeTab === 'offers'
              ? (lang === 'en' ? 'No offers right now.' : 'مفيش عروض دلوقتي.')
              : (lang === 'en' ? 'No discounts right now.' : 'مفيش خصومات دلوقتي.')}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5 mt-6">
            {list.map(item => <ItemCard key={item._id} item={item} lang={lang} handleOpenItemDetails={handleOpenItemDetails} cart={cart} setCart={setCart} />)}
          </div>
        )}
      </div>
    </section>
  );
};

// ================= الشريط السفلي (الرئيسية / المنيو / العروض / طلباتي / السلة) =================
const BottomBar = ({ lang, cart, hasOffers }) => {
  const loc = useLocation();
  const tabs = [
    { to: '/', label: lang === 'en' ? 'Home' : 'الرئيسية', icon: '🏠' },
    { to: '/menu', label: lang === 'en' ? 'Menu' : 'المنيو', icon: '🍔' },
    ...(hasOffers ? [{ to: '/offers', label: lang === 'en' ? 'Offers' : 'العروض', icon: '🔥' }] : []),
    { to: '/my-orders', label: lang === 'en' ? 'My Orders' : 'طلباتي', icon: '📋' },
    { to: '/cart', label: lang === 'en' ? 'Cart' : 'السلة', icon: '🛒', badge: (cart || []).length },
  ];
  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 md:hidden bg-[var(--bb-surface)] border-t border-[var(--bb-border)] shadow-[0_-4px_20px_rgba(0,0,0,0.08)]" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className={`grid ${hasOffers ? 'grid-cols-5' : 'grid-cols-4'}`}>
        {tabs.map(tab => {
          const active = loc.pathname === tab.to;
          return (
            <Link key={tab.to} to={tab.to} className={`relative flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-black min-h-[56px] justify-center ${active ? 'text-[#FF4500]' : 'text-[var(--bb-muted)]'}`}>
              <span className="text-xl leading-none relative">{tab.icon}{tab.badge > 0 && <span key={tab.badge} className="absolute -top-2 -right-2 bg-[#FF4500] text-white text-[10px] font-black min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center">{tab.badge}</span>}</span>
              {tab.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
};

// ================= 1. صفحة الرئيسية =================
const HomePage = ({ lang, siteSettings, menuItems, categories, handleOpenItemDetails, menuRef, cart, setCart, theme, offerItems, storeStatus, minPrice }) => {
  const t = translations[lang];
  const [selectedHomeCat, setSelectedHomeCat] = useState('');
  const isDark = theme === 'dark';

  useEffect(() => {
    if (categories.length > 0 && !selectedHomeCat) {
      const smashCat = categories.find(c => c.name.toLowerCase().includes('smash') || c.name.includes('سماش'));
      setSelectedHomeCat(smashCat ? smashCat.name : categories[0].name);
    }
  }, [categories, selectedHomeCat]);

  const scrollToMenu = () => {
    if (menuRef.current) menuRef.current.scrollIntoView({ behavior: 'smooth' });
  };

  const filteredHomeItems = menuItems.filter(item => item.category === selectedHomeCat).slice(0, 6);
  const smashItems = menuItems.filter(item => (item.category || '').toLowerCase().includes('smash') || (item.category || '').includes('سماش')).sort((a, b) => (a.order || 0) - (b.order || 0)).slice(0, 4);
  const bestItems = smashItems.length > 0 ? smashItems : menuItems.slice(0, 4);
  const offers = offerItems || [];
  const isAr = lang === 'ar';

  return (
    <div className="overflow-hidden">
      {/* ===== HERO: صورة نار كاملة العرض (نفس الشكل في الفاتح والداكن) ===== */}
      <section className="relative overflow-hidden w-full" style={{ minHeight: '85vh', background: isDark ? '#0E0E0E' : '#2A1206' }} dir="ltr">
        {/* الخلفية: صورة البرجر النارية — ديسكتوب فقط، كاملة العرض من غير كارت أو إطار */}
        <div className="absolute inset-0 hidden md:block bg-cover bg-no-repeat" style={{ backgroundImage: 'url(/hero-fire-clean.jpg)', backgroundPosition: 'right center' }} aria-hidden="true" />
        {/* تدرج داكن من الشمال (جهة النص) — ديسكتوب فقط، البرجر على اليمين باين كامل */}
        <div className="absolute inset-0 hidden md:block" style={{ background: isDark
          ? 'linear-gradient(to right, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.62) 45%, rgba(0,0,0,0.05) 78%)'
          : 'linear-gradient(to right, rgba(40,18,8,0.85) 0%, rgba(40,18,8,0.55) 45%, rgba(40,18,8,0.15) 78%), linear-gradient(rgba(40,18,8,0.25), rgba(40,18,8,0.25))' }} aria-hidden="true" />
        {/* صورة البرجر على الموبايل أول حاجة فوق، والنص تحتها */}
        <div className="relative md:hidden h-[280px] bg-cover bg-no-repeat" style={{ backgroundImage: 'url(/hero-fire-mobile.jpg)', backgroundPosition: 'center' }} aria-hidden="true" />

        <div className="relative z-10 w-full max-w-[1200px] mx-auto px-5 md:px-10 pt-10 md:pt-16 pb-8 md:pb-14 flex flex-col md:justify-center md:min-h-[85vh] text-left">
          <div className="max-w-[640px]">
            <div className="font-black tracking-[0.3em] text-[#FF4500] text-xs md:text-sm">BIGGER · JUICIER · HOTTER</div>
            <h1 className="bb-hero-title leading-[0.92] mt-3 origin-left" style={{ transform: 'rotate(-4deg)' }} dir="ltr">
              <span className="block text-white text-[56px] sm:text-[76px] md:text-[92px]" style={{ textShadow: '0 0 24px rgba(255,69,0,0.45), 0 8px 24px rgba(0,0,0,0.9)' }}>THE FIRE</span>
              <span className="block text-[#FF4500] text-[56px] sm:text-[76px] md:text-[92px]" style={{ textShadow: '0 0 24px rgba(255,69,0,0.45), 0 8px 24px rgba(0,0,0,0.9)' }}>IS HERE</span>
            </h1>
            <p className="mt-5 font-bold text-base md:text-lg text-white/95 text-left" dir="rtl">مش مجرد برجر .. ده بحبح!</p>
            <button onClick={scrollToMenu} dir={isAr ? 'rtl' : 'ltr'} className="mt-6 inline-flex items-center justify-center gap-3 bg-gradient-to-l from-[#FF4500] to-[#E03D00] hover:from-[#ff5a1f] hover:to-[#E03D00] text-white px-8 py-3.5 rounded-full font-black text-lg transition shadow-[0_12px_30px_rgba(255,69,0,0.45)] cursor-pointer active:scale-[0.98]">
              {lang === 'en' ? 'Order your food now' : 'اطلب اكلتك دلوقتي'}<span className="text-xl leading-none">→</span>
            </button>
          </div>
        </div>
      </section>

      {/* ===== الشريط الأحمر: BIGGER · JUICIER · HOTTER ===== */}
      <div className="relative bg-gradient-to-l from-[#E03D00] via-[#FF4500] to-[#E03D00] overflow-hidden flex items-center h-14">
        <div className="whitespace-nowrap flex items-center gap-10 text-white italic font-black text-xl md:text-2xl animate-[bahbah-marquee_22s_linear_infinite]">
          {Array.from({ length: 4 }).map((_, i) => (
            <React.Fragment key={i}>
              {siteSettings.logoImage ? <img src={siteSettings.logoImage} alt="" className="h-8 w-auto object-contain" /> : <span>BAHBAH</span>}
              <span>♛</span><span>BIGGER</span><span>·</span><span>JUICIER</span><span>·</span><span>HOTTER</span><span>♛</span>
            </React.Fragment>
          ))}
        </div>
      </div>

      <div ref={menuRef} className="scroll-mt-[78px]"></div>

      {/* ===== العروض (بس لو فيه أصناف بخصم حقيقي) ===== */}
      {offers.length > 0 && (
        <section className="max-w-[1200px] mx-auto px-5 md:px-8 pt-12 md:pt-16">
          <div className="flex items-end justify-between gap-4 mb-5">
            <div>
              <div className="text-[var(--bb-accent)] font-black italic text-xl">{lang === 'en' ? 'HOT DEALS' : 'عروض نار'}</div>
              <h2 className="text-3xl md:text-4xl font-black text-[var(--bb-text)]">{lang === 'en' ? 'Offers' : 'العروض'}</h2>
            </div>
            <Link to="/offers" className="text-[var(--bb-accent)] font-black text-sm whitespace-nowrap">{lang === 'en' ? 'See all →' : 'شوف الكل ←'}</Link>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
            {offers.slice(0, 4).map(item => <ItemCard key={item._id} item={item} lang={lang} handleOpenItemDetails={handleOpenItemDetails} cart={cart} setCart={setCart} />)}
          </div>
        </section>
      )}

      {/* ===== الأكثر طلباً ===== */}
      <section className="max-w-[1200px] mx-auto px-5 md:px-8 pt-12 md:pt-16">
        <div className="flex items-end justify-between gap-4 mb-5">
          <div>
            <div className="text-[var(--bb-accent)] font-black italic text-xl">{lang === 'en' ? 'MOST LOVED' : 'الأكثر طلباً'}</div>
            <h2 className="text-3xl md:text-4xl font-black text-[var(--bb-text)]">{lang === 'en' ? 'Most ordered' : 'الأكثر طلباً'}</h2>
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
          {bestItems.map(item => <ItemCard key={item._id} item={item} lang={lang} handleOpenItemDetails={handleOpenItemDetails} cart={cart} setCart={setCart} />)}
        </div>
      </section>

      {/* ===== معاينة المنيو ===== */}
      <section className="relative max-w-[1200px] mx-auto px-5 md:px-8 py-12 md:py-16">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 border-b border-[var(--bb-border)] pb-8">
          <div>
            <div className="text-[var(--bb-accent)] italic font-black text-3xl md:text-4xl">OUR</div>
            <div className="text-[var(--bb-text)] uppercase italic font-black leading-[.82] text-6xl md:text-7xl">MENU</div>
            <div className="mt-5 text-xl font-black text-[var(--bb-text)]">قائمة العظمة</div>
            <p className="mt-4 text-[var(--bb-muted)] text-sm leading-7">من البرجر الكلاسيك لحد التركيبات الخاصة.. كل لقمة في بحبح ليها حكاية.</p>
          </div>
          {siteSettings.promoBannerImage && (
            <div className="relative w-full md:w-80 h-32 rounded-2xl overflow-hidden border border-[var(--bb-border)] shadow-lg">
              <img src={siteSettings.promoBannerImage} alt="Bahbah Offer" className="absolute inset-0 w-full h-full object-cover" />
            </div>
          )}
        </div>

        <div className="w-full mt-8">
          <div className="flex gap-2 overflow-x-auto pb-5 mb-4 scrollbar-none">
            {categories.filter(cat => (cat.name || '').trim()).map((cat) => (
              <button key={cat._id} onClick={() => setSelectedHomeCat(cat.name)} className={`shrink-0 px-6 py-2.5 rounded-full font-bold border transition-all active:scale-[0.97] ${selectedHomeCat === cat.name ? 'bg-[#FF4500] text-white border-[#FF4500]' : 'bg-[var(--bb-surface)] text-[var(--bb-muted)] border-[var(--bb-border)] hover:border-[var(--bb-accent)]'}`}>
                {catNameAr(cat, lang)}
              </button>
            ))}
          </div>
          <div className="anim-menu-grid grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
            {filteredHomeItems.length > 0 ? filteredHomeItems.map((item) => (
              <ItemCard key={item._id} item={item} lang={lang} handleOpenItemDetails={handleOpenItemDetails} cart={cart} setCart={setCart} />
            )) : (
              <div className="col-span-full py-10 text-center text-[var(--bb-muted)] font-bold border border-[var(--bb-border)] bg-[var(--bb-surface)] rounded-2xl">لا توجد أصناف في هذا القسم حالياً.</div>
            )}
          </div>

          <div className="mt-8 text-center lg:text-left">
            <Link to="/menu" className="inline-block border-2 border-[var(--bb-accent)] text-[var(--bb-accent)] px-8 py-3 rounded-full font-black hover:bg-[var(--bb-accent)] hover:text-white transition active:scale-[0.98]">{t.seeMore}</Link>
          </div>
        </div>
      </section>
    </div>
  );
};

// ================= 2. صفحة المنيو =================
const MenuPage = ({ menuItems, categories, lang, handleOpenItemDetails, cart, setCart, storeStatus }) => {
  const t = translations[lang];
  const [selectedCategory, setSelectedCategory] = useState('');
  const [q, setQ] = useState('');

  const closeParts = String(storeStatus?.closeTime || '03:00').split(':');
  const closeH = Number(closeParts[0]) || 3;
  const closeM = String(closeParts[1] || '00').padStart(2, '0');
  const closeAr = storeStatus?.closeTime ? fmtTime(storeStatus.closeTime) : '3 الفجر';
  const closeEn = `${closeH % 12 || 12}:${closeM} ${closeH >= 12 ? 'PM' : 'AM'}`;
  const closeLabel = lang === 'en' ? closeEn : closeAr;

  const query = q.trim().toLowerCase();
  const filtered = menuItems.filter(item => {
    if (selectedCategory && item.category !== selectedCategory) return false;
    if (!query) return true;
    const hay = `${itemNameAr(item, lang)} ${item.name || ''} ${itemDescAr(item, lang)} ${item.description || ''}`.toLowerCase();
    return hay.includes(query);
  }).sort((a, b) => (a.order || 0) - (b.order || 0));

  return (
    <section className="min-h-screen overflow-hidden">
      <div className="bg-[#FF4500] text-white overflow-hidden">
        <div className="whitespace-nowrap flex items-center justify-center gap-4 md:gap-6 py-2.5 px-4 font-black text-xs sm:text-sm md:text-base tracking-wide overflow-x-auto scrollbar-none">
          <span>{lang === 'en' ? `OPEN TILL ${closeLabel}` : `مفتوح لحد ${closeLabel}`}</span><span>•</span>
          <span>{lang === 'en' ? `${menuItems.length} ITEMS` : `${menuItems.length} صنف`}</span><span>•</span>
          <span>{lang === 'en' ? 'ORDER NOW' : 'اطلب دلوقتي'}</span>
        </div>
      </div>

      <div className="max-w-[1200px] mx-auto px-5 md:px-8 pt-8 md:pt-12 pb-40">
        <h1 className="text-5xl md:text-6xl font-black text-[var(--bb-text)]">{lang === 'en' ? 'Menu' : 'المنيو'}</h1>
        <p className="mt-2 text-[var(--bb-muted)] font-bold">{categories.length} {lang === 'en' ? 'categories' : 'أقسام'} • {menuItems.length} {lang === 'en' ? 'items' : 'صنف'}</p>

        <div className="mt-6 relative">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={lang === 'en' ? 'Search the menu...' : 'دوّر على صنف...'} className="w-full bg-[var(--bb-surface)] border border-[var(--bb-border)] rounded-2xl py-3.5 ps-11 pe-4 text-[var(--bb-text)] font-bold placeholder:text-[var(--bb-muted)] focus:outline-none focus:border-[var(--bb-accent)]" />
          <span className="absolute top-1/2 -translate-y-1/2 start-4 text-lg" aria-hidden="true">🔍</span>
        </div>

        <div className="flex gap-2 overflow-x-auto py-5 scrollbar-none">
          <button onClick={() => setSelectedCategory('')} className={`shrink-0 px-6 py-2.5 rounded-full font-bold border transition-all active:scale-[0.97] ${selectedCategory === '' ? 'bg-[#FF4500] text-white border-[#FF4500]' : 'bg-[var(--bb-surface)] text-[var(--bb-muted)] border-[var(--bb-border)] hover:border-[var(--bb-accent)]'}`}>{lang === 'en' ? 'All' : 'الكل'}</button>
          {categories.filter(cat => (cat.name || '').trim()).map(cat => (
            <button key={cat._id} onClick={() => setSelectedCategory(cat.name)} className={`shrink-0 px-6 py-2.5 rounded-full font-bold border transition-all active:scale-[0.97] ${selectedCategory === cat.name ? 'bg-[#FF4500] text-white border-[#FF4500]' : 'bg-[var(--bb-surface)] text-[var(--bb-muted)] border-[var(--bb-border)] hover:border-[var(--bb-accent)]'}`}>{catNameAr(cat, lang)}</button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className="py-20 text-center text-[var(--bb-muted)] font-bold border border-[var(--bb-border)] rounded-2xl bg-[var(--bb-surface)]">{lang === 'en' ? 'No items match your search.' : 'مفيش صنف بالاسم ده.'}</div>
        ) : (
          <div className="grid md:grid-cols-2 gap-3 sm:gap-4">
            {filtered.map(item => <ItemRow key={item._id} item={item} lang={lang} handleOpenItemDetails={handleOpenItemDetails} cart={cart} setCart={setCart} />)}
          </div>
        )}
      </div>
    </section>
  );
};

// ================= 3. لوحة التحكم =================
// ================= تصغير الصور (للجديد وللي مرفوع قبل كده) =================


// بياخد صورة (لينك أو Blob) ويرجّع Data URL أصغر




// ================= تعديل الخصم لأكتر من صنف مرة واحدة =================



// ================= جدول أسعار طلبات (للأدمن) =================


// ================= تقرير ساعات الذروة (للأدمن) =================


// ================= سجل عمليات الأدمن =================


// ================= هامش الربح =================


// ================= أكواد الخصم (للأدمن) =================







// ================= صفحة تقارير الحملات الإعلانية (للأدمن) =================







// ================= 4. صفحة السلة =================
// وقت التوصيل المتوقع — نفس معادلة السيرفر: وقت أساس المنطقة (30 دقيقة لو مش متحدد) + 5 دقايق لكل أوردر نشط، بحد أقصى 90 دقيقة، ويظهر كمدى


const CartPage = ({ cart, setCart, lang, storeStatus }) => {
  const t = translations[lang];
  // نصوص السلة بالعربي والإنجليزي (المشترك منها في translations، والباقي هنا)
  const ct = {
    ar: {
      receipt: 'فاتورتك', address: 'مول الجوهرة، مدينة الشروق',
      itemsTitle: 'محتويات السلة', addMore: 'يضيفها؟',
      subtotal: 'المجموع', delivery: 'التوصيل', discount: 'الخصم', grandTotal: 'الإجمالي',
      eta: 'وقت التوصيل المتوقع', etaNote: 'الكاشير بيأكد معك على التليفون',
      etaZoneNote: 'الوقت التقريبي حسب المنطقة — هيتحدد لما تختار منطقتك.',
      deliveryInfo: 'بيانات التوصيل والاستلام',
      deliveryType: '🛵 توصيل دليفري', pickupType: '🏪 استلام من الفرع',
      phone: 'رقم التليفون (11 رقم) *', phoneFake: 'الرقم ده شكله مش حقيقي، اكتب رقمك الصح.',
      phonePrefix: 'لازم يبدأ بـ 010 أو 011 أو 012 أو 015.',
      phoneVerify: 'أول مرة؟ الكاشير هيتصل لتأكيد الرقم، وبعدها بياناتك هتتحفظ للطلبات الجاية.',
      phoneWelcome: (n) => `✅ أهلاً بيك تاني${n ? ` يا ${n}` : ''}! جبنالك بياناتك المحفوظة.`,
      pin: 'رقم سري (4 أرقام) — اختياري', pinPh: 'مثال: 4826',
      pinHint: 'اختياري — احفظ بياناتك وطلباتك، وادخل بيه المرة الجاية من صفحة «طلباتي». لو رقمك له رقم سري من قبل، اكتبه هو هو.',
      loggedIn: '✅ انت مسجّل دخولك — بياناتك المحفوظة هتتملي تلقائياً.',
      name: 'الاسم الكامل *', zone: 'منطقة التوصيل *', area: 'المنطقة *', areaPh: '— اختار المنطقة —',
      savedAddresses: 'عناويني المحفوظة', newAddress: '➕ عنوان جديد',
      addressLabel: 'نوع العنوان (اختياري — عشان يتحفظ عندك للمرة الجاية)',
      address: 'العنوان بالتفصيل *', addressOptional: 'العنوان بالتفصيل',
      locBtn: '📍 ضيف موقعي على الخريطة (اختياري)', locBusy: '⏳ بنحدد موقعك...',
      locSet: '📍 تم تحديد موقعك ✅ (اضغط للمعاينة)', locClear: 'مسح',
      locHint: 'بيساعد السواق يوصلك أسرع، ومش لازم.',
      promoPh: 'عندك كود خصم؟', apply: 'تطبيق', cancelCode: 'إلغاء الكود',
      promoApplied: (code, amt) => `🏷️ كود ${code}: -${amt} ج.م`,
      loyaltyHas: (n) => `⭐ عندك ${n} نقطة (كل 100 نقطة = خصم 10 ج)`,
      loyaltyNone: 'من غير استبدال نقاط',
      loyaltyOpt: (n) => `استبدل ${n * 100} نقطة = خصم ${n * 10} ج.م`,
      loyaltyDiscount: (amt) => `خصم النقاط: -${amt} ج.م`,
      loyaltySoon: (n) => `⭐ عندك ${n} نقطة — لما توصل 100 نقطة تقدر تستبدلهم بخصم 10 ج.`,
      perUnit: (p) => `(${p} ج للواحد)`,
      notesPh: 'ملاحظات للصنف (مثال: من غير بصل)',
      remove: 'حذف الصنف',
      cur: 'ج.م', curShort: 'ج', curWord: 'جنيه', min: 'دقيقة',
    },
    en: {
      receipt: 'Your receipt', address: 'Al Jawhara Mall, El Shorouk City',
      itemsTitle: 'Your cart', addMore: 'Add more?',
      subtotal: 'Subtotal', delivery: 'Delivery', discount: 'Discount', grandTotal: 'Grand total',
      eta: 'Estimated delivery time', etaNote: 'The cashier will confirm with you by phone',
      etaZoneNote: 'Estimated time depends on your zone — set once you pick it.',
      deliveryInfo: 'Delivery & pickup details',
      deliveryType: '🛵 Delivery', pickupType: '🏪 Pickup from branch',
      phone: 'Phone number (11 digits) *', phoneFake: 'This number looks fake — enter your real number.',
      phonePrefix: 'Must start with 010, 011, 012 or 015.',
      phoneVerify: 'First time? The cashier will call to verify the number, then your details are saved for next orders.',
      phoneWelcome: (n) => `✅ Welcome back${n ? `, ${n}` : ''}! We filled in your saved details.`,
      pin: 'PIN (4 digits) — optional', pinPh: 'e.g. 4826',
      pinHint: 'Optional — save your details and orders, and log in next time from "My orders". If your number already has a PIN, enter the same one.',
      loggedIn: '✅ You are logged in — your saved details will fill in automatically.',
      name: 'Full name *', zone: 'Delivery zone *', area: 'Area *', areaPh: '— Choose area —',
      savedAddresses: 'My saved addresses', newAddress: '➕ New address',
      addressLabel: 'Address type (optional — saved for next time)',
      address: 'Address in detail *', addressOptional: 'Address in detail',
      locBtn: '📍 Add my location on the map (optional)', locBusy: '⏳ Locating you...',
      locSet: '📍 Your location is set ✅ (tap to preview)', locClear: 'Clear',
      locHint: 'Helps the driver reach you faster — optional.',
      promoPh: 'Have a discount code?', apply: 'Apply', cancelCode: 'Remove code',
      promoApplied: (code, amt) => `🏷️ Code ${code}: -${amt} EGP`,
      loyaltyHas: (n) => `⭐ You have ${n} points (every 100 points = 10 EGP off)`,
      loyaltyNone: 'No points redemption',
      loyaltyOpt: (n) => `Redeem ${n * 100} points = ${n * 10} EGP off`,
      loyaltyDiscount: (amt) => `Points discount: -${amt} EGP`,
      loyaltySoon: (n) => `⭐ You have ${n} points — reach 100 points to redeem 10 EGP off.`,
      perUnit: (p) => `(${p} EGP each)`,
      notesPh: 'Item notes (e.g. no onions)',
      remove: 'Remove item',
      cur: 'EGP', curShort: 'EGP', curWord: 'EGP', min: 'min',
    },
  }[lang];
  const itemsTotal = cart.reduce((sum, item) => sum + item.price, 0);
  const [orderType, setOrderType] = useState('delivery');
  const [deliveryZones, setDeliveryZones] = useState([]);
  const [selectedZone, setSelectedZone] = useState(null);
  const [area, setArea] = useState('');
  const BASE_AREAS = ['الشروق', 'مدينتي', 'وصال'];
  const areaOptions = [...BASE_AREAS, ...(deliveryZones || []).map((z) => z.name).filter((n) => n && !BASE_AREAS.includes(n))];
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState(() => readCustomerSession()?.phone || '');
  const [customerPin, setCustomerPin] = useState('');
  const [pinSavedMsg, setPinSavedMsg] = useState(false);
  const [customerAddress, setCustomerAddress] = useState('');
  const routeLocation = useLocation();
  const [reorderNotice, setReorderNotice] = useState(routeLocation.state?.reorderNote || '');
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [addressLabel, setAddressLabel] = useState('');
  const [liveActiveOrders, setLiveActiveOrders] = useState(null);
  const [allItems, setAllItems] = useState([]);
  const [placedOrderId, setPlacedOrderId] = useState(null);
  const [placedOrder, setPlacedOrder] = useState(null); // {id,total,receiptNo}
  const [phoneInfo, setPhoneInfo] = useState(null);
  const [loc, setLoc] = useState(null);
  const [locBusy, setLocBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [promoInput, setPromoInput] = useState('');
  const [promoApplied, setPromoApplied] = useState(null); // {code, type, discountAmount}
  const [promoMsg, setPromoMsg] = useState('');
  const [promoBusy, setPromoBusy] = useState(false);
  const [loyaltyBalance, setLoyaltyBalance] = useState(0);
  const [loyaltyBlocks, setLoyaltyBlocks] = useState(0); // كل بلوك = 100 نقطة = 10 ج
  const storeClosed = !!(storeStatus && storeStatus.isOpen === false);
  const customerSession = readCustomerSession();
  const isLoggedInCustomer = !!(customerSession && customerSession.token && customerSession.phone === customerPhone);

  useEffect(() => {
    fetch(`${API_BASE}/api/zones`).then(res => res.json()).then(data => { setDeliveryZones(data); if (data.length > 0) setSelectedZone(data[0]); }).catch(err => {});
  }, []);

  // عدد الأوردرات النشطة من السيرفر لحساب وقت التوصيل المتوقع (ولو مجاش بنستخدم رقم حالة المحل)
  // + تحميل المنيو لاقتراحات الإضافات في السلة
  useEffect(() => {
    fetch(`${API_BASE}/api/delivery-eta`).then((r) => r.json().catch(() => null)).then((d) => { if (d && typeof d.activeOrders === 'number') setLiveActiveOrders(d.activeOrders); }).catch(() => {});
    fetch(`${API_BASE}/api/items`).then((r) => r.json().catch(() => [])).then((d) => { if (Array.isArray(d)) setAllItems(d); }).catch(() => {});
  }, []);

  // لو الرقم ده عميل سابق: نجيب اسمه وعنوانه وموقعه المحفوظ
  useEffect(() => {
    setPhoneInfo(null);
    setLoyaltyBalance(0);
    // رقم جديد؟ امسح بيانات الرقم السابق قبل البحث حتى لا تختلط بيانات عميل بآخر.
    setCustomerName('');
    setCustomerAddress('');
    setArea('');
    setAddressLabel('');
    setSavedAddresses([]);
    setLoc(null);
    if (!isEgMobile(customerPhone) || isFakeEgPhone(customerPhone)) return;
    let cancelled = false;
    const runPublicLookup = () => {
      fetch(`${API_BASE}/api/customers/lookup?phone=${customerPhone}`).then(r => {
        // لو اتقفلنا من كتر الطلبات (429) نكمّل كأن الرقم جديد — البحث ميوقفش الطلب أبداً
        if (r.status === 429) return { ok: true, name: '' };
        return r.json().catch(() => null);
      }).then(d => {
        if (cancelled || !d) return;
        // الرد الموحّد: اسم فاضي = رقم جديد → مسار توثيق المكالمة، اسم موجود = عميل راجع
        if (!d.name) { setPhoneInfo({ needsCallVerification: true }); return; }
        setPhoneInfo(d);
        setCustomerName(d.name || '');
        if (orderType === 'delivery') {
          setCustomerAddress(d.address || '');
          const z = d.zoneName ? deliveryZones.find(x => x.name === d.zoneName) : null;
          if (z) setSelectedZone(z);
          if (d.area) setArea(String(d.area).trim().slice(0, 40));
          else if (d.zoneName && BASE_AREAS.includes(d.zoneName)) setArea(d.zoneName);
          setLoc(d.location && d.location.lat ? d.location : null);
        }
      }).catch(() => {});
    };
    // عميل مسجّل دخول برقمه: نجيب بياناته الكاملة المحفوظة من حسابه (مش البحث العام اللي بيرجع الاسم بس)
    if (customerSession && customerSession.token && customerSession.phone === customerPhone) {
      fetch(`${API_BASE}/api/customers/me`, { headers: { Authorization: `Bearer ${customerSession.token}` } }).then(async (r) => {
        if (r.status === 401) { clearCustomerSession(); return null; }
        return r.json().catch(() => null);
      }).then(d => {
        if (cancelled) return;
        if (!d || !d.profile) { runPublicLookup(); return; }
        const p = d.profile;
        setPhoneInfo({ known: true, name: p.name || '' });
        setLoyaltyBalance(Number(p.points) || 0);
        setCustomerName(p.name || '');
        setSavedAddresses(Array.isArray(p.addresses) ? p.addresses : []);
        if (orderType === 'delivery') {
          setCustomerAddress(p.address || '');
          const matchAddr = (Array.isArray(p.addresses) ? p.addresses : []).find((a) => p.address && String(a.address || '') === String(p.address || ''));
          if (matchAddr) setAddressLabel(matchAddr.label || '');
          const z = p.zoneName ? deliveryZones.find(x => x.name === p.zoneName) : null;
          if (z) setSelectedZone(z);
          if (p.area) setArea(String(p.area).trim().slice(0, 40));
          else if (p.zoneName && BASE_AREAS.includes(p.zoneName)) setArea(p.zoneName);
          setLoc(p.location && p.location.lat ? p.location : null);
        }
      }).catch(() => { if (!cancelled) runPublicLookup(); });
      return () => { cancelled = true; };
    }
    runPublicLookup();
    return () => { cancelled = true; };
  }, [customerPhone, deliveryZones, orderType]);

  const shareLocation = () => {
    if (!navigator.geolocation) return alert('المتصفح ده مش بيدعم تحديد الموقع.');
    setLocBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => { setLoc({ lat: pos.coords.latitude, lng: pos.coords.longitude }); setLocBusy(false); },
      () => { setLocBusy(false); alert('ماقدرناش نحدد موقعك. اسمح للموقع بالوصول للّوكيشن، أو كمّل من غير ما تضيفه (اختياري).'); },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  // قبل الإرسال: نراجع البيانات ونطلب من العميل يتأكد من رقمه
  const requestSend = () => {
    if (cart.length === 0) return alert("السلة فارغة!");
    if (!customerName.trim()) return alert("من فضلك اكتب اسمك الكامل.");
    if (!isEgMobile(customerPhone)) return alert("من فضلك اكتب رقم موبايل صحيح مكون من 11 رقم بيبدأ بـ 01.");
    if (isFakeEgPhone(customerPhone)) return alert("الرقم ده شكله مش حقيقي. اكتب رقمك الصح عشان نقدر نتواصل معاك.");
    if (orderType === 'delivery' && !area.trim()) return alert("من فضلك اختار المنطقة.");
    if (orderType === 'delivery' && (area === 'مدينتي' || area === 'وصال') && !customerAddress.trim()) return alert("من فضلك اكتب عنوان الاستلام بالتفصيل.");
    if (customerPin.trim() && isWeakCustomerPin(customerPin.trim())) return alert('الرقم السري لازم يكون 4 لـ 6 أرقام ومش رقم سهل التخمين (زي 1234).');
    setConfirmOpen(true);
  };

  // Meta Pixel: العميل فتح السلة وفيها أصناف
  useEffect(() => {
    if (cart.length > 0) track('InitiateCheckout', { value: itemsTotal, currency: 'EGP', num_items: cart.length });
  }, []);

  const deliveryFee = orderType === 'delivery' && selectedZone ? selectedZone.fee : 0;
  const grandTotal = itemsTotal + deliveryFee;
  // خصم الموقع: كود أو نقاط — واحد بس (السيرفر هو اللي بيحسم في الآخر)
  const maxLoyaltyBlocks = Math.max(0, Math.min(Math.floor(loyaltyBalance / 100), Math.floor(itemsTotal / 10)));
  const loyaltyDiscount = promoApplied ? 0 : Math.min(loyaltyBlocks, maxLoyaltyBlocks) * 10;
  const promoDiscount = promoApplied ? Math.min(Number(promoApplied.discountAmount) || 0, itemsTotal) : 0;
  const orderDiscount = promoDiscount + loyaltyDiscount;
  const finalTotal = Math.max(0, itemsTotal - orderDiscount + deliveryFee);
  // عدد الأوردرات النشطة بييجي من السيرفر (/api/delivery-eta لحظياً، ولو مجاش من store-status اللي بيتحدث كل دقيقة)
  const activeOrders = liveActiveOrders !== null ? liveActiveOrders : (Number(storeStatus?.activeOrders) || 0);
  const deliveryEta = orderType === 'delivery' ? deliveryEtaOf(selectedZone, activeOrders) : null;

  // لو السلة اتغيرت بعد تطبيق الكود/النقاط، الخصم يتلغي ويتطبق من تاني
  useEffect(() => { setPromoApplied(null); setPromoMsg(''); setLoyaltyBlocks(0); }, [cart]);

  // اقتراح إضافات في السلة: مشروبات الأول، ولو مفيش أرخص أصناف مش موجودة في السلة أصلاً
  const cartItemIds = new Set(cart.map((i) => String(i._id)));
  const suggestions = (() => {
    const pool = (allItems || []).filter((it) => it.available !== false && it.type !== 'box' && !cartItemIds.has(String(it._id)));
    const isDrink = (it) => /مشروب|عصير|مياه|beverage|drink|juice/i.test(`${it.category || ''} ${it.nameAr || ''} ${it.name || ''}`);
    const drinks = pool.filter(isDrink);
    const list = drinks.length > 0 ? drinks : [...pool].sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
    return list.slice(0, 3);
  })();
  // سعر «من» للاقتراحات — نفس حساب كروت الأصناف (سعر الأساس، أو أول اختيار في مجموعة المقاسات)
  const fromPriceOf = (it) => getDiscountedPrice(it.price > 0 ? it.price : (it.modifierGroups?.[1]?.options?.[0]?.price || 0), it.discount);
  const addSuggestion = (item) => {
    const groups = groupsOfItem(item);
    const legacySized = !(Array.isArray(item.modifierGroups) && item.modifierGroups.length > 0) && Array.isArray(item.sizes) && item.sizes.length > 0;
    let price = !legacySized && Number(item.price) > 0 ? getDiscountedPrice(item.price, item.discount) : 0;
    const modifiersInfo = [];
    const modifierSelections = [];
    groups.forEach((g, gi) => {
      if ((Number(g.min) || 0) < 1) return;
      const opt = (g.options || [])[0];
      if (!opt) return;
      const op = getDiscountedPrice(opt.price, item.discount);
      price += op;
      modifiersInfo.push(`${g.name}: ${opt.name}${op > 0 ? ` (+${op} ج)` : ''}`);
      modifierSelections.push({ groupIndex: gi, optionIndices: [0] });
    });
    setCart([...cart, { ...item, cartId: Date.now() + Math.random(), price, modifiersInfo, modifierSelections, notes: '' }]);
  };

  const applyPromo = async () => {
    const code = promoInput.trim().toUpperCase();
    if (!code) return setPromoMsg('اكتب الكود الأول');
    if (loyaltyBlocks > 0) return setPromoMsg('مينفعش تجمع كود الخصم مع استبدال النقاط');
    setPromoBusy(true); setPromoMsg('');
    try {
      const r = await fetch(`${API_BASE}/api/promo-codes/validate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, itemsTotal, itemIds: [...new Set(cart.map(i => String(i._id)))], loyaltyPointsUsed: 0 }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return setPromoMsg(d.error || 'الكود مش صحيح');
      setPromoApplied({ code: d.code, type: d.type, discountAmount: d.discountAmount });
      setPromoMsg(`✅ اتطبق خصم ${d.discountAmount} ج (${d.code})`);
    } catch { setPromoMsg('تعذر الاتصال بالسيرفر'); }
    setPromoBusy(false);
  };

  const handleRemoveCompletely = (cartId) => { setCart(cart.filter(i => i.cartId !== cartId)); };

  // نجمّع الأصناف المتطابقة بالظبط (نفس الصنف ونفس الاختيارات والملاحظات) في سطر واحد بعدد
  const cartKey = (i) => [i._id, i.name, i.price, (i.modifiersInfo || []).join('¦'), i.notes || ''].join('|');
  const groupedCart = (() => {
    const map = new Map();
    cart.forEach((i) => {
      const k = cartKey(i);
      if (!map.has(k)) map.set(k, { key: k, item: i, qty: 0, ids: [] });
      const g = map.get(k);
      g.qty += 1;
      g.ids.push(i.cartId);
    });
    return [...map.values()];
  })();
  const addOneMore = (g) => setCart([...cart, { ...g.item, cartId: Date.now() + Math.random() }]);
  const removeOne = (g) => { const id = g.ids[g.ids.length - 1]; setCart(cart.filter(i => i.cartId !== id)); };
  const removeGroup = (g) => setCart(cart.filter(i => !g.ids.includes(i.cartId)));

  const sendOrderToWhatsApp = async () => {
    // نفتح تاب الواتساب من دلوقتي (مع ضغطة العميل) عشان المتصفح ما يمنعهاش،
    // ونوجّهها لرسالة الأوردر بعد الحفظ. تاب الموقع تفضل على شاشة التأكيد.
    let waWindow = null;
    try { waWindow = window.open('', '_blank'); } catch (e) {}
    const closeWa = () => { try { if (waWindow && !waWindow.closed) waWindow.close(); } catch (e) {} };
    if (cart.length === 0) { closeWa(); return alert("السلة فارغة!"); }
    if (!customerName.trim()) { closeWa(); return alert("من فضلك اكتب اسمك الكامل."); }
    if (!isEgMobile(customerPhone) || isFakeEgPhone(customerPhone)) { closeWa(); return alert("من فضلك اكتب رقم تليفون صحيح مكون من 11 رقم."); }
    if (orderType === 'delivery' && !area.trim()) { closeWa(); return alert("من فضلك اختار المنطقة."); }
    if (orderType === 'delivery' && (area === 'مدينتي' || area === 'وصال') && !customerAddress.trim()) { closeWa(); return alert("من فضلك اكتب عنوان الاستلام بالتفصيل."); }


    // لو الموقع اتقفل (يدوي أو حسب المواعيد) نوقف الطلب قبل ما يتبعت
    try {
      const sr = await fetch(`${API_BASE}/api/store-status`, { cache: 'no-store' });
      const st = await sr.json();
      if (st && st.isOpen === false) { closeWa(); return alert(st.message); }
    } catch (err) {}

    try {
      const freshRes = await fetch(`${API_BASE}/api/items`);
      const fresh = await freshRes.json();
      if (Array.isArray(fresh)) {
        const offIds = fresh.filter(i => i.available === false).map(i => String(i._id));
        const bad = cart.filter(c => offIds.includes(String(c._id)));
        if (bad.length > 0) {
          { closeWa(); return alert('للأسف الأصناف دي خلصت حالياً: ' + [...new Set(bad.map(b => itemNameAr(b, lang)))].join('، ') + '\nشيلها من السلة وكمّل الطلب.'); }
        }
      }
    } catch (err) {}

    const orderId = 'BB-' + Date.now().toString().slice(-4) + Math.floor(10 + Math.random() * 90);

    const orderPayload = {
      orderId, customerName, customerPhone, orderType,
      customerAddress: orderType === 'delivery' ? customerAddress : 'استلام من الفرع',
      addressLabel: orderType === 'delivery' ? (addressLabel || '') : undefined,
      zoneName: orderType === 'delivery' && selectedZone ? selectedZone.name : 'استلام من الفرع',
      area: orderType === 'delivery' ? area.trim().slice(0, 40) : '',
      deliveryFee: orderType === 'delivery' ? deliveryFee : 0,
      items: groupedCart.map((g) => ({
        itemId: g.item._id, name: g.item.name, price: g.item.price, quantity: g.qty,
        selections: Array.isArray(g.item.modifierSelections) ? g.item.modifierSelections : undefined,
        modifiers: g.item.modifiersInfo || [], notes: g.item.notes || ''
      })),
      itemsTotal, grandTotal,
      ...(promoApplied ? { promoCode: promoApplied.code } : {}),
      ...(loyaltyBlocks > 0 && !promoApplied ? { loyaltyPointsUsed: loyaltyBlocks * 100 } : {}),
      ...(customerPin.trim() ? { pin: customerPin.trim() } : {}),
      attribution: readAttribution(),
      pixel: { fbp: getPixelCookie('_fbp'), fbc: getPixelCookie('_fbc') },
      location: orderType === 'delivery' && loc ? { lat: Number(loc.lat), lng: Number(loc.lng) } : undefined
    };

    let savedOrder = null;
    try {
      const response = await fetch(`${API_BASE}/api/orders`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...(customerSession?.token ? { Authorization: `Bearer ${customerSession.token}` } : {}) }, body: JSON.stringify(orderPayload)
      });
      const responseData = await response.json().catch(() => ({}));
      if (!response.ok) {
        { closeWa(); return alert(responseData.error || 'ماقدرناش نسجل الأوردر. راجع المنيو وحاول تاني.'); }
      }
      savedOrder = responseData.order;
      if (responseData.customerToken) {
        saveCustomerSession({ token: responseData.customerToken, phone: customerPhone });
        setPinSavedMsg(true);
      }
      if (!savedOrder || !Array.isArray(savedOrder.items)) {
        { closeWa(); return alert('السيرفر ما رجعش تفاصيل الأوردر المعتمدة. حاول تاني.'); }
      }
    } catch (err) {
      console.error('Network error while saving order:', err);
      { closeWa(); return alert('تعذر الاتصال بالسيرفر، والأوردر ما اتسجلش. اتأكد من النت وحاول تاني.'); }
    }

    const savedOrderId = savedOrder.orderId || orderId;
    const savedItems = savedOrder.items;
    const savedItemsTotal = Number(savedOrder.itemsTotal) || 0;
    const savedDeliveryFee = Number(savedOrder.deliveryFee) || 0;
    const savedGrandTotal = Number(savedOrder.grandTotal) || 0;

    let message = `🍔 أهلاً (بحبح برجر)، عندي أوردر جديد!\n🆔 *رقم الأوردر:* #${savedOrderId}\n\n👤 *الاسم:* ${savedOrder.customerName || customerName}\n📞 *التليفون:* ${savedOrder.customerPhone || customerPhone}\n📦 *نوع الاستلام:* ${savedOrder.orderType === 'delivery' ? 'توصيل دليفري 🛵' : 'استلام من الفرع 🏪'}\n`;
    if (savedOrder.orderType === 'delivery') {
      message += `📍 *العنوان:* ${savedOrder.customerAddress || customerAddress}\n`;
      message += `🏘️ *المنطقة:* ${savedOrder.area || area || savedOrder.zoneName || 'الشروق'}\n`;
      if (savedOrder.locationUrl) message += `🗺️ *الموقع على الخريطة:* ${savedOrder.locationUrl}\n`;
      message += `🚚 *منطقة التوصيل:* ${savedOrder.zoneName || selectedZone?.name || 'توصيل'} (${savedDeliveryFee} ج)\n`;
    }
    message += `\n🛒 *الأصناف المطلوبة:*\n`;
    savedItems.forEach((item) => {
      const qty = Number(item.quantity) || 1;
      const unitPrice = Number(item.price) || 0;
      message += `▪️ ${qty}× ${item.name} — (${unitPrice} ج${qty > 1 ? ` × ${qty} = ${unitPrice * qty} ج` : ''})\n`;
      if (Array.isArray(item.modifiers) && item.modifiers.length > 0) item.modifiers.forEach(mod => { message += `   - ${stripMoney(mod)}\n`; });
      if (item.notes) message += `   📝 ملاحظات: ${item.notes}\n`;
    });
    message += `\n-------------------\n🏷️ *قيمة الأصناف:* ${savedItemsTotal} ج\n`;
    if (Number(savedOrder.discountAmount) > 0) message += `🏷️ *الخصم:* ${savedOrder.discountAmount} ج${savedOrder.promoCode ? ` (كود ${savedOrder.promoCode})` : savedOrder.loyaltyPointsUsed ? ' (نقاط ولاء)' : ''}\n`;
    if (savedOrder.orderType === 'delivery') message += `🚚 *سعر التوصيل:* ${savedDeliveryFee} ج\n`;
    message += `💰 *الإجمالي النهائي: ${savedGrandTotal} جنيه*\n`;
    // Meta Pixel: Purchase من المتصفح فورًا + من السيرفر CAPI بنفس eventID — ميتا تدمجهم مرة واحدة
    trackPurchaseOnce(savedOrder);

    const whatsappUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
    // الواتساب بيفتح أوتوماتيك في تاب جديدة زيادة تأكيد، وتاب الموقع تفضل
    // على شاشة التأكيد. لو المتصفح منع النافذة، الشاشة شغالة عادي.
    try {
      if (waWindow && !waWindow.closed) waWindow.location.href = whatsappUrl;
      else window.open(whatsappUrl, '_blank');
    } catch (e) {}
    setPlacedOrder({ id: savedOrderId, total: savedGrandTotal, receiptNo: savedOrder.shiftReceiptNo || null });

    setCart([]);
    try { localStorage.removeItem(CART_STORAGE_KEY); } catch (e) {}
    setPlacedOrderId(savedOrderId);
    // حفظ رقم الأوردر في المتصفح (من غير دخول) + آخر رقم تليفون — عشان صفحة "طلباتي" تعرضه المرة الجاية
    saveMyOrderId(savedOrderId);
    saveMyPhone(normalizeEgPhoneInput(savedOrder.customerPhone || customerPhone));
  };

  if (placedOrderId) {
    return (
      <section className="px-6 py-12 max-w-4xl mx-auto min-h-[60vh] bg-[var(--bb-bg)] text-[var(--bb-text)] flex flex-col items-center justify-center">
        <div className="anim-sheet-in bg-[var(--bb-surface)] border border-[#25D366] rounded-[2.5rem] p-12 text-center shadow-[0_0_35px_rgba(37,211,102,0.2)] w-full">
          <div className="text-7xl mb-4">✅</div><h2 className="text-3xl sm:text-4xl font-black text-[#25D366] mb-4">تم استلام طلبك في المطعم</h2>
          <p className="text-lg font-bold mb-6">طلبك وصل المطعم واتسجل عندنا خلاص ✅ فتحنا لك واتساب كمان زيادة تأكيد. تقدر تتتبع حالة الأوردر من الموقع هنا وتشوف بنفسك لما المطعم يوافق عليه ويبدأ يجهزه، والمطعم هيتصل بيك للتأكيد.</p>
          <div className="bg-[var(--bb-bg)] border-2 border-[var(--bb-accent)] text-[var(--bb-accent)] text-4xl font-black py-4 px-8 rounded-2xl inline-block mb-4">#{placedOrder?.receiptNo || placedOrderId}</div>
          {placedOrder?.receiptNo ? <p className="text-xs text-[var(--bb-muted)] mb-4">رقم النظام: {placedOrderId}</p> : null}
          {placedOrder ? <p className="text-2xl font-black mb-8">الإجمالي: {placedOrder.total} جنيه</p> : null}
          <div className="flex flex-col sm:flex-row gap-3 justify-center mb-6">
            <Link to={`/track/${placedOrderId}`} className="bg-[var(--bb-accent)] text-black px-8 py-4 rounded-2xl font-black transition active:scale-[0.98]">📍 تتبع حالة الأوردر</Link>
          </div>
          {pinSavedMsg && <p className="text-sm text-green-400 font-bold mb-4">✅ بياناتك وطلباتك اتحفظت — المرة الجاية ادخل من صفحة «طلباتي» برقمك والرقم السري وهتلاقي كل حاجة جاهزة.</p>}
          {pinSavedMsg && <Link to="/my-orders" className="inline-block text-[var(--bb-accent)] underline hover:text-[var(--bb-text)] text-sm font-bold mb-8">📋 روح لصفحة طلباتي</Link>}
          <button onClick={() => { setPlacedOrderId(null); setPlacedOrder(null); }} className="text-white bg-[#FF4500] px-8 py-4 rounded-2xl font-bold transition active:scale-[0.98]">رجوع للسلة</button>
        </div>
      </section>
    );
  }

  return (
    <section className="px-4 sm:px-6 py-8 min-h-screen bg-[var(--bb-bg)] text-[var(--bb-text)]">
      <h2 className="text-3xl font-black text-center text-[var(--bb-accent)] mb-5">{t.cart}</h2>
      {reorderNotice && <div className="max-w-[560px] mx-auto bg-amber-500/10 border border-amber-500/50 text-amber-600 rounded-2xl p-4 text-sm font-bold mb-5 flex items-start justify-between gap-3"><span>{reorderNotice}</span><button type="button" onClick={() => setReorderNotice('')} className="underline shrink-0">✕</button></div>}
      {cart.length === 0 ? (
        <div className="max-w-[560px] mx-auto bg-[var(--bb-surface)] border border-[var(--bb-border)] rounded-[2rem] shadow-xl px-6 py-10 text-center">
          <div className="text-2xl font-black italic text-[#FF4500]">BAHBAH BURGER</div>
          <div className="text-[11px] font-bold tracking-[0.28em] text-[var(--bb-muted)] mt-1 pb-4 border-b border-dashed border-[var(--bb-border)]">BEEF • CHICKEN • NASHVILLE</div>
          <div className="text-6xl mt-8 mb-4">🛒</div>
          <h2 className="text-2xl font-bold text-[var(--bb-muted)] mb-6">{t.emptyCart}</h2>
          <Link to="/menu" className="inline-block bg-[#FF4500] hover:bg-[#E03D00] text-white font-black text-lg px-10 py-4 rounded-2xl transition active:scale-[0.98] shadow-lg shadow-orange-500/30">{t.orderNow}</Link>
        </div>
      ) : (
        <div className="max-w-[560px] mx-auto bg-[var(--bb-surface)] border border-[var(--bb-border)] rounded-[2rem] shadow-xl px-5 sm:px-7 py-6">
          {/* ===== رأس الإيصال ===== */}
          <div className="text-center pb-4 border-b border-dashed border-[var(--bb-border)]">
            <div className="text-2xl font-black italic text-[#FF4500]">BAHBAH BURGER</div>
            <div className="text-[11px] font-bold tracking-[0.28em] text-[var(--bb-muted)] mt-1">BEEF • CHICKEN • NASHVILLE</div>
          </div>

          {/* ===== الأصناف ===== */}
          <h3 className="text-base font-black text-[var(--bb-accent)] mt-5 mb-1">{ct.itemsTitle} ({cart.length})</h3>
          <div>
            {groupedCart.map((g) => {
              const item = g.item;
              return (
                <div key={g.key} className="py-4 border-b border-dashed border-[var(--bb-border)] last:border-b-0">
                  <div className="flex gap-3 items-start">
                    <img src={itemImg(item.image)} alt={itemNameAr(item, lang)} loading="lazy" decoding="async" className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover shrink-0 bg-[var(--bb-surface2)] border border-[var(--bb-border)]" />
                    <div className="flex-1 min-w-0">
                  <div className="flex justify-between items-start gap-3">
                    <h4 className="text-base font-bold text-[var(--bb-text)] min-w-0 flex-1"><span className="text-[#FF4500] font-black">{g.qty}- </span>{itemNameAr(item, lang)}</h4>
                    <span className="font-black text-[var(--bb-accent)] whitespace-nowrap shrink-0">{item.price * g.qty} {ct.curShort}</span>
                  </div>
                  {item.modifiersInfo && item.modifiersInfo.map((mod, idx) => (<p key={idx} className="text-xs text-[var(--bb-muted)] mt-1">- {localizeModifierOption(mod, lang)}</p>))}
                  {item.notes && <p className="text-xs text-[var(--bb-accent)] mt-1">📝 {item.notes}</p>}
                  <input key={g.key + ':notes'} defaultValue={item.notes || ''} onBlur={(e) => { const v = e.target.value.slice(0, 300); if (v !== (item.notes || '')) setCart(prev => prev.map(ci => g.ids.includes(ci.cartId) ? { ...ci, notes: v } : ci)); }} placeholder={ct.notesPh} className="w-full mt-2 bg-[var(--bb-bg)] border border-[var(--bb-border)] rounded-lg px-2 py-2 text-[var(--bb-text)] text-xs" />
                  <div className="flex items-center justify-between gap-2 mt-2">
                    <div className="inline-flex items-center border border-[#FF4500]/60 rounded-full overflow-hidden">
                      <button type="button" onClick={() => removeOne(g)} aria-label="−" className="w-10 h-10 text-lg font-black hover:bg-[#FF4500] hover:text-white transition active:scale-90">−</button>
                      <span className="min-w-[2rem] text-center font-black text-sm">{g.qty}</span>
                      <button type="button" onClick={() => addOneMore(g)} aria-label="+" className="w-10 h-10 text-lg font-black hover:bg-[#FF4500] hover:text-white transition active:scale-90">+</button>
                    </div>
                    {g.qty > 1 && <span className="text-xs text-[var(--bb-muted)]">{ct.perUnit(item.price)}</span>}
                    <button type="button" onClick={() => removeGroup(g)} aria-label={ct.remove} className="w-10 h-10 rounded-full bg-red-500/10 text-red-400 text-xl font-black flex items-center justify-center shrink-0">×</button>
                  </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* ===== يضيفها؟ — اقتراحات من المنيو الحقيقي ===== */}
          {suggestions.length > 0 && (
            <div className="mt-5 pt-4 border-t border-dashed border-[var(--bb-border)]">
              <h4 className="text-base font-black text-[var(--bb-accent)] mb-3">{ct.addMore}</h4>
              <div className="grid grid-cols-3 gap-2">
                {suggestions.map((sug) => (
                  <button key={sug._id} type="button" onClick={() => addSuggestion(sug)} className="bg-[var(--bb-bg)] border border-[var(--bb-border)] hover:border-[#FF4500] rounded-2xl px-2 py-3 text-center transition active:scale-95">
                    <span className="block text-xs font-bold text-[var(--bb-text)] leading-snug min-h-[2rem]">{itemNameAr(sug, lang)}</span>
                    <span className="block text-sm font-black text-[#FF4500] mt-1">+{fromPriceOf(sug)} {ct.curShort}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* ===== الحساب ===== */}
          <div className="mt-5 pt-4 border-t border-dashed border-[var(--bb-border)] space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-[var(--bb-muted)] font-bold">{ct.subtotal}</span><span className="font-black text-[var(--bb-text)]">{itemsTotal} {ct.cur}</span></div>
            <div className="flex justify-between"><span className="text-[var(--bb-muted)] font-bold">{ct.delivery}</span><span className="font-black text-[var(--bb-accent)]">{deliveryFee} {ct.cur}</span></div>
            {orderDiscount > 0 && <div className="flex justify-between"><span className="text-green-500 font-bold">{ct.discount}</span><span className="font-black text-green-500">-{orderDiscount} {ct.cur}</span></div>}
            {orderType === 'delivery' && deliveryEta && <div className="flex justify-between"><span className="text-[var(--bb-muted)] font-bold">⏱️ {ct.eta}</span><span className="font-bold text-green-500">{deliveryEta.low === deliveryEta.high ? `${deliveryEta.low} ${ct.min}` : `${deliveryEta.low}–${deliveryEta.high} ${ct.min}`}</span></div>}
            {orderType === 'delivery' && deliveryEta && <p className="text-[11px] text-[var(--bb-muted)]">⏱️ {ct.etaNote}</p>}
            {orderType === 'delivery' && !selectedZone && <p className="text-[11px] text-[var(--bb-muted)]">{ct.etaZoneNote}</p>}
          </div>

          {/* ===== كود الخصم + النقاط ===== */}
          <div className="pt-4 mt-4 border-t border-dashed border-[var(--bb-border)] space-y-2">
            {promoApplied ? (
              <div className="flex justify-between items-center"><span className="text-green-500 font-bold text-sm">{ct.promoApplied(promoApplied.code, promoDiscount)}</span><button type="button" onClick={() => { setPromoApplied(null); setPromoMsg(''); }} className="text-xs text-[var(--bb-muted)] underline">{ct.cancelCode}</button></div>
            ) : (
              <div>
                <div className="flex gap-2">
                  <input value={promoInput} onChange={(e) => setPromoInput(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20))} placeholder={ct.promoPh} className="flex-1 min-w-0 bg-[var(--bb-bg)] border border-[var(--bb-border)] rounded-xl px-3 py-2.5 text-[var(--bb-text)] text-sm" dir="ltr" />
                  <button type="button" onClick={applyPromo} disabled={promoBusy || loyaltyBlocks > 0} className="bg-[var(--bb-accent)] text-white px-4 rounded-xl text-sm font-black disabled:opacity-50 shrink-0">{ct.apply}</button>
                </div>
                {promoMsg && <p className="text-[11px] mt-1 text-amber-600">{promoMsg}</p>}
              </div>
            )}
            {isLoggedInCustomer && loyaltyBalance >= 100 && !promoApplied && (
              <div>
                <p className="text-xs text-[var(--bb-accent)] font-bold">{ct.loyaltyHas(loyaltyBalance)}</p>
                <div className="flex gap-2 items-center mt-1">
                  <select value={loyaltyBlocks} onChange={(e) => setLoyaltyBlocks(Number(e.target.value))} className="w-full bg-[var(--bb-bg)] border border-[var(--bb-border)] rounded-xl px-3 py-2.5 text-[var(--bb-text)] text-sm">
                    <option value={0}>{ct.loyaltyNone}</option>
                    {Array.from({ length: maxLoyaltyBlocks }, (_, i) => i + 1).map(n => (<option key={n} value={n}>{ct.loyaltyOpt(n)}</option>))}
                  </select>
                </div>
                {loyaltyDiscount > 0 && <p className="text-xs text-green-500 font-bold mt-1">{ct.loyaltyDiscount(loyaltyDiscount)}</p>}
              </div>
            )}
            {isLoggedInCustomer && loyaltyBalance > 0 && loyaltyBalance < 100 && <p className="text-[11px] text-[var(--bb-muted)]">{ct.loyaltySoon(loyaltyBalance)}</p>}
          </div>

          {/* ===== الإجمالي ===== */}
          <div className="mt-4 pt-4 border-t-2 border-[#FF4500] flex justify-between items-center flex-wrap gap-2"><span className="text-lg font-black">{ct.grandTotal}</span><span className="text-3xl font-black text-[#FF4500] whitespace-nowrap">{finalTotal} {ct.curWord}</span></div>

          {/* ===== بيانات التوصيل والاستلام ===== */}
          <div className="mt-6 pt-5 border-t border-dashed border-[var(--bb-border)]">
            <h3 className="text-base font-black text-[var(--bb-accent)] mb-3">{ct.deliveryInfo}</h3>
            <div className="grid grid-cols-2 gap-3 mb-4">
              <button type="button" onClick={() => setOrderType('delivery')} className={`py-4 rounded-2xl font-bold text-sm transition active:scale-[0.98] ${orderType === 'delivery' ? 'bg-[#FF4500] text-white border border-[#FF4500]' : 'bg-[var(--bb-bg)] text-[var(--bb-muted)] border-[var(--bb-border)]'}`}>{ct.deliveryType}</button>
              <button type="button" onClick={() => setOrderType('pickup')} className={`py-4 rounded-2xl font-bold text-sm transition active:scale-[0.98] ${orderType === 'pickup' ? 'bg-[#FF4500] text-white border border-[#FF4500]' : 'bg-[var(--bb-bg)] text-[var(--bb-muted)] border-[var(--bb-border)]'}`}>{ct.pickupType}</button>
            </div>
            <div className="space-y-4">
              <div><label className="block text-xs text-[var(--bb-muted)] mb-1">{ct.phone}</label><input type="text" inputMode="numeric" maxLength="11" autoComplete="tel" value={customerPhone} onChange={(e) => setCustomerPhone(normalizeEgPhoneInput(e.target.value))} className="w-full bg-[var(--bb-bg)] border border-[var(--bb-border)] rounded-2xl p-4 text-[var(--bb-text)] text-sm" dir="ltr" />
                {customerPhone.length === 11 && isFakeEgPhone(customerPhone) && <p className="text-xs text-red-400 mt-1">{ct.phoneFake}</p>}
                {customerPhone.length === 11 && !isEgMobile(customerPhone) && <p className="text-xs text-red-400 mt-1">{ct.phonePrefix}</p>}
                {customerPhone.length === 11 && isEgMobile(customerPhone) && !isFakeEgPhone(customerPhone) && phoneInfo?.needsCallVerification && <p className="text-xs text-amber-600 mt-1">{ct.phoneVerify}</p>}
                {phoneInfo?.name && <p className="text-xs text-green-500 mt-1">{ct.phoneWelcome(phoneInfo.name)}</p>}
              </div>
              {!isLoggedInCustomer && (
                <div><label className="block text-xs text-[var(--bb-muted)] mb-1">{ct.pin}</label><input type="password" inputMode="numeric" maxLength="6" autoComplete="off" value={customerPin} onChange={(e) => setCustomerPin(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder={ct.pinPh} className="w-full bg-[var(--bb-bg)] border border-[var(--bb-border)] rounded-2xl p-4 text-[var(--bb-text)] text-sm" dir="ltr" />
                  <p className="text-[11px] text-[var(--bb-muted)] mt-1">{ct.pinHint}</p>
                </div>
              )}
              {isLoggedInCustomer && <p className="text-xs text-green-500 font-bold">{ct.loggedIn}</p>}
              <div><label className="block text-xs text-[var(--bb-muted)] mb-1">{ct.name}</label><input type="text" autoComplete="name" value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="w-full bg-[var(--bb-bg)] border border-[var(--bb-border)] rounded-2xl p-4 text-[var(--bb-text)] text-sm" /></div>
              {orderType === 'delivery' && (
                <>
                  <div><label className="block text-xs text-[var(--bb-muted)] mb-1">{ct.area}</label><select value={area} onChange={(e) => { const v = e.target.value; setArea(v); const z = (deliveryZones || []).find((zz) => zz.name === v); if (z) setSelectedZone(z); }} className="w-full bg-[var(--bb-bg)] border border-[var(--bb-border)] rounded-2xl p-4 text-[var(--bb-text)] text-sm cursor-pointer"><option value="">{ct.areaPh}</option>{areaOptions.map(a => (<option key={a} value={a}>{a}</option>))}</select></div>
                  <div><label className="block text-xs text-[var(--bb-muted)] mb-1">{ct.zone}</label><select value={selectedZone?._id || ''} onChange={(e) => { const z = deliveryZones.find((zz) => zz._id === e.target.value); setSelectedZone(z); if (z && BASE_AREAS.includes(z.name)) setArea(z.name); }} className="w-full bg-[var(--bb-bg)] border border-[var(--bb-border)] rounded-2xl p-4 text-[var(--bb-text)] text-sm cursor-pointer">{deliveryZones.map(z => (<option key={z._id} value={z._id}>{z.name} ({z.fee} {ct.curShort})</option>))}</select></div>
                  {savedAddresses.length > 0 && (
                    <div>
                      <label className="block text-xs text-[var(--bb-muted)] mb-1">{ct.savedAddresses}</label>
                      <div className="flex flex-wrap gap-2">
                        {savedAddresses.map((a, i) => (
                          <button key={i} type="button" onClick={() => { setCustomerAddress(a.address || ''); setAddressLabel(a.label || ''); }} className={`px-3 py-2 rounded-xl text-xs font-bold border ${customerAddress === a.address ? 'bg-[#FF4500] text-white border-[#FF4500]' : 'bg-[var(--bb-bg)] text-[var(--bb-muted)] border-[var(--bb-border)]'}`}>{a.label === 'بيت' ? '🏠 بيت' : a.label === 'شغل' ? '💼 شغل' : `📍 ${a.label || 'عنوان'}`}</button>
                        ))}
                        <button type="button" onClick={() => { setCustomerAddress(''); setAddressLabel(''); }} className="px-3 py-2 rounded-xl text-xs font-bold border bg-[var(--bb-bg)] text-[var(--bb-muted)] border-[var(--bb-border)]">{ct.newAddress}</button>
                      </div>
                    </div>
                  )}
                  <div>
                    <label className="block text-xs text-[var(--bb-muted)] mb-1">{ct.addressLabel}</label>
                    <div className="flex gap-2">
                      {['بيت', 'شغل'].map((l) => (
                        <button key={l} type="button" onClick={() => setAddressLabel(addressLabel === l ? '' : l)} className={`flex-1 py-2 rounded-xl text-xs font-bold border ${addressLabel === l ? 'bg-[#FF4500] text-white border-[#FF4500]' : 'bg-[var(--bb-bg)] text-[var(--bb-muted)] border-[var(--bb-border)]'}`}>{l === 'بيت' ? '🏠 بيت' : '💼 شغل'}</button>
                      ))}
                    </div>
                  </div>
                  <div><label className="block text-xs text-[var(--bb-muted)] mb-1">{area === 'الشروق' ? ct.addressOptional : ct.address}{addressLabel ? ` — ${addressLabel === 'بيت' ? '🏠 بيت' : addressLabel === 'شغل' ? '💼 شغل' : addressLabel}` : ''}</label><textarea value={customerAddress} onChange={(e) => setCustomerAddress(e.target.value)} className="w-full bg-[var(--bb-bg)] border border-[var(--bb-border)] rounded-2xl p-4 text-[var(--bb-text)] text-sm" /></div>
                  <div>
                    {loc ? (
                      <div className="flex items-center justify-between gap-3 bg-green-500/10 border border-green-500/40 rounded-2xl p-3 text-sm">
                        <a href={mapsLinkOf(loc)} target="_blank" rel="noreferrer" className="text-green-500 font-bold">{ct.locSet}</a>
                        <button type="button" onClick={() => setLoc(null)} className="text-xs text-[var(--bb-muted)] underline shrink-0">{ct.locClear}</button>
                      </div>
                    ) : (
                      <button type="button" onClick={shareLocation} disabled={locBusy} className="w-full bg-[var(--bb-bg)] border border-dashed border-[#FF4500]/60 text-[var(--bb-accent)] rounded-2xl p-3 text-sm font-bold hover:bg-[#FF4500]/10 transition active:scale-[0.98]">{locBusy ? ct.locBusy : ct.locBtn}</button>
                    )}
                    <p className="text-[11px] text-[var(--bb-muted)] mt-1">{ct.locHint}</p>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* ===== ذيل الإيصال ===== */}
          <div className="mt-6 pt-4 border-t border-dashed border-[var(--bb-border)] text-center">
            <p className="text-[11px] text-[var(--bb-muted)] mt-1">BAHBAH BURGER • BEEF • CHICKEN • NASHVILLE</p>
          </div>

          {/* ===== تأكيد الرقم (كما هو بالظبط) ===== */}
          {confirmOpen && (
            <div className="anim-fade-in fixed inset-0 z-[100] bg-black/80 flex items-center justify-center p-4" onClick={() => setConfirmOpen(false)}>
              <div dir="rtl" className="anim-sheet-in bg-[var(--bb-surface)] border border-[#FF4500]/60 rounded-3xl w-full max-w-sm p-6 text-center space-y-4" onClick={(e) => e.stopPropagation()}>
                <h3 className="text-xl font-black text-[var(--bb-accent)]">تأكيد رقم التليفون</h3>
                <p className="text-[var(--bb-muted)] text-sm">هنتواصل معاك على الرقم ده لتأكيد الأوردر. اتأكد إنه صح:</p>
                <div className="text-3xl font-black text-[var(--bb-text)] tracking-widest" dir="ltr">{customerPhone}</div>
                <p className="text-xs text-[var(--bb-muted)]">{customerName}{orderType === 'delivery' ? ` — المنطقة: ${area || 'الشروق'}${customerAddress.trim() ? ` — ${customerAddress}` : ''}` : ' — استلام من الفرع'}</p>
                <div className="flex gap-3">
                  <button type="button" onClick={() => setConfirmOpen(false)} className="flex-1 py-3 rounded-xl bg-[var(--bb-surface2)] text-[var(--bb-text)] font-bold transition active:scale-[0.98]">✏️ تعديل</button>
                  <button type="button" onClick={() => { setConfirmOpen(false); sendOrderToWhatsApp(); }} className="flex-1 py-3 rounded-xl bg-[#25D366] text-black font-black transition active:scale-[0.98]">✅ الرقم صح، ابعت</button>
                </div>
              </div>
            </div>
          )}
          {storeClosed && (
            <div className="mt-6 bg-red-500/10 border border-red-500/40 text-red-300 rounded-2xl p-4 text-sm font-bold text-center leading-relaxed">{closedMsgForLang(storeStatus.message, lang)}</div>
          )}
          <button onClick={requestSend} disabled={storeClosed} className={`w-full font-black text-lg py-4 rounded-2xl mt-4 transition active:scale-[0.98] ${storeClosed ? 'bg-[var(--bb-surface2)] text-[var(--bb-muted)] cursor-not-allowed' : 'bg-[#25D366] text-black'}`}>{storeClosed ? (lang === 'en' ? 'Orders are closed now' : 'الطلب مقفول دلوقتي') : t.whatsappOrder}</button>
        </div>
      )}
    </section>
  );
};


// ================= مراحل تتبع الأوردر للعميل =================
// دليفيري: اتأكد → بيتحضر → خرج للتوصيل → اتسلم | استلام: اتأكد → بيتحضر → جاهز للاستلام → اتسلم
const TRACK_STEPS = {
  delivery: ['اتأكد', 'بيتحضر', 'خرج للتوصيل', 'اتسلم'],
  pickup: ['اتأكد', 'بيتحضر', 'جاهز للاستلام', 'اتسلم']
};
const orderTrackingStage = (o) => {
  const steps = o?.orderType === 'delivery' ? TRACK_STEPS.delivery : TRACK_STEPS.pickup;
  if (!o) return { steps, current: -1, cancelled: false };
  if (o.status === 'cancelled') return { steps, current: -1, cancelled: true };
  if (o.status === 'completed') return { steps, current: 3, cancelled: false };
  if (o.outForDeliveryAt || o.status === 'ready') return { steps, current: 2, cancelled: false };
  if (o.status === 'preparing') return { steps, current: 1, cancelled: false };
  if (o.status === 'accepted') return { steps, current: 0, cancelled: false };
  return { steps, current: -1, cancelled: false }; // pending: بانتظار تأكيد المطعم
};
const OrderStepper = ({ order }) => {
  const t = orderTrackingStage(order);
  if (t.cancelled) return <p className="text-xs font-bold text-zinc-400">✖ الأوردر ملغي</p>;
  return (
    <div className="flex">
      {t.steps.map((label, i) => (
        <div key={label} className="flex-1 flex flex-col items-center">
          <div className="flex items-center w-full">
            <div className={`flex-1 h-0.5 ${i === 0 ? 'bg-transparent' : i <= t.current ? 'bg-[#FFB800]' : 'bg-zinc-800'}`} />
            <div className={`w-6 h-6 shrink-0 rounded-full flex items-center justify-center text-[11px] font-black ${i < t.current ? 'bg-[#FFB800] text-black' : i === t.current ? 'bg-[#FF4500] text-white animate-pulse' : 'bg-zinc-800 text-zinc-500'}`}>{i < t.current ? '✓' : i + 1}</div>
            <div className={`flex-1 h-0.5 ${i === t.steps.length - 1 ? 'bg-transparent' : i < t.current ? 'bg-[#FFB800]' : 'bg-zinc-800'}`} />
          </div>
          <span className={`text-[10px] mt-1 font-bold text-center leading-tight ${i <= t.current ? 'text-white' : 'text-zinc-500'}`}>{label}</span>
        </div>
      ))}
    </div>
  );
};

// ---------- وقت التوصيل اللي بيحدده الكاشير للأوردر (بيظهر للعميل في "طلباتي") ----------

// ================= صفحة تتبع الأوردر العامة — برقم الأوردر من غير تسجيل دخول =================
// الخطوات زي المعاينة: تم الإرسال → قيد التجهيز → في الطريق → مكتمل
// pending → الخطوة 1، accepted/preparing → الخطوة 2، ready/خرج للتوصيل → الخطوة 3، completed → كله ✓، cancelled → بانر إلغاء
const TRACK_PAGE_STEPS = {
  delivery: ['تم الإرسال', 'قيد التجهيز', 'في الطريق', 'مكتمل'],
  pickup: ['تم الإرسال', 'قيد التجهيز', 'جاهز للاستلام', 'مكتمل']
};
const trackStageOf = (o) => {
  const steps = o?.orderType === 'delivery' ? TRACK_PAGE_STEPS.delivery : TRACK_PAGE_STEPS.pickup;
  if (!o) return { steps, current: -1, cancelled: false, done: false };
  if (o.status === 'cancelled') return { steps, current: -1, cancelled: true, done: false };
  if (o.status === 'completed') return { steps, current: 3, cancelled: false, done: true };
  if (o.outForDeliveryAt || o.status === 'ready') return { steps, current: 2, cancelled: false, done: false };
  if (o.status === 'accepted' || o.status === 'preparing') return { steps, current: 1, cancelled: false, done: false };
  return { steps, current: 0, cancelled: false, done: false }; // pending: تم الإرسال
};
const trackHeadlineOf = (o, stage) => {
  if (stage.cancelled) return { title: 'الأوردر ملغي', sub: 'تم إلغاء هذا الأوردر، ولو محتاج مساعدة كلّم المطعم.' };
  if (stage.done) return { title: 'تم تسليم طلبك', sub: 'بالهنا والشفا، نتمنى يعجبك ونشوفك تاني قريب.' };
  if (stage.current === 2) return o?.orderType === 'delivery'
    ? { title: 'طلبك في الطريق', sub: 'السواق خرج بالأوردر وهيوصلك قريب.' }
    : { title: 'طلبك جاهز للاستلام', sub: 'تقدر تيجي تستلمه من الفرع في أي وقت.' };
  if (stage.current === 1) return { title: 'جاري تجهيز طلبك', sub: 'يتم تحضير طلبك، يمكنك متابعة حالته هنا.' };
  return { title: 'تم إرسال طلبك', sub: 'استلمنا طلبك وبنأكده، تابع حالته هنا.' };
};
// نافذة التوصيل المتوقعة: من دلوقتي + مدة الكاشير (etaMinutes) لحد +30 دقيقة — بتتحسب في المتصفح
const etaWindowOf = (etaMinutes) => {
  const eta = Number(etaMinutes);
  if (!Number.isFinite(eta) || eta <= 0) return null;
  const from = new Date(Date.now() + eta * 60000);
  const to = new Date(Date.now() + (eta + 30) * 60000);
  const timeFmt = (d) => d.toLocaleTimeString('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit' });
  return {
    time: `${timeFmt(from)} – ${timeFmt(to)}`,
    date: from.toLocaleDateString('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  };
};

const TrackOrderPage = ({ menuItems, lang }) => {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadTrack = async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const r = await fetch(`${API_BASE}/api/orders/track/${encodeURIComponent(String(orderId || '').trim())}`);
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setOrder(null); setError(d.error || 'الأوردر مش موجود'); }
      else { setOrder(d); setError(''); }
    } catch { setError('تعذر الاتصال بالسيرفر، حاول تاني.'); }
    if (!quiet) setLoading(false);
  };

  useEffect(() => { loadTrack(); }, [orderId]);
  // تحديث تلقائي كل 20 ثانية والصفحة مفتوحة
  useEffect(() => { const t = setInterval(() => loadTrack(true), 20000); return () => clearInterval(t); }, [orderId]);

  // صورة الصنف من المنيو: بمطابقة الـ id الأول، وبعدين الاسم — ولو مفيش، الصورة المحلية
  const thumbByLine = (line) => {
    const byId = (menuItems || []).find((m) => String(m._id) === String(line.itemId || ''));
    const byName = byId || (menuItems || []).find((m) => normMenuKey(m.name) === normMenuKey(line.name));
    return itemImg(byName?.image);
  };

  const stage = trackStageOf(order);
  const head = trackHeadlineOf(order, stage);
  const etaWindow = order?.orderType === 'delivery' && Number(order?.etaMinutes) > 0 && order?.status !== 'completed' && order?.status !== 'cancelled' ? etaWindowOf(order.etaMinutes) : null;
  const totalPieces = (order?.items || []).reduce((s, it) => s + (Number(it.quantity) || 0), 0);

  return (
    <section className="px-4 py-6 max-w-[520px] mx-auto min-h-screen bg-[var(--bb-bg)] text-[var(--bb-text)]">
      <div className="flex items-center justify-between px-2 pb-3">
        <button onClick={() => navigate(-1)} className="text-xl font-black" aria-label="رجوع">←</button>
        <h2 className="text-xl font-black">تتبع الطلب</h2>
        <span className="text-sm font-black text-[#FFB800]">BAHBAH 🍔</span>
      </div>
      {loading ? (
        <p className="text-center text-[var(--bb-muted)] py-16">⏳ بنحمّل طلبك...</p>
      ) : error || !order ? (
        <div className="bg-[var(--bb-surface)] rounded-[2rem] p-8 border border-[var(--bb-border)] text-center mt-4">
          <p className="text-lg font-black mb-2">الأوردر مش موجود</p>
          <p className="text-sm text-[var(--bb-muted)] mb-5">{error || 'اتأكد من رقم الأوردر وحاول تاني.'}</p>
          <button onClick={() => navigate('/my-orders')} className="bg-[#FF4500] text-white font-black px-6 py-3 rounded-xl text-sm transition active:scale-[0.98]">روح لطلباتي</button>
        </div>
      ) : (
        <>
          <div className="bg-[var(--bb-surface)] rounded-[1.5rem] p-5 border border-[var(--bb-border)] mb-4">
            <span className="inline-flex items-center gap-1.5 text-[13px] font-black text-[var(--bb-muted)] border border-[var(--bb-border)] rounded-full px-3 py-1 mb-4" dir="ltr">▣ #{order.orderId} · متابعة طلبك</span>
            <div className="flex items-center gap-3">
              <div className="w-[52px] h-[52px] shrink-0 rounded-2xl bg-[#FF4500]/10 flex items-center justify-center">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#FFB800" strokeWidth="2.2" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
              </div>
              <div>
                <h3 className="text-[21px] font-black leading-snug">{head.title}</h3>
                <p className="text-[13px] text-[var(--bb-muted)] leading-relaxed">{head.sub}</p>
              </div>
            </div>
            {stage.cancelled && (
              <p className="mt-4 text-sm font-black text-red-400 bg-red-500/10 border border-red-500/40 rounded-xl px-3 py-2 text-center">✖ الأوردر ملغي</p>
            )}
            {etaWindow && (
              <div className="bg-[var(--bb-surface2)] border border-[var(--bb-border)] rounded-xl px-4 py-3 mt-4">
                <div className="text-xs font-bold text-[var(--bb-muted)]">التوصيل المتوقع</div>
                <div className="text-[19px] font-black mt-0.5" dir="ltr" style={{ textAlign: 'right' }}>{etaWindow.time}</div>
                <div className="text-xs text-[var(--bb-muted)] mt-0.5">{etaWindow.date}</div>
              </div>
            )}
            {order.orderType !== 'delivery' && !stage.cancelled && (
              <p className="mt-4 text-sm font-bold text-[var(--bb-muted)] bg-[var(--bb-surface2)] border border-[var(--bb-border)] rounded-xl px-3 py-2 text-center">📍 استلام من الفرع — مول الجوهرة، مدينة الشروق</p>
            )}
            {!stage.cancelled && (
              <div className="flex mt-5 mb-1">
                {stage.steps.map((label, i) => (
                  <div key={label} className="flex-1 flex flex-col items-center">
                    <div className="flex items-center w-full">
                      <div className={`flex-1 h-[3px] ${i === 0 ? 'bg-transparent' : i <= stage.current ? 'bg-[#FFB800]' : 'bg-[var(--bb-border)]'}`} />
                      <div className={`w-[35px] h-[35px] shrink-0 rounded-full flex items-center justify-center text-[15px] font-black border-2 ${i < stage.current || stage.done ? 'bg-[#FFB800] border-[#FFB800] text-black' : i === stage.current ? 'bg-[#FF4500] border-[#FF4500] text-white animate-pulse' : 'bg-[var(--bb-surface2)] border-[var(--bb-border)] text-[var(--bb-muted)]'}`}>{i < stage.current || stage.done ? '✓' : i + 1}</div>
                      <div className={`flex-1 h-[3px] ${i === stage.steps.length - 1 ? 'bg-transparent' : i < stage.current ? 'bg-[#FFB800]' : 'bg-[var(--bb-border)]'}`} />
                    </div>
                    <span className={`text-[11px] mt-1.5 font-black text-center leading-tight ${i === stage.current ? 'text-[#FFB800]' : i < stage.current || stage.done ? 'text-[var(--bb-text)]' : 'text-[var(--bb-muted)]'}`}>{label}</span>
                  </div>
                ))}
              </div>
            )}
            <a href={`tel:${RESTAURANT_PHONE}`} className="block w-full text-center bg-[#FFB800]/10 text-[#FFB800] border-[1.5px] border-[#FFB800] font-black text-base py-3.5 rounded-2xl mt-4">📞 تواصل مع المتجر</a>
          </div>

          <div className="bg-[var(--bb-surface)] rounded-[1.5rem] p-5 border border-[var(--bb-border)] mb-4">
            <div className="flex gap-3 items-start py-3 pt-0 border-b border-dashed border-[var(--bb-border)]">
              <div className="w-[38px] h-[38px] shrink-0 rounded-xl bg-[var(--bb-surface2)] flex items-center justify-center text-lg">👤</div>
              <div>
                <div className="text-xs font-bold text-[var(--bb-muted)]">بيانات التواصل</div>
                <div className="text-[15px] font-black leading-relaxed">{order.customerName || '—'}<small className="block text-[13px] font-bold text-[var(--bb-muted)]" dir="ltr">{order.customerPhone || ''}</small></div>
              </div>
            </div>
            <div className="flex gap-3 items-start py-3 pb-0">
              <div className="w-[38px] h-[38px] shrink-0 rounded-xl bg-[var(--bb-surface2)] flex items-center justify-center text-lg">📍</div>
              <div>
                <div className="text-xs font-bold text-[var(--bb-muted)]">{order.orderType === 'delivery' ? 'عنوان التوصيل' : 'الاستلام'}</div>
                {order.orderType === 'delivery' ? (
                  <div className="text-[15px] font-black leading-relaxed">{order.area || order.zoneName || 'الشروق'}<small className="block text-[13px] font-bold text-[var(--bb-muted)]">{order.customerAddress || ''}{order.addressLabel ? ` — ${order.addressLabel}` : ''}</small></div>
                ) : (
                  <div className="text-[15px] font-black leading-relaxed">استلام من الفرع<small className="block text-[13px] font-bold text-[var(--bb-muted)]">مول الجوهرة، مدينة الشروق</small></div>
                )}
              </div>
            </div>
          </div>

          <div className="bg-[var(--bb-surface)] rounded-[1.5rem] p-5 border border-[var(--bb-border)]">
            <div className="font-black text-[15px] mb-1">ملخص الطلب <span className="text-xs font-bold text-[var(--bb-muted)]">· {totalPieces} قطعة</span></div>
            {(order.items || []).map((it, idx) => (
              <div key={idx} className="flex gap-3 items-center py-2.5 border-b border-[var(--bb-border)] last:border-b-0">
                <div className="relative w-14 h-14 shrink-0 rounded-2xl overflow-hidden bg-[var(--bb-surface2)]">
                  <img src={thumbByLine(it)} alt="" className="w-full h-full object-cover" />
                  <span className="absolute bg-black/75 text-white text-[11px] font-black px-2 py-px rounded-full" style={{ bottom: 3, insetInlineStart: 3 }} dir="ltr">x{Number(it.quantity) || 1}</span>
                </div>
                <div className="min-w-0">
                  <div className="text-[15px] font-black leading-snug">{itemNameAr({ name: it.name }, lang)}</div>
                  {(it.modifiers || []).length > 0 && <div className="text-xs text-[var(--bb-muted)] mt-0.5">{(it.modifiers || []).map((m) => localizeModifierOption(m, lang)).join(' · ')}</div>}
                </div>
                <div className="ms-auto text-[15px] font-black text-[#FFB800] whitespace-nowrap">{(Number(it.price) || 0) * (Number(it.quantity) || 0)} ج</div>
              </div>
            ))}
            <div className="mt-3">
              <div className="flex justify-between text-sm font-bold text-[var(--bb-muted)] py-1"><span>الأصناف</span><span>{order.itemsTotal} ج</span></div>
              {order.orderType === 'delivery' && <div className="flex justify-between text-sm font-bold text-[var(--bb-muted)] py-1"><span>رسوم التوصيل</span><span>{order.deliveryFee} ج</span></div>}
              <div className="flex justify-between text-[17px] font-black border-t-2 border-[var(--bb-border)] mt-2 pt-3"><span>الإجمالي</span><b className="text-[#FFB800]">{order.grandTotal} ج</b></div>
            </div>
          </div>
        </>
      )}
    </section>
  );
};


// ================= صفحة "طلباتي" للعميل: بياناته المحفوظة + سجل أوردراته + إعادة الطلب + التقييم =================
// مجموعات الاختيارات لصنف (من modifierGroups، أو من sizes/addons القديمة)
const groupsOfItem = (item) => {
  let groups = [...(item.modifierGroups || [])];
  if (groups.length === 0 && (item.sizes?.length > 0 || item.addons?.length > 0)) {
    if (item.sizes?.length > 0) groups.push({ name: 'اختر الحجم', min: 1, max: 1, options: item.sizes });
    if (item.addons?.length > 0) groups.push({ name: 'الإضافات الاختيارية', min: 0, max: item.addons.length, options: item.addons });
  }
  return groups;
};

// إعادة الطلب بالأسعار الحالية — نفس منطق نص كفتة: السعر والاختيارات من المنيو الحالي بسعر اليوم، مش من الأوردر القديم
const stripModPrice = (text) => String(text || '').replace(/\s*\(\s*\+?\s*\d+(?:\.\d+)?\s*ج\s*\)\s*$/, '').trim();
// يرجع { price, mods, selections, name } بسعر اليوم، أو null لو الصنف مينفعش يتعاد زي ما هو
// (مثلاً حجم إجباري اتشال من المنيو، أو محتوى بوكس اتشال فبقى ناقص)
const buildReorderUnit = (cat, oldMods) => {
  const groups = groupsOfItem(cat);
  // بوكس: الاختيارات "2× اسم الصنف" ولازم مجموعها = عدد الأصناف المطلوب
  if (cat.type === 'box' && Array.isArray(cat.boxItems) && cat.boxItems.length > 0 && groups.length === 0) {
    const allowed = new Set(cat.boxItems.map((b) => String(b.name || '').trim()));
    const picks = [];
    let total = 0;
    (Array.isArray(oldMods) ? oldMods : []).forEach((m) => {
      const mm = /^\s*(\d+)\s*×\s*(.+?)\s*$/.exec(String(m || ''));
      if (!mm) return;
      const name = mm[2].trim();
      const cnt = Number(mm[1]);
      if (!allowed.has(name) || cnt < 1) return;
      picks.push(`${cnt}× ${name}`);
      total += cnt;
    });
    const boxMax = Number(cat.maxItems) || 0;
    if (boxMax > 0 ? total !== boxMax : total === 0) return null;
    return { price: getDiscountedPrice(cat.price, cat.discount), mods: picks, selections: [], name: cat.name };
  }
  const selectionsByGroup = groups.map(() => []);
  (Array.isArray(oldMods) ? oldMods : []).forEach((modifier) => {
    const text = String(modifier || '').trim();
    const colon = text.indexOf(':');
    if (colon < 0) return;
    const groupName = text.slice(0, colon).trim();
    const optionName = stripModPrice(text.slice(colon + 1));
    let gi = groups.findIndex((g) => String(g.name || '').trim() === groupName);
    if (gi < 0) gi = groups.findIndex((g) => (g.options || []).some((o) => String(o.name || '').trim() === optionName));
    if (gi < 0) return;
    const oi = (groups[gi].options || []).findIndex((o) => String(o.name || '').trim() === optionName);
    if (oi >= 0 && !selectionsByGroup[gi].includes(oi)) selectionsByGroup[gi].push(oi);
  });
  const legacyMode = !(Array.isArray(cat.modifierGroups) && cat.modifierGroups.length > 0);
  const legacySized = legacyMode && Array.isArray(cat.sizes) && cat.sizes.length > 0;
  let unitPrice = !legacySized && Number(cat.price) > 0 ? getDiscountedPrice(cat.price, cat.discount) : 0;
  const mods = [];
  const selections = [];
  for (let gi = 0; gi < groups.length; gi += 1) {
    const group = groups[gi];
    const selectedCount = selectionsByGroup[gi].length;
    const min = Number.isFinite(Number(group.min)) ? Number(group.min) : 0;
    const max = Number.isFinite(Number(group.max)) ? Number(group.max) : (group.options || []).length;
    if (selectedCount < min || selectedCount > max) return null;
    if (selectionsByGroup[gi].length) selections.push({ groupIndex: gi, optionIndices: [...selectionsByGroup[gi]] });
    selectionsByGroup[gi].forEach((oi) => {
      const option = (group.options || [])[oi];
      if (!option) return;
      const optionPrice = legacyMode && group.name === 'الإضافات الاختيارية' ? Math.round(Number(option.price) || 0) : getDiscountedPrice(option.price, cat.discount);
      unitPrice += optionPrice;
      mods.push(`${group.name}: ${option.name}${optionPrice > 0 ? ` (+${optionPrice} ج)` : ''}`);
    });
  }
  return { price: unitPrice, mods, selections, name: cat.name };
};

const MyOrdersPage = ({ cart, setCart, menuItems, lang }) => {
  const navigate = useNavigate();
  const [session, setSession] = useState(() => readCustomerSession());
  const [profile, setProfile] = useState(null);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(!!readCustomerSession()?.token);
  const [loginPhone, setLoginPhone] = useState(() => readCustomerSession()?.phone || '');
  const [loginPin, setLoginPin] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [trackSearch, setTrackSearch] = useState('');
  const [ratingDraft, setRatingDraft] = useState({});
  const [ratingBusy, setRatingBusy] = useState(null);
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [newPin2, setNewPin2] = useState('');
  const [pinMsg, setPinMsg] = useState('');

  const loadMe = async (token, quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const r = await fetch(`${API_BASE}/api/customers/me`, { headers: { Authorization: `Bearer ${token}` } });
      if (r.status === 401) { clearCustomerSession(); setSession(null); setProfile(null); setOrders([]); if (!quiet) setLoading(false); return; }
      const d = await r.json().catch(() => ({}));
      setProfile(d.profile || null);
      setOrders(Array.isArray(d.orders) ? d.orders : []);
    } catch { if (!quiet) setNotice('تعذر الاتصال بالسيرفر، حاول تاني.'); }
    if (!quiet) setLoading(false);
  };

  useEffect(() => { if (session?.token) loadMe(session.token); }, []);
  // من غير دخول: أوردرات المتصفح المحفوظة + بحث تلقائي برقم التليفون المحفوظ (لو موجود)
  useEffect(() => {
    if (session?.token) return;
    loadSavedOrders();
    const savedPhone = readMyPhone();
    if (isEgMobile(normalizeEgPhoneInput(savedPhone))) { setPhoneLookup(normalizeEgPhoneInput(savedPhone)); runPhoneLookup(savedPhone, true); }
  }, []);
  // تتبع الأوردر: تحديث تلقائي كل 20 ثانية والصفحة مفتوحة (من غير ما يظهر "بنحمّل...")
  useEffect(() => {
    if (session?.token) {
      const t = setInterval(() => loadMe(session.token, true), 20000);
      return () => clearInterval(t);
    }
    if (!lookedUpPhone) return;
    const t = setInterval(() => runPhoneLookup(lookedUpPhone, true), 20000);
    return () => clearInterval(t);
  }, [session?.token, lookedUpPhone]);

  const handleLogin = async () => {
    const phone = normalizeEgPhoneInput(loginPhone);
    if (!isEgMobile(phone)) return setLoginError('اكتب رقم موبايل صحيح (11 رقم بيبدأ بـ 01).');
    if (!loginPin.trim()) return setLoginError('اكتب الرقم السري.');
    setLoginBusy(true); setLoginError('');
    try {
      const r = await fetch(`${API_BASE}/api/customers/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone, pin: loginPin.trim() }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setLoginError(d.error || 'تعذر الدخول، حاول تاني.'); setLoginBusy(false); return; }
      const s = { token: d.token, phone };
      saveCustomerSession(s); setSession(s); setLoginPin('');
      await loadMe(d.token);
    } catch { setLoginError('تعذر الاتصال بالسيرفر، حاول تاني.'); }
    setLoginBusy(false);
  };

  const handleLogout = () => { clearCustomerSession(); setSession(null); setProfile(null); setOrders([]); };

  // ===== طلبات سابقة من غير دخول (الأساسي: بحث برقم التليفون) =====
  const [phoneLookup, setPhoneLookup] = useState(() => readMyPhone());
  const [phoneOrders, setPhoneOrders] = useState([]);
  const [phoneLoading, setPhoneLoading] = useState(false);
  const [phoneError, setPhoneError] = useState('');
  const [phoneLookedUp, setPhoneLookedUp] = useState(false);
  const [lookedUpPhone, setLookedUpPhone] = useState('');
  const [savedOrders, setSavedOrders] = useState([]);
  const [showLogin, setShowLogin] = useState(false);

  // البحث برقم التليفون بس — من غير رقم سري. الرد مفيهوش عنوان ولا رابط موقع.
  const runPhoneLookup = async (rawPhone, quiet = false) => {
    const phone = normalizeEgPhoneInput(rawPhone);
    if (!isEgMobile(phone)) { setPhoneError('اكتب رقم موبايل صحيح (11 رقم بيبدأ بـ 01).'); setPhoneOrders([]); setPhoneLookedUp(false); setLookedUpPhone(''); return; }
    if (!quiet) setPhoneLoading(true);
    setPhoneError('');
    try {
      const r = await fetch(`${API_BASE}/api/orders/by-phone/${encodeURIComponent(phone)}`);
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setPhoneError(d.error || 'تعذر تحميل الطلبات، حاول تاني.'); setPhoneOrders([]); }
      else { setPhoneOrders(Array.isArray(d.orders) ? d.orders : []); saveMyPhone(phone); }
      setPhoneLookedUp(true);
      setLookedUpPhone(phone);
    } catch { setPhoneError('تعذر الاتصال بالسيرفر، حاول تاني.'); setPhoneOrders([]); }
    if (!quiet) setPhoneLoading(false);
  };

  // أوردرات المتصفح ده (أرقام محفوظة محلياً) — بتتجاب من صفحة التتبع العامة
  const loadSavedOrders = async () => {
    const ids = readMyOrderIds();
    if (ids.length === 0) { setSavedOrders([]); return; }
    const out = [];
    for (const id of ids) {
      try {
        const r = await fetch(`${API_BASE}/api/orders/track/${encodeURIComponent(id)}`);
        if (!r.ok) continue;
        const d = await r.json().catch(() => null);
        if (d && d.orderId) out.push(d);
      } catch {}
    }
    setSavedOrders(out);
  };

  // دمج نتائج التليفون مع أوردرات المتصفح — من غير تكرار، الأحدث الأول
  const noLoginOrders = (() => {
    const map = new Map();
    [...phoneOrders, ...savedOrders].forEach((o) => { if (o?.orderId && !map.has(o.orderId)) map.set(o.orderId, o); });
    return [...map.values()].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  })();

  // بحث برقم الأوردر: بيفتح صفحة التتبع العامة بالرقم اللي اتكتب
  const goTrackSearch = () => { const v = String(trackSearch || '').trim(); if (v) navigate(`/track/${encodeURIComponent(v)}`); };

  const handleChangePin = async () => {
    if (!oldPin.trim() || !newPin.trim()) return setPinMsg('اكتب الرقم السري القديم والجديد.');
    if (newPin.trim() !== newPin2.trim()) return setPinMsg('الرقم السري الجديد مش متطابق.');
    if (isWeakCustomerPin(newPin.trim())) return setPinMsg('الرقم السري الجديد لازم يكون 4 لـ 6 أرقام ومش رقم سهل التخمين (زي 1234).');
    try {
      const r = await fetch(`${API_BASE}/api/customers/change-pin`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.token}` }, body: JSON.stringify({ oldPin: oldPin.trim(), newPin: newPin.trim() }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return setPinMsg(d.error || 'تعذر تغيير الرقم السري.');
      setOldPin(''); setNewPin(''); setNewPin2(''); setPinMsg('✅ تم تغيير الرقم السري.');
    } catch { setPinMsg('تعذر الاتصال بالسيرفر.'); }
  };

  const submitRating = async (order) => {
    const draft = ratingDraft[order.orderId] || {};
    const stars = Number(draft.stars) || 0;
    if (stars < 1 || stars > 5) return alert('اختار من نجمة لـ 5 نجوم.');
    setRatingBusy(order.orderId);
    try {
      const r = await fetch(`${API_BASE}/api/orders/${encodeURIComponent(order.orderId)}/rate`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.token}` }, body: JSON.stringify({ stars, comment: (draft.comment || '').slice(0, 300) }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { alert(d.error || 'تعذر حفظ التقييم.'); setRatingBusy(null); return; }
      setOrders(prev => prev.map(o => o.orderId === order.orderId ? { ...o, rating: d.rating } : o));
      setRatingDraft(prev => ({ ...prev, [order.orderId]: { stars: d.rating.stars, comment: d.rating.comment || '' } }));
    } catch { alert('تعذر الاتصال بالسيرفر.'); }
    setRatingBusy(null);
  };

  const reorder = async (order) => {
    setNotice('');
    let fresh = [];
    try {
      const res = await fetch(`${API_BASE}/api/items`);
      fresh = await res.json();
    } catch (err) {
      return setNotice('تعذر تحميل المنيو، حاول تاني.');
    }
    if (!Array.isArray(fresh)) return setNotice('تعذر تحميل المنيو، حاول تاني.');
    const byId = new Map(fresh.map((i) => [String(i._id), i]));
    const entries = [];
    const skipped = [];
    for (const line of (order.items || [])) {
      const menuItem = byId.get(String(line.itemId));
      if (!menuItem || menuItem.available === false) { skipped.push(itemNameAr({ name: line.name }, lang)); continue; }
      const built = buildReorderUnit(menuItem, line.modifiers);
      if (!built) { skipped.push(itemNameAr({ name: line.name }, lang)); continue; }
      const qty = Math.max(1, Math.min(99, Number(line.quantity) || 1));
      for (let k = 0; k < qty; k++) {
        entries.push({ ...menuItem, cartId: Date.now() + Math.random() + k, price: built.price, modifiersInfo: built.mods, modifierSelections: built.selections, notes: line.notes || '' });
      }
    }
    const skippedNote = skipped.length > 0 ? ('الأصناف دي مش متاحة دلوقتي ومتضافتش: ' + [...new Set(skipped)].join('، ')) : '';
    if (entries.length > 0) {
      setCart([...cart, ...entries]);
      // التنبيه بيسافر مع العميل لصفحة السلة عشان يشوفه (مبيفضلش على صفحة طلباتي بعد ما يمشي منها)
      navigate('/cart', skippedNote ? { state: { reorderNote: skippedNote } } : undefined);
      return;
    }
    if (skippedNote) setNotice(skippedNote);
    else setNotice('مفيش أصناف في الأوردر ده.');
  };

  // كروت الأوردرات (نفس الشكل للداخل واللي من غير دخول) — الكارت مبيعرضش عنوان أبداً
  const renderOrderCards = (list, emptyText) => (
    <>
          {list.length === 0 ? (
            <p className="text-[var(--bb-muted)] text-sm">{emptyText}</p>
          ) : (
            <div className="space-y-4">
              {list.map((o) => {
                const draft = ratingDraft[o.orderId] || { stars: o.rating?.stars || 0, comment: o.rating?.comment || '' };
                return (
                  <div key={o.orderId} className="anim-rise bg-[var(--bb-surface)] rounded-[2rem] p-6 border border-[var(--bb-border)]">
                    <div className="flex justify-between items-center gap-2 mb-1">
                      <span className="font-black text-base" dir="ltr">#{o.orderId}</span>
                      <span className={`text-[11px] font-black px-3 py-1 rounded-full whitespace-nowrap ${o.status === 'completed' ? 'bg-green-500/15 text-green-400' : o.status === 'cancelled' ? 'bg-red-500/15 text-red-400' : 'bg-amber-500/15 text-amber-400'}`}>{o.status === 'completed' ? 'مكتمل' : o.status === 'cancelled' ? 'ملغي' : 'قيد التنفيذ'}</span>
                    </div>
                    <p className="text-xs text-[var(--bb-muted)] font-bold leading-relaxed mb-3">{o.createdAt ? new Date(o.createdAt).toLocaleString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''}<br />{o.orderType === 'delivery' ? 'توصيل - شامل رسوم التوصيل' : 'استلام من الفرع'}</p>
                    <div className="mb-4"><OrderStepper order={o} /></div>
                    {o.orderType === 'delivery' && Number(o.etaMinutes) > 0 && o.status !== 'completed' && o.status !== 'cancelled' && (
                      <p className="text-sm font-black text-[var(--bb-accent)] bg-[var(--bb-accent)]/10 border border-[var(--bb-accent)]/40 rounded-xl px-3 py-2 mb-4 text-center">🕐 هيوصلك خلال {Number(o.etaMinutes)} دقيقة</p>
                    )}
                    <div className="space-y-1 mb-3">
                      {(o.items || []).map((it, idx) => (
                        <div key={idx} className="text-sm">
                          <span className="text-[var(--bb-text)]">{it.quantity}× {itemNameAr({ name: it.name }, lang)}</span>
                          <span className="text-[var(--bb-accent)]"> — {it.price * it.quantity} ج.م</span>
                          {(it.modifiers || []).map((m, i) => (<p key={i} className="text-xs text-[var(--bb-muted)] pr-3">- {localizeModifierOption(m, lang)}</p>))}
                          {it.notes && <p className="text-xs text-[var(--bb-accent)] pr-3">📝 {it.notes}</p>}
                        </div>
                      ))}
                    </div>
                    <div className="pt-3 border-t border-[var(--bb-border)]">
                      <div className="flex justify-between items-center text-sm font-bold">
                        <span className="text-[var(--bb-muted)]">إجمالي الطلب</span><span className="text-[var(--bb-accent)] text-lg font-black">{o.grandTotal} ج.م</span>
                      </div>
                      <p className="text-[11px] text-[var(--bb-muted)] font-bold mt-1">{o.orderType === 'delivery' ? 'توصيل - شامل رسوم التوصيل' : 'استلام من الفرع'}</p>
                    </div>
                    {o.status === 'completed' && Number(o.loyaltyPointsEarned) > 0 && <p className="text-xs text-green-400 font-bold mt-2">🎉 تم إضافة {o.loyaltyPointsEarned} نقطة، تقدر تستبدلهم بخصم</p>}
                    <div className="flex gap-2 mt-4 flex-wrap">
                      <button onClick={() => reorder(o)} className="flex-1 min-w-[140px] bg-[#FF4500] text-white font-bold py-3 rounded-xl text-sm transition active:scale-[0.98]">🔁 إعادة الطلب</button>
                      <button onClick={() => navigate(`/track/${encodeURIComponent(o.orderId)}`)} className="flex-1 min-w-[140px] bg-transparent text-[var(--bb-text)] border-[1.5px] border-[var(--bb-border)] font-bold py-3 rounded-xl text-sm transition active:scale-[0.98]">عرض الطلب</button>
                    </div>
                    {session?.token && o.status === 'completed' && (o.rating ? (
                      <div className="mt-4 pt-4 border-t border-[var(--bb-border)]">
                        <p className="text-sm font-bold mb-1">تقييمك للأوردر: <span className="text-amber-300">{'★'.repeat(Number(o.rating.stars))}{'☆'.repeat(Math.max(0, 5 - Number(o.rating.stars)))}</span></p>
                        {o.rating.comment && <p className="text-xs text-[var(--bb-muted)]">💬 {o.rating.comment}</p>}
                      </div>
                    ) : (
                      <div className="mt-4 pt-4 border-t border-[var(--bb-border)]">
                        <p className="text-sm font-bold mb-2">قيّم الأوردر:</p>
                        <div className="flex gap-1 mb-2">
                          {[1, 2, 3, 4, 5].map(n => (
                            <button key={n} type="button" onClick={() => setRatingDraft(prev => ({ ...prev, [o.orderId]: { ...draft, stars: n } }))} className="text-3xl leading-none transition active:scale-125">{n <= (draft.stars || 0) ? '⭐' : '☆'}</button>
                          ))}
                        </div>
                        <textarea value={draft.comment || ''} onChange={(e) => setRatingDraft(prev => ({ ...prev, [o.orderId]: { ...draft, comment: e.target.value.slice(0, 300) } }))} placeholder="قولنا رأيك (اختياري)..." className="w-full bg-[var(--bb-bg)] border border-[var(--bb-border)] rounded-xl p-3 text-sm mb-2" />
                        <button onClick={() => submitRating(o)} disabled={ratingBusy === o.orderId} className="text-xs font-bold bg-[var(--bb-accent)] text-black px-4 py-2 rounded-xl disabled:opacity-60 transition active:scale-95">إرسال التقييم</button>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          )}
    </>
  );

  if (!session?.token) {
    return (
      <section className="px-6 py-12 max-w-4xl mx-auto min-h-screen bg-[var(--bb-bg)] text-[var(--bb-text)]">
        <h2 className="text-3xl font-black text-[var(--bb-accent)] mb-6">📋 طلباتي</h2>
        {notice && <p className="text-sm text-amber-300 mb-4">{notice}</p>}
        <div className="anim-sheet-in bg-[var(--bb-surface)] rounded-[2.5rem] p-6 border border-[var(--bb-border)] mb-6">
          <h3 className="text-lg font-black mb-1">شوف طلباتك برقم تليفونك</h3>
          <p className="text-sm text-[var(--bb-muted)] mb-4 leading-relaxed">اكتب رقم التليفون اللي طلبت بيه — من غير رقم سري — وهتشوف طلباتك اللي فاتت وتقدر تعيد أي طلب. والعنوان هتكتبه بنفسك وانت بتطلب الأوردر الجاي.</p>
          <div className="flex gap-2">
            <input type="text" inputMode="numeric" maxLength="11" value={phoneLookup} onChange={(e) => setPhoneLookup(normalizeEgPhoneInput(e.target.value))} onKeyDown={(e) => { if (e.key === 'Enter') runPhoneLookup(phoneLookup); }} placeholder="01xxxxxxxxx" className="flex-1 min-w-0 bg-[var(--bb-bg)] border border-[var(--bb-border)] rounded-2xl px-4 py-3 text-[var(--bb-text)] text-sm" dir="ltr" />
            <button onClick={() => runPhoneLookup(phoneLookup)} disabled={phoneLoading} className="bg-[#FF4500] text-white font-black px-6 rounded-2xl text-sm disabled:opacity-60 transition active:scale-[0.98]">{phoneLoading ? '⏳ ...' : 'عرض طلباتي'}</button>
          </div>
          {phoneError && <p className="text-sm text-red-400 font-bold mt-3">{phoneError}</p>}
          {phoneLoading && <p className="text-sm text-[var(--bb-muted)] mt-3">⏳ بنحمّل طلباتك...</p>}
        </div>
        <h3 className="text-xl font-black mb-1">طلباتك السابقة</h3>
        <p className="text-[13px] text-[var(--bb-muted)] mb-4">تابع طلباتك وأعد طلب مفضلاتك.</p>
        <div className="flex gap-2 mb-5">
          <input value={trackSearch} onChange={(e) => setTrackSearch(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') goTrackSearch(); }} placeholder="مثال: BB-7350" className="flex-1 min-w-0 bg-[var(--bb-surface)] border border-[var(--bb-border)] rounded-2xl px-4 py-3 text-[var(--bb-text)] text-sm font-bold placeholder:text-[var(--bb-muted)] focus:outline-none focus:border-[#FF4500]" dir="ltr" style={{ textAlign: 'right' }} />
          <button onClick={goTrackSearch} className="bg-[#FF4500] text-white font-black px-6 rounded-2xl text-sm transition active:scale-[0.98]">بحث</button>
        </div>
        {renderOrderCards(noLoginOrders, !phoneLookedUp && savedOrders.length === 0 ? 'اكتب رقم تليفونك فوق عشان تشوف طلباتك اللي فاتت.' : 'لسه مفيش أوردرات على الرقم ده.')}
        <div className="mt-8 pt-6 border-t border-[var(--bb-border)]">
          {!showLogin ? (
            <button onClick={() => setShowLogin(true)} className="text-sm font-bold text-[var(--bb-accent)] underline">دخول بحسابك (نقاط وتقييم) — اختياري</button>
          ) : (
            <div className="anim-sheet-in bg-[var(--bb-surface)] rounded-[2.5rem] p-8 border border-[var(--bb-border)] space-y-4">
              <h3 className="text-lg font-black">دخول بحسابك</h3>
              <p className="text-sm text-[var(--bb-muted)] leading-relaxed">الدخول اختياري — عشان تشوف بياناتك المحفوظة ونقاطك وتقيّم أوردراتك. طلباتك السابقة ظاهرة فوق من غير دخول.</p>
              <div><label className="block text-xs text-[var(--bb-muted)] mb-1">رقم التليفون (11 رقم)</label><input type="text" inputMode="numeric" maxLength="11" value={loginPhone} onChange={(e) => setLoginPhone(normalizeEgPhoneInput(e.target.value))} className="w-full bg-[var(--bb-bg)] border border-[var(--bb-border)] rounded-2xl p-4 text-[var(--bb-text)] text-sm" dir="ltr" /></div>
              <div><label className="block text-xs text-[var(--bb-muted)] mb-1">الرقم السري</label><input type="password" inputMode="numeric" maxLength="6" value={loginPin} onChange={(e) => setLoginPin(e.target.value.replace(/\D/g, '').slice(0, 6))} onKeyDown={(e) => { if (e.key === 'Enter') handleLogin(); }} className="w-full bg-[var(--bb-bg)] border border-[var(--bb-border)] rounded-2xl p-4 text-[var(--bb-text)] text-sm" dir="ltr" /></div>
              {loginError && <p className="text-sm text-red-400 font-bold">{loginError}</p>}
              <button onClick={handleLogin} disabled={loginBusy} className="w-full bg-[#FF4500] text-white font-black text-lg py-4 rounded-2xl disabled:opacity-60 transition active:scale-[0.98]">{loginBusy ? '⏳ ...' : 'دخول'}</button>
              <p className="text-[11px] text-[var(--bb-muted)] leading-relaxed">لسه معندكش رقم سري؟ اكتبه وانت بتطلب أوردرك الجاي من السلة (اختياري)، وبعدها هتقدر تدخل بيه هنا. ولو نسيته، كلّم المطعم على {RESTAURANT_PHONE}.</p>
            </div>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="px-6 py-12 max-w-4xl mx-auto min-h-screen bg-[var(--bb-bg)] text-[var(--bb-text)]">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-3xl font-black text-[var(--bb-accent)]">📋 طلباتي</h2>
        <button onClick={handleLogout} className="text-xs font-bold border border-[var(--bb-border)] px-4 py-2 rounded-xl hover:border-red-400 transition active:scale-95">تسجيل الخروج</button>
      </div>
      {notice && <p className="text-sm text-amber-300 mb-4">{notice}</p>}
      {loading ? (
        <p className="text-[var(--bb-muted)]">⏳ بنحمّل بياناتك...</p>
      ) : (
        <>
          {profile && (
            <div className="anim-rise bg-[var(--bb-surface)] rounded-[2.5rem] p-6 border border-[var(--bb-border)] mb-8">
              <h3 className="text-lg font-bold text-[var(--bb-accent)] mb-3">بياناتي المحفوظة</h3>
              <p className="text-sm text-[var(--bb-muted)]">👤 {profile.name || '—'} · 📞 <span dir="ltr">{profile.phone}</span></p>
              {profile.address && <p className="text-sm text-[var(--bb-muted)] mt-1">📍 {profile.address}{(profile.area || profile.zoneName) ? ` (${profile.area || profile.zoneName})` : ''}</p>}
              {typeof profile.points === 'number' && <p className="text-sm text-[var(--bb-accent)] font-bold mt-1">⭐ نقاطي: {profile.points} نقطة — كل 100 نقطة = خصم 10 ج في الأوردر الجاي</p>}
              <p className="text-[11px] text-[var(--bb-muted)] mt-2">البيانات دي هتتملي تلقائياً وانت بتطلب الأوردر الجاي.</p>
              <div className="mt-4 pt-4 border-t border-[var(--bb-border)]">
                <h4 className="text-sm font-bold text-[var(--bb-text)] mb-2">تغيير الرقم السري</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input type="password" inputMode="numeric" maxLength="6" placeholder="القديم" value={oldPin} onChange={(e) => setOldPin(e.target.value.replace(/\D/g, '').slice(0, 6))} className="bg-[var(--bb-bg)] border border-[var(--bb-border)] rounded-xl p-3 text-sm" dir="ltr" />
                  <input type="password" inputMode="numeric" maxLength="6" placeholder="الجديد (4-6 أرقام)" value={newPin} onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))} className="bg-[var(--bb-bg)] border border-[var(--bb-border)] rounded-xl p-3 text-sm" dir="ltr" />
                  <input type="password" inputMode="numeric" maxLength="6" placeholder="أكّد الجديد" value={newPin2} onChange={(e) => setNewPin2(e.target.value.replace(/\D/g, '').slice(0, 6))} className="bg-[var(--bb-bg)] border border-[var(--bb-border)] rounded-xl p-3 text-sm" dir="ltr" />
                </div>
                {pinMsg && <p className="text-xs mt-2 text-amber-300">{pinMsg}</p>}
                <button onClick={handleChangePin} className="mt-2 text-xs font-bold bg-[var(--bb-surface2)] hover:bg-[var(--bb-border)] px-4 py-2 rounded-xl transition active:scale-95">تغيير الرقم السري</button>
              </div>
            </div>
          )}
          <h3 className="text-xl font-black mb-1">طلباتك السابقة</h3>
          <p className="text-[13px] text-[var(--bb-muted)] mb-4">تابع طلباتك وأعد طلب مفضلاتك.</p>
          <div className="flex gap-2 mb-5">
            <input value={trackSearch} onChange={(e) => setTrackSearch(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') goTrackSearch(); }} placeholder="مثال: BB-7350" className="flex-1 min-w-0 bg-[var(--bb-surface)] border border-[var(--bb-border)] rounded-2xl px-4 py-3 text-[var(--bb-text)] text-sm font-bold placeholder:text-[var(--bb-muted)] focus:outline-none focus:border-[#FF4500]" dir="ltr" style={{ textAlign: 'right' }} />
            <button onClick={goTrackSearch} className="bg-[#FF4500] text-white font-black px-6 rounded-2xl text-sm transition active:scale-[0.98]">بحث</button>
          </div>
          {renderOrderCards(orders, 'لسه مفيش أوردرات على الرقم ده.')}
        </>
      )}
    </section>
  );
};

// ================= مساعدات الأرشيف والشيفت =================




// تقسيم الإيراد: كاش/فيزا/انستا/محفظة (طلبات لوحدها لأنها مش بتدخل الدرج)



// ================= أدوات الورديات والتقارير =================

const diffLabel = (v) => { const n = Number(v) || 0; return Math.abs(n) < 0.005 ? 'مظبوط ✓' : n < 0 ? `عجز ${money(-n)}` : `زيادة ${money(n)}`; };





// تقرير قديم (ورديات اتقفلت قبل التحديث) بنحوّله لنفس الشكل





// أقل سعر لصنف سعره 0 وليه اختيارات إجبارية (عشان ما يظهرش 0 ج)


// ================= فاتورة الطباعة (ورق حراري) =================
// ورقة المطبخ (big) من غير أي أسعار: بنشيل "(+122 ج)" من تعديلات الصنف




// ورقة تقرير الوردية (X لحظي / Z تقفيل / تقرير فترة) — فيها المبيعات والدفع والدرج وجرد الأصناف


// ===== QR Code (byte mode, versions 1-10, ECC L/M) — مكتوب من الصفر، من غير أي مكتبة خارجية =====


// تحويل رابط/إحداثيات اللوكيشن لرابط مباشر يفتح Google Maps


// رسم الـ QR كـ SVG (بيتطبع بوضوح على الرول الحراري)


// ================= تقرير اليوم (كل الشيفتات) =================







// ================= داش بورد اليوم (للأدمن فقط) =================






// ================= الثيم الفاتح / الداكن لشاشة الكاشير =================


// ================= شاشة فتح الوردية =================


// ================= تقرير فترة تفصيلي + السلف (للأدمن) =================
// بيجيب تقرير يوم بيوم من السيرفر (GET /api/reports/period)، وبيطبع ورقة A4
// أو ينزّل ملف CSV بيفتح في Excel. اليوم بيتحسب من 6 الصبح لـ 6 الصبح زي تقرير اليوم.













// ================= ملف Excel حقيقي (.xlsx) من غير أي مكتبات =================
// ZIP بصيغة stored + sharedStrings + styles — بيفتح في Excel و Google Sheets،
 // والأرقام بتتخزن أرقام حقيقية مش نص.








// styles: 0 عادي | 1 عريض | 2 عنوان الجدول (أصفر + عريض) | 3 عنوان التقرير | 4 فلوس | 5 فلوس إجمالي | 6 نص إجمالي | 7 عدد صحيح | 8 عدد إجمالي | 9 فلوس عريضة




// ================= صفحة المحاسب =================
// صفحة منفصلة تماماً عن الكاشير والإدارة والعميل — مفيش أي لينك ليها في الموقع،
// الدخول بيها برقم سري خاص بالمحاسب بس (ACCOUNTANT_PIN في Railway) — صفحة حسابات فقط.
// ---------- دمج تقارير المطعمين (دوال نقية — من غير أي اعتماد على الحالة) ----------
// بتجمع أرقام المطعمين في تقرير واحد بنفس شكل تقرير المطعم الواحد، عشان
// التبويبات تعرضها من غير ما تعرف إن البيانات جاية من سيرفرين.





// صفوف مبيعات الأصناف (أو دليل الأصناف): كل صف بيتوسّم باسم مطعمه وبتترتب
// بالأكواد — نص كفتة 1..300 وبعدها بحبح 301..600. لو restaurant فاضي الصف
// بيفضل زي ما هو (مفيد لما ندمج على كذا خطوة).

// قنوات البيع: صف لكل مطعم × قناة. لما المطعمين موجودين مع بعض، اسم المطعم
// بيتحط قبل اسم القناة ("بحبح — استلام")؛ لو مطعم واحد بس، الاسم بيفضل زي ما هو.




// جلسة قديمة كانت بتتخزن {token} — نحوّلها للشكل الجديد {ownToken, otherToken}.








// ================= تبويب الوردية والتقفيل =================


// ================= شاشة البيع (POS) داخل الكاشير =================





// محرر تقسيم الدفع: المجموع لازم يساوي إجمالي الأوردر بالظبط








// ================= 5. شاشة الكاشير (بحسابات وأدوار) =================
// ================= شات دعم العملاء (شاشة الكاشير) =================




// ================= شاشة التحميل =================
const BahbahLoader = () => {
  const messages = ['مش مجرد برجر دا بحبح🔥', 'اطلب دلوقت ...', 'الريحة جاية 😋', 'لسه شوية ويبقى جاهز'];
  const [msgIdx, setMsgIdx] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setMsgIdx(i => (i + 1) % messages.length), 2000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="min-h-screen bg-[#FFF9F3] flex flex-col items-center justify-center text-[#221410] px-4" dir="rtl">
      <style>{`
        @keyframes bbl-bounce { 0%,100% { transform: translateY(0) rotate(-4deg); } 50% { transform: translateY(-18px) rotate(4deg); } }
        @keyframes bbl-flame { from { transform: scale(0.9,0.85); opacity: .8; } to { transform: scale(1.15,1.3); opacity: 1; } }
        @keyframes bbl-fade { 0%,100% { opacity: .55; } 50% { opacity: 1; } }
        .bbl-burger { animation: bbl-bounce 1.2s ease-in-out infinite; }
        .bbl-flame { display: inline-block; transform-origin: 50% 100%; animation: bbl-flame .5s ease-in-out infinite alternate; }
        .bbl-msg { animation: bbl-fade 2s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { .bbl-burger, .bbl-flame, .bbl-msg { animation: none; } }
      `}</style>
      <div className="bbl-burger text-[110px] leading-none">🍔</div>
      <div className="flex gap-2 text-4xl mt-2">
        <span className="bbl-flame">🔥</span><span className="bbl-flame" style={{ animationDelay: '.15s' }}>🔥</span><span className="bbl-flame" style={{ animationDelay: '.3s' }}>🔥</span>
      </div>
      <h2 className="text-[#FF4500] font-black text-3xl italic tracking-wider mt-6">BAHBAH BURGER</h2>
      <p key={msgIdx} className="bbl-msg text-[#7A6A5E] text-sm mt-3 h-5">{messages[msgIdx]}</p>
    </div>
  );
};

// ================= شات دعم العملاء (ويدجت العميل — شاشات العميل بس) =================
const CustomerChatWidget = ({ hidden }) => {
  const [open, setOpen] = useState(false);
  const [identified, setIdentified] = useState(false);
  const [token, setToken] = useState(null);
  const [isCustomerToken, setIsCustomerToken] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [formError, setFormError] = useState('');
  const [sendError, setSendError] = useState('');
  const [unread, setUnread] = useState(0);
  const seenIdsRef = useRef(new Set());
  const loadedRef = useRef(false);
  const openRef = useRef(false);
  const scrollRef = useRef(null);

  // التعريف: توكن العميل المسجّل دخول أولاً، وبعده توكن الشات المحفوظ من زيارة سابقة
  useEffect(() => {
    const cs = readCustomerSession();
    if (cs?.token) {
      setToken(cs.token);
      setIsCustomerToken(true);
      setPhone(cs.phone || '');
      setIdentified(true);
      return;
    }
    const ch = readChatSession();
    if (ch?.token) {
      setToken(ch.token);
      setPhone(ch.phone || '');
      setName(ch.name || '');
      setIdentified(true);
    } else {
      setPhone(cs?.phone || '');
    }
  }, []);

  useEffect(() => { openRef.current = open; }, [open]);

  const fetchMessages = async (tok) => {
    if (!tok) return;
    try {
      const res = await fetch(`${API_BASE}/api/chat/messages`, { headers: { Authorization: `Bearer ${tok}` } });
      if (res.status === 401) { setToken(null); setIdentified(false); setMessages([]); return; }
      const data = await res.json().catch(() => ({}));
      if (!Array.isArray(data.messages)) return;
      const fresh = data.messages.filter((m) => m.from === 'staff' && !seenIdsRef.current.has(m.id));
      if (loadedRef.current && fresh.length > 0) {
        playChatSound();
        if (!openRef.current) setUnread((u) => u + fresh.length);
      }
      data.messages.forEach((m) => seenIdsRef.current.add(m.id));
      loadedRef.current = true;
      setMessages(data.messages);
    } catch {}
  };

  // تحديث تلقائي: كل 5 ثواني والشات مفتوح، وكل 15 ثانية وهو مقفول (عشان العداد)
  useEffect(() => {
    if (!token) return;
    fetchMessages(token);
    const iv = setInterval(() => fetchMessages(token), open ? 5000 : 15000);
    return () => clearInterval(iv);
  }, [token, open]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, open]);

  const toggleOpen = () => {
    unlockChatAudio();
    const next = !open;
    setOpen(next);
    if (next) {
      setUnread(0);
      messages.forEach((m) => seenIdsRef.current.add(m.id));
    }
  };

  const startChat = () => {
    const p = normalizeEgPhoneInput(phone);
    if (!isEgMobile(p) || isFakeEgPhone(p)) { setFormError('اكتب رقم موبايل صحيح (11 رقم بيبدأ بـ 01).'); return; }
    setPhone(p);
    setFormError('');
    setIdentified(true); // الرسالة الأولى هتعرّفنا وتجيب توكن الشات — من غير رقم سري
  };

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || sending) return;
    unlockChatAudio();
    setSending(true);
    setSendError('');
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const body = { text: text.slice(0, 500) };
      if (!isCustomerToken) { body.phone = phone; body.name = name.trim().slice(0, 40); }
      const res = await fetch(`${API_BASE}/api/chat/send`, { method: 'POST', headers, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setSendError(data.error || 'تعذر إرسال الرسالة، حاول تاني.'); setSending(false); return; }
      if (data.chatToken) {
        saveChatSession({ token: data.chatToken, phone, name: name.trim().slice(0, 40) });
        setToken(data.chatToken);
      }
      setInput('');
      const tok = data.chatToken || token;
      if (tok) await fetchMessages(tok);
    } catch { setSendError('تعذر الاتصال بالسيرفر، حاول تاني.'); }
    setSending(false);
  };

  return (
    <div dir="rtl" className={`fixed bottom-24 left-4 z-[70] flex flex-col items-start gap-3${hidden ? ' hidden' : ''}`}>
      {open && (
        <div className="anim-panel-in w-[92vw] max-w-sm h-[62vh] max-h-[540px] bg-[var(--bb-surface)] border border-[#FF4500]/50 rounded-3xl shadow-2xl shadow-black/60 flex flex-col overflow-hidden">
          <div className="bg-[#FF4500] px-4 py-3 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <span className="text-2xl">💬</span>
              <div>
                <p className="font-black text-[var(--bb-text)] text-sm leading-tight">كلم الكاشير</p>
                <p className="text-white/80 text-[11px]">اسأل عن أي حاجة وهنرد عليك على طول</p>
              </div>
            </div>
            <button type="button" onClick={() => setOpen(false)} className="text-white/90 hover:text-[var(--bb-text)] text-lg font-black px-2">✕</button>
          </div>

          {!identified ? (
            <div className="flex-1 p-4 space-y-3 overflow-y-auto">
              <p className="text-[var(--bb-muted)] text-sm">عشان نرد عليك، اكتب اسمك ورقم موبايلك:</p>
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="الاسم" className="w-full bg-[var(--bb-bg)] border border-[var(--bb-border)] rounded-xl px-4 py-3 text-[var(--bb-text)] text-sm focus:outline-none focus:border-[#FF4500]" />
              <input value={phone} onChange={(e) => setPhone(normalizeEgPhoneInput(e.target.value))} inputMode="numeric" dir="ltr" placeholder="01xxxxxxxxx" className="w-full bg-[var(--bb-bg)] border border-[var(--bb-border)] rounded-xl px-4 py-3 text-[var(--bb-text)] text-sm focus:outline-none focus:border-[#FF4500]" />
              {formError && <p className="text-red-400 text-xs">{formError}</p>}
              <button type="button" onClick={startChat} className="w-full bg-[#FF4500] hover:bg-[#E03D00] text-white font-black py-3 rounded-xl text-sm transition active:scale-[0.98]">ابدأ الشات 💬</button>
              <p className="text-[var(--bb-muted)] text-[11px] text-center">من غير رقم سري — رقمك بس عشان نعرف نرد عليك.</p>
            </div>
          ) : (
            <>
              <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-[var(--bb-bg)]">
                {messages.length === 0 && <p className="text-[var(--bb-muted)] text-xs text-center py-6">أهلاً بيك 👋 اكتب سؤالك والكاشير هترد عليك.</p>}
                {messages.map((m) => (
                  <div key={m.id} className={`anim-msg-in flex ${m.from === 'customer' ? 'justify-start' : 'justify-end'}`}>
                    <div className={`max-w-[80%] px-3 py-2 rounded-2xl text-sm whitespace-pre-wrap break-words ${m.from === 'customer' ? 'bg-[#FF4500] text-white rounded-tr-sm' : 'bg-[var(--bb-surface2)] text-[var(--bb-text)] rounded-tl-sm'}`}>
                      {m.from === 'staff' && <p className="text-[11px] font-bold text-[var(--bb-accent)] mb-0.5">الكاشير{m.staffName ? ` · ${m.staffName}` : ''}</p>}
                      <p>{m.text}</p>
                      <p className={`text-[10px] mt-1 ${m.from === 'customer' ? 'text-white/60' : 'text-[var(--bb-muted)]'}`}>{dayTime(m.createdAt)}</p>
                    </div>
                  </div>
                ))}
              </div>
              {sendError && <p className="text-red-400 text-xs px-3 pt-2 bg-[var(--bb-bg)]">{sendError}</p>}
              <div className="p-2.5 border-t border-[var(--bb-border)] flex gap-2 bg-[var(--bb-surface)]">
                <input value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') sendMessage(); }} maxLength={500} placeholder="اكتب رسالتك..." className="flex-1 bg-[var(--bb-bg)] border border-[var(--bb-border)] rounded-xl px-3 py-2.5 text-[var(--bb-text)] text-sm focus:outline-none focus:border-[#FF4500]" />
                <button type="button" onClick={sendMessage} disabled={sending || !input.trim()} className="bg-[#FF4500] hover:bg-[#E03D00] disabled:opacity-50 text-white font-black px-4 rounded-xl text-sm transition active:scale-[0.98]">إرسال</button>
              </div>
            </>
          )}
        </div>
      )}

      <button type="button" onClick={toggleOpen} className="anim-chat-bubble relative w-14 h-14 rounded-full bg-[#FF4500] hover:bg-[#E03D00] shadow-lg shadow-orange-500/40 flex items-center justify-center text-2xl transition active:scale-95" title="كلم الكاشير">
        {open ? '✕' : '💬'}
        {unread > 0 && <span key={unread} className="anim-pop absolute -top-1 -right-1 bg-red-600 text-white text-[11px] font-black min-w-5 h-5 px-1 flex items-center justify-center rounded-full border-2 border-[var(--bb-bg)]">{unread > 9 ? '9+' : unread}</span>}
      </button>
    </div>
  );
};

// ================= السلة المحفوظة (localStorage) =================
const CART_STORAGE_KEY = 'bahbah-cart-v1';
// يرجّع السلة المحفوظة بعد تنضيفها: سطور سليمة الشكل بس، وبسعرها المحفوظ زي ما هو
// (السيرفر بيعيد تسعير كل حاجة وقت الطلب، فمش محتاجين نحسب الأسعار من تاني)
const loadSavedCart = () => {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out = [];
    for (const l of parsed) {
      if (!l || typeof l !== 'object') continue;
      const price = Number(l.price);
      if (typeof l._id !== 'string' || !l._id || typeof l.name !== 'string' || !Number.isFinite(price)) continue;
      out.push({
        ...l,
        price,
        cartId: (l.cartId ?? (Date.now() + Math.random())),
        modifiersInfo: Array.isArray(l.modifiersInfo) ? l.modifiersInfo : [],
        modifierSelections: Array.isArray(l.modifierSelections) ? l.modifierSelections : undefined,
        notes: typeof l.notes === 'string' ? l.notes : ''
      });
    }
    return out;
  } catch (e) { return []; }
};
// يشيل من السلة أي سطر صنفه مش موجود في المنيو الحالي
const dropRemovedItems = (lines, menu) => {
  if (!menu.length) return lines;
  const ids = new Set(menu.map((m) => String(m._id)));
  return lines.filter((l) => ids.has(String(l._id)));
};

// ================= التطبيق الرئيسي =================
function App() {
  const navigate = useNavigate();
  const location = useLocation();
  // صفحات الكاشير/الـPOS: من غير هيدر وفوتر الموقع عشان الشاشة كلها للشغل
  const isStaffPage = location.pathname === '/pos' || location.pathname === '/cashier' || location.pathname === '/reports' || location.pathname === '/accountant';
  const menuRef = useRef(null);
  const [cart, setCart] = useState(loadSavedCart);
  const menuCache = (() => { try { const c = JSON.parse(localStorage.getItem('bahbahMenuCache')); return c && Array.isArray(c.items) && c.items.length ? c : null; } catch (e) { return null; } })();
  const [menuItems, setMenuItems] = useState(menuCache ? menuCache.items : []);
  const [categories, setCategories] = useState(menuCache && Array.isArray(menuCache.categories) ? menuCache.categories : []);
  const [siteSettings, setSiteSettings] = useState(menuCache && menuCache.settings ? menuCache.settings : { heroImage: '', heroTitleAr: '', heroTitleEn: '', logoImage: '' });
  const [lang, setLang] = useState(() => { try { const s = localStorage.getItem('bahbah-lang'); if (s === 'ar' || s === 'en') return s; } catch (e) {} return 'ar'; });
  const [theme, setTheme] = useState(() => { try { const s = localStorage.getItem('bahbah-theme'); if (s === 'dark' || s === 'light') return s; } catch (e) {} return (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light'; });
  const [homeHeat, setHomeHeat] = useState('Original');
  const [logoClicks, setLogoClicks] = useState(0);
  const [isLoading, setIsLoading] = useState(!menuCache);
  const storeStatus = useStoreStatus();
  // العروض: أصناف معلّمة «عرض» (isOffer) بس — بتظهر في الرئيسية وقسم العروض.
  // الخصومات: أصناف عليها نسبة خصم ومش معلّمة عرض — قسم لوحدها في صفحة العروض.
  const offerItems = menuItems.filter(i => i.isOffer);
  const discountItems = menuItems.filter(i => (i.discount || 0) > 0 && !i.isOffer);
  const hasOffersPage = offerItems.length > 0 || discountItems.length > 0;
  // أقل سعر لبرجر السماش (المنتج الرئيسي في الهيرو) — «يبدأ من 175»
  // سعر «من» لكل صنف = أقل سعر أساس موجب، أو أقل سعر اختيار في كل المجموعات
  const minPrice = (() => {
    const smash = menuItems.filter(it => (it.category || '') === 'Smash Burger');
    const pool = smash.length > 0 ? smash : menuItems;
    let m = 0;
    pool.forEach(it => {
      const vals = [];
      if ((it.price || 0) > 0) vals.push(it.price);
      (it.modifierGroups || []).forEach(g => {
        (g.options || []).forEach(o => { if ((o.price || 0) > 0) vals.push(o.price); });
      });
      const b = vals.length ? Math.min(...vals) : 0;
      if (b > 0 && (m === 0 || b < m)) m = b;
    });
    return m;
  })();
  // وقت القفل الحقيقي للشارة والتيكر (عربي + إنجليزي)
  const closeParts = String(storeStatus?.closeTime || '03:00').split(':');
  const closeH = Number(closeParts[0]) || 3;
  const closeM = String(closeParts[1] || '00').padStart(2, '0');
  const closeAr = storeStatus?.closeTime ? fmtTime(storeStatus.closeTime) : '3 الفجر';
  const closeEn = `${closeH % 12 || 12}:${closeM} ${closeH >= 12 ? 'PM' : 'AM'}`;

  const [selectedItemDetail, setSelectedItemDetail] = useState(null);
  const [selectedModifiers, setSelectedModifiers] = useState({});
  const [itemNotes, setItemNotes] = useState('');
  const [modalQty, setModalQty] = useState(1);

  const fetchItems = async () => { try { const res = await fetch(`${API_BASE}/api/items`); const data = await res.json(); const list = data.map(item => ({ ...item, discount: Number(item.discount) || 0 })); setMenuItems(list); return list; } catch (err) { return null; } };
  const fetchCategories = async () => { try { const res = await fetch(`${API_BASE}/api/categories`); const data = await res.json(); setCategories(data); return data; } catch (err) { return null; } };
  const fetchSettings = async () => { try { const res = await fetch(`${API_BASE}/api/settings`); const data = await res.json(); setSiteSettings(data); return data; } catch (err) { return null; } };

  useEffect(() => {
    const loadAll = async () => {
      // لو فيه نسخة محفوظة من آخر زيارة بنعرضها فوراً ونحدّثها في الخلفية
      if (!menuCache) setIsLoading(true);
      try {
        const [items, cats, settings] = await Promise.all([fetchItems(), fetchCategories(), fetchSettings()]);
        if (Array.isArray(items) && items.length) {
          try { localStorage.setItem('bahbahMenuCache', JSON.stringify({ items, categories: cats, settings })); } catch (e) {}
        }
      }
      finally { setIsLoading(false); }
    };
    loadAll();
  }, []);

  // السلة بتتحفظ في المتصفح وترجع لما الصفحة تفتح تاني (نفس فكرة bahbahMenuCache)
  useEffect(() => {
    try { localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart)); } catch (e) {}
  }, [cart]);

  // اللغة: بتتحفظ وبتبدّل اتجاه الصفحة كله (RTL عربي / LTR إنجليزي)
  useEffect(() => {
    try { localStorage.setItem('bahbah-lang', lang); } catch (e) {}
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  // الثيم: بيتحفظ، وأول مرة بيتبع إعداد الجهاز
  useEffect(() => {
    try { localStorage.setItem('bahbah-theme', theme); } catch (e) {}
  }, [theme]);

  // لو صنف اتشال من المنيو بعد ما اتحفظ في السلة، نشيله منها أول ما المنيو يتحدّث
  useEffect(() => {
    if (!menuItems.length) return;
    setCart((cur) => {
      const next = dropRemovedItems(cur, menuItems);
      return next.length === cur.length ? cur : next;
    });
  }, [menuItems]);

  // Meta Pixel: PageView مع كل تنقل بين الصفحات (من غير صفحات الكاشير والأدمن)
  useEffect(() => {
    const p = location.pathname;
    if (p === '/pos' || p === '/cashier' || p === '/secret-admin-dashboard' || p === '/reports' || p === '/accountant') return;
    track('PageView');
  }, [location.pathname]);

  // مصدر الزيارة (UTM) — بيتحفظ ويتبعت مع الأوردر
  useEffect(() => { captureAttribution(); }, [location.pathname]);

  const handleSecretLogoClick = () => {
    setLogoClicks(prev => {
      const newCount = prev + 1;
      if (newCount === 3) { navigate('/secret-admin-dashboard'); return 0; }
      return newCount;
    });
  };

  const handleOpenItemDetailsModal = (item) => {
    if (item.available === false) return;
    let migratedGroups = [...(item.modifierGroups || [])];
    if (migratedGroups.length === 0 && (item.sizes?.length > 0 || item.addons?.length > 0)) {
      if (item.sizes?.length > 0) migratedGroups.push({ name: "اختر الحجم", min: 1, max: 1, options: item.sizes });
      if (item.addons?.length > 0) migratedGroups.push({ name: "الإضافات الاختيارية", min: 0, max: item.addons.length, options: item.addons });
    }

    // كل صنف بيفتح التفاصيل الأول (صورة كبيرة ووصف وكمية) — مفيش إضافة مباشرة للسلة
    setSelectedItemDetail({ ...item, modifierGroups: migratedGroups });
    // نختار أول حجم افتراضياً عشان السعر ميظهرش 0 أبداً (سعر الأساس = أول حجم)
    const sizeIdx = migratedGroups.findIndex(g => /حجم|size/i.test(g.name || ''));
    const sel = sizeIdx >= 0 && migratedGroups[sizeIdx].options?.length ? { [sizeIdx]: [0] } : {};
    // الحرارة اللي اتختارت من الرئيسية بتتطبق هنا لو الصنف فيه مجموعة حرارة
    const heatIdx = migratedGroups.findIndex(g => /hot|حار|حرارة|spicy|spice/i.test(g.name || ''));
    if (heatIdx >= 0 && heatIdx !== sizeIdx) {
      const opts = migratedGroups[heatIdx].options || [];
      const normHeat = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const h = normHeat(homeHeat);
      const hIdx = opts.findIndex(o => { const n = normHeat(o.name); return n && h && (n === h || n.includes(h) || h.includes(n)); });
      if (hIdx >= 0) sel[heatIdx] = [hIdx];
    }
    setSelectedModifiers(sel);
    setModalQty(1);
    setItemNotes('');
    track('ViewContent', { content_name: item.name, content_ids: [String(item._id)], content_type: 'product', value: getDiscountedPrice(item.price, item.discount), currency: 'EGP' });
  };

  const handleModifierSelection = (gIndex, oIndex, groupMax) => {
    const currentSelected = selectedModifiers[gIndex] || [];
    if (groupMax === 1) {
      setSelectedModifiers({ ...selectedModifiers, [gIndex]: [oIndex] });
    } else if (currentSelected.includes(oIndex)) {
      setSelectedModifiers({ ...selectedModifiers, [gIndex]: currentSelected.filter(i => i !== oIndex) });
    } else if (currentSelected.length < groupMax) {
      setSelectedModifiers({ ...selectedModifiers, [gIndex]: [...currentSelected, oIndex] });
    }
  };

  const isFormValid = () => {
    if (!selectedItemDetail || !selectedItemDetail.modifierGroups) return true;
    return selectedItemDetail.modifierGroups.every((group, gIndex) => {
      const count = (selectedModifiers[gIndex] || []).length;
      return count >= group.min && count <= group.max;
    });
  };

  let modalFinalPrice = 0;
  if (selectedItemDetail) {
    if (selectedItemDetail.price > 0) modalFinalPrice += getDiscountedPrice(selectedItemDetail.price, selectedItemDetail.discount);
    if (selectedItemDetail.modifierGroups) {
      selectedItemDetail.modifierGroups.forEach((group, gIndex) => {
        (selectedModifiers[gIndex] || []).forEach(oIndex => {
          modalFinalPrice += getDiscountedPrice(group.options[oIndex].price, selectedItemDetail.discount);
        });
      });
    }
  }

  // سعر الأساس (أول حجم) — عشان السعر المعروض ميبقاش 0 أبداً حتى لو لسه مختارش حجم
  const modalBasePrice = (() => {
    if (!selectedItemDetail) return 0;
    if (selectedItemDetail.price > 0) return getDiscountedPrice(selectedItemDetail.price, selectedItemDetail.discount);
    const groups = selectedItemDetail.modifierGroups || [];
    const sizeGroup = groups.find(g => /حجم|size/i.test(g.name || ''));
    const firstPriced = sizeGroup?.options?.[0] || groups.flatMap(g => g.options || []).find(o => (o.price || 0) > 0);
    return firstPriced ? getDiscountedPrice(firstPriced.price, selectedItemDetail.discount) : 0;
  })();
  const modalDisplayPrice = modalFinalPrice > 0 ? modalFinalPrice : modalBasePrice;

  const handleAddCustomizedItemToCart = () => {
    if (!isFormValid()) return;
    let modifiersInfo = [];
    selectedItemDetail.modifierGroups.forEach((group, gIndex) => {
      (selectedModifiers[gIndex] || []).forEach(oIndex => {
        const opt = group.options[oIndex];
        const finalOptPrice = getDiscountedPrice(opt.price, selectedItemDetail.discount);
        modifiersInfo.push(`${group.name}: ${opt.name} ${finalOptPrice > 0 ? `(+${finalOptPrice} ج)` : ''}`.trim());
      });
    });

    const modifierSelections = selectedItemDetail.modifierGroups.map((group, groupIndex) => ({
      groupIndex, optionIndices: [...(selectedModifiers[groupIndex] || [])]
    })).filter(selection => selection.optionIndices.length > 0);
    const qty = Math.max(1, modalQty || 1);
    const copies = [];
    for (let k = 0; k < qty; k++) copies.push({ ...selectedItemDetail, cartId: Date.now() + Math.random() + k, price: modalFinalPrice, modifiersInfo, modifierSelections, notes: itemNotes });
    setCart([...cart, ...copies]);
    track('AddToCart', { content_name: selectedItemDetail.name, content_ids: [String(selectedItemDetail._id)], content_type: 'product', value: modalFinalPrice * qty, currency: 'EGP' });
    setSelectedItemDetail(null); setSelectedModifiers({}); setItemNotes(''); setModalQty(1);
  };

  if (isLoading) return <BahbahLoader />;

  return (
    <div dir={isStaffPage ? 'rtl' : (lang === 'ar' ? 'rtl' : 'ltr')} data-theme={isStaffPage ? undefined : theme} className={isStaffPage ? "min-h-screen bg-[#050304] text-white font-sans flex flex-col justify-between relative selection:bg-[#FF4500] selection:text-white" : "bb-app min-h-screen font-sans flex flex-col justify-between relative selection:bg-[#FF4500] selection:text-white"}>
      {!isStaffPage && (<style>{`
        .bb-app { --bb-bg: #FFF9F3; --bb-surface: #FFFFFF; --bb-surface2: #FFF1E6; --bb-text: #221410; --bb-muted: #7A6A5E; --bb-border: #F2E3D5; --bb-accent: #FF4500; --bb-accent-dark: #E03D00; --bb-wa: #25D366; background: var(--bb-bg); color: var(--bb-text); font-family: 'Cairo', system-ui, sans-serif; }
        .bb-app[data-theme="dark"] { --bb-bg: #0E0E0E; --bb-surface: #1A1A1A; --bb-surface2: #242424; --bb-text: #FFFFFF; --bb-muted: rgba(255,255,255,.62); --bb-border: rgba(255,255,255,.12); }
        @font-face { font-family: 'Rubik Wet Paint'; font-style: normal; font-weight: 400; font-display: swap; src: url(/fonts/rubik-wet-paint.woff2) format('woff2'); }
        .bb-hero-title { font-family: 'Rubik Wet Paint', cursive !important; font-style: normal !important; font-weight: 400; letter-spacing: 0.01em; }
        .bb-nav-link { display: inline-block; font-weight: 800; font-size: 16px; color: #6a5a5a; padding: 6px 2px; border: none; border-bottom: 3px solid transparent; background: none; cursor: pointer; font-family: inherit; white-space: nowrap; text-decoration: none; }
        .bb-nav-link:hover { color: #FF4500; }
        .bb-nav-link.active { color: #FF4500; border-bottom-color: #FF4500; }
        @keyframes bahbah-marquee { from { transform: translateX(0); } to { transform: translateX(-25%); } }
        @keyframes anim-rise { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes anim-pop { 0% { transform: scale(.55); } 60% { transform: scale(1.18); } 100% { transform: scale(1); } }
        @keyframes anim-fade-in { from { opacity: 0; } to { opacity: 1; } }
        @keyframes anim-sheet-in { from { opacity: 0; transform: translateY(14px) scale(.99); } to { opacity: 1; transform: translateY(0) scale(1); } }
        @keyframes anim-panel-in { from { opacity: 0; transform: translateY(10px) scale(.96); } to { opacity: 1; transform: translateY(0) scale(1); } }
        @keyframes anim-msg-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes anim-soft-pulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.04); } }
        .anim-rise { animation: anim-rise .35s ease backwards; }
        .anim-menu-grid > .anim-rise:nth-child(2) { animation-delay: .04s; }
        .anim-menu-grid > .anim-rise:nth-child(3) { animation-delay: .08s; }
        .anim-menu-grid > .anim-rise:nth-child(4) { animation-delay: .12s; }
        .anim-menu-grid > .anim-rise:nth-child(5) { animation-delay: .16s; }
        .anim-menu-grid > .anim-rise:nth-child(6) { animation-delay: .2s; }
        .anim-menu-grid > .anim-rise:nth-child(7) { animation-delay: .24s; }
        .anim-menu-grid > .anim-rise:nth-child(n+8) { animation-delay: .28s; }
        .anim-pop { animation: anim-pop .3s ease both; }
        .anim-fade-in { animation: anim-fade-in .25s ease both; }
        .anim-sheet-in { animation: anim-sheet-in .35s ease both; }
        .anim-panel-in { animation: anim-panel-in .3s ease both; transform-origin: bottom left; }
        .anim-msg-in { animation: anim-msg-in .25s ease both; }
        .anim-chat-bubble { animation: anim-panel-in .35s ease both, anim-soft-pulse 2.8s ease-in-out 1.2s infinite; }
        @media (prefers-reduced-motion: reduce) { .anim-rise, .anim-pop, .anim-fade-in, .anim-sheet-in, .anim-panel-in, .anim-msg-in, .anim-chat-bubble { animation: none !important; } }
      `}</style>)}
      {!isStaffPage && <nav className="bg-[var(--bb-surface)] border-b border-[var(--bb-border)] sticky top-0 z-50 shadow-sm">
        <div className="flex items-center justify-between px-3 sm:px-8 py-3">
          <Link to="/" className="flex items-center gap-2 cursor-pointer select-none shrink-0">
            {siteSettings.logoImage ? <img src={siteSettings.logoImage} alt="Bahbah Burger" className="h-12 md:h-14 w-auto object-contain" /> : <span className="text-2xl font-black italic text-[var(--bb-text)]">Bahbah</span>}
            {storeStatus?.isOpen && storeStatus?.closeTime && <span className="hidden sm:inline-flex items-center gap-1.5 bg-green-500/15 text-[#22c55e] border border-green-500/30 text-[11px] font-black px-2.5 py-1 rounded-full whitespace-nowrap"><span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />{lang === 'en' ? `Open till ${closeEn}` : `مفتوح لحد ${closeAr}`}</span>}
          </Link>
          <ul className="hidden md:flex items-center gap-9">
            <li><Link to="/" className={`bb-nav-link${location.pathname === '/' ? ' active' : ''}`}>{lang === 'en' ? 'Home' : 'الرئيسية'}</Link></li>
            <li><Link to="/menu" className={`bb-nav-link${location.pathname === '/menu' ? ' active' : ''}`}>{lang === 'en' ? 'Menu' : 'المنيو'}</Link></li>
            {hasOffersPage && <li><Link to="/offers" className={`bb-nav-link${location.pathname === '/offers' ? ' active' : ''}`}>{lang === 'en' ? 'Offers' : 'العروض'}</Link></li>}
            <li><Link to="/my-orders" className={`bb-nav-link${location.pathname === '/my-orders' ? ' active' : ''}`}>{lang === 'en' ? 'My Orders' : 'طلباتي'}</Link></li>
            <li><Link to="/cart" className={`bb-nav-link${location.pathname === '/cart' ? ' active' : ''}`}>{lang === 'en' ? 'Cart' : 'السلة'}</Link></li>
          </ul>
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'Light mode' : 'Dark mode'} title={theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن'} className="h-11 min-w-11 px-2.5 sm:px-3 flex items-center justify-center gap-1.5 bg-[var(--bb-surface2)] text-[var(--bb-text)] border border-[var(--bb-border)] rounded-xl text-sm font-bold hover:border-[#FF4500] transition active:scale-95">
              <span aria-hidden="true">{theme === 'dark' ? '☀️' : '🌙'}</span>
              <span className="hidden sm:inline">{theme === 'dark' ? 'فاتح' : 'داكن'}</span>
            </button>
            <button onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} className="h-11 px-2.5 sm:px-4 flex items-center justify-center bg-[var(--bb-surface2)] text-[var(--bb-text)] border border-[var(--bb-border)] rounded-xl text-xs sm:text-sm font-bold hover:border-[#FF4500] transition active:scale-95">
              {lang === 'ar' ? 'EN' : 'عربي'}
            </button>
            <Link to="/my-orders" className="h-11 px-2.5 sm:px-4 flex items-center justify-center gap-1.5 bg-[var(--bb-surface2)] text-[var(--bb-text)] border border-[var(--bb-border)] rounded-xl text-xs sm:text-sm font-bold hover:border-[#FF4500] transition whitespace-nowrap active:scale-[0.97]">
              <span aria-hidden="true">📋</span>
              <span className="hidden sm:inline">{lang === 'en' ? 'My Orders' : 'طلباتي'}</span>
            </Link>
            <Link to="/cart" className="h-11 px-2.5 sm:px-4 flex items-center justify-center gap-2 bg-[#FF4500] text-white rounded-xl text-xs sm:text-sm font-bold hover:bg-[#E03D00] transition shadow active:scale-[0.97]">
              <span aria-hidden="true">🛒</span>
              <span className="hidden sm:inline">{lang === 'en' ? 'Cart' : 'السلة'}</span>
              <span key={cart.length} className="bg-white/20 text-white px-2 py-0.5 rounded-full text-xs font-black anim-pop">{cart.length}</span>
            </Link>
          </div>
        </div>
        <StoreClosedBanner status={storeStatus} lang={lang} />
      </nav>}

      <div className="flex-1">
        <Routes>
          <Route path="/" element={<HomePage lang={lang} siteSettings={siteSettings} menuItems={menuItems} categories={categories} handleOpenItemDetails={handleOpenItemDetailsModal} menuRef={menuRef} cart={cart} setCart={setCart} theme={theme} offerItems={offerItems} storeStatus={storeStatus} minPrice={minPrice} />} />
          <Route path="/menu" element={<MenuPage menuItems={menuItems} categories={categories} lang={lang} handleOpenItemDetails={handleOpenItemDetailsModal} cart={cart} setCart={setCart} storeStatus={storeStatus} />} />
          <Route path="/offers" element={<OffersPage menuItems={menuItems} lang={lang} handleOpenItemDetails={handleOpenItemDetailsModal} cart={cart} setCart={setCart} />} />
          <Route path="/secret-admin-dashboard" element={<Suspense fallback={<BahbahLoader />}><AdminDashboard menuItems={menuItems} categories={categories} siteSettings={siteSettings} lang={lang} fetchItems={fetchItems} fetchCategories={fetchCategories} fetchSettings={fetchSettings} /></Suspense>} />
          <Route path="/cashier" element={<Suspense fallback={<BahbahLoader />}><CashierDashboard /></Suspense>} />
          <Route path="/pos" element={<Suspense fallback={<BahbahLoader />}><CashierDashboard initialTab="pos" /></Suspense>} />
          <Route path="/reports" element={<Suspense fallback={<BahbahLoader />}><CampaignReportsPage /></Suspense>} />
          <Route path="/accountant" element={<Suspense fallback={<BahbahLoader />}><AccountantPage /></Suspense>} />
          <Route path="/cart" element={<CartPage cart={cart} setCart={setCart} lang={lang} storeStatus={storeStatus} />} />
          <Route path="/track/:orderId" element={<TrackOrderPage menuItems={menuItems} lang={lang} />} />
          <Route path="/my-orders" element={<MyOrdersPage cart={cart} setCart={setCart} menuItems={menuItems} lang={lang} />} />
        </Routes>
      </div>

      {selectedItemDetail && (
        <div className="anim-fade-in fixed inset-0 bg-black/80 flex items-end md:items-center justify-center z-50 p-0 md:p-4 backdrop-blur-sm">
          <div className="anim-sheet-in bg-[#f4f4f5] w-full max-w-md md:rounded-3xl rounded-t-3xl relative flex flex-col max-h-[90vh] md:max-h-[85vh] shadow-2xl overflow-hidden text-black">

            {/* 1. صورة الصنف وزر الإغلاق العائم */}
            <div className="relative w-full h-24 md:h-32 shrink-0 bg-white border-b border-gray-200">
              <button onClick={() => setSelectedItemDetail(null)} className="absolute top-2 right-2 z-10 bg-black/50 hover:bg-black/70 text-white w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition backdrop-blur-md">✕</button>
              <img src={itemImg(selectedItemDetail.image)} alt={itemNameAr(selectedItemDetail, lang)} className="w-full h-full object-cover" />
            </div>

            <div className="p-4 overflow-y-auto flex-1 space-y-4">
              {/* 2. اسم السندوتش والسعر والوصف */}
              <div className="bg-white rounded-2xl border border-gray-200 p-3 shadow-sm">
                <div className="flex justify-between items-start gap-3">
                  <h3 className="text-xl font-black text-gray-900 leading-tight">{itemNameAr(selectedItemDetail, lang)}</h3>
                  <span className="text-lg font-black text-[#FF4500] whitespace-nowrap" dir="ltr">
                    {modalBasePrice} ج.م
                  </span>
                </div>
                {selectedItemDetail.description && (
                  <p className="text-gray-500 text-xs mt-1.5 leading-relaxed">{itemDescAr(selectedItemDetail, lang)}</p>
                )}
              </div>

              {/* 3. الإضافات والاختيارات */}
              {selectedItemDetail.modifierGroups && selectedItemDetail.modifierGroups.map((group, gIndex) => {
                const selectedCount = (selectedModifiers[gIndex] || []).length;
                const isSatisfied = selectedCount >= group.min && selectedCount <= group.max;
                return (
                  <div key={gIndex} className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
                    <div className="px-3 py-2.5 bg-gray-50 border-b border-gray-200 flex justify-between items-center">
                      <div>
                        <h4 className="font-bold text-gray-800 text-[14px] flex items-center gap-1">
                          {groupNameAr(group, lang)}
                          {group.min > 0 && <span className="text-red-500 text-base leading-none">*</span>}
                        </h4>
                        {group.min > 0 ? (
                          <p className={`text-[10px] font-bold mt-0.5 ${isSatisfied ? 'text-green-600' : 'text-red-500'}`}>
                            {isSatisfied ? (lang === 'ar' ? '✓ تم الاختيار' : '✓ Selected') : (lang === 'ar' ? `يجب اختيار على الأقل ${group.min} من ${groupNameAr(group, lang)}` : `Must select at least ${group.min} from ${groupNameAr(group, lang)}`)}
                          </p>
                        ) : (
                          <p className="text-[10px] font-bold text-gray-400 mt-0.5">{lang === 'ar' ? 'اختياري' : 'Optional'}</p>
                        )}
                      </div>
                      <span className="text-xs font-bold text-gray-500 bg-gray-200 px-2 py-0.5 rounded-md">{selectedCount}/{group.max}</span>
                    </div>

                    <div className="flex flex-col">
                      {group.options.map((opt, oIndex) => {
                        const isSelected = (selectedModifiers[gIndex] || []).includes(oIndex);
                        const isDisabled = group.max > 1 ? (!isSelected && selectedCount >= group.max) : false;
                        const discountedOptPrice = getDiscountedPrice(opt.price, selectedItemDetail.discount);
                        return (
                          <label key={oIndex} className={`flex items-center justify-between p-3 border-b border-gray-100 last:border-0 cursor-pointer transition ${isSelected ? 'bg-orange-50' : ''} ${isDisabled ? 'opacity-50 cursor-not-allowed' : 'hover:bg-gray-50'}`}>
                            <div className="flex items-center gap-2.5">
                              {group.max === 1 ? (
                                <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${isSelected ? 'border-[#FF4500]' : 'border-gray-300'}`}>
                                  {isSelected && <div className="w-2 h-2 bg-[#FF4500] rounded-full"></div>}
                                </div>
                              ) : (
                                <div className={`w-4 h-4 rounded border-2 flex items-center justify-center ${isSelected ? 'border-[#FF4500] bg-[#FF4500]' : 'border-gray-300 bg-white'}`}>
                                  {isSelected && <span className="text-white text-[10px] font-bold">✓</span>}
                                </div>
                              )}
                              <span className={`text-[14px] ${isSelected ? 'font-bold text-gray-900' : 'font-medium text-gray-700'}`}>{optNameAr(opt, lang)}</span>
                            </div>
                            {opt.price > 0 ? (
                              <span className="text-[13px] text-gray-600 font-medium flex items-center gap-1.5">
                                {selectedItemDetail.discount > 0 ? (
                                  <>
                                    <span className="text-[#FF4500] font-bold">+ ج.م {discountedOptPrice}</span>
                                    <span className="text-[10px] text-gray-400 line-through">+ ج.م {opt.price}</span>
                                  </>
                                ) : `+ ج.م ${opt.price}`}
                              </span>
                            ) : null}
                            <input type={group.max === 1 ? 'radio' : 'checkbox'} checked={isSelected} disabled={isDisabled} onChange={() => handleModifierSelection(gIndex, oIndex, group.max)} className="hidden" />
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* 4. الملاحظات */}
              <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm p-3">
                <h4 className="font-bold text-gray-800 text-[14px] mb-2">{lang === 'ar' ? 'الملاحظات' : 'Notes'}</h4>
                <textarea rows="2" placeholder={lang === 'ar' ? 'أي ملاحظات خاصة بالطلب...' : 'Any special notes for your order...'} value={itemNotes} onChange={(e) => setItemNotes(e.target.value)} className="w-full bg-gray-50 border border-gray-200 rounded-xl p-2.5 text-gray-800 text-xs focus:outline-none focus:border-[#FF4500]" />
              </div>

              {/* 5. الكمية */}
              <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm p-3 flex items-center justify-between">
                <h4 className="font-bold text-gray-800 text-[14px]">{lang === 'en' ? 'Quantity' : 'الكمية'}</h4>
                <span className="flex items-center rounded-full border border-[#FF4500] bg-[#FF4500]/10 overflow-hidden">
                  <button type="button" onClick={() => setModalQty(q => Math.max(1, q - 1))} className="w-11 h-11 flex items-center justify-center text-xl font-black text-gray-800 hover:bg-[#FF4500] hover:text-white transition active:scale-90">−</button>
                  <span className="min-w-[2rem] text-center font-black text-base text-gray-900">{modalQty}</span>
                  <button type="button" onClick={() => setModalQty(q => Math.min(99, q + 1))} className="w-11 h-11 flex items-center justify-center text-xl font-black text-gray-800 hover:bg-[#FF4500] hover:text-white transition active:scale-90">+</button>
                </span>
              </div>
            </div>

            {/* 6. زر الإضافة للسلة */}
            <div className="bg-white p-3 border-t border-gray-200 shrink-0">
              <button onClick={handleAddCustomizedItemToCart} disabled={!isFormValid()} className={`w-full flex items-center justify-between font-bold py-3 px-5 rounded-xl transition active:scale-[0.98] ${isFormValid() ? 'bg-[#FF4500] text-white hover:bg-[#E03D00] shadow-lg shadow-orange-500/30' : 'bg-gray-200 text-gray-400 cursor-not-allowed'}`}>
                <span className="text-sm">{lang === 'en' ? 'Add to cart' : 'أضف للسلة'} • {modalDisplayPrice * Math.max(1, modalQty || 1)} ج.م</span>
                <span className="text-sm">{modalQty > 1 ? `${modalQty}× ` : ''}{modalDisplayPrice} ج.م</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {!isStaffPage && <footer id="footer" onClick={handleSecretLogoClick} className="bg-[var(--bb-surface)] border-t border-[var(--bb-border)] mt-0 text-[var(--bb-muted)] py-10 px-4 pb-28 text-center cursor-default select-none">
        <div className="text-[var(--bb-accent)] text-3xl font-black italic mb-4">BAHBAH BURGER</div>
        <div className="flex flex-col items-center gap-2 text-sm font-bold text-[var(--bb-text)]">
          <span>📍 {lang === 'en' ? 'Al Jawhara Mall, El Shorouk City' : 'مول الجوهرة، مدينة الشروق'}</span>
          <a href={`tel:${RESTAURANT_PHONE}`} dir="ltr" className="hover:text-[var(--bb-accent)] transition">📞 {RESTAURANT_PHONE}</a>
          <span>🕐 {lang === 'en' ? 'Daily 11:00 AM – 3:00 AM' : 'يومياً 11:00 صباحاً – 03:00 فجراً'}</span>
          <a href="https://www.google.com/maps/search/?api=1&query=Bahbah+Burger+Al+Jawhara+Mall+El+Shorouk" target="_blank" rel="noreferrer" className="text-[var(--bb-accent)] underline underline-offset-2 hover:opacity-80 transition">🗺️ {lang === 'en' ? 'View on map' : 'الموقع على الخريطة'}</a>
        </div>
        <p className="mt-6 text-xs text-[var(--bb-muted)] leading-relaxed">جميع الحقوق محفوظة © 2026 بحبح برجر — Bahbah Burger</p>
      </footer>}

      {!isStaffPage && <BottomBar lang={lang} cart={cart} hasOffers={hasOffersPage} />}
      {['/', '/menu', '/offers', '/my-orders'].includes(location.pathname) && <CustomerChatWidget hidden={!!selectedItemDetail} />}
    </div>
  );
}
export default App;
