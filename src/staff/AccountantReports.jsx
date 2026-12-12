import React, { useEffect, useRef, useState } from 'react';
import { API_BASE, OTHER_API_BASE, OTHER_RESTAURANT_NAME, RESTAURANT_NAME, buildXlsx, cmbMergePayments, cmbNum, downloadXlsxFile, mergeChannels, mergeItemsRows, mergePeriodReports, money, periodAddDays, periodBizToday } from '../shared';
import { PeriodReportPanel } from './PeriodReportPanel';

export const AccountantReports = ({ tokens, userName, onLogout, onOtherConnected, onOtherDown }) => {
  const card = 'bg-[#100609] border border-[#1F0A0E] rounded-2xl p-5';
  const inp = 'w-full bg-[#050304] border border-[#1F0A0E] rounded-xl px-3 py-2 text-white text-sm';
  const [tab, setTab] = useState('sales');
  const [scope, setScope] = useState(tokens.other ? 'both' : 'own');
  const [from, setFrom] = useState(() => periodAddDays(periodBizToday(), -6));
  const [to, setTo] = useState(() => periodBizToday());
  const [type, setType] = useState('all');
  const [summary, setSummary] = useState(null);
  const [itemsData, setItemsData] = useState(null);
  const [catalog, setCatalog] = useState(null);
  const [catalogBox, setCatalogBox] = useState(null);
  const [catalogVariants, setCatalogVariants] = useState(null);
  const [catalogBusy, setCatalogBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [scopeNote, setScopeNote] = useState('');
  const [otherPin, setOtherPin] = useState('');
  const [otherBusy, setOtherBusy] = useState(false);
  const [otherErr, setOtherErr] = useState('');
  // كاش تقارير المحاسب: التبديل بين المطعمين/الاتنين بيعرض النتيجة المحفوظة فوراً
  // بدل إعادة تحميل نفس الفترة. الفشل مش بيتخزّن، والكاش بيتحدد بالنطاق الفعلي.
  const reportCache = useRef(new Map());
  const cacheGet = (key) => reportCache.current.get(key) || null;
  const cacheSet = (key, data) => { reportCache.current.set(key, data); };

  const otherConnected = Boolean(tokens.other);
  const siteName = (site) => site === 'other' ? OTHER_RESTAURANT_NAME : RESTAURANT_NAME;
  const scopeTitle = scope === 'both' ? 'المطعمين' : scope === 'other' ? OTHER_RESTAURANT_NAME : RESTAURANT_NAME;
  const sitesInScope = () => {
    const s = [];
    if (scope !== 'other') s.push('own');
    if (scope !== 'own' && otherConnected) s.push('other');
    return s;
  };

  // طلب للمطعم اللي نختاره (own = بحبح، other = نص كفتة) — المطعم اللي يقع
  // مبيوقفش المطعم التاني، والصفحة بتكمّل باللي شغال وبتقول اللي وقع.
  const acctFetch = async (site, path, options = {}) => {
    const base = site === 'other' ? OTHER_API_BASE : API_BASE;
    const tok = site === 'other' ? tokens.other : tokens.own;
    if (!tok) throw new Error('other-down');
    const res = await fetch(`${base}${path}`, { ...options, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}`, ...(options.headers || {}) } });
    if (res.status === 401) {
      if (site === 'own') { onLogout(); throw new Error('unauthorized'); }
      onOtherDown(); throw new Error('other-down');
    }
    return res;
  };
  const authFetch = (path, options = {}) => acctFetch('own', path, options);

  const partialNote = (sites, results) => {
    const failed = sites.filter((s, i) => !results[i]);
    if (!failed.length) { setScopeNote(''); return; }
    setScopeNote(`${failed.map(siteName).join(' و ')} غير متصل حالياً — الأرقام المعروضة من المطعم التاني بس.`);
  };
  const fetchJson = async (site, path) => {
    const res = await acctFetch(site, path);
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.error || 'تعذر تحميل التقرير');
    return d;
  };
  // بيجيب من كل مطعم في النطاق، والمطعم اللي يقع بيرجع null من غير ما يبوّظ الباقي.
  const fetchSites = async (sites, pathFn) => {
    const results = await Promise.all(sites.map(async (site) => {
      try { return await fetchJson(site, pathFn(site)); }
      catch (e) { if (e.message === 'unauthorized') throw e; return null; }
    }));
    return results;
  };

  const loadSummary = async (f, t) => {
    const sites = sitesInScope();
    const sKey = `summary|${sites.join('+')}|${f}|${t}`;
    const sHit = cacheGet(sKey);
    if (sHit) { setSummary(sHit); return; }
    const results = await fetchSites(sites, () => `/api/accountant/reports/summary?from=${encodeURIComponent(f)}&to=${encodeURIComponent(t)}`);
    const ok = results.filter(Boolean);
    if (!ok.length) throw new Error('تعذر تحميل التقرير');
    partialNote(sites, results);
    const totals = { count: 0, total: 0, delivery: 0, discounts: 0, payments: {}, talabat: 0, talabatCash: 0, talabatVisa: 0 };
    let channels = [], items = [], itemsTotals = { qty: 0, total: 0 };
    results.forEach((d, i) => {
      if (!d) return;
      const tt = d.totals || {};
      totals.count += cmbNum(tt.count); totals.total += cmbNum(tt.total); totals.delivery += cmbNum(tt.delivery); totals.discounts += cmbNum(tt.discounts);
      totals.talabat += cmbNum(tt.talabat); totals.talabatCash += cmbNum(tt.talabatCash); totals.talabatVisa += cmbNum(tt.talabatVisa);
      totals.payments = cmbMergePayments(totals.payments, tt.payments);
      channels = mergeChannels(channels, null, d.channels || [], siteName(sites[i]));
      items = mergeItemsRows(items, null, d.items || [], siteName(sites[i]));
      itemsTotals.qty += cmbNum(d.itemsTotals?.qty); itemsTotals.total += cmbNum(d.itemsTotals?.total);
    });
    const mergedSummary = { from: f, to: t, totals, channels, items, itemsTotals };
    cacheSet(sKey, mergedSummary);
    setSummary(mergedSummary);
  };
  const loadItems = async (f, t, ty) => {
    const sites = sitesInScope();
    const iKey = `items|${sites.join('+')}|${f}|${t}|${ty}`;
    const iHit = cacheGet(iKey);
    if (iHit) { setItemsData(iHit); return; }
    const results = await fetchSites(sites, () => `/api/accountant/reports/items?from=${encodeURIComponent(f)}&to=${encodeURIComponent(t)}&type=${encodeURIComponent(ty)}`);
    const ok = results.filter(Boolean);
    if (!ok.length) throw new Error('تعذر تحميل تقرير الأصناف');
    partialNote(sites, results);
    let items = [], itemsTotals = { qty: 0, total: 0 };
    const totals = { count: 0, total: 0, discounts: 0 };
    results.forEach((d, i) => {
      if (!d) return;
      items = mergeItemsRows(items, null, d.items || [], siteName(sites[i]));
      itemsTotals.qty += cmbNum(d.itemsTotals?.qty); itemsTotals.total += cmbNum(d.itemsTotals?.total);
      totals.count += cmbNum(d.totals?.count); totals.total += cmbNum(d.totals?.total); totals.discounts += cmbNum(d.totals?.discounts);
    });
    const mergedItems = { from: f, to: t, type: ty, items, itemsTotals, totals };
    cacheSet(iKey, mergedItems);
    setItemsData(mergedItems);
  };
  const fetchPeriodForScope = async (f, t) => {
    const sites = sitesInScope();
    const pKey = `period|${sites.join('+')}|${f}|${t}`;
    const pHit = cacheGet(pKey);
    if (pHit) return pHit;
    const results = await fetchSites(sites, () => `/api/accountant/reports/period?from=${encodeURIComponent(f)}&to=${encodeURIComponent(t)}`);
    const ok = results.filter(Boolean);
    if (!ok.length) throw new Error('تعذر تحميل التقرير');
    partialNote(sites, results);
    const merged = ok.length === 1 ? ok[0] : mergePeriodReports(ok[0], ok[1]);
    cacheSet(pKey, merged);
    return merged;
  };
  const loadAll = async (f, t, ty) => {
    const ff = f || from, tt = t || to, yy = ty || type;
    if (!ff || !tt || tt < ff) { setMsg('اختار فترة صحيحة (تاريخ النهاية بعد البداية)'); return; }
    const sites0 = sitesInScope();
    const sHit0 = cacheGet(`summary|${sites0.join('+')}|${ff}|${tt}`);
    const iHit0 = cacheGet(`items|${sites0.join('+')}|${ff}|${tt}|${yy}`);
    if (sHit0 && iHit0) { setSummary(sHit0); setItemsData(iHit0); setMsg(''); return; }
    setBusy(true); setMsg('');
    try { await Promise.all([loadSummary(ff, tt), loadItems(ff, tt, yy)]); }
    catch (e) { if (e.message !== 'unauthorized') setMsg(e.message); }
    setBusy(false);
  };
  useEffect(() => { loadAll(from, to, type); if (tab === 'catalog') loadCatalog(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, scope]);
  useEffect(() => { if (!otherConnected && scope !== 'own') setScope('own'); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [otherConnected]);
  useEffect(() => { if (tab === 'catalog' && catalog === null) loadCatalog(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);
  const changeType = async (v) => {
    setType(v);
    if (!from || !to || to < from) return;
    setBusy(true); setMsg('');
    try { await loadItems(from, to, v); }
    catch (e) { if (e.message !== 'unauthorized') setMsg(e.message); }
    setBusy(false);
  };
  const preset = (kind) => {
    const today = periodBizToday();
    let f = today, t = today;
    if (kind === 'yesterday') { f = periodAddDays(today, -1); t = f; }
    if (kind === 'week') f = periodAddDays(today, -6);
    if (kind === 'month') f = periodAddDays(today, -29);
    if (kind === 'thisMonth') f = `${today.slice(0, 7)}-01`;
    setFrom(f); setTo(t);
  };
  const changeScope = (v) => { setScope(v); setScopeNote(''); };

  const connectOther = async (e) => {
    if (e) e.preventDefault();
    if (!otherPin.trim()) { setOtherErr('اكتب الرقم السري'); return; }
    setOtherBusy(true); setOtherErr('');
    try {
      const res = await fetch(`${OTHER_API_BASE}/api/auth/accountant-login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: otherPin.trim() }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || 'الرقم السري غلط');
      setOtherPin('');
      onOtherConnected(d.token);
      setScope('both');
    } catch (err) { setOtherErr(err.message === 'Failed to fetch' ? 'مشكلة في الاتصال بسيرفر نص كفتة' : err.message); }
    setOtherBusy(false);
  };

  const typeLabel = type === 'pickup' ? 'استلام' : type === 'delivery' ? 'توصيل' : type === 'talabat' ? 'طلبات' : 'كل القنوات';

  const downloadItemsXlsx = () => {
    if (!itemsData) return;
    const rows = [];
    for (const it of (itemsData.items || [])) {
      rows.push([it.restaurant || '', it.code ?? '—', it.name, it.qty, it.total]);
      for (const c of (it.contents || [])) rows.push([it.restaurant || '', c.code ?? '—', `↳ ${c.name}`, c.qty, '']);
    }
    const totalsRow = ['الإجمالي', '', '', itemsData.itemsTotals?.qty || 0, itemsData.itemsTotals?.total || 0];
    const discounts = Number(itemsData.totals?.discounts) || 0;
    const gross = Number(itemsData.itemsTotals?.total) || 0;
    const bytes = buildXlsx({
      sheetName: 'مبيعات الأصناف',
      title: `${scopeTitle} — تقرير مبيعات الأصناف`,
      subtitle: `من ${itemsData.from} إلى ${itemsData.to} · ${typeLabel} · اتعمل بتاريخ ${new Date().toLocaleString('ar-EG')} · اليوم بيتحسب من 6 الصبح لـ 6 الصبح`,
      headers: ['المطعم', 'الرمز', 'اسم الصنف', 'عدد الأصناف', 'مجموع سعر المبيعات (ج)'],
      rows, widths: [16, 10, 44, 14, 24], moneyCols: [4], intCols: [1, 3],
      totals: totalsRow,
      summary: [
        { label: 'إجمالي مبيعات الأصناف', value: gross },
        { label: 'الخصومات', value: discounts },
        { label: 'صافي المبيعات بعد الخصم', value: gross - discounts },
      ],
    });
    downloadXlsxFile(`items-sales-${itemsData.from}_to_${itemsData.to}-${type}-${scope}.xlsx`, bytes);
  };
  const downloadChannelsXlsx = () => {
    if (!summary) return;
    const chs = summary.channels || [];
    const rows = chs.map((c) => [c.restaurant || '', c.label, c.count, c.total, c.payments?.cash || 0, c.payments?.visa || 0, c.payments?.instapay || 0, c.payments?.wallet || 0, c.delivery, c.discounts]);
    const sum = (fn) => chs.reduce((a, c) => a + (Number(fn(c)) || 0), 0);
    const totalsRow = ['الإجمالي', '', sum((c) => c.count), sum((c) => c.total), sum((c) => c.payments?.cash), sum((c) => c.payments?.visa), sum((c) => c.payments?.instapay), sum((c) => c.payments?.wallet), sum((c) => c.delivery), sum((c) => c.discounts)];
    const bytes = buildXlsx({
      sheetName: 'قنوات البيع',
      title: `${scopeTitle} — تقرير قنوات البيع`,
      subtitle: `من ${summary.from} إلى ${summary.to} · اتعمل بتاريخ ${new Date().toLocaleString('ar-EG')} · اليوم بيتحسب من 6 الصبح لـ 6 الصبح`,
      headers: ['المطعم', 'القناة', 'عدد الأوردرات', 'إجمالي المبيعات (ج)', 'كاش (ج)', 'فيزا (ج)', 'انستا باي (ج)', 'محفظة (ج)', 'رسوم توصيل (ج)', 'خصومات (ج)'],
      rows, widths: [16, 14, 14, 18, 14, 14, 14, 14, 15, 14], moneyCols: [3, 4, 5, 6, 7, 8, 9], intCols: [2],
      totals: totalsRow, summary: null,
    });
    downloadXlsxFile(`channels-sales-${summary.from}_to_${summary.to}-${scope}.xlsx`, bytes);
  };
  const loadCatalog = async () => {
    setCatalogBusy(true); setMsg('');
    try {
      const sites = sitesInScope();
      const cKey = `catalog|${sites.join('+')}`;
      const cHit = cacheGet(cKey);
      if (cHit) { setCatalog(cHit); setCatalogBox(cacheGet(`${cKey}|box`) || []); setCatalogVariants(cacheGet(`${cKey}|variants`) || []); setCatalogBusy(false); return; }
      const results = await fetchSites(sites, () => '/api/accountant/reports/catalog');
      const ok = results.filter(Boolean);
      if (!ok.length) throw new Error('تعذر تحميل دليل الأصناف');
      partialNote(sites, results);
      let rows = []; let boxRows = []; let variantRows = [];
      results.forEach((d, i) => { if (!d) return; rows = mergeItemsRows(rows, null, d.items || [], siteName(sites[i])); for (const b of (d.boxContents || [])) boxRows.push({ ...b, restaurant: siteName(sites[i]) }); for (const v of (d.variants || [])) variantRows.push({ ...v, restaurant: siteName(sites[i]) }); });
      boxRows.sort((a, b) => (a.code ?? Infinity) - (b.code ?? Infinity) || String(a.name || '').localeCompare(String(b.name || '')));
      variantRows.sort((a, b) => (a.code ?? Infinity) - (b.code ?? Infinity) || String(a.baseName || '').localeCompare(String(b.baseName || '')));
      cacheSet(cKey, rows); cacheSet(`${cKey}|box`, boxRows); cacheSet(`${cKey}|variants`, variantRows);
      setCatalog(rows); setCatalogBox(boxRows); setCatalogVariants(variantRows);
    } catch (e) { if (e.message !== 'unauthorized') setMsg(e.message); }
    setCatalogBusy(false);
  };
  const downloadCatalogXlsx = () => {
    if (!catalog) return;
    const rows = catalog.map((it) => [it.restaurant || '', it.code ?? '—', it.name, it.nameAr || it.name, it.category, it.price, it.talabatPrice, it.available ? 'متاح' : 'موقوف']);
    const boxRows = (catalogBox || []).map((b) => [b.restaurant || '', b.code ?? '—', b.name]);
    const variantRowsXlsx = (catalogVariants || []).map((v) => [v.restaurant || '', v.code ?? '—', v.baseName + (v.baseCode != null ? ` (${v.baseCode})` : ''), v.variant, v.category || '', v.price, v.talabatPrice]);
    const extraSections = [];
    if (boxRows.length) extraSections.push({ title: '📦 محتويات البوكسات وأكوادها', headers: ['المطعم', 'الرمز', 'اسم المحتوى'], rows: boxRows });
    if (variantRowsXlsx.length) extraSections.push({ title: '🔢 أكواد المقاسات والأنواع', headers: ['المطعم', 'الرمز', 'الصنف الأساسي', 'المقاس / النوع', 'التصنيف', 'سعر الفرع (ج)', 'سعر طلبات (ج)'], rows: variantRowsXlsx });
    const bytes = buildXlsx({
      sheetName: 'دليل الأصناف',
      title: `${scopeTitle} — دليل الأصناف والأكواد`,
      subtitle: `اتعمل بتاريخ ${new Date().toLocaleString('ar-EG')} · ${catalog.length} صنف`,
      headers: ['المطعم', 'الرمز', 'اسم الصنف', 'الاسم بالعربي', 'التصنيف', 'سعر الفرع (ج)', 'سعر طلبات (ج)', 'الحالة'],
      rows, widths: [16, 10, 36, 36, 20, 14, 14, 12], moneyCols: [5, 6], intCols: [1],
      totals: null, summary: null,
      extraSections,
    });
    downloadXlsxFile(`items-catalog-${scope}.xlsx`, bytes);
  };

  const tabBtn = (key, label) => (
    <button type="button" onClick={() => setTab(key)} className={`px-5 py-2.5 rounded-xl font-black text-sm border transition ${tab === key ? 'bg-[#FFB800] text-black border-[#FFB800]' : 'bg-[#100609] text-zinc-300 border-[#1F0A0E] hover:border-[#FFB800]'}`}>{label}</button>
  );
  const scopeBtn = (key, label) => (
    <button type="button" onClick={() => changeScope(key)} className={`px-5 py-2.5 rounded-xl font-black text-sm border transition ${scope === key ? 'bg-[#FFB800] text-black border-[#FFB800]' : 'bg-[#100609] text-zinc-300 border-[#1F0A0E] hover:border-[#FFB800]'}`}>{label}</button>
  );
  const presetBtn = (kind, label) => (
    <button type="button" onClick={() => preset(kind)} className="bg-zinc-700 hover:bg-zinc-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold">{label}</button>
  );
  const yellowHead = 'bg-[#FFD800] text-black text-sm border-b border-black/20';

  return (
    <div dir="rtl" className="min-h-screen bg-[#050304] text-white px-4 sm:px-8 py-8">
      <div className="max-w-6xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-[#FFB800]">📊 صفحة المحاسب — {scopeTitle}</h1>
            <p className="text-xs text-zinc-400 mt-1">أهلاً {userName} — تقارير المبيعات والأصناف وقنوات البيع لأي فترة، ودليل الأصناف والأكواد — للمطعمين مع بعض أو كل مطعم لوحده. اليوم بيتحسب من 6 الصبح لـ 6 الصبح.</p>
          </div>
          <button type="button" onClick={onLogout} className="bg-zinc-800 hover:bg-zinc-700 text-white px-4 py-2 rounded-xl font-bold text-sm">تسجيل الخروج</button>
        </div>

        {!otherConnected && (
          <div className={card + ' space-y-2 border-[#FFB800]/40'}>
            <p className="text-sm font-bold text-[#FFB800]">⚠️ نص كفتة غير متصل — معروض بيانات بحبح برجر بس.</p>
            <p className="text-xs text-zinc-400 leading-5">لو الرقم السري هناك مختلف أو لسه متظبطش في Railway، اكتبه هنا عشان توصّل المطعم التاني.</p>
            <form onSubmit={connectOther} className="flex flex-wrap gap-2">
              <input type="password" placeholder="الرقم السري بتاع نص كفتة" value={otherPin} onChange={(e) => setOtherPin(e.target.value)} inputMode="numeric" className={inp + ' max-w-[240px] text-center tracking-widest'} />
              <button type="submit" disabled={otherBusy} className="bg-[#FFB800] text-black px-4 py-2 rounded-xl font-black text-sm disabled:opacity-60">{otherBusy ? 'جاري التوصيل...' : 'توصيل'}</button>
            </form>
            {otherErr && <p className="text-red-400 text-sm font-bold">{otherErr}</p>}
          </div>
        )}

        <div className={card + ' space-y-3'}>
          <div className="flex flex-wrap gap-2 items-center">
            <span className="text-xs text-zinc-400 font-bold ml-1">المطعم:</span>
            {otherConnected && scopeBtn('both', 'الكل (المطعمين)')}
            {scopeBtn('own', RESTAURANT_NAME)}
            {otherConnected && scopeBtn('other', OTHER_RESTAURANT_NAME)}
          </div>
          {scopeNote && <p className="text-amber-400 text-sm font-bold">{scopeNote}</p>}
        </div>

{tab !== 'catalog' && (
        <div className={card + ' space-y-3'}>
          <div className="flex flex-wrap gap-3 items-end">
            <div><label className="block text-xs text-zinc-400 mb-1">من يوم</label><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inp} /></div>
            <div><label className="block text-xs text-zinc-400 mb-1">إلى يوم</label><input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inp} /></div>
            <button type="button" disabled={busy} onClick={() => loadAll()} className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white px-5 py-2.5 rounded-xl font-black text-sm">{busy ? '... جاري التحميل' : '🔄 عرض'}</button>
          </div>
          <div className="flex flex-wrap gap-2">
            {presetBtn('today', 'اليوم')}
            {presetBtn('yesterday', 'أمس')}
            {presetBtn('week', 'آخر 7 أيام')}
            {presetBtn('month', 'آخر 30 يوم')}
            {presetBtn('thisMonth', 'الشهر ده')}
          </div>
        </div>)}

        <div className="flex flex-wrap gap-2">
          {tabBtn('sales', '📈 تقرير المبيعات')}
          {tabBtn('items', '🍽️ تقرير مبيعات الأصناف')}
          {tabBtn('channels', '🛵 تقرير قنوات البيع')}
          {tabBtn('catalog', '📋 الأصناف والأكواد')}
        </div>

        {msg && <p className="text-red-400 text-sm font-bold">{msg}</p>}

        {tab === 'sales' && (
          <PeriodReportPanel key={scope} authFetch={authFetch} card={card} inp={inp} base="/api/accountant/reports/period" sharedFrom={from} sharedTo={to} fetchReport={fetchPeriodForScope} />
        )}

        {tab === 'items' && (
          <div className={card + ' space-y-4'}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="font-black text-lg text-white">🍽️ تقرير مبيعات الأصناف</h4>
                <p className="text-xs text-zinc-400 mt-1 leading-5">نفس شكل الورقة الصفراء: الرمز واسم الصنف والعدد ومجموع المبيعات — اختار القناة قبل العرض والتنزيل.</p>
              </div>
              <div className="flex flex-wrap gap-2 items-center">
                <select value={type} onChange={(e) => changeType(e.target.value)} className="bg-[#050304] border border-[#1F0A0E] rounded-xl px-3 py-2.5 text-white text-sm font-bold">
                  <option value="all">كل القنوات</option>
                  <option value="pickup">استلام</option>
                  <option value="delivery">توصيل</option>
                  <option value="talabat">طلبات</option>
                </select>
                <button type="button" disabled={busy || !itemsData} onClick={downloadItemsXlsx} className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white px-4 py-2.5 rounded-xl font-black text-sm">⬇ تنزيل Excel</button>
              </div>
            </div>
            {!itemsData ? (
              <p className="text-sm text-zinc-400 font-bold py-6 text-center">{busy ? '... جاري التحميل' : 'اختار فترة واضغط عرض.'}</p>
            ) : (itemsData.items || []).length === 0 ? (
              <p className="text-sm text-zinc-400 font-bold py-6 text-center">مفيش مبيعات أصناف في الفترة دي.</p>
            ) : (
              <>
                <div className="overflow-x-auto -mx-1 px-1">
                  <table className="w-full min-w-[640px] border-collapse text-sm">
                    <thead>
                      <tr className={yellowHead}>
                        <th className="text-right font-black py-2.5 px-3">المطعم</th>
                        <th className="text-right font-black py-2.5 px-3">الرمز</th>
                        <th className="text-right font-black py-2.5 px-3">اسم الصنف</th>
                        <th className="text-center font-black py-2.5 px-3">عدد الأصناف</th>
                        <th className="text-left font-black py-2.5 px-3">مجموع سعر المبيعات (ج)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(itemsData.items || []).map((it, i) => (
                        <React.Fragment key={`${it.restaurant}-${it.code ?? it.name}`}>
                          <tr className={`border-b border-white/5 ${i % 2 ? 'bg-white/[0.03]' : ''}`}>
                            <td className="py-2.5 px-3 font-black text-[#FFB800] whitespace-nowrap">{it.restaurant || ''}</td>
                            <td className="py-2.5 px-3 font-black text-white whitespace-nowrap">{it.code ?? '—'}</td>
                            <td className="py-2.5 px-3 text-zinc-200 font-bold">{it.name}</td>
                            <td className="py-2.5 px-3 text-center text-zinc-200 font-bold">{it.qty}</td>
                            <td className="py-2.5 px-3 text-zinc-200 font-bold whitespace-nowrap">{money(it.total)}</td>
                          </tr>
                          {(it.contents || []).map((c) => (
                            <tr key={`${it.restaurant}-${it.code ?? it.name}-c${c.code ?? c.name}`} className="border-b border-white/5 bg-white/[0.015]">
                              <td className="py-1.5 px-3 font-bold text-[#FFB800]/70 text-xs whitespace-nowrap">{it.restaurant || ''}</td>
                              <td className="py-1.5 px-3 font-bold text-zinc-400 text-xs whitespace-nowrap">{c.code ?? '—'}</td>
                              <td className="py-1.5 px-3 text-zinc-400 text-xs font-bold pr-6">↳ {c.name}</td>
                              <td className="py-1.5 px-3 text-center text-zinc-400 text-xs font-bold">{c.qty}</td>
                              <td className="py-1.5 px-3 text-zinc-500 text-xs font-bold whitespace-nowrap">—</td>
                            </tr>
                          ))}
                        </React.Fragment>
                      ))}
                      <tr className="border-t-2 border-[#FFB800]/50 bg-white/[0.04]">
                        <td className="py-2.5 px-3 font-black text-white">الإجمالي</td>
                        <td className="py-2.5 px-3"></td>
                        <td className="py-2.5 px-3 text-zinc-400 text-xs font-bold">{(itemsData.items || []).length} صنف</td>
                        <td className="py-2.5 px-3 text-center font-black text-white">{itemsData.itemsTotals?.qty || 0}</td>
                        <td className="py-2.5 px-3 font-black text-[#FFB800] whitespace-nowrap">{money(itemsData.itemsTotals?.total)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div className="space-y-1.5 border-t border-white/10 pt-3 text-sm">
                  <p className="text-zinc-200">إجمالي مبيعات الأصناف: <strong className="text-white">{money(itemsData.itemsTotals?.total)}</strong></p>
                  <p className="text-zinc-200">الخصومات: <strong className="text-white">{money(itemsData.totals?.discounts)}</strong></p>
                  <p className="text-zinc-200">صافي المبيعات بعد الخصم: <strong className="text-[#FFB800]">{money((Number(itemsData.itemsTotals?.total) || 0) - (Number(itemsData.totals?.discounts) || 0))}</strong></p>
                </div>
              </>
            )}
          </div>
        )}

        {tab === 'channels' && (
          <div className={card + ' space-y-4'}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="font-black text-lg text-white">🛵 تقرير قنوات البيع</h4>
                <p className="text-xs text-zinc-400 mt-1 leading-5">كل قناة لوحدها: استلام ودليفري وطلبات — عدد الأوردرات والمبيعات وطرق الدفع ورسوم التوصيل والخصومات.</p>
              </div>
              <button type="button" disabled={busy || !summary} onClick={downloadChannelsXlsx} className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white px-4 py-2.5 rounded-xl font-black text-sm">⬇ تنزيل Excel</button>
            </div>
            {!summary ? (
              <p className="text-sm text-zinc-400 font-bold py-6 text-center">{busy ? '... جاري التحميل' : 'اختار فترة واضغط عرض.'}</p>
            ) : (
              <div className="overflow-x-auto -mx-1 px-1">
                <table className="w-full min-w-[920px] border-collapse text-sm">
                  <thead>
                    <tr className={yellowHead}>
                      <th className="text-right font-black py-2.5 px-3">المطعم</th>
                      <th className="text-right font-black py-2.5 px-3">القناة</th>
                      <th className="text-center font-black py-2.5 px-3">عدد الأوردرات</th>
                      <th className="text-left font-black py-2.5 px-3">إجمالي المبيعات</th>
                      <th className="text-left font-black py-2.5 px-3">كاش</th>
                      <th className="text-left font-black py-2.5 px-3">فيزا</th>
                      <th className="text-left font-black py-2.5 px-3">انستا باي</th>
                      <th className="text-left font-black py-2.5 px-3">محفظة</th>
                      <th className="text-left font-black py-2.5 px-3">رسوم توصيل</th>
                      <th className="text-left font-black py-2.5 px-3">خصومات</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(summary.channels || []).map((c, i) => (
                      <tr key={`${c.restaurant}-${c.key}`} className={`border-b border-white/5 ${i % 2 ? 'bg-white/[0.03]' : ''}`}>
                        <td className="py-2.5 px-3 font-black text-[#FFB800] whitespace-nowrap">{c.restaurant || ''}</td>
                        <td className="py-2.5 px-3 font-black text-white whitespace-nowrap">{c.label}</td>
                        <td className="py-2.5 px-3 text-center text-zinc-200 font-bold">{c.count}</td>
                        <td className="py-2.5 px-3 text-zinc-200 font-bold whitespace-nowrap">{money(c.total)}</td>
                        <td className="py-2.5 px-3 text-zinc-200 whitespace-nowrap">{money(c.payments?.cash)}</td>
                        <td className="py-2.5 px-3 text-zinc-200 whitespace-nowrap">{money(c.payments?.visa)}</td>
                        <td className="py-2.5 px-3 text-zinc-200 whitespace-nowrap">{money(c.payments?.instapay)}</td>
                        <td className="py-2.5 px-3 text-zinc-200 whitespace-nowrap">{money(c.payments?.wallet)}</td>
                        <td className="py-2.5 px-3 text-zinc-200 whitespace-nowrap">{money(c.delivery)}</td>
                        <td className="py-2.5 px-3 text-zinc-200 whitespace-nowrap">{money(c.discounts)}</td>
                      </tr>
                    ))}
                    <tr className="border-t-2 border-[#FFB800]/50 bg-white/[0.04]">
                      <td className="py-2.5 px-3 font-black text-white">الإجمالي</td>
                      <td className="py-2.5 px-3"></td>
                      <td className="py-2.5 px-3 text-center font-black text-white">{summary.totals?.count || 0}</td>
                      <td className="py-2.5 px-3 font-black text-[#FFB800] whitespace-nowrap">{money(summary.totals?.total)}</td>
                      <td className="py-2.5 px-3 font-black text-white whitespace-nowrap">{money(summary.totals?.payments?.cash)}</td>
                      <td className="py-2.5 px-3 font-black text-white whitespace-nowrap">{money(summary.totals?.payments?.visa)}</td>
                      <td className="py-2.5 px-3 font-black text-white whitespace-nowrap">{money(summary.totals?.payments?.instapay)}</td>
                      <td className="py-2.5 px-3 font-black text-white whitespace-nowrap">{money(summary.totals?.payments?.wallet)}</td>
                      <td className="py-2.5 px-3 font-black text-white whitespace-nowrap">{money(summary.totals?.delivery)}</td>
                      <td className="py-2.5 px-3 font-black text-white whitespace-nowrap">{money(summary.totals?.discounts)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === 'catalog' && (
          <div className={card + ' space-y-4'}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="font-black text-lg text-white">📋 الأصناف والأكواد</h4>
                <p className="text-xs text-zinc-400 mt-1 leading-5">دليل كل الأصناف المسجلة ورمز كل صنف — حتى الأصناف اللي ماتباعتش في أي فترة.</p>
              </div>
              <div className="flex flex-wrap gap-2 items-center">
                <button type="button" disabled={catalogBusy} onClick={loadCatalog} className="bg-zinc-700 hover:bg-zinc-600 disabled:opacity-60 text-white px-4 py-2.5 rounded-xl font-black text-sm">🔄 تحديث</button>
                <button type="button" disabled={catalogBusy || !catalog} onClick={downloadCatalogXlsx} className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white px-4 py-2.5 rounded-xl font-black text-sm">⬇ تنزيل Excel</button>
              </div>
            </div>
            {!catalog ? (
              <p className="text-sm text-zinc-400 font-bold py-6 text-center">{catalogBusy ? '... جاري التحميل' : 'جاري تحميل دليل الأصناف...'}</p>
            ) : catalog.length === 0 ? (
              <p className="text-sm text-zinc-400 font-bold py-6 text-center">مفيش أصناف مسجلة.</p>
            ) : (
              <>
                <p className="text-sm text-zinc-300 font-bold">{catalog.length} صنف مسجل</p>
                <div className="overflow-x-auto -mx-1 px-1">
                  <table className="w-full min-w-[900px] border-collapse text-sm">
                    <thead>
                      <tr className={yellowHead}>
                        <th className="text-right font-black py-2.5 px-3">المطعم</th>
                        <th className="text-right font-black py-2.5 px-3">الرمز</th>
                        <th className="text-right font-black py-2.5 px-3">اسم الصنف</th>
                        <th className="text-right font-black py-2.5 px-3">الاسم بالعربي</th>
                        <th className="text-right font-black py-2.5 px-3">التصنيف</th>
                        <th className="text-left font-black py-2.5 px-3">سعر الفرع (ج)</th>
                        <th className="text-left font-black py-2.5 px-3">سعر طلبات (ج)</th>
                        <th className="text-center font-black py-2.5 px-3">الحالة</th>
                      </tr>
                    </thead>
                    <tbody>
                      {catalog.map((it, i) => (
                        <tr key={`${it.restaurant}-${it.code ?? it.name}`} className={`border-b border-white/5 last:border-0 ${i % 2 ? 'bg-white/[0.03]' : ''}`}>
                          <td className="py-2.5 px-3 font-black text-[#FFB800] whitespace-nowrap">{it.restaurant || ''}</td>
                          <td className="py-2.5 px-3 font-black text-white whitespace-nowrap">{it.code ?? '—'}</td>
                          <td className="py-2.5 px-3 text-zinc-200 font-bold">{it.name}</td>
                          <td className="py-2.5 px-3 text-zinc-200 font-bold">{it.nameAr || it.name}</td>
                          <td className="py-2.5 px-3 text-zinc-200">{it.category}</td>
                          <td className="py-2.5 px-3 text-zinc-200 font-bold whitespace-nowrap">{money(it.price)}</td>
                          <td className="py-2.5 px-3 text-zinc-200 font-bold whitespace-nowrap">{money(it.talabatPrice)}</td>
                          <td className="py-2.5 px-3 text-center font-bold whitespace-nowrap">{it.available ? <span className="text-emerald-400">متاح</span> : <span className="text-red-400">موقوف</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {catalogBox !== null && (
                  <div className="pt-4 mt-2 border-t border-white/10">
                    <h5 className="font-black text-base text-white mb-1">📦 محتويات البوكسات وأكوادها</h5>
                    {catalogBox.length === 0 ? (
                      <p className="text-sm text-zinc-400 font-bold py-4 text-center">مفيش محتويات بوكسات مسجلة.</p>
                    ) : (
                      <>
                        <p className="text-sm text-zinc-300 font-bold mb-2">{catalogBox.length} محتوى مسجل</p>
                        <div className="overflow-x-auto -mx-1 px-1">
                          <table className="w-full min-w-[480px] border-collapse text-sm">
                            <thead>
                              <tr className={yellowHead}>
                                <th className="text-right font-black py-2.5 px-3">المطعم</th>
                                <th className="text-right font-black py-2.5 px-3">الرمز</th>
                                <th className="text-right font-black py-2.5 px-3">اسم المحتوى</th>
                              </tr>
                            </thead>
                            <tbody>
                              {catalogBox.map((b, i) => (
                                <tr key={`${b.restaurant}-${b.code ?? b.name}`} className={`border-b border-white/5 last:border-0 ${i % 2 ? 'bg-white/[0.03]' : ''}`}>
                                  <td className="py-2.5 px-3 font-black text-[#FFB800] whitespace-nowrap">{b.restaurant || ''}</td>
                                  <td className="py-2.5 px-3 font-black text-white whitespace-nowrap">{b.code ?? '—'}</td>
                                  <td className="py-2.5 px-3 text-zinc-200 font-bold">{b.name}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}
                  </div>
                )}
                {catalogVariants !== null && (
                  <div className="pt-4 mt-2 border-t border-white/10">
                    <h5 className="font-black text-base text-white mb-1">🔢 أكواد المقاسات والأنواع</h5>
                    {catalogVariants.length === 0 ? (
                      <p className="text-sm text-zinc-400 font-bold py-4 text-center">مفيش مقاسات/أنواع مسجلة.</p>
                    ) : (
                      <>
                        <p className="text-sm text-zinc-300 font-bold mb-2">{catalogVariants.length} مقاس/نوع مسجل</p>
                        <div className="overflow-x-auto -mx-1 px-1">
                          <table className="w-full min-w-[820px] border-collapse text-sm">
                            <thead>
                              <tr className={yellowHead}>
                                <th className="text-right font-black py-2.5 px-3">المطعم</th>
                                <th className="text-right font-black py-2.5 px-3">الرمز</th>
                                <th className="text-right font-black py-2.5 px-3">الصنف الأساسي</th>
                                <th className="text-right font-black py-2.5 px-3">المقاس / النوع</th>
                                <th className="text-right font-black py-2.5 px-3">التصنيف</th>
                                <th className="text-left font-black py-2.5 px-3">سعر الفرع (ج)</th>
                                <th className="text-left font-black py-2.5 px-3">سعر طلبات (ج)</th>
                              </tr>
                            </thead>
                            <tbody>
                              {catalogVariants.map((v, i) => (
                                <tr key={`${v.restaurant}-${v.code ?? v.baseName}-${v.variant}`} className={`border-b border-white/5 last:border-0 ${i % 2 ? 'bg-white/[0.03]' : ''}`}>
                                  <td className="py-2.5 px-3 font-black text-[#FFB800] whitespace-nowrap">{v.restaurant || ''}</td>
                                  <td className="py-2.5 px-3 font-black text-white whitespace-nowrap">{v.code ?? '—'}</td>
                                  <td className="py-2.5 px-3 text-zinc-200 font-bold">{v.baseName}{v.baseCode != null ? ` (${v.baseCode})` : ''}</td>
                                  <td className="py-2.5 px-3 text-zinc-200 font-bold">{v.variant}</td>
                                  <td className="py-2.5 px-3 text-zinc-200">{v.category || ''}</td>
                                  <td className="py-2.5 px-3 text-zinc-200 font-bold whitespace-nowrap">{money(v.price)}</td>
                                  <td className="py-2.5 px-3 text-zinc-200 font-bold whitespace-nowrap">{money(v.talabatPrice)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};