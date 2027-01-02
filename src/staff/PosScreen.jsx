import React, { useEffect, useMemo, useRef, useState } from 'react';
import { API_BASE, OFFLINE_SITE, bridgeFetch, cacheOfflineCustomer, findOfflineCustomer, isEgMobile, lowestPrice, normalizeEgPhoneInput, normalizePhoneDigits, posGroupsOf, readOfflineMenu, readPosPresets, saveOfflineShift, splitError, stripMoney, useOfflineSync, writeOfflineMenu } from '../shared';

// تسميات الدفع بالفصحى لشاشة نقطة البيع فقط — تسميات shared.js تظهر في الإيصالات والتقارير فلا تُمسّ
const POS_PAY_LABELS = [['cash', '💵 نقدًا'], ['visa', '💳 فيزا'], ['instapay', '📱 إنستاباي'], ['wallet', '👛 محفظة']];
import { OpenShiftForm, SplitEditor } from './shared';

export const PosScreen = ({ authFetch, isAdmin, onCreated, shiftOpen, onShiftOpened, editOrder, onEditFinished, onEditSaved, shift, onOfflineUploaded }) => {
  const [rawItems, setRawItems] = useState([]);
  const [cats, setCats] = useState([]);
  const [zones, setZones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeCat, setActiveCat] = useState(null);
  const [search, setSearch] = useState('');
  // رقم منع تكرار ثابت لنفس محاولة إرسال الأوردر، ورقم التليفون اللي اتبحث عنه آخر مرة
  const clientRefRef = useRef(null);
  const lookupPhoneRef = useRef('');
  // آخر قيم ملأها البحث برقم الهاتف، حتى لا تُمسح بيانات كتبها الكاشير بيده
  const custAutoRef = useRef({ name: '', address: '', locUrl: '', zoneId: '' });
  const custFieldsRef = useRef({ name: '', address: '', locUrl: '', zoneId: '' });

  const [cart, setCart] = useState(() => {
    try { const a = JSON.parse(localStorage.getItem('bahbahPosCart')); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  });
  const [modal, setModal] = useState(null); // { item, groups }
  const [selMods, setSelMods] = useState({});
  const [modalNotes, setModalNotes] = useState('');
  const [modalQty, setModalQty] = useState(1);

  const [orderType, setOrderType] = useState('pickup'); // pickup | delivery | talabat

  // أسعار طلبات: لو الأوردر "طلبات" بنبدّل سعر الصنف وسعر كل اختيار بسعر طلبات (لو متسجل)
  const items = useMemo(() => {
    if (orderType !== 'talabat') return rawItems;
    const tp = (o) => (Number(o?.talabatPrice) > 0 ? { ...o, price: Number(o.talabatPrice) } : o);
    return rawItems.map(it => ({
      ...it,
      price: Number(it.talabatPrice) > 0 ? Number(it.talabatPrice) : it.price,
      sizes: (it.sizes || []).map(tp),
      addons: (it.addons || []).map(tp),
      modifierGroups: (it.modifierGroups || []).map(g => ({ ...g, options: (g.options || []).map(tp) }))
    }));
  }, [rawItems, orderType]);
  const [pay, setPay] = useState('cash');
  const [splitRows, setSplitRows] = useState([{ method: 'cash', amount: '' }, { method: 'instapay', amount: '' }]);
  const [talabatNo, setTalabatNo] = useState('');
  const [talabatDelivery, setTalabatDelivery] = useState('talabat'); // talabat | own — توصيل طلبات ولا بتاعي
  const [talabatDriverFee, setTalabatDriverFee] = useState('60');
  const [talabatServiceFee, setTalabatServiceFee] = useState('');
  const [talabatDeliveryFee, setTalabatDeliveryFee] = useState('');
  const [discount, setDiscount] = useState(0);
  const [discountType, setDiscountType] = useState('percent');
  const [discountReason, setDiscountReason] = useState('');
  // أسباب خصم جاهزة (زراير) — للسبب بس، القيمة بتتكتب زي ما هي
  const DISCOUNT_REASON_PRESETS = ['BUE', 'Owner', 'Talabat'];
  const [orderNote, setOrderNote] = useState('');
  const [showNote, setShowNote] = useState(false);
  const [presets, setPresets] = useState(readPosPresets);
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [showCustModal, setShowCustModal] = useState(false);
  const [locUrl, setLocUrl] = useState('');
  const [phoneHint, setPhoneHint] = useState(null);
  const [address, setAddress] = useState('');
  const [zoneId, setZoneId] = useState('');
  useEffect(() => { custFieldsRef.current = { name: custName, address, locUrl, zoneId }; }, [custName, address, locUrl, zoneId]);
  const [manualFee, setManualFee] = useState('');
  const [editStatus, setEditStatus] = useState('accepted');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  // ===== وضع الأوفلاين =====
  const [menuFromCache, setMenuFromCache] = useState(false);
  const [uploadedMap, setUploadedMap] = useState({});
  const offline = useOfflineSync(authFetch, shift, (real) => {
    if (real?.tempNo && real?.orderId) setUploadedMap((m) => ({ ...m, [real.tempNo]: real.orderId }));
    if (onOfflineUploaded) onOfflineUploaded(real);
  });
  useEffect(() => { if (shift?._id) saveOfflineShift(shift); }, [shift?._id]);

  const stashRef = useRef(null);

  // وضع تعديل أوردر: نحمّل الأوردر في السلة، ونحتفظ بالسلة العادية لحد ما نخلّص
  useEffect(() => {
    if (!editOrder) return;
    stashRef.current = cart;
    setCart((editOrder.items || []).map((it, i) => ({
      key: `edit|${i}`, _id: it.itemId, name: it.name, unit: Number(it.price) || 0, qty: Number(it.quantity) || 1,
      modifiersInfo: it.modifiers || [], originalModifiersInfo: it.modifiers || [], originalUnit: Number(it.price) || 0, modifierSelections: undefined, notes: it.notes || '', keepIndex: i
    })));
    setOrderType(editOrder.orderType === 'delivery' ? 'delivery' : editOrder.orderType === 'talabat' ? 'talabat' : 'pickup');
    setPay(editOrder.paymentMethod || 'cash');
    if (editOrder.paymentMethod === 'split' && Array.isArray(editOrder.paymentSplit)) setSplitRows(editOrder.paymentSplit.map(p => ({ method: p.method, amount: String(p.amount) })));
    setTalabatNo(editOrder.talabatNo || '');
    setTalabatDelivery(editOrder.talabatDelivery === 'own' ? 'own' : 'talabat');
    setTalabatDriverFee(editOrder.talabatDriverFee ? String(editOrder.talabatDriverFee) : '60');
    setTalabatServiceFee(editOrder.talabatServiceFee ? String(editOrder.talabatServiceFee) : '');
    setTalabatDeliveryFee(editOrder.talabatDeliveryFee ? String(editOrder.talabatDeliveryFee) : '');
    const _dt = editOrder.discountType === 'amount' ? 'amount' : 'percent';
    setDiscountType(_dt);
    setDiscount(_dt === 'amount' ? (Number(editOrder.discountAmount) || 0) : (Number(editOrder.discountPercent) || 0));
    setDiscountReason(editOrder.discountReason || '');
    setOrderNote(editOrder.orderNote || '');
    setShowNote(!!editOrder.orderNote);
    setCustName(editOrder.customerName && editOrder.customerName !== '-' && editOrder.customerName !== 'طلبات' ? editOrder.customerName : '');
    setCustPhone(editOrder.customerPhone && editOrder.customerPhone !== '-' ? editOrder.customerPhone : '');
    setAddress(editOrder.customerAddress || '');
    setLocUrl(editOrder.locationUrl || '');
    setEditStatus(editOrder.status || 'accepted');
    setManualFee(editOrder.deliveryFee ? String(editOrder.deliveryFee) : '');
    setZoneId('');
    setPhoneHint(null);
    custAutoRef.current = { name: '', address: '', locUrl: '', zoneId: '' };
    lookupPhoneRef.current = '';
  }, [editOrder && editOrder._id]);

  const resetForm = () => {
    clientRefRef.current = null;
    custAutoRef.current = { name: '', address: '', locUrl: '', zoneId: '' };
    lookupPhoneRef.current = '';
    setDiscount(0); setDiscountType('percent'); setDiscountReason(''); setOrderNote(''); setShowNote(false); setTalabatNo(''); setTalabatDelivery('talabat'); setTalabatDriverFee('60'); setTalabatServiceFee(''); setTalabatDeliveryFee(''); setCustName(''); setCustPhone(''); setAddress(''); setManualFee(''); setLocUrl(''); setPhoneHint(null); setShowCustModal(false); setPay('cash'); setSplitRows([{ method: 'cash', amount: '' }, { method: 'instapay', amount: '' }]); setOrderType('pickup');
  };
  const cancelEdit = () => {
    setCart(stashRef.current || []); stashRef.current = null; resetForm();
    if (onEditFinished) onEditFinished();
  };

  const load = async () => {
    try {
      const [ri, rc, rz] = await Promise.all([fetch(`${API_BASE}/api/items`), fetch(`${API_BASE}/api/categories`), fetch(`${API_BASE}/api/zones`)]);
      const di = await ri.json(); const dc = await rc.json(); const dz = await rz.json();
      if (Array.isArray(di)) setRawItems(di);
      if (Array.isArray(dc)) setCats(dc);
      if (Array.isArray(dz)) setZones(dz);
      // النت موجود: حدّث الكاش المحلي (متصفح + البرنامج المحلي) بالمنيو والأسعار والمناطق
      if (Array.isArray(di) && di.length) {
        const menu = { items: di, categories: Array.isArray(dc) ? dc : [], zones: Array.isArray(dz) ? dz : [] };
        writeOfflineMenu(menu); setMenuFromCache(false);
        bridgeFetch('/cache/menu', { method: 'POST', body: JSON.stringify({ site: OFFLINE_SITE, data: menu }) }).catch(() => {});
      }
    } catch (e) {
      // النت فاصل: اشتغل من الكاش المحلي (المتصفح، ولو اتمسح من البرنامج المحلي)
      const cached = readOfflineMenu();
      const applyCache = (m) => {
        if (!m) return false;
        if (Array.isArray(m.items) && m.items.length) setRawItems(m.items);
        if (Array.isArray(m.categories)) setCats(m.categories);
        if (Array.isArray(m.zones)) setZones(m.zones);
        setMenuFromCache(true); return true;
      };
      let ok = applyCache(cached);
      if (!ok) {
        try { const r = await bridgeFetch(`/cache/menu?site=${OFFLINE_SITE}`); if (r.ok) { const d = await r.json(); ok = applyCache(d.data); if (ok) writeOfflineMenu(d.data); } } catch {}
      }
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, []);

  const posCartRepriced = useRef(false);

  useEffect(() => {
    if (!items.length) return;
    setCart((current) => current.map((line) => {
      // عند تغيير نوع الطلب بين طلبات وغيرها تُعاد أسعار الأصناف الأصلية
      // بأسعار القناة الجديدة؛ دون تغيير القناة تبقى بأسعارها وقت الإنشاء.
      if (line.keepIndex !== undefined && ((orderType === 'talabat') === (editOrder?.orderType === 'talabat'))) return { ...line, unit: line.originalUnit ?? line.unit, modifiersInfo: line.originalModifiersInfo || line.modifiersInfo };
      const item = items.find((candidate) => String(candidate._id) === String(line._id));
      if (!item) return line;
      const groups = posGroupsOf(item);
      let unit = Number(item.price) > 0 ? Number(item.price) : 0;
      const info = [];
      if (line.keepIndex !== undefined) {
        for (const modifier of (line.modifiersInfo || [])) {
          const text = String(modifier || '').trim();
          const colon = text.indexOf(':');
          if (colon < 0) continue;
          const groupName = text.slice(0, colon).trim();
          const optionName = text.slice(colon + 1).replace(/\s*\(\s*\+?\s*\d+(?:\.\d+)?\s*ج\s*\)\s*$/, '').trim();
          let group = groups.find((g) => String(g.name || '').trim() === groupName);
          if (!group) group = groups.find((g) => (g.options || []).some((o) => String(o.name || '').trim() === optionName));
          const option = group && (group.options || []).find((o) => String(o.name || '').trim() === optionName);
          if (!option) continue;
          const optionPrice = Number(option.price) || 0;
          unit += optionPrice;
          info.push(`${group.name}: ${option.name}${optionPrice > 0 ? ` (+${optionPrice} ج)` : ''}`);
        }
        return { ...line, unit, modifiersInfo: info.length ? info : (line.modifiersInfo || []) };
      }
      for (const selection of (Array.isArray(line.modifierSelections) ? line.modifierSelections : [])) {
        const gi = Number(selection.groupIndex);
        if (!Number.isInteger(gi) || gi < 0 || gi >= groups.length) continue;
        for (const oi of (Array.isArray(selection.optionIndices) ? selection.optionIndices : [])) {
          const option = groups[gi]?.options?.[Number(oi)];
          if (!option) continue;
          const optionPrice = Number(option.price) || 0;
          unit += optionPrice;
          info.push(`${groups[gi].name}: ${option.name}${optionPrice > 0 ? ` (+${optionPrice} ج)` : ''}`);
        }
      }
      return { ...line, unit, modifiersInfo: info.length ? info : (line.modifiersInfo || []) };
    }));
  }, [items, orderType, editOrder?.orderType]);

  useEffect(() => {
    if (editOrder) return;
    try { localStorage.setItem('bahbahPosCart', JSON.stringify(cart)); } catch (e) {}
  }, [cart]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const sortedCats = [...cats].sort((a, b) => (a.order || 0) - (b.order || 0));
  const catName = activeCat ?? (sortedCats.find(c => items.some(i => i.category === c.name))?.name || sortedCats[0]?.name);
  const q = search.trim().toLowerCase();
  const shownItems = (q ? items.filter(i => i.name.toLowerCase().includes(q)) : items.filter(i => i.category === catName))
    .sort((a, b) => (a.order || 0) - (b.order || 0));

  const countInCart = (id) => cart.filter(l => String(l._id) === String(id)).reduce((s, l) => s + l.qty, 0);

  const addLine = (item, modifiersInfo, notes, unit, qty, modifierSelections = []) => {
    const key = [item._id, modifiersInfo.join('¦'), notes || ''].join('|');
    setCart(prev => {
      const i = prev.findIndex(l => l.key === key);
      if (i !== -1) { const next = [...prev]; next[i] = { ...next[i], qty: next[i].qty + qty }; return next; }
      return [...prev, { key, _id: item._id, name: item.name, unit, qty, modifiersInfo, modifierSelections, notes: notes || '' }];
    });
  };

  const pickItem = (item) => {
    if (item.available === false) return;
    const groups = posGroupsOf(item);
    if (groups.length > 0) {
      setModal({ item, groups }); setSelMods({}); setModalNotes(''); setModalQty(1);
    } else {
      addLine(item, [], '', (Number(item.price) || 0), 1, []);
    }
  };

  const toggleOpt = (gIndex, oIndex, max) => {
    const cur = selMods[gIndex] || [];
    if (max === 1) setSelMods({ ...selMods, [gIndex]: [oIndex] });
    else if (cur.includes(oIndex)) setSelMods({ ...selMods, [gIndex]: cur.filter(i => i !== oIndex) });
    else if (cur.length < max) setSelMods({ ...selMods, [gIndex]: [...cur, oIndex] });
  };

  const modalValid = modal ? modal.groups.every((g, gi) => { const c = (selMods[gi] || []).length; return c >= g.min && c <= g.max; }) : false;
  let modalUnit = 0;
  if (modal) {
    if (modal.item.price > 0) modalUnit += (Number(modal.item.price) || 0);
    modal.groups.forEach((g, gi) => (selMods[gi] || []).forEach(oi => { modalUnit += (Number(g.options[oi].price) || 0); }));
  }

  const confirmModal = () => {
    if (!modalValid) return;
    const info = [];
    modal.groups.forEach((g, gi) => (selMods[gi] || []).forEach(oi => {
      const opt = g.options[oi];
      const p = (Number(opt.price) || 0);
      info.push(`${g.name}: ${opt.name}${p > 0 ? ` (+${p} ج)` : ''}`);
    }));
    const modifierSelections = modal.groups.map((g, groupIndex) => ({
      groupIndex, optionIndices: [...(selMods[groupIndex] || [])]
    })).filter(selection => selection.optionIndices.length > 0);
    addLine(modal.item, info, modalNotes.trim(), modalUnit, modalQty, modifierSelections);
    setModal(null);
  };

  const changeQty = (key, d) => setCart(prev => prev.map(l => (l.key === key ? { ...l, qty: l.qty + d } : l)).filter(l => l.qty > 0));
  const removeLine = (key) => setCart(prev => prev.filter(l => l.key !== key));
  const clearCart = () => { if (cart.length === 0) return; if (window.confirm('حذف كل الأصناف من الطلب؟')) setCart([]); };

  const itemsTotal = cart.reduce((s, l) => s + l.unit * l.qty, 0);
  const discountAmount = discountType === 'amount' ? Math.min(Math.max(0, Math.round((Number(discount) || 0) * 100) / 100), itemsTotal) : Math.round(itemsTotal * discount / 100);
  const zone = zones.find(z => z._id === zoneId);
  const fee = orderType === 'delivery' ? (zone ? Number(zone.fee) || 0 : (manualFee !== '' ? Number(manualFee) || 0 : (editOrder ? Number(editOrder.deliveryFee) || 0 : 0))) : 0;
  // توصيل طلبات: الإجمالي هو سعر الأصناف بس — رسوم وخصم إيصال طلبات بتاعة طلبات ومبتدخلش جيبه
  const talabatIsRider = orderType === 'talabat' && talabatDelivery === 'talabat';
  const talabatIsOwn = orderType === 'talabat' && talabatDelivery === 'own';
  const effDiscountAmount = discountAmount; // خصم طلبات/الدليفري يتطبق فورًا عند الإنشاء
  const total = itemsTotal - effDiscountAmount + fee + (talabatIsOwn ? (Number(talabatServiceFee) || 0) + (Number(talabatDeliveryFee) || 0) : 0);

  const chooseType = (t) => {
    setOrderType(t);
    if (t === 'talabat' && !['cash', 'visa'].includes(pay)) setPay('cash');
    if (editOrder && t !== editOrder.orderType && t !== 'pickup') setShowCustModal(true);
  };

  // لما تختار توصيل طلبات: رسوم وخصم الإيصال بيتمسحوا — هو بياخد سعر الأصناف بس
  const pickTalabatDelivery = (t) => {
    setTalabatDelivery(t);
    if (t === 'talabat') {
      setTalabatServiceFee('');
      setTalabatDeliveryFee('');
      setTalabatDriverFee('60');
    }
  };

  const editPresets = () => {
    const txt = window.prompt('اكتب نسب الخصم المحفوظة مفصولة بفاصلة (مثال: 10,20,30,50)', presets.join(','));
    if (txt === null) return;
    const list = txt.split(/[,،\s]+/).map(Number).filter(n => n > 0 && n <= 100).slice(0, 8);
    if (list.length === 0) return alert('اكتب رقم واحد على الأقل');
    setPresets(list);
    try { localStorage.setItem('bahbahPosDiscounts', JSON.stringify(list)); } catch (e) {}
  };

  const setCustomDiscount = (v) => {
    if (discountType === 'amount') {
      // نخلي النص زي ما اتكتب عشان الكسر يتكتب (النقطة متتمسحش وانت بتكتب)
      let s = String(v).replace(/[^\d.]/g, '');
      const dot = s.indexOf('.');
      if (dot !== -1) {
        s = s.slice(0, dot + 1) + s.slice(dot + 1).replace(/\./g, '');
        const parts = s.split('.');
        if (parts[1] && parts[1].length > 2) parts[1] = parts[1].slice(0, 2);
        s = parts.join('.');
      }
      setDiscount(s);
      return;
    }
    const n = Math.max(0, Math.round(Number(String(v).replace(/[^\d.]/g, '')) || 0));
    setDiscount(Math.min(100, n));
  };
  // خصم إيصال طلبات: مبلغ ثابت (مش نسبة) + السبب بيتكتب لوحده "خصم طلبات"
  const setTalabatReceiptDiscount = (v) => {
    let s = String(v).replace(/[^\d.]/g, '');
    const dot = s.indexOf('.');
    if (dot !== -1) {
      s = s.slice(0, dot + 1) + s.slice(dot + 1).replace(/\./g, '');
      const parts = s.split('.');
      if (parts[1] && parts[1].length > 2) parts[1] = parts[1].slice(0, 2);
      s = parts.join('.');
    }
    setDiscountType('amount');
    setDiscount(s);
    if (Number(s) > 0 && discountReason.trim().length < 2) setDiscountReason('خصم طلبات');
  };
  // تبديل نوع الخصم (% أو ج) — بيصفّر القيمة المكتوبة عشان النوعين ميتلخبطوش
  const setDiscountMode = (t) => { setDiscountType(t); setDiscount(0); };

  // رقم الهاتف أولًا في كل أنواع الطلبات (استلام/توصيل/طلبات بنوعيها): عند اكتمال
  // الرقم تظهر بيانات العميل المحفوظة فورًا. الرقم غير المعروف يترك الحقول فارغة،
  // ولا يُمسح أبدًا اسم أو عنوان كتبه الكاشير بيده؛ تُستبدل فقط القيم التي ملأها
  // بحث سابق برقم آخر.
  useEffect(() => {
    const p = normalizePhoneDigits(custPhone);
    if (!isEgMobile(p)) { setPhoneHint(null); return; }
    let cancelled = false;
    const applyKnown = (d) => {
      if (cancelled) return;
      if (!d || !d.known || (!String(d.name || '').trim() && !String(d.address || '').trim())) {
        setPhoneHint(null);
        const auto = custAutoRef.current;
        const cur = custFieldsRef.current;
        if (auto.name && cur.name === auto.name) setCustName('');
        if (auto.address && cur.address === auto.address) setAddress('');
        if (auto.locUrl && cur.locUrl === auto.locUrl) setLocUrl('');
        if (auto.zoneId && cur.zoneId === auto.zoneId) setZoneId('');
        custAutoRef.current = { name: '', address: '', locUrl: '', zoneId: '' };
        return;
      }
      setPhoneHint(d);
      cacheOfflineCustomer({ phone: p, name: d.name, address: d.address, zoneName: d.zoneName, locationUrl: d.locationUrl });
      const auto = custAutoRef.current;
      const cur = custFieldsRef.current;
      const nextAuto = { ...auto };
      // قيمة محفوظة تملأ الحقل الفارغ أو ما ملأه بحث سابق؛ وغيابها يمسح ما ملأه
      // بحث سابق فقط، فلا يبقى عنوان عميل سابق ولا يُمسح ما كتبه الكاشير بيده.
      if (String(d.name || '').trim()) { if (!cur.name.trim() || cur.name === auto.name) { setCustName(d.name); nextAuto.name = d.name; } }
      else if (auto.name && cur.name === auto.name) { setCustName(''); nextAuto.name = ''; }
      if (String(d.address || '').trim()) { if (!cur.address.trim() || cur.address === auto.address) { setAddress(d.address); nextAuto.address = d.address; } }
      else if (auto.address && cur.address === auto.address) { setAddress(''); nextAuto.address = ''; }
      if (String(d.locationUrl || '').trim()) { if (!cur.locUrl.trim() || cur.locUrl === auto.locUrl) { setLocUrl(d.locationUrl); nextAuto.locUrl = d.locationUrl; } }
      else if (auto.locUrl && cur.locUrl === auto.locUrl) { setLocUrl(''); nextAuto.locUrl = ''; }
      const z = d.zoneName ? zones.find(x => x.name === d.zoneName) : null;
      if (z && !editOrder && (!cur.zoneId || cur.zoneId === auto.zoneId)) { setZoneId(z._id); nextAuto.zoneId = z._id; }
      else if (!z && auto.zoneId && cur.zoneId === auto.zoneId) { setZoneId(''); nextAuto.zoneId = ''; }
      custAutoRef.current = nextAuto;
    };
    const t = setTimeout(() => {
      if (lookupPhoneRef.current === p && phoneHint) return;
      lookupPhoneRef.current = p;
      authFetch(`/api/pos/customers/lookup?phone=${p}`).then(r => r.json()).then(applyKnown).catch(() => {
        // أوفلاين: دوّر في العملاء المحفوظين محلياً
        const cached = findOfflineCustomer(p);
        applyKnown(cached ? { ...cached, known: true, offline: true } : null);
      });
    }, 250);
    return () => { cancelled = true; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [custPhone, zones.length]);

  const resetCustomerPin = async () => {
    const p = normalizePhoneDigits(custPhone);
    if (!isEgMobile(p)) return;
    if (!window.confirm(`هتمسح الرقم السري بتاع العميل ${p}؟ العميل هيعمل رقم سري جديد مع أوردره الجاي.`)) return;
    try {
      const res = await authFetch(`/api/customers/${p}/reset-pin`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return alert(data.error || 'ما اتمسحش، حاول تاني');
      alert(data.message || '✅ اتمسح الرقم السري، والعميل يقدر يعمل رقم جديد مع أوردره الجاي');
    } catch (e) {
      alert(e.message === 'unauthorized' ? 'انتهت الجلسة، سجّل دخول تاني وحاول تاني.' : 'تعذّر الوصول للسيرفر، اتأكد من النت وحاول تاني.');
    }
  };

  const submitEdit = async () => {
    if (busy) return;
    if (!offline.online) return alert('التعديل محتاج نت — استنى لما النت يرجع وحاول تاني');
    if (cart.length === 0) return alert('يجب أن يبقى في الطلب صنف واحد على الأقل. للإلغاء استخدم زر الإلغاء');
    if (custPhone.trim() && !isEgMobile(normalizePhoneDigits(custPhone))) return alert('رقم الهاتف غير صحيح (11 رقمًا يبدأ بـ 01) أو اتركه فارغًا');
    if (!isAdmin && discount > 0 && discountReason.trim().length < 2) return alert('اكتب سبب الخصم');
    const typeChanged = orderType !== editOrder.orderType;
    if (orderType === 'talabat' && !talabatNo.trim()) { setShowCustModal(true); return alert('⚠️ رقم طلب طلبات إلزامي'); }
    if (orderType === 'talabat' && talabatDelivery === 'own' && !(Number(talabatDriverFee) > 0)) { setShowCustModal(true); return alert('اكتب أجرة السائق لطلب طلبات (توصيل المطعم)'); }
    if (typeChanged && orderType === 'delivery' && (!custName.trim() || !custPhone.trim() || !address.trim() || !(fee > 0))) { setShowCustModal(true); return alert('استكمل الاسم ورقم الهاتف والعنوان ورسوم التوصيل'); }
    if (typeChanged && orderType === 'talabat' && (!custName.trim() || !custPhone.trim() || (talabatDelivery === 'own' && !address.trim()))) { setShowCustModal(true); return alert('استكمل الاسم ورقم الهاتف' + (talabatDelivery === 'own' ? ' والعنوان' : '')); }
    if (pay === 'split') { const se = splitError(splitRows, total); if (se) return alert(se); }
    setBusy(true);
    try {
      const payload = {
        orderType, deliveryFee: fee, zoneName: zone ? zone.name : (orderType === 'delivery' ? ((editOrder.orderType === 'delivery' && editOrder.zoneName) || 'توصيل') : ''), area: zone ? zone.name : (orderType === 'pickup' ? '' : (editOrder.area || '')),
        talabatNo: talabatNo.trim(), talabatDelivery, talabatDriverFee: Number(talabatDriverFee) || 0, talabatServiceFee: Number(talabatServiceFee) || 0, talabatDeliveryFee: Number(talabatDeliveryFee) || 0,
        customerName: custName.trim(), customerPhone: normalizePhoneDigits(custPhone), customerAddress: address.trim(), locationUrl: locUrl.trim(),
        ...(isAdmin ? { status: editStatus } : {}),
        ...(pay === 'split' ? { paymentSplit: splitRows.map(r => ({ method: r.method, amount: Number(r.amount) })) } : {}),
        paymentMethod: pay, orderNote: orderNote.trim(), discountType, discountPercent: discountType === 'amount' ? 0 : discount, discountAmount: discountType === 'amount' ? discount : undefined, discountReason: discountReason.trim(),
        items: cart.map(l => (l.keepIndex !== undefined
          ? { keepIndex: l.keepIndex, quantity: l.qty, notes: l.notes }
          : { itemId: l._id, name: l.name, quantity: l.qty, selections: Array.isArray(l.modifierSelections) ? l.modifierSelections : undefined, modifiers: l.modifiersInfo, notes: l.notes }))
      };
      const res = await authFetch(`/api/pos/orders/${editOrder._id || editOrder.orderId}`, { method: 'PUT', body: JSON.stringify(payload) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(data.error || 'التعديل ما اتحفظش');
      } else {
        let done = data.order;
        // بيانات العميل لا يقبلها تعديل الطلب نفسه، فتُحفظ بعده من نقطة بيانات العميل
        const custChanged = custName.trim() !== (editOrder.customerName === '-' || editOrder.customerName === 'طلبات' ? '' : (editOrder.customerName || ''))
          || normalizePhoneDigits(custPhone) !== normalizePhoneDigits(editOrder.customerPhone === '-' ? '' : (editOrder.customerPhone || ''))
          || address.trim() !== (editOrder.customerAddress || '') || locUrl.trim() !== (editOrder.locationUrl || '');
        try {
          const cres = !custChanged ? { ok: true, json: async () => ({}) } : await authFetch(`/api/orders/${editOrder._id || editOrder.orderId}/customer`, { method: 'PUT', body: JSON.stringify({ customerName: custName.trim(), customerPhone: normalizePhoneDigits(custPhone), customerAddress: address.trim(), area: zone ? zone.name : (orderType === 'pickup' ? '' : (editOrder.area || editOrder.zoneName || '')), zoneName: zone ? zone.name : (orderType === 'delivery' ? ((editOrder.orderType === 'delivery' && editOrder.zoneName) || 'توصيل') : ''), location: locUrl.trim() }) });
          const cdata = await cres.json().catch(() => ({}));
          if (!cres.ok) alert(cdata.error || 'حُفظ تعديل الطلب، لكن بيانات العميل لم تُحفظ');
          else if (cdata.order) done = cdata.order;
        } catch (e) { if (e.message !== 'unauthorized') alert('حُفظ تعديل الطلب، لكن تعذّر حفظ بيانات العميل'); }

        setCart(stashRef.current || []); stashRef.current = null; resetForm();
        setToast(data.changed === false ? 'لا يوجد تغيير لحفظه' : `✅ عُدّل الطلب #${done.shiftReceiptNo || done.orderId}`);
        if (onEditSaved) onEditSaved(done, data);
      }
    } catch (e) {
      if (e.message === 'unauthorized') alert('انتهت الجلسة، سجّل دخول تاني وحاول تاني.');
      else alert('تعذّر الوصول للسيرفر، اتأكد من النت وحاول تاني.');
    }
    setBusy(false);
  };

  const submit = async () => {
    if (editOrder) return submitEdit();
    if (busy) return;
    if (!isAdmin && shiftOpen === false) return alert('افتح وردية أولًا');
    if (cart.length === 0) return alert('الطلب فارغ');
    if (orderType === 'talabat' && !talabatNo.trim()) return alert('⚠️ رقم طلب طلبات إلزامي');
    if (orderType === 'talabat' && talabatDelivery === 'own' && !(Number(talabatDriverFee) > 0)) return alert('اكتب أجرة السائق لطلب طلبات (توصيل المطعم)');
    // المطبخ أولًا: يُرسل الطلب ولو نقص الاسم/الهاتف/العنوان، وتُستكمل البيانات قبل إتمامه.
    // لكن إن كُتب رقم هاتف وجب أن يكون صحيحًا.
    if (custPhone.trim() && !isEgMobile(normalizePhoneDigits(custPhone))) return alert('رقم الهاتف غير صحيح (11 رقمًا يبدأ بـ 01) أو اتركه فارغًا');
    if (discount > 0 && discountReason.trim().length < 2) return alert('اكتب سبب الخصم');
    if (pay === 'split') { const se = splitError(splitRows, total); if (se) return alert(se); }
    setBusy(true);
    try {
      // توصيل طلبات: الإجمالي هو سعر الأصناف بس — رسوم وخصم الإيصال مبيتبعتوش
      const tRider = orderType === 'talabat' && talabatDelivery === 'talabat';
      const tOwn = orderType === 'talabat' && talabatDelivery === 'own';
      const sendDiscountType = discountType;
      const sendDiscount = discount;
      const sendDiscountReason = discountReason.trim();
      const sendServiceFee = tOwn ? Number(talabatServiceFee) || 0 : 0;
      const sendDeliveryFee = tOwn ? Number(talabatDeliveryFee) || 0 : 0;
      if (!clientRefRef.current) clientRefRef.current = `pos-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      const payload = {
        clientRef: clientRefRef.current,
        ...(pay === 'split' ? { paymentSplit: splitRows.map(r => ({ method: r.method, amount: Number(r.amount) })) } : {}),
        orderType, paymentMethod: pay, talabatNo: talabatNo.trim(), talabatDelivery: orderType === 'talabat' ? talabatDelivery : undefined, talabatDriverFee: tOwn ? Number(talabatDriverFee) || 0 : 0, talabatServiceFee: sendServiceFee, talabatDeliveryFee: sendDeliveryFee, discountType: sendDiscountType, discountPercent: sendDiscountType === 'amount' ? 0 : sendDiscount, discountAmount: sendDiscountType === 'amount' ? sendDiscount : undefined,
        discountReason: sendDiscountReason, orderNote: orderNote.trim(),
        accountName: '', accountPhone: '',
        customerName: custName.trim(), customerPhone: normalizePhoneDigits(custPhone), customerAddress: address.trim(), locationUrl: locUrl.trim(),
        zoneName: zone ? zone.name : (orderType === 'delivery' ? 'توصيل' : ''), deliveryFee: fee,
        offlineSnapshot: { items: cart.map(l => ({ name: l.name, quantity: l.qty, price: l.unit, modifiers: l.modifiersInfo, notes: l.notes })), itemsTotal, discountAmount: effDiscountAmount, deliveryFee: fee, grandTotal: total },
        items: cart.map(l => ({ itemId: l._id, name: l.name, quantity: l.qty, selections: Array.isArray(l.modifierSelections) ? l.modifierSelections : undefined, modifiers: l.modifiersInfo, notes: l.notes }))
      };

      // احفظ الاسم والعنوان محليًا برقم الهاتف حتى يظهرا في البحث أوفلاين أيضًا
      const custPhoneDigits = normalizePhoneDigits(custPhone);
      if (isEgMobile(custPhoneDigits) && (custName.trim() || address.trim())) {
        cacheOfflineCustomer({ phone: custPhoneDigits, name: custName.trim(), address: address.trim(), zoneName: zone ? zone.name : '', locationUrl: locUrl.trim() });
      }
      // لو النت فاصل (حسب نبضة السيرفر مش navigator.onLine بس): سجّل الأوردر
      // أوفلاين في البرنامج المحلي (أو المتصفح لو البرنامج مش شغال) واطبع الإيصال
      // من البيانات المحلية برقم مؤقت OF-xxx — هيترفع لوحده لما النت يرجع.
      const onlineNow = offline.online;
      if (!onlineNow) {
        const phoneDigitsOff = normalizePhoneDigits(custPhone);
        const knownOff = phoneDigitsOff ? findOfflineCustomer(phoneDigitsOff) : null;
        const queued = await offline.queueOfflineOrder({
          ...payload,
          offlineCreatedAt: new Date().toISOString(),
          shiftId: shift?._id || undefined,
          phoneStatus: orderType === 'delivery' && !phoneHint && !knownOff ? 'unverified' : undefined,
        });
        const localOrder = {
          orderId: queued.tempNo, tempNo: queued.tempNo, clientUuid: queued.clientUuid,
          source: 'pos', status: 'accepted', orderType, paymentMethod: pay,
          ...(pay === 'split' ? { paymentSplit: splitRows.map((r) => ({ method: r.method, amount: Number(r.amount) })) } : {}),
          talabatNo: talabatNo.trim(), talabatDelivery: orderType === 'talabat' ? talabatDelivery : undefined, talabatDriverFee: tOwn ? Number(talabatDriverFee) || 0 : 0, talabatServiceFee: sendServiceFee, talabatDeliveryFee: sendDeliveryFee, discountType: sendDiscountType, discountPercent: sendDiscountType === 'amount' ? 0 : sendDiscount,
          discountAmount: effDiscountAmount, discountReason: sendDiscountReason, orderNote: orderNote.trim(),
          accountName: '', accountPhone: '',
          customerName: custName.trim(), customerPhone: normalizePhoneDigits(custPhone), customerAddress: address.trim(), locationUrl: locUrl.trim(),
          zoneName: zone ? zone.name : (orderType === 'delivery' ? 'توصيل' : ''), deliveryFee: fee,
          items: cart.map((l) => ({ itemId: l._id, name: l.name, price: l.unit, quantity: l.qty, modifiers: l.modifiersInfo, notes: l.notes })),
          itemsTotal, grandTotal: total, createdAt: queued.createdAt, offline: true, forcePrint: true,
        };
        onCreated(localOrder);
        setToast(`✅ اتسجل أوفلاين ${queued.tempNo} واتطبع للمطبخ — هيترفع لوحده لما النت يرجع${queued.bridgeWarn ? ' ⚠️ البرنامج المحلي مش شغال، الأوردر محفوظ في المتصفح بس — شغّل start.bat' : ''}`);
        setCart([]); setDiscount(0); setDiscountType('percent'); setDiscountReason(''); setOrderNote(''); setShowNote(false); setTalabatNo(''); setTalabatDelivery('talabat'); setTalabatDriverFee('60'); setTalabatServiceFee(''); setTalabatDeliveryFee(''); setCustName(''); setCustPhone(''); setAddress(''); setManualFee(''); setLocUrl(''); setPhoneHint(null); custAutoRef.current = { name: '', address: '', locUrl: '', zoneId: '' }; lookupPhoneRef.current = ''; setPay('cash'); setSplitRows([{ method: 'cash', amount: '' }, { method: 'instapay', amount: '' }]);
        setBusy(false);
        return;
      }
      // طباعة فورية من الجهاز قبل رد السيرفر (زي فوديكس): الرقم المتوقع هو
      // آخر رقم في الوردية + 1، والأوردر يترفع وراها في الخلفية.
      const predictedNo = Number(shift?.nextReceiptNo) > 0 ? Number(shift.nextReceiptNo) : (Number(shift?.receiptSeq) || 0) + 1;
      const localOrder = {
        orderId: payload.clientRef || `local-${Date.now()}`, shiftReceiptNo: predictedNo,
        source: 'pos', status: 'accepted', orderType, paymentMethod: pay,
        ...(pay === 'split' ? { paymentSplit: splitRows.map((r) => ({ method: r.method, amount: Number(r.amount) })) } : {}),
        talabatNo: talabatNo.trim(), talabatDelivery: orderType === 'talabat' ? talabatDelivery : undefined, talabatDriverFee: tOwn ? Number(talabatDriverFee) || 0 : 0, talabatServiceFee: sendServiceFee, talabatDeliveryFee: sendDeliveryFee, discountType: sendDiscountType, discountPercent: sendDiscountType === 'amount' ? 0 : sendDiscount,
        discountAmount: effDiscountAmount, discountReason: sendDiscountReason, orderNote: orderNote.trim(),
        customerName: custName.trim(), customerPhone: normalizePhoneDigits(custPhone), customerAddress: address.trim(), locationUrl: locUrl.trim(),
        zoneName: zone ? zone.name : (orderType === 'delivery' ? 'توصيل' : ''), deliveryFee: fee,
        items: cart.map((l) => ({ itemId: l._id, name: l.name, price: l.unit, quantity: l.qty, modifiers: l.modifiersInfo, notes: l.notes })),
        itemsTotal, grandTotal: total, createdAt: new Date().toISOString(),
      };
      onCreated(localOrder);
      setToast(`✅ أُرسل الطلب #${predictedNo} إلى المطبخ`);
      setCart([]); setDiscount(0); setDiscountType('percent'); setDiscountReason(''); setOrderNote(''); setShowNote(false); setTalabatNo(''); setTalabatDelivery('talabat'); setTalabatDriverFee('60'); setTalabatServiceFee(''); setTalabatDeliveryFee(''); setCustName(''); setCustPhone(''); setAddress(''); setManualFee(''); setLocUrl(''); setPhoneHint(null); custAutoRef.current = { name: '', address: '', locUrl: '', zoneId: '' }; lookupPhoneRef.current = ''; setPay('cash'); setSplitRows([{ method: 'cash', amount: '' }, { method: 'instapay', amount: '' }]);
      setBusy(false);
      try {
        const res = await authFetch('/api/pos/orders', { method: 'POST', body: JSON.stringify(payload) });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          alert(data.error || 'حصل خطأ، الأوردر ما اتسجلش على السيرفر — الريسيت اتطبع، سجّله تاني');
        } else {
          clientRefRef.current = null;
          onCreated({ ...data, printedLocally: true });
          if (data.shiftReceiptNo && Number(data.shiftReceiptNo) !== predictedNo) setToast(`⚠️ رقم الأوردر الحقيقي #${data.shiftReceiptNo} مش #${predictedNo} اللي اتطبع`);
        }
      } catch (e) {
        if (e.message !== 'unauthorized') alert('الأوردر اتطبع بس ما وصلش السيرفر، اتأكد من النت وسجّله تاني');
      }
      return;
    } catch (e) {
      if (e.message === 'unauthorized') alert('انتهت الجلسة، سجّل دخول تاني وحاول تاني — الأوردر مش هيتكرر.');
      else alert('تعذّر الوصول للسيرفر، اتأكد من النت وحاول تاني — لو الأوردر اتسجّل قبل كده مش هيتكرر.');
    }
    setBusy(false);
  };

  // ملخص بيانات العميل تحت رأس الطلب (يظهر بعد ملء البيانات من زر +)
  const custChip = (() => {
    if (orderType === 'pickup') return [custName.trim(), custPhone.trim()].filter(Boolean).join(' · ');
    if (orderType === 'delivery') {
      const who = [custName.trim(), custPhone.trim(), address.trim()].filter(Boolean).join(' · ');
      if (!who) return '';
      const areaFee = zone ? `${zone.name} · رسوم التوصيل ${fee} جنيه` : (fee > 0 ? `رسوم يدوية · رسوم التوصيل ${fee} جنيه` : '');
      return [who, areaFee].filter(Boolean).join(' · ');
    }
    if (!custPhone.trim() && !custName.trim() && !address.trim()) return '';
    const base = `${talabatDelivery === 'own' ? '🚗 توصيل المطعم' : '🛵 توصيل طلبات'} · ${[custName.trim(), custPhone.trim(), address.trim()].filter(Boolean).join(' · ')}`;
    return talabatDelivery === 'own' ? `${base} · أجرة السائق ${talabatDriverFee || 60} ج` : base;
  })();
  const custModalTitles = {
    pickup: ['بيانات العميل — استلام', 'أدخل رقم الهاتف أولًا، وإن كان العميل قد طلب من قبل ستظهر بياناته تلقائيًا. الاسم ورقم الهاتف اختياريان في الاستلام. وإن لم يُختَر نوع الطلب بعد، اختره هنا لتظهر خانات العنوان والرسوم.'],
    delivery: ['بيانات العميل — توصيل', 'أدخل رقم الهاتف أولًا، وإن كان العميل قد طلب من قبل ستظهر بياناته تلقائيًا. الاسم والهاتف والعنوان إلزامية قبل إتمام الطلب.'],
    talabat: ['بيانات طلب طلبات', 'اختر طريقة التوصيل، ثم أدخل رقم الهاتف أولًا، وإن كان العميل قد طلب من قبل ستظهر بياناته تلقائيًا. الاسم ورقم الهاتف إلزاميان دائمًا، ومع توصيل المطعم العنوان إلزامي أيضًا قبل إتمام الطلب.']
  };

  const typeBtn = (key, label) => (
    <button type="button" onClick={() => chooseType(key)} className={`flex-1 py-2 rounded-xl font-black text-sm border transition ${orderType === key ? 'bg-[#FF4500] text-white border-[#FFB800]' : 'bg-[#050304] text-zinc-300 border-[#1F0A0E] hover:border-[#FF4500]'}`}>{label}</button>
  );

  const inp = 'w-full bg-[#050304] border border-[#1F0A0E] rounded-xl px-3 py-1.5 text-white text-sm';
  const savedHint = phoneHint && (
    <div className="flex items-center gap-2 bg-green-500/15 border border-green-500/50 rounded-xl px-3 py-2">
      <p className="text-[11px] text-green-400 font-bold">✓ بيانات محفوظة — ظهرت من رقم الهاتف{phoneHint.orders ? ` (${phoneHint.orders} طلبات سابقة)` : ''}</p>
      <button type="button" onClick={resetCustomerPin} className="text-[11px] font-bold text-amber-400 underline shrink-0">مسح الرقم السري</button>
    </div>
  );

  return (
    <div dir="rtl" className="relative flex gap-3 items-stretch" style={{ height: 'calc(100vh - 128px)', minHeight: 560 }}>
      {toast && <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[120] bg-green-600 text-white font-black px-6 py-3 rounded-2xl shadow-2xl">{toast}</div>}
      {isAdmin && !editOrder && (
        <div className="absolute top-2 right-2 z-20 bg-amber-500/90 text-black text-[11px] font-black px-3 py-1.5 rounded-xl shadow">
          {shift?.status === 'open' ? `المدير: الأوردر هيتسجل في وردية ${shift.openedBy} المفتوحة` : shift?.status === 'closed' ? `المدير: الأوردر هيتسجل في شيفت ${shift.openedBy} المقفول` : 'المدير: الأوردر هيتسجل عند المدير'}
        </div>
      )}

      {!isAdmin && shiftOpen === false && !editOrder && (
        <div className="absolute inset-0 z-30 bg-black/60 backdrop-blur-sm rounded-2xl flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#100609] border border-[#FF4500]/60 rounded-2xl p-6 space-y-4 shadow-2xl">
            <h3 className="text-xl font-black text-[#FFB800] text-center">🕒 لازم تفتح شيفت جديد لضرب أوردر جديد</h3>
            <p className="text-zinc-400 text-sm text-center">التسجيل في الشيفت المقفول لحد ما شيفت جديد يفتح: سلفة ومصروف وتحصيل وتعديل من تبويبات التوصيل والوردية.</p>
            <OpenShiftForm authFetch={authFetch} onDone={onShiftOpened} />
          </div>
        </div>
      )}

      {/* المنيو */}
      <div className="flex-1 flex gap-3 min-w-0">
        <div className="w-32 shrink-0 overflow-y-auto space-y-2 pr-1">
          {sortedCats.map(c => (
            <button key={c._id} type="button" onClick={() => { setActiveCat(c.name); setSearch(''); }} className={`w-full min-h-[64px] px-2 py-3 rounded-2xl font-black text-sm leading-tight transition border-2 ${!q && catName === c.name ? 'bg-[#FF4500] text-white border-[#FFB800] shadow-[0_0_12px_rgba(255,69,0,0.6)]' : 'bg-[#2a120a] text-orange-200 border-transparent hover:border-[#FF4500]'}`}>{c.name}</button>
          ))}
        </div>
        <div className="flex-1 min-w-0 flex flex-col">
          <div className="flex gap-2 mb-3">

          {/* حالة الأوفلاين — باينة للكاشير على طول في شاشة الـPOS */}
          <div className="mb-3 space-y-2">
            <div className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-black ${!offline.online ? 'bg-red-900/70 text-red-200' : offline.syncing ? 'bg-amber-900/70 text-amber-200' : offline.pending.length > 0 ? 'bg-amber-900/70 text-amber-200' : 'bg-green-900/60 text-green-200'}`}>
              <span>{!offline.online ? '🔴 أوفلاين — الأوردرات بتتسجل محلياً' : offline.syncing ? '🔄 بيترفع...' : offline.pending.length > 0 ? `🟡 مستني الرفع: ${offline.pending.length} أوردر` : '🟢 متصل'}</span>
              {offline.pending.length > 0 && offline.online && !offline.syncing && <button type="button" onClick={() => offline.syncNow()} className="underline">ارفع دلوقتي</button>}
              {!offline.bridgeRunning && <span className="mr-auto text-[11px] font-bold">⚠️ البرنامج المحلي مش شغال</span>}
            </div>
            {!offline.bridgeRunning && <p className="text-[11px] text-red-300 font-bold">⚠️ البرنامج المحلي (cashier-bridge) مش شغال — الأوردرات الأوفلاين محفوظة في المتصفح بس. شغّل start.bat على كمبيوتر الكاشير.</p>}
            {menuFromCache && <p className="text-[11px] text-amber-300 font-bold">📋 المنيو والأسعار من نسخة محفوظة (النت فاصل) — هتتحدث لوحدها لما النت يرجع.</p>}
            {loading === false && items.length === 0 && <p className="text-[11px] text-red-300 font-bold">⚠️ مفيش منيو محفوظ على الجهاز ده — افتح النت مرة واحدة عشان المنيو والأسعار يتحفظوا.</p>}
            {offline.pending.length > 0 && (
              <div className="rounded-xl border border-amber-700/60 bg-black/30 p-2 space-y-1">
                <p className="text-[11px] font-black text-amber-300">📥 أوردرات مستنية الرفع ({offline.pending.length})</p>
                {offline.pending.map((q) => (
                  <div key={q.clientUuid} className="flex justify-between gap-2 text-[11px] text-zinc-300">
                    <span dir="ltr" className="font-black">{q.tempNo}</span>
                    <span>{q.payload?.offlineSnapshot?.grandTotal ?? ''} ج</span>
                    <span>{q.status === 'failed' ? '❌ فشل — هيتحاول تاني' : '⏳ مستني النت'}</span>
                    {uploadedMap[q.tempNo] && <span className="text-green-400 font-bold">✅ اترفع #{uploadedMap[q.tempNo]}</span>}
                  </div>
                ))}
              </div>
            )}
            {Object.keys(uploadedMap).length > 0 && offline.pending.length === 0 && (
              <p className="text-[11px] text-green-400 font-bold">✅ آخر أوردرات اترفعت: {Object.entries(uploadedMap).slice(-3).map(([t, r]) => `${t} ← #${r}`).join('، ')}</p>
            )}
          </div>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="🔍 دوّر على صنف" className={inp} />
            <button type="button" onClick={load} className="bg-zinc-800 text-white px-4 rounded-xl text-sm font-bold shrink-0">🔄</button>
          </div>
          <div className="flex-1 overflow-y-auto">
            {loading ? <p className="text-zinc-500 text-center py-16">جاري تحميل المنيو...</p> : shownItems.length === 0 ? (
              <p className="text-zinc-500 text-center py-16">مفيش أصناف هنا</p>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
                {shownItems.map(it => {
                  const off = it.available === false;
                  const n = countInCart(it._id);
                  const hasOpts = posGroupsOf(it).length > 0;
                  const base = lowestPrice(it);
                  return (
                    <button key={it._id} type="button" disabled={off} onClick={() => pickItem(it)} className={`relative min-h-[96px] rounded-2xl p-3 text-center border-2 transition flex flex-col items-center justify-center gap-1 ${off ? 'bg-red-950/50 border-red-900 opacity-60 cursor-not-allowed' : n > 0 ? 'bg-[#2b1208] border-[#FF4500]' : 'bg-[#100609] border-[#1F0A0E] hover:border-[#FF4500] active:scale-95'}`}>
                      {n > 0 && <span className="absolute top-1.5 left-1.5 bg-[#FF4500] text-white text-xs font-black min-w-[1.5rem] h-6 px-1 rounded-full flex items-center justify-center">{n}</span>}
                      <span className="font-black text-white text-sm leading-tight">{it.name}</span>
                      {off ? <span className="text-red-400 text-xs font-black">⛔ خلص</span> : (
                        <span className="text-[#FFB800] text-sm font-black">
                          {it.price > 0 ? <>{Number(it.price) || 0} ج</> : base > 0 ? <>من {base} ج</> : <span className="text-zinc-400 text-xs">حسب الاختيار</span>}
                        </span>
                      )}
                      {hasOpts && !off && <span className="text-[10px] text-zinc-500">اختيارات</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* السلة */}
      <div className="w-[420px] max-w-[46vw] shrink-0 bg-[#100609] border border-[#FF4500]/40 rounded-2xl flex flex-col overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-2.5 border-b border-[#1F0A0E] bg-[#180A0E]">
          <span className="font-black text-[#FFB800]">{editOrder ? `✏️ تعديل طلب #${editOrder.shiftReceiptNo || editOrder.orderId}` : '🧾 الطلب'}{editOrder && isAdmin && <select value={editStatus} onChange={(e) => setEditStatus(e.target.value)} className="bg-zinc-800 text-white rounded-lg px-2 py-1 text-xs mr-2"><option value="new">جديد</option><option value="accepted">تم القبول</option><option value="preparing">قيد التحضير</option><option value="ready">جاهز</option><option value="completed">مكتمل</option><option value="cancelled">ملغي</option></select>} ({cart.reduce((s, l) => s + l.qty, 0)})</span>
          <div className="flex items-center gap-2" style={{ marginInlineStart: 'auto' }}>
            <span className="text-[11px] font-black text-zinc-400 text-center leading-tight">بيانات<br />العميل</span>
            <button type="button" title="بيانات العميل" onClick={() => setShowCustModal(true)} className={`w-10 h-10 rounded-full border-2 font-black text-xl leading-none shrink-0 transition ${custChip ? 'bg-green-600 border-green-600 text-white text-base' : 'bg-[#050304] border-[#FF4500] text-[#FFB800] hover:border-[#FFB800]'}`}>{custChip ? '✓' : '+'}</button>
          </div>
          {editOrder
            ? <button type="button" onClick={cancelEdit} className="text-xs bg-zinc-700 text-white px-3 py-1.5 rounded-lg font-bold shrink-0" style={{ marginInlineStart: 20 }}>✖ إلغاء التعديل</button>
            : <button type="button" onClick={clearCart} className="text-xs bg-red-500/15 text-red-400 px-3 py-1.5 rounded-lg font-bold shrink-0" style={{ marginInlineStart: 20 }}>🗑️ حذف الكل</button>}
        </div>
        {custChip && <div className="mx-3 mt-2 bg-green-500/15 border border-green-500/50 text-green-400 rounded-xl px-3 py-2 text-xs font-black leading-relaxed">👤 {custChip}</div>}

        <div className="flex-1 overflow-y-auto min-h-[96px]">
          {cart.length === 0 ? <p className="text-zinc-600 text-center py-10 text-sm">اختر أصنافًا من القائمة</p> : cart.map(l => (
            <div key={l.key} className="px-3 py-1.5 border-b border-[#1F0A0E]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-white text-sm flex-1">{l.name}</span>
                <span className="text-[#FFB800] font-black text-sm shrink-0">{l.unit * l.qty} ج</span>
              </div>
              {l.modifiersInfo.length > 0 && <p className="text-[11px] text-zinc-400">{l.modifiersInfo.map(stripMoney).join(' · ')}</p>}
              {l.notes && <p className="text-[11px] text-[#FFB800]">📝 {l.notes}</p>}
              <div className="flex items-center gap-1.5 mt-1">
                <button type="button" onClick={() => changeQty(l.key, -1)} className="w-8 h-8 rounded-lg bg-zinc-800 text-white text-lg font-black">−</button>
                <span className="min-w-[1.8rem] text-center text-white font-black">{l.qty}</span>
                <button type="button" onClick={() => changeQty(l.key, 1)} className="w-8 h-8 rounded-lg bg-zinc-800 text-white text-lg font-black">+</button>
                <span className="text-[11px] text-zinc-500 mr-1">{l.unit} ج للواحد</span>
                <button type="button" onClick={() => removeLine(l.key)} className="mr-auto w-8 h-8 rounded-lg bg-red-500/15 text-red-400 font-black">✕</button>
              </div>
            </div>
          ))}
        </div>

        {/* الجزء السفلي: نوع الطلب ثم الدفع ثم الخصم ثم الملاحظة — بيانات العميل في نافذة زر + */}
        <div className="border-t border-[#1F0A0E] bg-[#100609] p-2 overflow-y-auto max-h-[52%]">
          <div className="bg-[#100609] border border-[#1F0A0E] rounded-2xl p-2.5 space-y-3 shadow">
            {/* نوع الطلب */}
            <div className="space-y-2">
              <p className="text-xs text-zinc-400 font-black">نوع الطلب</p>
              <div className="flex gap-2">
                {typeBtn('pickup', '🏪 استلام')}
                {typeBtn('delivery', '🛵 توصيل')}
                {typeBtn('talabat', '🛍️ طلبات')}
              </div>
              {orderType === 'talabat' && <p className="text-[11px] text-orange-300 font-bold">🛍️ الأسعار الحالية هي أسعار طلبات</p>}
              {orderType === 'talabat' && (
                <div className="space-y-1">
                  <p className="text-xs text-zinc-400 font-black">رقم طلب طلبات <span className="text-red-400">*</span></p>
                  <input value={talabatNo} onChange={(e) => setTalabatNo(e.target.value)} placeholder="رقم طلب طلبات" className={inp} dir="ltr" />
                </div>
              )}
              {editOrder && <p className="text-[11px] text-zinc-400 font-bold">بيانات العميل تُعدَّل من زر + في الأعلى{orderType === 'delivery' && editOrder.customerAddress ? ` — العنوان الحالي: ${editOrder.customerAddress}` : ''}</p>}
            </div>

            {/* طريقة الدفع */}
            <div className="space-y-2">
              <p className="text-xs text-zinc-400 font-black">طريقة الدفع</p>
              <div className="grid grid-cols-4 gap-1.5">
                {POS_PAY_LABELS.filter(([k]) => orderType !== 'talabat' || ['cash', 'visa'].includes(k)).map(([k, label]) => (
                  <button key={k} type="button" onClick={() => setPay(k)} className={`py-2.5 rounded-xl text-xs font-black border transition ${orderType === 'talabat' ? 'col-span-2' : ''} ${pay === k ? 'bg-green-600 text-white border-green-400' : 'bg-[#050304] text-zinc-300 border-[#1F0A0E] hover:border-green-500'}`}>{label}</button>
                ))}
              </div>
              {orderType !== 'talabat' && (
                <button type="button" onClick={() => setPay('split')} className={`w-full py-2 rounded-xl text-xs font-black border transition ${pay === 'split' ? 'bg-green-600 text-white border-green-400' : 'bg-[#050304] text-green-300 border-green-500/40 hover:border-green-500'}`}>✂️ دفع مقسّم (نقدًا + إنستاباي / محفظة...)</button>
              )}
              {pay === 'split' && orderType !== 'talabat' && <SplitEditor total={total} rows={splitRows} setRows={setSplitRows} />}
            </div>

            {/* الخصم */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs text-zinc-400 font-black">الخصم</p>
                {isAdmin && discountType === 'percent' && <button type="button" onClick={editPresets} className="text-[11px] text-zinc-500 underline">✏️ تعديل القيم</button>}
              </div>
              <div className="flex flex-wrap gap-1.5 items-center">
                <button type="button" onClick={() => setDiscount(0)} className={`px-3 py-2 rounded-lg text-xs font-black border ${discount === 0 ? 'bg-[#FF4500] text-white border-[#FFB800]' : 'bg-[#050304] text-zinc-400 border-[#1F0A0E]'}`}>بلا خصم</button>
                <div className="flex rounded-lg overflow-hidden border border-[#1F0A0E]">
                  <button type="button" onClick={() => setDiscountMode('percent')} className={`px-3 py-2 text-xs font-black ${discountType === 'percent' ? 'bg-[#FF4500] text-white' : 'bg-[#050304] text-zinc-400'}`}>%</button>
                  <button type="button" onClick={() => setDiscountMode('amount')} className={`px-3 py-2 text-xs font-black ${discountType === 'amount' ? 'bg-[#FF4500] text-white' : 'bg-[#050304] text-zinc-400'}`}>ج</button>
                </div>
                {discountType === 'percent' && presets.map(p => (
                  <button key={p} type="button" onClick={() => setDiscount(p)} className={`px-3 py-2 rounded-lg text-xs font-black border ${discount === p ? 'bg-[#FF4500] text-white border-[#FFB800]' : 'bg-[#050304] text-[#FFB800] border-[#1F0A0E] hover:border-[#FF4500]'}`}>{p}%</button>
                ))}
                <input value={discount || ''} onChange={(e) => setCustomDiscount(e.target.value)} placeholder={discountType === 'amount' ? 'ج' : '%'} className="w-16 bg-[#050304] border border-[#1F0A0E] rounded-lg px-2 py-2 text-white text-xs text-center" dir="ltr" />
              </div>
              {discount > 0 && (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1.5" dir="ltr">
                    {DISCOUNT_REASON_PRESETS.map(r => (
                      <button key={r} type="button" onClick={() => setDiscountReason(discountReason === r ? '' : r)} className={`px-3 py-2 rounded-lg text-xs font-black border ${discountReason === r ? 'bg-[#FF4500] text-white border-[#FFB800]' : 'bg-[#050304] text-[#FFB800] border-[#1F0A0E] hover:border-[#FF4500]'}`}>{r}</button>
                    ))}
                  </div>
                  <input value={discountReason} onChange={(e) => setDiscountReason(e.target.value)} placeholder="سبب الخصم (إلزامي)" className={inp} />
                </div>
              )}
            </div>

            {/* ملاحظة على الطلب */}
            <div>
              <button type="button" onClick={() => setShowNote(s => !s)} className={`w-full py-2.5 rounded-xl text-xs font-black border transition ${orderNote.trim() ? 'bg-[#FFB800] text-black border-[#FFB800]' : 'bg-[#050304] text-zinc-300 border-[#1F0A0E] hover:border-[#FF4500]'}`}>💬 ملاحظة على الطلب {orderNote.trim() ? '(مكتوبة)' : ''}</button>
              {showNote && (
                <textarea rows="2" value={orderNote} onChange={(e) => setOrderNote(e.target.value)} placeholder="مثال: دون طماطم، صوص إضافي..." className={inp + ' mt-2'} />
              )}
            </div>

            {/* المجموع + التأكيد — ثابتة أسفل اللوحة، ظاهرة دون تمرير */}
            <div className="sticky bottom-0 -mx-3 -mb-3 px-3 pt-3 pb-3 bg-[#100609] rounded-b-2xl border-t border-dashed border-[#1F0A0E]">
              <div className="flex items-center justify-between text-xs text-zinc-400 gap-2">
                <span>المجموع {itemsTotal} جنيه</span>
                {effDiscountAmount > 0 && <span className="text-green-400 font-bold">{discountType === 'amount' ? `خصم: - ${discountAmount} ج` : `خصم ${discount}%: - ${discountAmount} ج`}</span>}
                {fee > 0 && <span>رسوم التوصيل {fee} جنيه</span>}
              </div>
              <div className="flex items-center gap-3 mt-2">
                <div className="text-[#FFB800] text-3xl font-black whitespace-nowrap">{total} ج</div>
                <button type="button" onClick={submit} disabled={busy || cart.length === 0} className={`flex-1 py-3.5 rounded-2xl font-black text-base transition ${busy || cart.length === 0 ? 'bg-zinc-700 text-zinc-400 cursor-not-allowed' : 'bg-green-600 hover:bg-green-700 text-white shadow-lg'}`}>{busy ? '...جارٍ الحفظ' : (editOrder ? '💾 حفظ التعديل' : '✅ تأكيد وإرسال إلى المطبخ')}</button>
              </div>
            </div>
          </div>
        </div>
      </div>


      {/* نافذة بيانات العميل (زر +) — الحفظ لا يمنع البيانات الناقصة، الإلزام قبل إتمام الطلب */}
      {showCustModal && (
        <div className="fixed inset-0 z-[110] bg-black/75 flex items-start justify-center p-4 pt-[8vh]" onClick={() => setShowCustModal(false)}>
          <div dir="rtl" className="bg-[#100609] border border-[#FF4500]/60 rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <div>
              <h3 className="text-lg font-black text-[#FFB800]">{custModalTitles[orderType][0]}</h3>
              <p className="text-xs text-zinc-400 font-bold leading-relaxed mt-1">{custModalTitles[orderType][1]}</p>
            </div>
            {(
              <div className="space-y-1">
                <p className="text-xs text-zinc-400 font-black">نوع الطلب</p>
                <div className="flex gap-2">
                  {typeBtn('pickup', '🏪 استلام')}
                  {typeBtn('delivery', '🛵 توصيل')}
                  {typeBtn('talabat', '🛍️ طلبات')}
                </div>
                {orderType === 'talabat' && (
                  <div className="space-y-1 pt-1">
                    <p className="text-xs text-zinc-400 font-black">رقم طلب طلبات <span className="text-red-400">*</span></p>
                    <input value={talabatNo} onChange={(e) => setTalabatNo(e.target.value)} placeholder="رقم طلب طلبات" className={inp} dir="ltr" />
                  </div>
                )}
              </div>
            )}
            {orderType === 'pickup' && (
              <>
                <div className="space-y-1"><p className="text-xs text-zinc-400 font-black">📞 رقم الهاتف أولًا (اختياري)</p>
                  <input autoFocus value={custPhone} onChange={(e) => setCustPhone(normalizeEgPhoneInput(e.target.value))} placeholder="01xxxxxxxxx" autoComplete="tel" inputMode="tel" className={inp} dir="ltr" /></div>
                {savedHint}
                <div className="space-y-1"><p className="text-xs text-zinc-400 font-black">الاسم (اختياري)</p>
                  <input value={custName} onChange={(e) => setCustName(e.target.value)} placeholder="اسم العميل" autoComplete="name" className={inp} /></div>
                <div className="space-y-1"><p className="text-xs text-zinc-400 font-black">العنوان المحفوظ (اختياري — قابل للتعديل)</p>
                  <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="العنوان بالتفصيل" className={inp} /></div>
              </>
            )}
            {orderType === 'delivery' && (
              <>
                <div className="space-y-1"><p className="text-xs text-zinc-400 font-black">📞 رقم الهاتف أولًا <span className="text-red-400">*</span></p>
                  <input autoFocus value={custPhone} onChange={(e) => setCustPhone(normalizeEgPhoneInput(e.target.value))} placeholder="01xxxxxxxxx" autoComplete="tel" inputMode="tel" className={inp} dir="ltr" /></div>
                {savedHint}
                <div className="space-y-1"><p className="text-xs text-zinc-400 font-black">الاسم <span className="text-red-400">*</span></p>
                  <input value={custName} onChange={(e) => setCustName(e.target.value)} placeholder="الاسم" autoComplete="name" className={inp} /></div>
                <div className="space-y-1"><p className="text-xs text-zinc-400 font-black">العنوان بالتفصيل <span className="text-red-400">*</span></p>
                  <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="العنوان بالتفصيل *" className={inp} /></div>
                <div className="space-y-1"><p className="text-xs text-zinc-400 font-black">🗺️ رابط الموقع على الخريطة (اختياري)</p>
                  <input value={locUrl} onChange={(e) => setLocUrl(e.target.value)} placeholder="الصق رابط خرائط جوجل" className={inp} dir="ltr" /></div>
                <div className="space-y-2">
                  <p className="text-xs text-zinc-400 font-black">رسوم التوصيل</p>
                  {(
                    <>
                      <div className="grid grid-cols-3 gap-2">
                        {zones.map(z => (
                          <button key={z._id} type="button" onClick={() => setZoneId(z._id)} className={`py-2.5 rounded-xl text-xs font-black border transition ${zoneId === z._id ? 'bg-[#FF4500] text-white border-[#FFB800]' : 'bg-[#050304] text-zinc-300 border-[#1F0A0E] hover:border-[#FF4500]'}`}>{z.name}<br />{z.fee} ج</button>
                        ))}
                        <button type="button" onClick={() => setZoneId('')} className={`py-2.5 rounded-xl text-xs font-black border transition ${!zone ? 'bg-[#FF4500] text-white border-[#FFB800]' : 'bg-[#050304] text-zinc-300 border-[#1F0A0E] hover:border-[#FF4500]'}`}>يدوي</button>
                      </div>
                      {!zone && (
                        <div className="space-y-1"><p className="text-xs text-zinc-400 font-black">رسوم التوصيل (ج)</p>
                          <input value={manualFee} onChange={(e) => setManualFee(e.target.value.replace(/\D/g, ''))} placeholder="أدخل الرسوم" className={inp} dir="ltr" /></div>
                      )}
                    </>
                  )}
                </div>
              </>
            )}
            {orderType === 'talabat' && (
              <>
                <div className="space-y-2">
                  <p className="text-xs text-zinc-400 font-black">طريقة التوصيل</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => pickTalabatDelivery('talabat')} className={`py-3 rounded-xl text-sm font-black border transition ${talabatDelivery === 'talabat' ? 'bg-green-600 text-white border-green-400' : 'bg-[#050304] text-zinc-300 border-[#1F0A0E]'}`}>🛵 توصيل طلبات</button>
                    <button type="button" onClick={() => pickTalabatDelivery('own')} className={`py-3 rounded-xl text-sm font-black border transition ${talabatDelivery === 'own' ? 'bg-green-600 text-white border-green-400' : 'bg-[#050304] text-zinc-300 border-[#1F0A0E]'}`}>🚗 توصيل المطعم</button>
                  </div>
                </div>
                <div className="space-y-1"><p className="text-xs text-zinc-400 font-black">📞 رقم هاتف العميل أولًا <span className="text-red-400">*</span></p>
                  <input autoFocus value={custPhone} onChange={(e) => setCustPhone(normalizeEgPhoneInput(e.target.value))} placeholder="01xxxxxxxxx" autoComplete="tel" inputMode="tel" className={inp} dir="ltr" /></div>
                {savedHint}
                <div className="space-y-1"><p className="text-xs text-zinc-400 font-black">الاسم <span className="text-red-400">*</span></p>
                  <input value={custName} onChange={(e) => setCustName(e.target.value)} placeholder="الاسم" autoComplete="name" className={inp} /></div>
                <div className="space-y-1"><p className="text-xs text-zinc-400 font-black">العنوان {talabatDelivery === 'own' ? <span className="text-red-400">*</span> : <span className="text-zinc-500">(اختياري — يطبع على الإيصال لو اتكتب)</span>}</p>
                  <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="العنوان بالتفصيل" className={inp} /></div>
                {talabatDelivery === 'own' && (
                  <>
                    <div className="space-y-1"><p className="text-xs text-zinc-400 font-black">أجرة السائق (جنيه) <span className="text-red-400">*</span></p>
                      <input value={talabatDriverFee} onChange={(e) => setTalabatDriverFee(e.target.value.replace(/[^\d.]/g, ''))} placeholder="60" className={inp} dir="ltr" inputMode="decimal" /></div>
                    <div className="space-y-1"><p className="text-xs text-zinc-400 font-black">رسوم الخدمة في الإيصال (ج)</p>
                      <input value={talabatServiceFee} onChange={(e) => setTalabatServiceFee(e.target.value.replace(/[^\d.]/g, ''))} placeholder="0" className={inp} dir="ltr" inputMode="decimal" /></div>
                    <div className="space-y-1"><p className="text-xs text-zinc-400 font-black">رسوم التوصيل في الإيصال (ج)</p>
                      <input value={talabatDeliveryFee} onChange={(e) => setTalabatDeliveryFee(e.target.value.replace(/[^\d.]/g, ''))} placeholder="0" className={inp} dir="ltr" inputMode="decimal" /></div>
                    <div className="space-y-1"><p className="text-xs text-zinc-400 font-black">الخصم في الإيصال (ج)</p>
                      <input value={discountType === 'amount' ? (discount || '') : ''} onChange={(e) => setTalabatReceiptDiscount(e.target.value)} placeholder="0" className={inp} dir="ltr" inputMode="decimal" /></div>
                    <p className="text-[12px] text-orange-300 font-black bg-orange-500/10 border border-orange-500/40 rounded-xl px-3 py-2">🧾 إجمالي الإيصال: {total} جنيه (الأصناف {itemsTotal} − الخصم {discountAmount} + رسوم الخدمة {Number(talabatServiceFee) || 0} + رسوم التوصيل {Number(talabatDeliveryFee) || 0})</p>
                  </>
                )}
              </>
            )}
            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => setShowCustModal(false)} className="flex-1 py-3 rounded-xl bg-green-600 hover:bg-green-700 text-white font-black">حفظ ✓</button>
              <button type="button" onClick={() => setShowCustModal(false)} className="px-6 py-3 rounded-xl bg-zinc-700 text-white font-black">إلغاء</button>
            </div>
          </div>
        </div>
      )}

      {/* اختيارات الصنف */}
      {modal && (
        <div className="fixed inset-0 z-[110] bg-black/75 flex items-center justify-center p-4" onClick={() => setModal(null)}>
          <div dir="rtl" className="bg-[#100609] border border-[#FF4500]/60 rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-3 border-b border-[#1F0A0E] flex items-center justify-between">
              <span className="font-black text-white text-lg">{modal.item.name}</span>
              <button type="button" onClick={() => setModal(null)} className="text-zinc-400 text-xl px-2">✕</button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {modal.groups.map((g, gi) => {
                const sel = selMods[gi] || [];
                return (
                  <div key={gi}>
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-[#FFB800] text-sm">{g.name}{g.min > 0 && <span className="text-red-400"> *</span>}</span>
                      <span className={`text-[11px] font-bold ${sel.length >= g.min && sel.length <= g.max ? 'text-green-400' : 'text-red-400'}`}>{sel.length}/{g.max}{g.min > 0 ? ' (مطلوب)' : ' (اختياري)'}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {g.options.map((opt, oi) => {
                        const on = sel.includes(oi);
                        const p = (Number(opt.price) || 0);
                        const disabled = g.max > 1 && !on && sel.length >= g.max;
                        return (
                          <button key={oi} type="button" disabled={disabled} onClick={() => toggleOpt(gi, oi, g.max)} className={`px-3 py-3 rounded-xl text-sm font-bold border-2 text-right transition ${on ? 'bg-[#FF4500] text-white border-[#FFB800]' : disabled ? 'opacity-40 bg-[#050304] border-[#1F0A0E] text-zinc-500' : 'bg-[#050304] border-[#1F0A0E] text-zinc-200 hover:border-[#FF4500]'}`}>
                            {opt.name}{p > 0 && <span className="block text-[11px] opacity-80">+{p} ج</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
              <input value={modalNotes} onChange={(e) => setModalNotes(e.target.value)} placeholder="📝 ملاحظات (اختياري)" className={inp} />
            </div>
            <div className="p-4 border-t border-[#1F0A0E] flex items-center gap-3">
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setModalQty(q2 => Math.max(1, q2 - 1))} className="w-10 h-10 rounded-lg bg-zinc-800 text-white text-xl font-black">−</button>
                <span className="min-w-[2rem] text-center text-white font-black text-xl">{modalQty}</span>
                <button type="button" onClick={() => setModalQty(q2 => q2 + 1)} className="w-10 h-10 rounded-lg bg-zinc-800 text-white text-xl font-black">+</button>
              </div>
              <button type="button" onClick={confirmModal} disabled={!modalValid} className={`flex-1 py-3 rounded-xl font-black ${modalValid ? 'bg-green-600 text-white' : 'bg-zinc-700 text-zinc-400 cursor-not-allowed'}`}>إضافة · {modalUnit * modalQty} ج</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};