import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { API_BASE, authRequest, clearSession, getDiscountedPrice, readSession, saveSession, shrinkImage, supportsWebp, translations } from '../shared';
import { StaffLogin } from './shared';

const StoreHoursPanel = ({ adminFetch }) => {
  const [st, setSt] = useState(null);
  const [openTime, setOpenTime] = useState('12:00');
  const [closeTime, setCloseTime] = useState('03:00');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const r = await fetch(`${API_BASE}/api/store-status`, { cache: 'no-store' });
        const d = await r.json();
        setSt(d); setOpenTime(d.openTime); setCloseTime(d.closeTime); setMessage(d.customMessage || '');
      } catch (e) {}
    })();
  }, []);

  const setMode = async (mode) => {
    setBusy(true);
    try {
      const r = await adminFetch('/api/store-mode', { method: 'PUT', body: JSON.stringify({ mode }) });
      const d = await r.json();
      if (r.ok) setSt(d); else alert(d.error || 'حصل خطأ');
    } catch (e) {}
    setBusy(false);
  };

  const saveHours = async () => {
    setBusy(true);
    try {
      const r = await adminFetch('/api/store-hours', { method: 'PUT', body: JSON.stringify({ openTime, closeTime, closedMessage: message }) });
      const d = await r.json();
      if (r.ok) { setSt(d); alert('تم حفظ المواعيد ✅'); } else alert(d.error || 'حصل خطأ');
    } catch (e) {}
    setBusy(false);
  };

  const modeBtn = (mode, label, on) => (
    <button type="button" disabled={busy} onClick={() => setMode(mode)} className={`flex-1 py-3 rounded-2xl font-black text-sm border transition ${st?.mode === mode ? on : 'bg-[#050304] text-zinc-400 border-[#1F0A0E] hover:border-zinc-500'}`}>{label}</button>
  );

  return (
    <div className="bg-[#100609] p-8 rounded-[2.5rem] border border-[#FF4500]/40 mb-8 shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h3 className="text-xl font-bold text-[#FFB800]">⏰ مواعيد استقبال الأوردرات</h3>
        {st && <span className={`px-4 py-1.5 rounded-full text-sm font-black text-white ${st.isOpen ? 'bg-green-600' : 'bg-red-600'}`}>{st.isOpen ? '🟢 مفتوح دلوقتي' : '🔴 مقفول دلوقتي'}</span>}
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        {modeBtn('open', '🟢 فتح (يدوي)', 'bg-green-700 text-white border-green-400')}
        {modeBtn('closed', '🔴 قفل (يدوي)', 'bg-red-700 text-white border-red-400')}
        {modeBtn('auto', '⏰ تلقائي حسب المواعيد', 'bg-[#FF4500] text-white border-[#FFB800]')}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
        <div>
          <label className="block text-xs text-zinc-300 mb-1">بنفتح الساعة</label>
          <input type="time" value={openTime} onChange={(e) => setOpenTime(e.target.value)} className="w-full bg-[#050304] border border-[#1F0A0E] rounded-2xl p-4 text-white text-sm" />
        </div>
        <div>
          <label className="block text-xs text-zinc-300 mb-1">بنقفل الساعة (ممكن تكون بعد نص الليل)</label>
          <input type="time" value={closeTime} onChange={(e) => setCloseTime(e.target.value)} className="w-full bg-[#050304] border border-[#1F0A0E] rounded-2xl p-4 text-white text-sm" />
        </div>
      </div>

      <label className="block text-xs text-zinc-300 mb-1">رسالة القفل (اختياري — لو سبتها فاضية هتظهر الرسالة الافتراضية)</label>
      <textarea rows="2" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="قفلنا دلوقتي 🌙 هنفتح الصبح بإذن الله" className="w-full bg-[#050304] border border-[#1F0A0E] rounded-2xl p-4 text-white text-sm mb-4" />

      <button type="button" disabled={busy} onClick={saveHours} className="w-full bg-[#FF4500] hover:bg-[#E03D00] disabled:opacity-60 text-white font-black py-4 rounded-2xl transition shadow-lg">💾 حفظ المواعيد والرسالة</button>
      <p className="text-zinc-500 text-xs mt-3">الوضع اليدوي (فتح/قفل) بيفضل زي ما هو لحد ما ترجّعه "تلقائي".</p>
    </div>
  );
};

const ImageOptimizerPanel = ({ menuItems, siteSettings, adminFetch, fetchItems, fetchSettings }) => {
  const [open, setOpen] = useState(false);
  const [running, setRunning] = useState(false);
  const [log, setLog] = useState([]);
  const [summary, setSummary] = useState('');

  const kb = (n) => `${Math.round(n / 1024)} ك.ب`;

  const run = async () => {
    if (!window.confirm('هيصغّر صور الأصناف والهيرو والبانر الكبيرة. مفيش رجوع للصورة الأصلية. تكمل؟')) return;
    setRunning(true); setLog([]); setSummary('');
    let before = 0; let after = 0; let done = 0;
    const add = (line) => setLog(prev => [...prev, line]);

    const handle = async (label, src, maxW, maxH, save) => {
      if (!src) return;
      try {
        const res = await fetch(src);
        const blob = await res.blob();
        if (blob.size < 70 * 1024) { add(`⏭️ ${label}: صغيرة أصلاً (${kb(blob.size)})`); return; }
        const small = await shrinkImage(blob, maxW, maxH);
        const newSize = Math.round(small.length * 0.75);
        if (newSize > blob.size * 0.85) { add(`⏭️ ${label}: مفيش فرق كبير`); return; }
        const ok = await save(small);
        if (!ok) { add(`❌ ${label}: فشل الحفظ`); return; }
        before += blob.size; after += newSize; done += 1;
        add(`✅ ${label}: ${kb(blob.size)} ← ${kb(newSize)}`);
      } catch (e) {
        add(`❌ ${label}: ${e.message}`);
      }
    };

    for (const it of menuItems) {
      if (!it.image || !/^https?:\/\//.test(it.image) || !it.image.startsWith(API_BASE)) continue;
      await handle(it.name, it.image, 700, 700, async (data) => {
        const r = await adminFetch(`/api/items/${it._id}`, { method: 'PUT', body: JSON.stringify({ image: data }) });
        return r.ok;
      });
    }
    const settingsJobs = [['صورة الهيرو', 'heroImage', 1400, 900], ['صورة البانر', 'promoBannerImage', 900, 600]];
    for (const [label, field, mw, mh] of settingsJobs) {
      const src = siteSettings?.[field];
      if (!src || !src.startsWith(API_BASE)) continue;
      await handle(label, src, mw, mh, async (data) => {
        const r = await adminFetch('/api/settings', { method: 'PUT', body: JSON.stringify({ [field]: data }) });
        return r.ok;
      });
    }

    await fetchItems(); if (fetchSettings) await fetchSettings();
    setSummary(done === 0 ? 'مفيش صور محتاجة تصغير.' : `تم تصغير ${done} صورة: من ${kb(before)} لـ ${kb(after)} (وفّرت ${kb(before - after)})`);
    setRunning(false);
  };

  return (
    <div className="bg-[#100609] border border-[#1F0A0E] rounded-2xl p-5 mb-6">
      <button type="button" onClick={() => setOpen(!open)} className="w-full flex items-center justify-between text-right">
        <span className="font-black text-[#FFB800] text-lg">🖼️ تصغير الصور الحالية (لتسريع الموقع)</span>
        <span className="text-zinc-400">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="mt-4 space-y-3">
          <p className="text-zinc-400 text-sm">بيمر على كل صورة كبيرة (أكتر من 70 ك.ب) ويصغّرها ويحفظها. اترك الصفحة مفتوحة لحد ما يخلص.</p>
          <button type="button" disabled={running} onClick={run} className={`px-5 py-3 rounded-xl font-black text-white ${running ? 'bg-zinc-600' : 'bg-[#FF4500] hover:bg-[#E03D00]'}`}>{running ? '...جاري التصغير' : '🚀 ابدأ التصغير'}</button>
          {summary && <p className="text-green-400 font-bold text-sm">{summary}</p>}
          {log.length > 0 && <div className="bg-[#050304] border border-[#1F0A0E] rounded-xl p-3 max-h-60 overflow-y-auto text-xs text-zinc-300 space-y-1">{log.map((l, i) => <p key={i}>{l}</p>)}</div>}
        </div>
      )}
    </div>
  );
};

const TempPricePanel = ({ menuItems, categories, adminFetch, fetchItems }) => {
  const [open, setOpen] = useState(true);
  const [selected, setSelected] = useState([]);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('الكل');
  const [amount, setAmount] = useState(25);
  const [custom, setCustom] = useState('');
  const [applyBranch, setApplyBranch] = useState(true);
  const [applyTalabat, setApplyTalabat] = useState(false);
  const [applyOptions, setApplyOptions] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tempMap, setTempMap] = useState({});

  const loadTempState = async () => {
    try {
      const res = await adminFetch('/api/admin/items/temp-price');
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) {
        const map = {};
        data.items.forEach(i => { map[i._id] = i; });
        setTempMap(map);
      }
    } catch (err) {}
  };
  useEffect(() => { loadTempState(); }, []);

  const fmt = (n) => `${Math.round((Number(n) || 0) * 100) / 100} ج`;
  const catNames = ['الكل', ...new Set([
    ...[...categories].sort((a, b) => (a.order || 0) - (b.order || 0)).map(c => c.name),
    ...menuItems.map(i => i.category).filter(Boolean)
  ])];
  const visible = menuItems.filter(i =>
    (catFilter === 'الكل' || i.category === catFilter) &&
    (!search || (i.name || '').toLowerCase().includes(search.toLowerCase()) || (i.nameAr || '').includes(search) || (i.category || '').toLowerCase().includes(search.toLowerCase())));
  const chosen = menuItems.filter(i => selected.includes(i._id));
  const activeItems = menuItems.filter(i => tempMap[i._id]?.tempPrice);
  const sinceTimes = activeItems.map(i => new Date(tempMap[i._id].tempPrice.appliedAt || 0).getTime()).filter(t => t > 0);
  const sinceTxt = sinceTimes.length ? new Date(Math.min(...sinceTimes)).toLocaleDateString('ar-EG') : '';
  const toggle = (id) => setSelected(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  const selectVisible = () => setSelected(prev => [...new Set([...prev, ...visible.map(i => i._id)])]);
  const clearSel = () => setSelected([]);
  const useCustom = () => { const v = Number(custom); if (custom !== '' && Number.isFinite(v) && v !== 0) setAmount(Math.round(v * 100) / 100); };
  const canApply = chosen.length > 0 && amount !== 0 && (applyBranch || applyTalabat || applyOptions) && !saving;

  const refreshAll = async () => { await fetchItems(); await loadTempState(); };

  const apply = async () => {
    if (!chosen.length) return alert('اختار صنف واحد على الأقل');
    if (!amount) return alert('اكتب مبلغ الزيادة أو النقصان');
    if (!applyBranch && !applyTalabat && !applyOptions) return alert('اختار حاجة واحدة على الأقل تتعدل');
    if (!window.confirm(`هيتطبق سعر مؤقت ${amount > 0 ? '+' : ''}${amount} ج على ${chosen.length} صنف. السعر الأصلي محفوظ وتقدر تلغي الكل مرة واحدة. متأكد؟`)) return;
    setSaving(true);
    try {
      const res = await adminFetch('/api/admin/items/temp-price', {
        method: 'POST',
        body: JSON.stringify({ itemIds: selected, amount, applyBranch, applyTalabat, applyOptions })
      });
      const data = await res.json();
      if (!res.ok) alert(data.error || 'حصل خطأ');
      else {
        alert(`اتطبقت الأسعار المؤقتة على ${data.updated} صنف ✅${data.skippedBase ? `\nاتخطى ${data.skippedBase} صنف سعره الأساسي صفر (بيتسعر بالاختيارات)` : ''}${data.skippedNonPositive ? `\nاتخطى ${data.skippedNonPositive} سعر كان هيبقى صفر أو أقل` : ''}`);
        setSelected([]);
        await refreshAll();
      }
    } catch (err) { alert('تعذر الاتصال بالسيرفر'); }
    setSaving(false);
  };

  const revert = async (ids, label) => {
    if (!window.confirm(ids.length ? `هيرجع السعر الأصلي لـ ${label}. متأكد؟` : 'متأكد؟ كل الأسعار المؤقتة هترجع لأصلها مرة واحدة.')) return;
    setSaving(true);
    try {
      const res = await adminFetch('/api/admin/items/temp-price/revert', {
        method: 'POST',
        body: JSON.stringify({ itemIds: ids })
      });
      const data = await res.json();
      if (!res.ok) alert(data.error || 'حصل خطأ');
      else {
        alert(ids.length ? `رجع السعر الأصلي لـ ${label} ↩️` : 'اتلغت كل الأسعار المؤقتة ورجعت الأسعار الأصلية ↩️');
        await refreshAll();
      }
    } catch (err) { alert('تعذر الاتصال بالسيرفر'); }
    setSaving(false);
  };

  const priceCell = (current, zeroLabel) => {
    const cur = Number(current) || 0;
    if (cur <= 0) return <span className="text-zinc-500">{zeroLabel}</span>;
    const next = Math.round((cur + amount) * 100) / 100;
    if (next <= 0) return <span><span className="line-through text-zinc-500">{fmt(cur)}</span> ← <span className="text-red-400 font-bold">هيبقى صفر أو أقل — هيتخطى</span></span>;
    return <span><span className="line-through text-zinc-500">{fmt(cur)}</span> ← <span className={`font-black ${amount < 0 ? 'text-red-400' : 'text-green-400'}`}>{fmt(next)}</span></span>;
  };

  const thumb = (i) => i.image
    ? <img src={i.image} alt="" className="w-11 h-11 rounded-xl object-cover flex-none bg-[#241014]" />
    : <span className="w-11 h-11 rounded-xl flex-none bg-gradient-to-br from-[#FF4500] to-[#7C2D12] flex items-center justify-center text-xl">🍔</span>;

  return (
    <div className="bg-[#100609] border border-[#FF4500]/40 rounded-[2rem] p-6 mt-10">
      <button type="button" onClick={() => setOpen(o => !o)} className="w-full flex flex-wrap items-center justify-between gap-3 text-right">
        <span className="text-xl font-black text-[#FFB800]">💰 أسعار مؤقتة</span>
        <span className="flex items-center gap-3">
          <span className={`px-4 py-1.5 rounded-full text-sm font-black ${activeItems.length ? 'bg-[#FF4500] text-white' : 'bg-zinc-800 text-zinc-300'}`}>
            {activeItems.length ? `أسعار مؤقتة مفعّلة على ${activeItems.length} صنف${sinceTxt ? ` منذ ${sinceTxt}` : ''}` : 'لا توجد أسعار مؤقتة'}
          </span>
          <span className="text-zinc-400 text-lg">{open ? '▲' : '▼'}</span>
        </span>
      </button>
      <p className="text-[#FED7AA] text-sm mt-3">السعر الأصلي محفوظ، والإلغاء بيرجع كل حاجة زي ما كانت.</p>

      {open && (
        <div className="mt-6 space-y-8">
          <div>
            <p className="text-[#FB923C] font-black text-base mb-3">١) اختر الأصناف</p>
            <div className="flex flex-wrap gap-2 mb-3">
              {catNames.map(c => (
                <button key={c} type="button" onClick={() => setCatFilter(c)} className={`px-4 py-2 rounded-full text-sm border ${catFilter === c ? 'bg-[#FF4500] text-white border-[#FF4500] font-black' : 'bg-[#241014] text-orange-100 border-[#FF4500]/50'}`}>{c}</button>
              ))}
            </div>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ابحث باسم الصنف..." className="w-full bg-[#12080A] border border-[#FF4500]/40 rounded-xl px-4 py-3 text-white text-sm mb-3" />
            <div className="flex flex-wrap gap-2 items-center mb-3">
              <button type="button" onClick={selectVisible} className="bg-zinc-800 text-white px-4 py-2.5 rounded-xl text-sm font-bold">✓ تحديد كل الظاهر</button>
              <button type="button" onClick={clearSel} className="bg-zinc-800 text-white px-4 py-2.5 rounded-xl text-sm font-bold">✕ إلغاء التحديد</button>
              <span className="text-[#FDBA74] font-black text-sm mr-auto">مختار {selected.length} صنف</span>
            </div>
            <div className="max-h-96 overflow-y-auto grid grid-cols-1 lg:grid-cols-2 gap-2 pr-1">
              {visible.length === 0 && <p className="text-zinc-500 text-sm text-center py-6">لا توجد أصناف مطابقة</p>}
              {visible.map(i => {
                const temp = tempMap[i._id]?.tempPrice;
                const on = selected.includes(i._id);
                return (
                  <label key={i._id} className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 cursor-pointer border ${on ? 'bg-[#33150D] border-[#FF4500]' : 'bg-[#241014] border-white/10'}`}>
                    <input type="checkbox" checked={on} onChange={() => toggle(i._id)} className="w-5 h-5 flex-none accent-[#FF4500]" />
                    {thumb(i)}
                    <span className="flex-1 min-w-0">
                      <span className="block font-bold text-white text-sm truncate">{i.nameAr || i.name}</span>
                      <span className="block text-zinc-400 text-xs">{i.category}{temp ? ' • سعر مؤقت' : ''}</span>
                    </span>
                    <span className="text-left flex-none">
                      {temp?.appliedBranch && temp.originalPrice !== undefined && temp.originalPrice !== null && (
                        <span className="block line-through text-zinc-500 text-xs">{fmt(temp.originalPrice)}</span>
                      )}
                      <b className="text-[#FB923C]">{fmt(i.price)}</b>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-[#FB923C] font-black text-base mb-3">٢) المبلغ — زيادة أو نقصان</p>
            <div className="flex items-center justify-center gap-4 my-2">
              <button type="button" onClick={() => setAmount(a => Math.round((a + 5) * 100) / 100)} className="w-[52px] h-[52px] rounded-full bg-green-600 text-white text-2xl font-black">+</button>
              <div className="text-center min-w-[150px]">
                <span className={`text-4xl font-black ${amount >= 0 ? 'text-green-400' : 'text-red-400'}`}>{amount > 0 ? '+' : ''}{amount}</span>
                <span className="block text-xs text-[#FDBA74] font-bold mt-1">جنيه لكل صنف مختار</span>
              </div>
              <button type="button" onClick={() => setAmount(a => Math.round((a - 5) * 100) / 100)} className="w-[52px] h-[52px] rounded-full bg-red-600 text-white text-2xl font-black">−</button>
            </div>
            <div className="flex flex-wrap gap-2 justify-center my-4">
              {[10, 25, 50, -10, -25].map(v => (
                <button key={v} type="button" onClick={() => setAmount(v)} className="px-4 py-2 rounded-full bg-[#241014] text-orange-100 border border-[#FF4500]/50 font-black text-sm">{v > 0 ? `+${v}` : `−${Math.abs(v)}`}</button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 justify-center items-center mb-4">
              <label className="text-zinc-200 text-sm font-bold">أو مبلغ تاني:</label>
              <input type="number" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="مثال: 30 أو -15" className="w-36 bg-[#12080A] border border-[#FF4500]/40 rounded-xl px-3 py-2.5 text-white text-center" />
              <button type="button" onClick={useCustom} className="bg-[#FF4500] hover:bg-[#E03D00] text-white px-5 py-2.5 rounded-xl font-black text-sm">استخدمه</button>
            </div>
            <div className="flex flex-wrap gap-2 justify-center">
              {[
                ['سعر الفرع', applyBranch, setApplyBranch],
                ['سعر طلبات', applyTalabat, setApplyTalabat],
                ['الأحجام والخيارات والإضافات', applyOptions, setApplyOptions]
              ].map(([label, val, setter]) => (
                <label key={label} className="flex items-center gap-2 bg-[#241014] border border-white/10 rounded-full px-4 py-2.5 cursor-pointer text-sm text-zinc-100 font-bold">
                  <input type="checkbox" checked={val} onChange={(e) => setter(e.target.checked)} className="w-5 h-5 accent-[#FF4500]" /> {label}
                </label>
              ))}
            </div>
            <p className="text-[11px] text-zinc-500 text-center mt-3">نسبة الخصم والتكلفة مش هيتغيروا — السعر بعد الخصم هيتغير بنفس النسبة. سعر طلبات اللي مش متسجل (صفر) مش هيتلمس.</p>
          </div>

          <div>
            <p className="text-[#FB923C] font-black text-base mb-3">٣) معاينة قبل التطبيق</p>
            {chosen.length === 0 ? (
              <p className="text-zinc-500 text-sm text-center py-6">اختر أصناف من فوق عشان تشوف الأسعار القديمة والجديدة هنا</p>
            ) : (
              <div className="bg-[#050304] border border-[#1F0A0E] rounded-xl p-4 max-h-80 overflow-y-auto">
                <div className="space-y-2 text-sm text-zinc-200">
                  {chosen.map(i => (
                    <div key={i._id} className="flex flex-wrap justify-between gap-2 border-b border-[#1F0A0E] pb-2">
                      <span className="font-bold">{i.nameAr || i.name}</span>
                      <span className="text-zinc-300">
                        {applyBranch && <>سعر الفرع: {priceCell(i.price, 'سعر أساسي صفر — هيتخطى')}</>}
                        {applyTalabat && <> | سعر طلبات: {priceCell(i.talabatPrice, 'غير مسعّر')}</>}
                        {applyOptions && ' | + الأحجام والخيارات والإضافات'}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="text-[#FED7AA] text-sm mt-3">هيتأثر {chosen.length} صنف بمبلغ {amount > 0 ? '+' : ''}{amount} جنيه{applyOptions ? '، والأحجام والخيارات والإضافات كمان' : ''}. دي أسعار مؤقتة وتقدر تلغيها كلها مرة واحدة في أي وقت.</p>
              </div>
            )}
            <div className="flex flex-wrap gap-3 mt-4">
              <button type="button" onClick={apply} disabled={!canApply} className={`flex-1 px-6 py-4 rounded-xl font-black text-base ${canApply ? 'bg-green-600 hover:bg-green-700 text-white' : 'bg-zinc-700 text-zinc-400'}`}>{saving ? '...' : '✅ تطبيق الأسعار المؤقتة'}</button>
              <button type="button" onClick={clearSel} className="flex-1 bg-zinc-800 text-white px-6 py-4 rounded-xl font-bold text-base">إلغاء</button>
            </div>
          </div>

          {activeItems.length > 0 && (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <p className="text-white font-black text-lg">🟢 أسعار مؤقتة مفعّلة دلوقتي</p>
                <button type="button" disabled={saving} onClick={() => revert([], 'الكل')} className="bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white px-5 py-3 rounded-xl font-black text-sm">↩️ إلغاء كل الأسعار المؤقتة</button>
              </div>
              <p className="text-[#FED7AA] text-sm mb-3">دوس ✕ جنب أي صنف عشان ترجّع سعره الأصلي لوحده، أو «إلغاء الكل» عشان ترجّع كل الأسعار مرة واحدة.</p>
              <div className="space-y-2">
                {activeItems.map(i => {
                  const temp = tempMap[i._id].tempPrice;
                  return (
                    <div key={i._id} className="flex items-center gap-3 bg-[#241014] border border-green-500/40 rounded-2xl px-3 py-2.5">
                      {thumb(i)}
                      <span className="flex-1 min-w-0">
                        <span className="block font-bold text-white text-sm truncate">{i.nameAr || i.name}</span>
                        <span className="block text-zinc-400 text-xs">{i.category}</span>
                      </span>
                      <span className="text-sm text-zinc-200 text-left">
                        {temp.appliedBranch && temp.originalPrice !== undefined && temp.originalPrice !== null && (
                          <span><span className="line-through text-zinc-500">{fmt(temp.originalPrice)}</span> ← <b className="text-green-400">{fmt(i.price)}</b></span>
                        )}
                        {temp.appliedTalabat && Number(temp.originalTalabatPrice) > 0 && (
                          <span className="block text-xs mt-0.5">طلبات: <span className="line-through text-zinc-500">{fmt(temp.originalTalabatPrice)}</span> ← <b className="text-green-400">{fmt(i.talabatPrice)}</b></span>
                        )}
                        {temp.appliedOptions && <span className="block text-xs text-zinc-400 mt-0.5">+ الأحجام والخيارات والإضافات</span>}
                      </span>
                      <button type="button" title="رجّع السعر الأصلي" disabled={saving} onClick={() => revert([i._id], i.nameAr || i.name)} className="w-9 h-9 rounded-full bg-zinc-800 text-white flex-none disabled:opacity-60">✕</button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const BulkDiscountPanel = ({ menuItems, categories, adminFetch, fetchItems }) => {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState([]);
  const [newDiscount, setNewDiscount] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [saving, setSaving] = useState(false);

  const visible = menuItems
    .filter(i => catFilter === 'all' || i.category === catFilter)
    .sort((a, b) => (a.order || 0) - (b.order || 0));
  const currentDiscounts = [...new Set(menuItems.map(i => Number(i.discount) || 0).filter(d => d > 0))].sort((a, b) => b - a);

  const toggle = (id) => setSelected(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  const selectAllVisible = () => setSelected(prev => [...new Set([...prev, ...visible.map(i => i._id)])]);
  const selectByDiscount = (d) => setSelected(visible.filter(i => (Number(i.discount) || 0) === d).map(i => i._id));

  const apply = async () => {
    const value = Number(newDiscount);
    if (newDiscount === '' || !Number.isFinite(value) || value < 0 || value > 100) return alert('اكتب نسبة الخصم الجديدة (من 0 لـ 100)');
    if (selected.length === 0) return alert('اختار صنف واحد على الأقل');
    const msg = value === 0
      ? `هتشيل الخصم من ${selected.length} صنف. متأكد؟`
      : `هتغير الخصم لـ ${value}% على ${selected.length} صنف. متأكد؟`;
    if (!window.confirm(msg)) return;
    setSaving(true);
    try {
      const res = await adminFetch('/api/items/bulk-discount', {
        method: 'PUT',
        body: JSON.stringify({ ids: selected, discount: value })
      });
      const data = await res.json();
      if (!res.ok) { alert(data.error || 'حصل خطأ'); }
      else {
        alert(`تم تعديل الخصم على ${data.matched} صنف ✅`);
        setSelected([]); setNewDiscount('');
        fetchItems();
      }
    } catch (err) { alert('تعذر الاتصال بالسيرفر'); }
    setSaving(false);
  };

  return (
    <div className="bg-[#100609] border border-[#FF4500]/40 rounded-[2rem] p-6 mt-10">
      <button type="button" onClick={() => setOpen(o => !o)} className="w-full flex items-center justify-between text-right">
        <span className="text-xl font-black text-[#FFB800]">🏷️ تعديل الخصم لأكتر من صنف مرة واحدة</span>
        <span className="text-zinc-400 text-lg">{open ? '▲' : '▼'}</span>
      </button>

      {open && (
        <div className="mt-6 space-y-5">
          <div className="flex flex-wrap gap-3 items-center">
            <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="bg-[#0A0407] border border-[#1F0A0E] rounded-xl px-3 py-2 text-white text-sm">
              <option value="all">كل الأقسام</option>
              {categories.map(c => <option key={c._id} value={c.name}>{c.name}</option>)}
            </select>
            <button type="button" onClick={selectAllVisible} className="bg-zinc-700 text-white px-4 py-2 rounded-xl text-sm font-bold">✔ حدد كل الظاهر</button>
            <button type="button" onClick={() => setSelected([])} className="bg-zinc-800 text-white px-4 py-2 rounded-xl text-sm font-bold">✖ إلغاء التحديد</button>
          </div>

          {currentDiscounts.length > 0 && (
            <div className="flex flex-wrap gap-2 items-center">
              <span className="text-zinc-400 text-sm">تحديد سريع:</span>
              {currentDiscounts.map(d => (
                <button key={d} type="button" onClick={() => selectByDiscount(d)} className="bg-[#FF4500]/20 text-[#FFB800] border border-[#FF4500]/40 px-3 py-1.5 rounded-xl text-xs font-black">
                  كل اللي عليه خصم {d}%
                </button>
              ))}
            </div>
          )}

          <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
            {visible.length === 0 && <p className="text-zinc-500 text-sm">مفيش أصناف.</p>}
            {visible.map(item => {
              const on = selected.includes(item._id);
              const d = Number(item.discount) || 0;
              return (
                <label key={item._id} className={`flex items-center justify-between gap-3 rounded-xl px-4 py-2.5 border cursor-pointer transition ${on ? 'bg-[#FF4500]/15 border-[#FF4500]' : 'bg-[#0A0407] border-[#1F0A0E] hover:border-zinc-600'}`}>
                  <span className="flex items-center gap-3">
                    <input type="checkbox" checked={on} onChange={() => toggle(item._id)} className="w-4 h-4 accent-[#FF4500]" />
                    <span className="font-bold text-white text-sm">{item.name}</span>
                    <span className="text-xs text-zinc-500">{item.category}</span>
                  </span>
                  <span className={`text-xs font-black px-2.5 py-1 rounded-lg ${d > 0 ? 'bg-[#FFB800] text-black' : 'bg-zinc-800 text-zinc-400'}`}>{d > 0 ? `خصم ${d}%` : 'من غير خصم'}</span>
                </label>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-3 items-center border-t border-[#1F0A0E] pt-5">
            <span className="text-white font-bold text-sm">محدد: {selected.length} صنف</span>
            <input
              type="number" min="0" max="100" value={newDiscount} onChange={(e) => setNewDiscount(e.target.value)}
              placeholder="الخصم الجديد %"
              className="bg-[#0A0407] border border-[#1F0A0E] rounded-xl px-3 py-2 text-white text-sm w-40"
            />
            <button type="button" onClick={apply} disabled={saving} className="bg-[#FF4500] hover:bg-[#E03D00] disabled:opacity-60 text-white font-black px-6 py-2.5 rounded-xl">
              {saving ? '...' : '✅ تطبيق الخصم على المحدد'}
            </button>
            <span className="text-zinc-500 text-xs">اكتب 0 لو عايز تشيل الخصم.</span>
          </div>
        </div>
      )}
    </div>
  );
};

const TalabatPricesEditor = ({ menuItems, categories, adminFetch, fetchItems }) => {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({});
  const [pct, setPct] = useState('20');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const baseKey = (it) => `b|${it._id}`;
  const optKey = (it, kind, gi, oi) => `o|${it._id}|${kind}|${gi}|${oi}`;
  const groupsOf = (it) => {
    if (Array.isArray(it.modifierGroups) && it.modifierGroups.length > 0) return it.modifierGroups.map((g, gi) => ({ kind: 'm', gi, name: g.name, options: g.options || [] }));
    const out = [];
    if (it.sizes?.length > 0) out.push({ kind: 's', gi: 0, name: 'الأحجام', options: it.sizes });
    if (it.addons?.length > 0) out.push({ kind: 'a', gi: 0, name: 'الإضافات', options: it.addons });
    return out;
  };
  const saved = (v) => (Number(v) > 0 ? String(v) : '');
  const val = (key, savedValue) => (key in draft ? draft[key] : saved(savedValue));
  const setVal = (key, v) => setDraft(d => ({ ...d, [key]: String(v).replace(/[^\d.]/g, '') }));

  const fillEmpty = () => {
    const f = 1 + (Number(pct) || 0) / 100;
    const next = { ...draft };
    menuItems.forEach(it => {
      if (Number(it.price) > 0 && !(Number(it.talabatPrice) > 0) && !(baseKey(it) in next)) next[baseKey(it)] = String(Math.round(it.price * f));
      groupsOf(it).forEach(g => g.options.forEach((o, oi) => {
        const k = optKey(it, g.kind, g.gi, oi);
        if (Number(o.price) > 0 && !(Number(o.talabatPrice) > 0) && !(k in next)) next[k] = String(Math.round(o.price * f));
      }));
    });
    setDraft(next);
  };

  const dirtyCount = Object.keys(draft).length;
  const saveAll = async () => {
    setBusy(true); setMsg('');
    try {
      const payload = menuItems.map(it => {
        const entry = { _id: it._id, options: [] };
        let touched = false;
        if (baseKey(it) in draft) { entry.talabatPrice = draft[baseKey(it)]; touched = true; }
        groupsOf(it).forEach(g => g.options.forEach((o, oi) => {
          const k = optKey(it, g.kind, g.gi, oi);
          if (k in draft) { entry.options.push({ kind: g.kind, gi: g.gi, oi, talabatPrice: draft[k] }); touched = true; }
        }));
        return touched ? entry : null;
      }).filter(Boolean);
      const res = await adminFetch('/api/items/talabat-prices', { method: 'PUT', body: JSON.stringify({ items: payload }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'تعذر الحفظ');
      setDraft({}); await fetchItems(); setMsg(`✅ اتحفظ (${data.updated} صنف)`);
    } catch (e) { if (e.message !== 'unauthorized') setMsg(`❌ ${e.message}`); }
    setBusy(false);
  };

  const inp = 'bg-[#050304] border border-[#1F0A0E] rounded-lg px-2 py-1.5 text-white text-sm w-24 text-center';
  const q = search.trim().toLowerCase();
  const cats = [...categories].sort((a, b) => (a.order || 0) - (b.order || 0));

  return (
    <div className="bg-[#100609] p-6 rounded-[2.5rem] border border-[#FF4500]/40 mb-8 shadow-2xl">
      <button type="button" onClick={() => setOpen(o => !o)} className="w-full flex items-center justify-between text-right">
        <h3 className="text-xl font-black text-[#FFB800]">🛍️ أسعار طلبات (الأصناف والإضافات)</h3>
        <span className="text-zinc-400">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="mt-4 space-y-4">
          <p className="text-sm text-zinc-400 leading-6">اكتب سعر طلبات قدام كل صنف أو إضافة. اللي تسيبه فاضي هيتحسب بسعر المطعم. الكاشير بيختار نوع الأوردر "طلبات" والأسعار دي تظهر لوحدها.</p>
          <div className="flex flex-wrap gap-2 items-center bg-[#050304] border border-[#1F0A0E] rounded-2xl p-3">
            <span className="text-sm text-zinc-300 font-bold">تعبئة سريعة:</span>
            <span className="text-sm text-zinc-400">املأ الفاضي بزيادة</span>
            <input value={pct} onChange={(e) => setPct(e.target.value.replace(/[^\d.]/g, ''))} className={inp + ' !w-16'} dir="ltr" />
            <span className="text-sm text-zinc-400">%</span>
            <button type="button" onClick={fillEmpty} className="bg-zinc-700 hover:bg-zinc-600 text-white px-4 py-1.5 rounded-lg text-sm font-bold">املأ</button>
            <span className="text-xs text-zinc-500">(بعد كده عدّل الأسعار اللي مش على النسبة دي)</span>
          </div>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="🔍 دوّر على صنف" className="w-full bg-[#050304] border border-[#1F0A0E] rounded-xl px-3 py-2 text-white text-sm" />

          <div className="space-y-5 max-h-[60vh] overflow-y-auto pr-1">
            {cats.map(cat => {
              const list = menuItems.filter(it => it.category === cat.name && (!q || it.name.toLowerCase().includes(q)));
              if (list.length === 0) return null;
              return (
                <div key={cat._id}>
                  <h4 className="font-black text-white mb-2">{cat.name}</h4>
                  <div className="space-y-2">
                    {list.map(it => {
                      const groups = groupsOf(it);
                      return (
                        <div key={it._id} className="bg-[#050304] border border-[#1F0A0E] rounded-xl p-3">
                          <div className="flex items-center justify-between gap-3">
                            <span className="font-bold text-white text-sm flex-1">{it.name}</span>
                            <span className="text-xs text-zinc-500 whitespace-nowrap">المطعم: {it.price} ج</span>
                            <input value={val(baseKey(it), it.talabatPrice)} onChange={(e) => setVal(baseKey(it), e.target.value)} placeholder={it.price > 0 ? 'طلبات' : '—'} disabled={!(Number(it.price) > 0)} className={inp + (baseKey(it) in draft ? ' !border-[#FFB800]' : '')} dir="ltr" inputMode="decimal" />
                          </div>
                          {groups.map(g => (
                            <div key={`${g.kind}${g.gi}`} className="mt-2 mr-4">
                              <p className="text-[11px] text-zinc-500 font-bold mb-1">{g.name}</p>
                              {g.options.map((o, oi) => {
                                const k = optKey(it, g.kind, g.gi, oi);
                                return (
                                  <div key={oi} className="flex items-center justify-between gap-3 py-1 border-t border-[#1F0A0E]/60">
                                    <span className="text-xs text-zinc-300 flex-1">{o.name}</span>
                                    <span className="text-xs text-zinc-500 whitespace-nowrap">المطعم: {Number(o.price) || 0} ج</span>
                                    <input value={val(k, o.talabatPrice)} onChange={(e) => setVal(k, e.target.value)} placeholder="طلبات" className={inp + (k in draft ? ' !border-[#FFB800]' : '')} dir="ltr" inputMode="decimal" />
                                  </div>
                                );
                              })}
                            </div>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-3">
            <button type="button" onClick={saveAll} disabled={busy || dirtyCount === 0} className={`px-6 py-3 rounded-xl font-black ${busy || dirtyCount === 0 ? 'bg-zinc-700 text-zinc-400' : 'bg-green-600 hover:bg-green-700 text-white'}`}>{busy ? '...' : `💾 حفظ أسعار طلبات${dirtyCount ? ` (${dirtyCount})` : ''}`}</button>
            {dirtyCount > 0 && <button type="button" onClick={() => setDraft({})} className="text-sm text-zinc-400 underline">تراجع</button>}
            {msg && <span className="text-sm font-bold">{msg}</span>}
          </div>
        </div>
      )}
    </div>
  );
};

const PeakHoursPanel = ({ adminFetch }) => {
  const [days, setDays] = useState(7);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [dailyMsg, setDailyMsg] = useState('');
  const [backupMsg, setBackupMsg] = useState('');
  const load = async (d) => {
    setLoading(true); setErr('');
    try {
      const r = await adminFetch(`/api/reports/peak-hours?days=${d}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'تعذر تحميل التقرير');
      setData(j);
    } catch (e) { if (e.message !== 'unauthorized') setErr(e.message); }
    setLoading(false);
  };
  // تقرير اليوم على التليجرام — نفس زرار نص كفتة
  const sendDaily = async () => {
    setDailyMsg('... جاري الإرسال');
    try {
      const r = await adminFetch('/api/admin/daily-report', { method: 'POST' });
      const j = await r.json().catch(() => ({}));
      setDailyMsg(r.ok ? `✅ اتبعت تقرير يوم ${j.day || ''} (تليجرام: ${j.telegramSent ? 'وصل' : 'متظبطش — اتأكد من إعدادات التليجرام'})` : `❌ ${j.error || 'فشل الإرسال'}`);
    } catch { setDailyMsg('❌ تعذر الإرسال'); }
  };
  // التقرير الكامل: تفصيل الدفع + أكتر 5 أصناف + الملغي + سلف/مصاريف — الكرون بيبعت المختصر من غير body
  const sendFullDaily = async () => {
    setDailyMsg('... جاري الإرسال');
    try {
      const r = await adminFetch('/api/admin/daily-report', { method: 'POST', body: JSON.stringify({ full: true }) });
      const j = await r.json().catch(() => ({}));
      setDailyMsg(r.ok ? `✅ اتبعت التقرير الكامل ليوم ${j.day || ''} (تليجرام: ${j.telegramSent ? 'وصل' : 'متظبطش — اتأكد من إعدادات التليجرام'})` : `❌ ${j.error || 'فشل الإرسال'}`);
    } catch { setDailyMsg('❌ تعذر الإرسال'); }
  };
  // نسخة احتياطية دلوقتي: بتتبعت للتليجرام كملف (السيرفر مبيحتفظش بنسخة)
  const runBackup = async () => {
    setBackupMsg('... جاري عمل النسخة');
    try {
      const r = await adminFetch('/api/admin/backup', { method: 'POST' });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return setBackupMsg(`❌ ${j.error || 'فشل النسخة الاحتياطية'}`);
      const cols = Object.entries(j.collections || {}).map(([n, c]) => `${n}: ${c}`).join(' • ');
      const kb = Math.round((Number(j.bytes) || 0) / 1024);
      setBackupMsg(`✅ نسخة ${j.day} اتبعتت (تليجرام: ${j.telegramSent ? 'وصل' : 'متظبطش'}) — ${kb} ك.ب — ${cols}`);
    } catch { setBackupMsg('❌ تعذر الإرسال'); }
  };
  // نسخة على الكمبيوتر: تنزيل نفس الـ dump كملف
  const downloadBackup = async () => {
    setBackupMsg('... جاري تجهيز الملف');
    try {
      const r = await adminFetch('/api/admin/backup/download');
      if (!r.ok) return setBackupMsg('❌ تعذر تحميل النسخة');
      const blob = await r.blob();
      const cd = r.headers.get('Content-Disposition') || '';
      const m = /filename=([^;]+)/.exec(cd);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = m ? m[1].trim() : `backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      setBackupMsg('✅ النسخة نزلت على الكمبيوتر');
    } catch { setBackupMsg('❌ تعذر تحميل النسخة'); }
  };
  useEffect(() => { load(days); }, [days]);
  const maxHour = Math.max(1, ...((data?.byHour || []).map(h => h.count)));
  const chip = 'px-3 py-2 rounded-xl text-xs font-black border border-[#1F0A0E] bg-[#050304] text-zinc-300 hover:border-[#FFB800]';
  return (
    <div className="bg-[#100609] p-8 rounded-[2.5rem] border border-[#1F0A0E] mb-8 shadow-2xl">
      <h3 className="text-2xl font-black text-[#FFB800] mb-2">⏰ تقرير ساعات الذروة</h3>
      <div className="flex flex-wrap gap-2 mb-4">
        <button type="button" onClick={() => setDays(7)} className={chip + (days === 7 ? ' !border-[#FFB800] !text-white' : '')}>آخر 7 أيام</button>
        <button type="button" onClick={() => setDays(30)} className={chip + (days === 30 ? ' !border-[#FFB800] !text-white' : '')}>آخر 30 يوم</button>
        <button type="button" onClick={() => load(days)} className="bg-[#FF4500] px-4 py-2 rounded-xl text-sm font-black text-white">🔄 تحديث</button>
        <button type="button" onClick={sendDaily} className="px-4 py-2 rounded-xl text-sm font-bold bg-[#25D366] text-black mr-auto">📩 ابعت تقرير النهارده دلوقتي</button>
        <button type="button" onClick={sendFullDaily} className="px-4 py-2 rounded-xl text-sm font-bold bg-[#25D366] text-black">📩 ابعت التقرير الكامل</button>
        <button type="button" onClick={runBackup} className="px-4 py-2 rounded-xl text-sm font-bold bg-[#FFB800] text-black">💾 نسخة احتياطية دلوقتي</button>
        <button type="button" onClick={downloadBackup} className="px-4 py-2 rounded-xl text-sm font-bold bg-zinc-700 text-white">⬇️ نزّل نسخة على الكمبيوتر</button>
      </div>
      {dailyMsg && <p className="text-xs font-bold text-zinc-300 mb-3">{dailyMsg}</p>}
      {backupMsg && <p className="text-xs font-bold text-zinc-300 mb-3">{backupMsg}</p>}
      {err && <p className="text-red-400 text-sm mb-2">{err}</p>}
      {loading && <p className="text-zinc-400 text-sm">⏳ بنحمّل...</p>}
      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 mb-4">
            <div className="bg-[#050304] rounded-2xl p-4"><p className="text-zinc-400 text-xs">🔥 أعلى ساعة</p><p className="text-[#FFB800] text-xl font-black mt-1">{String(data.busiestHour.hour).padStart(2, '0')}:00 — {data.busiestHour.count} أوردر</p></div>
            <div className="bg-[#050304] rounded-2xl p-4"><p className="text-zinc-400 text-xs">📅 أعلى يوم</p><p className="text-[#FFB800] text-xl font-black mt-1">{data.busiestDay.label} — {data.busiestDay.count} أوردر</p></div>
          </div>
          <p className="text-xs text-zinc-500 mb-3">إجمالي الأوردرات في الفترة: {data.total} أوردر (من غير الملغي)</p>
          <div className="space-y-1 mb-4">
            {data.byHour.map(h => (
              <div key={h.hour} className="flex items-center gap-2 text-xs">
                <span className="w-10 text-zinc-400 font-bold" dir="ltr">{String(h.hour).padStart(2, '0')}:00</span>
                <div className="flex-1 bg-[#050304] rounded h-4 overflow-hidden"><div className="bg-[#FF4500] h-4 rounded" style={{ width: `${Math.round((h.count / maxHour) * 100)}%` }} /></div>
                <span className="w-8 text-white font-bold">{h.count}</span>
              </div>
            ))}
          </div>
          <table className="w-full text-sm">
            <thead><tr className="text-zinc-400 text-xs border-b border-[#1F0A0E]"><th className="p-2 text-right">اليوم</th><th className="p-2">عدد الأوردرات</th></tr></thead>
            <tbody>
              {data.byWeekday.map(d => (
                <tr key={d.day} className="border-b border-[#1F0A0E]/60 text-center"><td className="p-2 text-right font-bold">{d.label}</td><td className="p-2 font-black text-[#FFB800]">{d.count}</td></tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
};

const AuditLogPanel = ({ adminFetch }) => {
  const [rows, setRows] = useState([]);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const load = async (f) => {
    setLoading(true);
    try {
      const r = await adminFetch(`/api/admin/audit-log?limit=100${f ? `&action=${encodeURIComponent(f)}` : ''}`);
      const j = await r.json().catch(() => []);
      if (Array.isArray(j)) setRows(j);
    } catch {}
    setLoading(false);
  };
  useEffect(() => { load(filter); }, [filter]);
  const fmtTime = (t) => { try { return new Date(t).toLocaleString('ar-EG', { timeZone: 'Africa/Cairo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };
  return (
    <div className="bg-[#100609] p-8 rounded-[2.5rem] border border-[#1F0A0E] mb-8 shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h3 className="text-2xl font-black text-[#FFB800]">📜 سجل العمليات</h3>
        <div className="flex gap-2">
          <select value={filter} onChange={(e) => setFilter(e.target.value)} className="bg-[#050304] border border-[#1F0A0E] rounded-xl px-3 py-2 text-sm text-white">
            <option value="">كل العمليات</option>
            <option value="تعديل صنف">تعديل صنف</option>
            <option value="تعديل أسعار طلبات">تعديل أسعار طلبات</option>
            <option value="مسح أوردر">مسح أوردر</option>
          </select>
          <button type="button" onClick={() => load(filter)} className="bg-[#FF4500] px-4 py-2 rounded-xl text-sm font-black text-white">🔄 تحديث</button>
        </div>
      </div>
      {loading && <p className="text-zinc-400 text-sm">⏳ بنحمّل...</p>}
      {rows.length === 0 && !loading ? <p className="text-zinc-500 text-sm">لسه مفيش عمليات مسجلة.</p> : (
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="text-zinc-400 text-xs border-b border-[#1F0A0E]"><th className="p-2 text-right">الوقت</th><th className="p-2 text-right">مين</th><th className="p-2 text-right">العملية</th><th className="p-2 text-right">التفاصيل</th></tr></thead>
          <tbody>{rows.map((r) => (<tr key={r._id} className="border-b border-[#1F0A0E]/60"><td className="p-2 text-zinc-400 whitespace-nowrap">{fmtTime(r.at)}</td><td className="p-2 font-bold">{r.by || '—'}</td><td className="p-2 font-bold text-[#FFB800]">{r.action}{r.entityName ? ` — ${r.entityName}` : ''}</td><td className="p-2 text-zinc-300">{r.details || ''}</td></tr>))}</tbody>
        </table></div>
      )}
    </div>
  );
};

const MarginReportPanel = ({ adminFetch }) => {
  const [days, setDays] = useState(7);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const load = async (d) => {
    setLoading(true);
    try {
      const r = await adminFetch(`/api/admin/reports/margin?days=${d}`);
      const j = await r.json().catch(() => ({}));
      if (Array.isArray(j.rows)) setRows(j.rows);
    } catch {}
    setLoading(false);
  };
  useEffect(() => { load(days); }, [days]);
  const chip = 'px-3 py-2 rounded-xl text-xs font-black border border-[#1F0A0E] bg-[#050304] text-zinc-300 hover:border-[#FFB800]';
  return (
    <div className="bg-[#100609] p-8 rounded-[2.5rem] border border-[#1F0A0E] mb-8 shadow-2xl">
      <h3 className="text-2xl font-black text-[#FFB800] mb-2">📈 هامش الربح</h3>
      <p className="text-[11px] text-zinc-500 mb-3">الربح بيتحسب من التكلفة الحالية للصنف — الأصناف اللي من غير تكلفة بتظهر "—".</p>
      <div className="flex flex-wrap gap-2 mb-4">
        <button type="button" onClick={() => setDays(7)} className={chip + (days === 7 ? ' !border-[#FFB800] !text-white' : '')}>آخر 7 أيام</button>
        <button type="button" onClick={() => setDays(30)} className={chip + (days === 30 ? ' !border-[#FFB800] !text-white' : '')}>آخر 30 يوم</button>
        <button type="button" onClick={() => load(days)} className="bg-[#FF4500] px-4 py-2 rounded-xl text-sm font-black text-white">🔄 تحديث</button>
      </div>
      {loading && <p className="text-zinc-400 text-sm">⏳ بنحمّل...</p>}
      {rows.length === 0 && !loading ? <p className="text-zinc-500 text-sm">مفيش مبيعات في الفترة دي.</p> : (
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="text-zinc-400 text-xs border-b border-[#1F0A0E]"><th className="p-2 text-right">الصنف</th><th className="p-2">الكمية</th><th className="p-2">الإيراد</th><th className="p-2">التكلفة</th><th className="p-2">الربح</th><th className="p-2">الهامش</th></tr></thead>
          <tbody>{rows.map((r, i) => (<tr key={i} className="border-b border-[#1F0A0E]/60 text-center"><td className="p-2 text-right font-bold">{r.name}</td><td className="p-2">{r.quantity}</td><td className="p-2 font-bold">{r.revenue} ج</td><td className="p-2">{r.costTotal === null ? '—' : `${r.costTotal} ج`}</td><td className={`p-2 font-black ${r.profit === null ? '' : r.profit >= 0 ? 'text-green-400' : 'text-red-400'}`}>{r.profit === null ? '—' : `${r.profit} ج`}</td><td className="p-2 font-bold">{r.margin === null ? '—' : `${r.margin}%`}</td></tr>))}</tbody>
        </table></div>
      )}
    </div>
  );
};

const PromoCodesPanel = ({ adminFetch }) => {
  const [codes, setCodes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [code, setCode] = useState('');
  const [type, setType] = useState('percent');
  const [value, setValue] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [maxUses, setMaxUses] = useState('');
  const [minOrder, setMinOrder] = useState('');
  const inp = 'bg-[#050304] border border-[#1F0A0E] rounded-xl px-3 py-2 text-white text-sm w-full';
  const load = async () => {
    setLoading(true); setErr('');
    try {
      const r = await adminFetch('/api/admin/promo-codes');
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'تعذر تحميل الأكواد');
      setCodes(Array.isArray(j) ? j : []);
    } catch (e) { if (e.message !== 'unauthorized') setErr(e.message); }
    setLoading(false);
  };
  useEffect(() => { load(); }, []);
  const create = async (e) => {
    e.preventDefault(); setErr(''); setMsg('');
    try {
      const r = await adminFetch('/api/admin/promo-codes', { method: 'POST', body: JSON.stringify({ code, type, value: Number(value), startDate: startDate || undefined, endDate: endDate || undefined, maxUses: maxUses ? Number(maxUses) : 0, minOrder: minOrder ? Number(minOrder) : 0 }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return setErr(j.error || 'تعذر إنشاء الكود');
      setCode(''); setValue(''); setStartDate(''); setEndDate(''); setMaxUses(''); setMinOrder('');
      setMsg('✅ الكود اتعمل');
      load();
    } catch { setErr('تعذر الاتصال بالسيرفر'); }
  };
  const toggle = async (c) => {
    try { const r = await adminFetch(`/api/admin/promo-codes/${c._id}`, { method: 'PUT', body: JSON.stringify({ active: !c.active }) }); if (r.ok) load(); } catch {}
  };
  const remove = async (c) => {
    if (!window.confirm(`حذف الكود ${c.code} نهائياً؟`)) return;
    try { const r = await adminFetch(`/api/admin/promo-codes/${c._id}`, { method: 'DELETE' }); if (r.ok) load(); } catch {}
  };
  const fmtDate = (v) => v ? new Date(v).toLocaleDateString('ar-EG') : '—';
  return (
    <div className="bg-[#100609] p-8 rounded-[2.5rem] border border-[#1F0A0E] mb-8 shadow-2xl">
      <h3 className="text-2xl font-black text-[#FFB800] mb-2">🏷️ أكواد الخصم</h3>
      <p className="text-xs text-zinc-500 mb-4">الكود مش بيتجمع مع خصم الأصناف الحالي (الـ30%) ولا مع استبدال النقاط — خصم واحد بس في الأوردر.</p>
      <form onSubmit={create} className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-4">
        <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20))} placeholder="الكود (مثال: RAMADAN30)" className={inp} dir="ltr" />
        <select value={type} onChange={(e) => setType(e.target.value)} className={inp}>
          <option value="percent">نسبة %</option>
          <option value="amount">مبلغ ثابت (ج)</option>
        </select>
        <input type="number" min="1" value={value} onChange={(e) => setValue(e.target.value)} placeholder={type === 'percent' ? 'النسبة %' : 'المبلغ بالجنيه'} className={inp} dir="ltr" />
        <input type="number" min="0" value={minOrder} onChange={(e) => setMinOrder(e.target.value)} placeholder="حد أدنى للأوردر (ج)" className={inp} dir="ltr" />
        <label className="text-xs text-zinc-400">من يوم<input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={inp + ' mt-1'} /></label>
        <label className="text-xs text-zinc-400">إلى يوم<input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className={inp + ' mt-1'} /></label>
        <input type="number" min="0" value={maxUses} onChange={(e) => setMaxUses(e.target.value)} placeholder="حد أقصى للاستخدام (0 = مفتوح)" className={inp} dir="ltr" />
        <button type="submit" className="bg-[#FF4500] text-white font-black rounded-xl text-sm">➕ إنشاء الكود</button>
      </form>
      {err && <p className="text-red-400 text-sm mb-2">{err}</p>}
      {msg && <p className="text-green-400 text-sm mb-2">{msg}</p>}
      {loading ? <p className="text-zinc-400 text-sm">⏳ بنحمّل...</p> : codes.length === 0 ? <p className="text-zinc-500 text-sm">لسه مفيش أكواد.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[640px]">
            <thead><tr className="text-zinc-400 text-xs border-b border-[#1F0A0E]"><th className="p-2 text-right">الكود</th><th className="p-2">الخصم</th><th className="p-2">الصلاحية</th><th className="p-2">الاستخدام</th><th className="p-2">إجمالي الخصم</th><th className="p-2">الحالة</th><th className="p-2"></th></tr></thead>
            <tbody>
              {codes.map(c => (
                <tr key={c._id} className="border-b border-[#1F0A0E]/60 text-center">
                  <td className="p-2 text-right font-black text-[#FFB800]" dir="ltr">{c.code}</td>
                  <td className="p-2">{c.type === 'percent' ? `${c.value}%` : `${c.value} ج`}{Number(c.minOrder) > 0 ? <span className="text-zinc-500 text-xs block">حد أدنى {c.minOrder} ج</span> : ''}</td>
                  <td className="p-2 text-xs">{fmtDate(c.startDate)} ← {fmtDate(c.endDate)}</td>
                  <td className="p-2 font-bold">{c.usedCount || 0}{c.maxUses > 0 ? ` / ${c.maxUses}` : ''}</td>
                  <td className="p-2 text-green-400 font-bold">{c.totalDiscounted || 0} ج</td>
                  <td className="p-2"><button type="button" onClick={() => toggle(c)} className={`px-3 py-1 rounded-lg text-xs font-black ${c.active ? 'bg-green-600 text-white' : 'bg-zinc-700 text-zinc-300'}`}>{c.active ? 'شغال' : 'متوقف'}</button></td>
                  <td className="p-2"><button type="button" onClick={() => remove(c)} className="text-red-400 bg-red-500/10 px-3 py-1 rounded-lg text-xs font-bold">🗑️ حذف</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

const AdminPanel = ({ menuItems, categories, siteSettings, lang, fetchItems, fetchCategories, fetchSettings, token, onUnauthorized, onLogout }) => {
  const t = translations[lang];
  const adminFetch = (path, options = {}) => authRequest(token, path, options, onUnauthorized);

  const [heroImg, setHeroImg] = useState(siteSettings.heroImage);
  const [bannerImg, setBannerImg] = useState(siteSettings.promoBannerImage || '');
  const [titleAr, setTitleAr] = useState(siteSettings.heroTitleAr || '');
  const [titleEn, setTitleEn] = useState(siteSettings.heroTitleEn || '');
  const [logoImg, setLogoImg] = useState(siteSettings.logoImage || '');

  const [deliveryZones, setDeliveryZones] = useState([]);
  const [zoneName, setZoneName] = useState('');
  const [zoneFee, setZoneFee] = useState('');
  const [zoneEta, setZoneEta] = useState('');

  const fetchZones = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/zones`);
      setDeliveryZones(await res.json());
    } catch (err) {}
  };
  useEffect(() => { fetchZones(); }, []);

  const handleAddZone = async (e) => {
    e.preventDefault();
    if (!zoneName.trim() || !zoneFee) return;
    try {
      const res = await adminFetch('/api/zones', { method: 'POST', body: JSON.stringify({ name: zoneName.trim(), fee: Number(zoneFee), etaMinutes: zoneEta ? Number(zoneEta) : undefined }) });
      if (res.ok) { setZoneName(''); setZoneFee(''); setZoneEta(''); fetchZones(); }
    } catch (err) {}
  };

  const handleDeleteZone = async (id) => {
    if (!window.confirm("حذف هذه المنطقة؟")) return;
    try { const res = await adminFetch(`/api/zones/${id}`, { method: 'DELETE' }); if (res.ok) fetchZones(); } catch (err) {}
  };

  const compressImage = (file, maxWidth, maxHeight, callback) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width; let height = img.height;
        if (width > height) { if (width > maxWidth) { height *= maxWidth / width; width = maxWidth; } }
        else { if (height > maxHeight) { width *= maxHeight / height; height = maxHeight; } }
        canvas.width = width; canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        callback(canvas.toDataURL(supportsWebp ? 'image/webp' : 'image/jpeg', 0.78));
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

  const handleHeroImageUpload = (e) => { if (e.target.files[0]) compressImage(e.target.files[0], 1400, 900, setHeroImg); };
  const handleBannerImageUpload = (e) => { if (e.target.files[0]) compressImage(e.target.files[0], 900, 600, setBannerImg); };
  const handleLogoUpload = (e) => { if (e.target.files[0]) compressImage(e.target.files[0], 300, 300, setLogoImg); };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      const res = await adminFetch('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({ heroImage: heroImg, heroTitleAr: titleAr, heroTitleEn: titleEn, logoImage: logoImg, promoBannerImage: bannerImg })
      });
      if (res.ok) { alert("تم تحديث الواجهة واللوجو بنجاح! 🚀🔥"); fetchSettings(); }
    } catch (err) { alert("خطأ أثناء الحفظ"); }
  };

  const [editCatId, setEditCatId] = useState(null);
  const [catName, setCatName] = useState('');
  const [catNameAr, setCatNameAr] = useState('');

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    if (!catName.trim()) return;
    try {
      const res = editCatId
        ? await adminFetch(`/api/categories/${editCatId}`, { method: 'PUT', body: JSON.stringify({ name: catName.trim(), nameAr: catNameAr.trim() }) })
        : await adminFetch('/api/categories', { method: 'POST', body: JSON.stringify({ name: catName.trim(), nameAr: catNameAr.trim() }) });
      if (res.ok) { setCatName(''); setCatNameAr(''); setEditCatId(null); fetchCategories(); }
    } catch (err) {}
  };
  const handleEditCategoryClick = (cat) => { setEditCatId(cat._id); setCatName(cat.name); setCatNameAr(cat.nameAr || ''); };
  const handleDeleteCategory = async (id) => {
    if (!window.confirm("Delete?")) return;
    try { const res = await adminFetch(`/api/categories/${id}`, { method: 'DELETE' }); if (res.ok) fetchCategories(); } catch (err) {}
  };
  const handleMoveCategory = async (index, direction) => {
    const newCategories = [...categories];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= newCategories.length) return;
    const temp = newCategories[index]; newCategories[index] = newCategories[targetIndex]; newCategories[targetIndex] = temp;
    try {
      await Promise.all(newCategories.map((cat, idx) => adminFetch(`/api/categories/${cat._id}`, { method: 'PUT', body: JSON.stringify({ order: idx }) })));
      fetchCategories();
    } catch (err) {}
  };

  const [editId, setEditId] = useState(null);
  const [name, setName] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [price, setPrice] = useState('');
  const [cost, setCost] = useState('');
  const [discount, setDiscount] = useState('');
  const [image, setImage] = useState('');
  const [description, setDescription] = useState('');
  const [descriptionAr, setDescriptionAr] = useState('');
  const [category, setCategory] = useState('');
  const [isOffer, setIsOffer] = useState(false);

  const [modifierGroups, setModifierGroups] = useState([]);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupNameAr, setNewGroupNameAr] = useState('');
  const [newGroupMin, setNewGroupMin] = useState(1);
  const [newGroupMax, setNewGroupMax] = useState(1);
  const [newOptionNames, setNewOptionNames] = useState({});
  const [newOptionNamesAr, setNewOptionNamesAr] = useState({});
  const [newOptionPrices, setNewOptionPrices] = useState({});

  const [editingGrp, setEditingGrp] = useState({ gIndex: -1, name: '', nameAr: '', min: 0, max: 0 });
  const [editingOpt, setEditingOpt] = useState({ gIndex: -1, oIndex: -1, name: '', nameAr: '', price: 0 });
  const [importFromId, setImportFromId] = useState('');

  useEffect(() => {
    if (categories.length > 0 && !category) setCategory(categories[0].name);
  }, [categories, category]);

  const handleAddGroup = () => {
    if (!newGroupName.trim()) return;
    setModifierGroups([...modifierGroups, { name: newGroupName, nameAr: newGroupNameAr.trim(), min: Number(newGroupMin), max: Number(newGroupMax), options: [] }]);
    setNewGroupName(''); setNewGroupNameAr(''); setNewGroupMin(1); setNewGroupMax(1);
  };

  const handleAddOption = (gIndex) => {
    const optName = newOptionNames[gIndex];
    const optPrice = newOptionPrices[gIndex] || 0;
    if (!optName?.trim()) return;
    const updatedGroups = [...modifierGroups];
    updatedGroups[gIndex].options.push({ name: optName, nameAr: (newOptionNamesAr[gIndex] || '').trim(), price: Number(optPrice) });
    setModifierGroups(updatedGroups);
    setNewOptionNames({ ...newOptionNames, [gIndex]: '' });
    setNewOptionNamesAr({ ...newOptionNamesAr, [gIndex]: '' });
    setNewOptionPrices({ ...newOptionPrices, [gIndex]: '' });
  };

  const handleRemoveGroup = (gIndex) => setModifierGroups(modifierGroups.filter((_, idx) => idx !== gIndex));
  const handleRemoveOption = (gIndex, oIndex) => {
    const updatedGroups = [...modifierGroups];
    updatedGroups[gIndex].options = updatedGroups[gIndex].options.filter((_, idx) => idx !== oIndex);
    setModifierGroups(updatedGroups);
  };

  const saveEditedGroup = () => {
    if (!editingGrp.name.trim()) return;
    const updated = [...modifierGroups];
    updated[editingGrp.gIndex] = { ...updated[editingGrp.gIndex], name: editingGrp.name, nameAr: editingGrp.nameAr, min: Number(editingGrp.min), max: Number(editingGrp.max) };
    setModifierGroups(updated);
    setEditingGrp({ gIndex: -1, name: '', nameAr: '', min: 0, max: 0 });
  };

  const saveEditedOption = () => {
    if (!editingOpt.name.trim()) return;
    const updated = [...modifierGroups];
    updated[editingOpt.gIndex].options[editingOpt.oIndex] = { ...updated[editingOpt.gIndex].options[editingOpt.oIndex], name: editingOpt.name, nameAr: editingOpt.nameAr, price: Number(editingOpt.price) };
    setModifierGroups(updated);
    setEditingOpt({ gIndex: -1, oIndex: -1, name: '', nameAr: '', price: 0 });
  };

  const handleImportModifiers = () => {
    if (!importFromId) return alert("اختار الصنف الأول من القائمة!");
    const sourceItem = menuItems.find(i => i._id === importFromId);
    if (sourceItem && sourceItem.modifierGroups && sourceItem.modifierGroups.length > 0) {
      setModifierGroups(JSON.parse(JSON.stringify(sourceItem.modifierGroups)));
      alert("تم استيراد الاختيارات بنجاح! 🎉");
    } else {
      alert("الصنف ده مفيهوش اختيارات متسجلة عشان تنسخها!");
    }
  };

  const handleSaveItem = async (e) => {
    e.preventDefault();
    const itemData = {
      name, nameAr, price: Number(price), cost: cost === '' ? 0 : Math.max(0, Number(cost) || 0), discount: Number(discount) || 0,
      image: image || "/item-placeholder.jpg",
      description, descriptionAr, category: category || (categories.length > 0 ? categories[0].name : 'General'),
      isOffer, modifierGroups
    };
    try {
      const res = editId
        ? await adminFetch(`/api/items/${editId}`, { method: 'PUT', body: JSON.stringify(itemData) })
        : await adminFetch('/api/items', { method: 'POST', body: JSON.stringify(itemData) });
      if (res.ok) { resetForm(); fetchItems(); alert("تم حفظ الصنف بنجاح! 🚀"); }
    } catch (err) {}
  };

  const handleEditItemClick = (item) => {
    setEditId(item._id); setName(item.name); setNameAr(item.nameAr || ''); setPrice(item.price); setCost(item.cost ?? ''); setDiscount(item.discount || '');
    setImage(item.image); setDescription(item.description || ''); setDescriptionAr(item.descriptionAr || ''); setCategory(item.category);
    setIsOffer(item.isOffer || false);

    if (item.modifierGroups && item.modifierGroups.length > 0) {
      setModifierGroups(JSON.parse(JSON.stringify(item.modifierGroups)));
    } else {
      let migratedGroups = [];
      if (item.sizes && item.sizes.length > 0) migratedGroups.push({ name: "اختر الحجم", min: 1, max: 1, options: item.sizes });
      if (item.addons && item.addons.length > 0) migratedGroups.push({ name: "الإضافات الاختيارية", min: 0, max: item.addons.length, options: item.addons });
      setModifierGroups(migratedGroups);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetForm = () => {
    setEditId(null); setName(''); setNameAr(''); setPrice(''); setCost(''); setDiscount(''); setImage(''); setDescription(''); setDescriptionAr(''); setIsOffer(false); setModifierGroups([]); setImportFromId('');
    if (categories.length > 0) setCategory(categories[0].name);
  };

  const handleDeleteItem = async (id) => {
    if (!window.confirm("Delete item?")) return;
    try { const res = await adminFetch(`/api/items/${id}`, { method: 'DELETE' }); if (res.ok) fetchItems(); } catch (err) {}
  };

  const handleToggleAvailable = async (item) => {
    try {
      const res = await adminFetch(`/api/items/${item._id}/availability`, { method: 'PUT', body: JSON.stringify({ available: item.available === false }) });
      if (res.ok) fetchItems();
    } catch (err) {}
  };

  const handleMoveItem = async (catName, index, direction) => {
    const catItems = menuItems.filter(item => item.category === catName).sort((a, b) => (a.order || 0) - (b.order || 0));
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= catItems.length) return;

    const reordered = [...catItems];
    const tmp = reordered[index]; reordered[index] = reordered[targetIndex]; reordered[targetIndex] = tmp;
    try {
      await Promise.all(reordered.map((itm, idx) => adminFetch(`/api/items/${itm._id}`, { method: 'PUT', body: JSON.stringify({ order: idx }) })));
      fetchItems();
    } catch (err) {}
  };

  const renderItemCard = (item, itemIndex, list) => (
    <div key={item._id} className="bg-[#050304] border border-[#1F0A0E] p-4 rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
      <div className="flex items-center gap-4">
        <div className="flex flex-col items-center gap-1 bg-[#100609] px-2 py-1.5 rounded-lg border border-[#1F0A0E]">
          <button type="button" onClick={() => handleMoveItem(item.category, itemIndex, 'up')} disabled={itemIndex === 0} className={`text-xs ${itemIndex === 0 ? 'text-zinc-700' : 'text-[#FFB800] hover:text-white transition'}`}>▲</button>
          <span className="text-zinc-500 font-black text-xs leading-none">{itemIndex + 1}</span>
          <button type="button" onClick={() => handleMoveItem(item.category, itemIndex, 'down')} disabled={itemIndex === list.length - 1} className={`text-xs ${itemIndex === list.length - 1 ? 'text-zinc-700' : 'text-[#FFB800] hover:text-white transition'}`}>▼</button>
        </div>
        <img src={item.image} alt="" loading="lazy" decoding="async" className="w-16 h-12 object-cover rounded-xl bg-[#100609]" />
        <div>
          <h4 className="font-bold text-white">
            {item.name}
            {item.code ? <span className="bg-zinc-700 text-zinc-200 text-xs px-2 py-0.5 rounded-lg font-black mr-2">#{item.code}</span> : null}
            {item.available === false && <span className="bg-red-600 text-white text-xs px-2 py-0.5 rounded-lg font-black mr-2">⛔ خلص</span>}
            {item.discount > 0 && <span className="bg-[#FF4500] text-white text-xs px-2.5 py-0.5 rounded-lg font-black mr-2">خصم {item.discount}%</span>}
          </h4>
          <span className="text-xs text-[#FFB800]">
            {item.discount > 0 ? `${getDiscountedPrice(item.price, item.discount)} ج (بدل ${item.price})` : `${item.price} ج`}
          </span>
        </div>
      </div>
      <div className="flex items-center gap-2 mt-3 md:mt-0 w-full md:w-auto">
        <button onClick={() => handleToggleAvailable(item)} className={`flex-1 md:flex-none px-4 py-2 rounded-xl text-xs font-black text-white ${item.available === false ? 'bg-red-600' : 'bg-green-600'}`}>
          {item.available === false ? '⛔ خلص (شغّله)' : '✅ متاح'}
        </button>
        <button onClick={() => handleEditItemClick(item)} className="flex-1 md:flex-none text-[#FFB800] bg-[#FF4500]/20 px-4 py-2 rounded-xl text-xs font-bold text-center">✏️ تعديل</button>
        <button onClick={() => handleDeleteItem(item._id)} className="flex-1 md:flex-none text-red-400 bg-red-500/10 px-4 py-2 rounded-xl text-xs font-bold text-center">✕ مسح</button>
      </div>
    </div>
  );

  return (
    <section className="px-6 py-12 max-w-5xl mx-auto min-h-[80vh] bg-[#050304] text-white">
      <div className="flex flex-wrap gap-3 justify-between items-center mb-8 border-b border-[#1A0B0E] pb-4">
        <h2 className="text-3xl font-black text-[#FFB800]">⚙️ لوحة الإدارة الذكية</h2>
        <div className="flex items-center gap-4">
          <Link className="text-zinc-400 hover:text-white underline font-bold" to="/cashier">شاشة الكاشير</Link>
          <Link className="text-zinc-400 hover:text-white underline font-bold" to="/menu">{t.menu}</Link>
          <button type="button" onClick={onLogout} className="bg-zinc-700 hover:bg-zinc-600 px-4 py-2 rounded-xl text-sm font-bold text-white">🚪 خروج</button>
        </div>
      </div>

      <StoreHoursPanel adminFetch={adminFetch} />

      <PeakHoursPanel adminFetch={adminFetch} />

      <PromoCodesPanel adminFetch={adminFetch} />

      <AuditLogPanel adminFetch={adminFetch} />

      <MarginReportPanel adminFetch={adminFetch} />

      <div className="bg-[#100609] p-8 rounded-[2.5rem] border border-[#FF4500]/40 mb-8 shadow-2xl">
        <h3 className="text-xl font-bold text-[#FFB800] mb-4">🚚 إدارة مناطق التوصيل وأسعارها</h3>
        <form onSubmit={handleAddZone} className="flex flex-col md:flex-row gap-4 mb-6">
          <input type="text" placeholder="اسم المنطقة (مثل: الشروق)" value={zoneName} onChange={(e) => setZoneName(e.target.value)} className="flex-1 bg-[#050304] border border-[#1F0A0E] rounded-2xl p-4 text-white text-sm" />
          <input type="number" placeholder="سعر التوصيل (مثل: 30)" value={zoneFee} onChange={(e) => setZoneFee(e.target.value)} className="w-full md:w-40 bg-[#050304] border border-[#1F0A0E] rounded-2xl p-4 text-white text-sm" />
          <input type="number" min="5" max="120" placeholder="وقت التوصيل بالدقائق (اختياري — 30)" value={zoneEta} onChange={(e) => setZoneEta(e.target.value.replace(/\D/g, '').slice(0, 3))} className="w-full md:w-48 bg-[#050304] border border-[#1F0A0E] rounded-2xl p-4 text-white text-sm" />
          <button type="submit" className="bg-[#FF4500] text-white font-bold px-8 py-4 rounded-2xl hover:bg-[#E03D00] transition shadow cursor-pointer">➕ إضافة</button>
        </form>
        <div className="space-y-3">
          {deliveryZones.length === 0 ? <p className="text-zinc-500 text-sm">لم يتم إضافة مناطق توصيل بعد.</p> : deliveryZones.map((zone) => (
            <div key={zone._id} className="bg-[#050304] border border-[#1F0A0E] px-5 py-3.5 rounded-2xl flex items-center justify-between text-sm">
              <span className="font-bold text-[#FFB800]">{zone.name} — <span className="text-white">{zone.fee} جنيه</span> · <span className="text-green-400">⏱️ {Number(zone.etaMinutes) || 30} دقيقة</span></span>
              <button onClick={() => handleDeleteZone(zone._id)} className="text-red-400 bg-red-500/10 px-3.5 py-1.5 rounded-xl font-bold text-xs">✕ مسح</button>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-[#100609] p-8 rounded-[2.5rem] border border-[#FF4500]/40 mb-8 shadow-2xl">
        <h3 className="text-xl font-bold text-[#FFB800] mb-4">🖼️ تحكم في لوجو الموقع وواجهة الرئيسية</h3>
        <form onSubmit={handleSaveSettings} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-[#050304] p-5 rounded-2xl border border-[#1F0A0E]">
              <label className="block text-sm text-[#FFB800] font-bold mb-2">شعار المطعم (اللوجو)</label>
              <input type="file" accept="image/*" onChange={handleLogoUpload} className="w-full bg-black border border-[#1F0A0E] rounded-xl p-2 text-white text-xs cursor-pointer mb-3" />
              {logoImg && <img src={logoImg} alt="Logo Preview" className="h-16 object-contain bg-black/50 p-2 rounded-lg border border-white/10" />}
            </div>
            <div className="bg-[#050304] p-5 rounded-2xl border border-[#1F0A0E]">
              <label className="block text-sm text-[#FFB800] font-bold mb-2">خلفية الهيدر الثابتة فوق</label>
              <input type="file" accept="image/*" onChange={handleHeroImageUpload} className="w-full bg-black border border-[#1F0A0E] rounded-xl p-2 text-white text-xs cursor-pointer mb-3" />
              {heroImg && <img src={heroImg} alt="Hero Preview" className="h-16 w-full object-cover rounded-lg border border-white/10" />}
            </div>
          </div>

          <div className="bg-[#050304] p-5 rounded-2xl border border-[#FF4500]/30">
            <label className="block text-sm text-[#FFB800] font-bold mb-2">🖼️ صورة العرض الكبيرة (البوستر)</label>
            <input type="file" accept="image/*" onChange={handleBannerImageUpload} className="w-full bg-black border border-[#1F0A0E] rounded-xl p-2 text-white text-xs cursor-pointer mb-3" />
            <div className="flex items-center gap-4">
              {bannerImg && <img src={bannerImg} alt="Banner Preview" className="h-20 w-32 object-cover rounded-xl border border-[#FF4500]" />}
              {bannerImg && <button type="button" onClick={() => setBannerImg('')} className="bg-red-500/20 text-red-400 px-4 py-2 rounded-xl text-xs font-bold border border-red-500/30">🗑️ إزالة البوستر</button>}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-zinc-300 mb-1">العنوان بالعربي 🔥</label>
              <input type="text" value={titleAr} onChange={(e) => setTitleAr(e.target.value)} className="w-full bg-[#050304] border border-[#1F0A0E] rounded-2xl p-4 text-white text-sm" placeholder="أقوى العروض 🔥" />
            </div>
            <div>
              <label className="block text-xs text-zinc-300 mb-1">العنوان بالإنجليزي ⚡</label>
              <input type="text" value={titleEn} onChange={(e) => setTitleEn(e.target.value)} className="w-full bg-[#050304] border border-[#1F0A0E] rounded-2xl p-4 text-white text-sm" placeholder="Strongest Offers ⚡" />
            </div>
          </div>
          <button type="submit" className="w-full bg-[#FF4500] text-white font-black py-4 rounded-2xl hover:bg-[#E03D00] transition shadow-lg cursor-pointer">💾 حفظ تعديلات اللوجو والواجهة وصورة العرض</button>
        </form>
      </div>

      <div className="bg-[#100609] p-8 rounded-[2.5rem] border border-[#1F0A0E] mb-8 shadow-2xl">
        <h3 className="text-xl font-bold text-[#FFB800] mb-4">{t.catManage}</h3>
        <form onSubmit={handleSaveCategory} className="flex gap-4 mb-6">
          <input type="text" placeholder="Category Name..." value={catName} onChange={(e) => setCatName(e.target.value)} className="flex-1 bg-[#050304] border border-[#1F0A0E] rounded-2xl p-4 text-white" />
          <input type="text" placeholder="اسم القسم بالعربي..." value={catNameAr} onChange={(e) => setCatNameAr(e.target.value)} className="flex-1 bg-[#050304] border border-[#1F0A0E] rounded-2xl p-4 text-white" />
          <button type="submit" className="bg-[#FF4500] text-white font-bold px-8 py-4 rounded-2xl hover:bg-[#E03D00] transition shadow">{editCatId ? t.save : t.addCat}</button>
          {editCatId && <button type="button" onClick={() => { setEditCatId(null); setCatName(''); setCatNameAr(''); }} className="bg-zinc-700 text-white px-5 rounded-2xl font-bold">{t.cancel}</button>}
        </form>
        <div className="space-y-3">
          {categories.map((cat, index) => (
            <div key={cat._id} className="bg-[#050304] border border-[#1F0A0E] px-5 py-4 rounded-2xl flex items-center justify-between">
              <div className="flex items-center gap-3"><span className="text-zinc-500 font-bold text-sm">#{index + 1}</span><span className="font-bold text-[#FFB800]">{cat.name}{cat.nameAr ? ` — ${cat.nameAr}` : ''}</span></div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => handleMoveCategory(index, 'up')} disabled={index === 0} className={`px-3 py-1.5 rounded-xl text-sm font-bold ${index === 0 ? 'bg-[#100609] text-zinc-600' : 'bg-[#180A0E] text-[#FF4500] hover:bg-[#1F0A0E]'}`}>◀</button>
                <button type="button" onClick={() => handleMoveCategory(index, 'down')} disabled={index === categories.length - 1} className={`px-3 py-1.5 rounded-xl text-sm font-bold ${index === categories.length - 1 ? 'bg-[#100609] text-zinc-600' : 'bg-[#180A0E] text-[#FF4500] hover:bg-[#1F0A0E]'}`}>▶</button>
                <button onClick={() => handleEditCategoryClick(cat)} className="text-[#FFB800] bg-[#FF4500]/20 px-3.5 py-1.5 rounded-xl text-xs font-bold">✏️</button>
                <button onClick={() => handleDeleteCategory(cat._id)} className="text-red-400 bg-red-500/10 px-3.5 py-1.5 rounded-xl text-xs font-bold">✕</button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <TalabatPricesEditor menuItems={menuItems} categories={categories} adminFetch={adminFetch} fetchItems={fetchItems} />

      <form onSubmit={handleSaveItem} className="bg-[#100609] p-8 rounded-[2.5rem] border border-[#1F0A0E] mb-8 grid grid-cols-1 md:grid-cols-2 gap-4 shadow-2xl">
        <h3 className="md:col-span-2 text-2xl font-black text-[#FFB800] mb-2 border-b border-[#1F0A0E] pb-4">{t.itemManage}</h3>
        <div><label className="block text-sm mb-2 text-zinc-300">اسم الصنف *</label><input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="w-full bg-[#050304] border border-[#1F0A0E] rounded-2xl p-4 text-white" placeholder="مثال: برجر دبل" /></div>
        <div><label className="block text-sm mb-2 text-zinc-300">اسم الصنف بالعربي</label><input type="text" value={nameAr} onChange={(e) => setNameAr(e.target.value)} className="w-full bg-[#050304] border border-[#1F0A0E] rounded-2xl p-4 text-white" placeholder="مثال: تشيزي بوم" /></div>
        <div><label className="block text-sm mb-2 text-zinc-300">السعر الأساسي *</label><input type="number" required value={price} onChange={(e) => setPrice(e.target.value)} className="w-full bg-[#050304] border border-[#1F0A0E] rounded-2xl p-4 text-white" placeholder="مثال: 150" /></div>
        <div><label className="block text-sm mb-2 text-zinc-300">التكلفة (ج) — لحساب هامش الربح</label><input type="number" value={cost} onChange={(e) => setCost(e.target.value)} className="w-full bg-[#050304] border border-[#1F0A0E] rounded-2xl p-4 text-white" placeholder="مثال: 90 (فاضي = مش متسجلة)" /></div>
        <div><label className="block text-sm mb-2 text-[#FFB800]">نسبة الخصم %</label><input type="number" placeholder="مثال: 20" value={discount} onChange={(e) => setDiscount(e.target.value)} className="w-full bg-[#050304] border border-[#FF4500]/50 rounded-2xl p-4 text-white" /></div>
        <div><label className="block text-sm mb-2 text-zinc-300">القسم *</label><select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full bg-[#050304] border border-[#1F0A0E] rounded-2xl p-4 text-white">{categories.map(cat => (<option key={cat._id} value={cat.name}>{cat.name}</option>))}</select></div>
        <div><label className="block text-sm mb-2 text-zinc-300">صورة الصنف</label><input type="file" accept="image/*" onChange={(e) => { if (e.target.files[0]) compressImage(e.target.files[0], 700, 700, setImage); }} className="w-full bg-[#050304] border border-[#1F0A0E] rounded-2xl p-1 text-white text-sm cursor-pointer" /></div>

        <div className="md:col-span-2 bg-[#050304] p-4 rounded-2xl border border-[#FF4500]/30 flex items-center gap-3">
          <input type="checkbox" id="isOfferCheck" checked={isOffer} onChange={(e) => setIsOffer(e.target.checked)} className="w-5 h-5 accent-[#FF4500] cursor-pointer" />
          <label htmlFor="isOfferCheck" className="text-[#FFB800] font-bold cursor-pointer">🔥 عرض في الصفحة الرئيسية (اجعل هذا الصنف يظهر كعرض في الواجهة)</label>
        </div>

        <div className="md:col-span-2 bg-[#050304] p-6 rounded-[2rem] border border-[#1F0A0E] mt-4">
          <h4 className="text-xl font-bold text-white mb-4">🛠️ مجموعات الاختيارات والتعديلات (Modifier Groups)</h4>

          <div className="bg-[#180A0E] p-4 rounded-2xl border border-[#FF4500]/30 mb-6 flex flex-col md:flex-row items-end gap-3">
            <div className="flex-1 w-full">
              <label className="block text-sm text-[#FFB800] font-bold mb-2">🔄 توفير للوقت: استيراد الاختيارات من صنف تاني</label>
              <select value={importFromId} onChange={(e) => setImportFromId(e.target.value)} className="w-full bg-[#050304] border border-[#1F0A0E] rounded-xl p-3 text-white text-sm cursor-pointer">
                <option value="">-- اختار صنف عشان تنسخ كل الاختيارات بتاعته --</option>
                {menuItems.filter(i => i.modifierGroups && i.modifierGroups.length > 0).map(item => (<option key={item._id} value={item._id}>{item.name}</option>))}
              </select>
            </div>
            <button type="button" onClick={handleImportModifiers} className="bg-[#FF4500] text-white px-6 py-3 rounded-xl font-bold text-sm h-[46px] hover:bg-[#E03D00] shadow-lg w-full md:w-auto">استيراد الأن</button>
          </div>

          <p className="text-zinc-400 text-sm mb-6 border-t border-[#1F0A0E] pt-4">لو الحد الأدنى (Min) = 1، المجموعة دي هتبقى إجباري على العميل. ولو (Min) = 0 هتبقى اختياري.</p>

          <div className="flex flex-wrap gap-2 mb-6 items-end bg-[#100609] p-4 rounded-2xl border border-[#1F0A0E]">
            <div className="flex-1 min-w-[200px]">
              <label className="block text-xs text-zinc-400 mb-1">اسم المجموعة (مثال: Sandwich أو بدون)</label>
              <input type="text" value={newGroupName} onChange={(e) => setNewGroupName(e.target.value)} className="w-full bg-[#050304] border border-[#1F0A0E] rounded-xl p-3 text-white text-sm" />
            </div>
            <div className="flex-1 min-w-[200px]">
              <label className="block text-xs text-zinc-400 mb-1">اسم المجموعة بالعربي</label>
              <input type="text" value={newGroupNameAr} onChange={(e) => setNewGroupNameAr(e.target.value)} className="w-full bg-[#050304] border border-[#1F0A0E] rounded-xl p-3 text-white text-sm" />
            </div>
            <div className="w-24">
              <label className="block text-xs text-[#FFB800] font-bold mb-1">الحد الأدنى (Min)</label>
              <input type="number" min="0" value={newGroupMin} onChange={(e) => setNewGroupMin(e.target.value)} className="w-full bg-[#050304] border border-[#FF4500]/50 rounded-xl p-3 text-white text-sm font-bold" />
            </div>
            <div className="w-24">
              <label className="block text-xs text-[#FFB800] font-bold mb-1">الحد الأقصى (Max)</label>
              <input type="number" min="1" value={newGroupMax} onChange={(e) => setNewGroupMax(e.target.value)} className="w-full bg-[#050304] border border-[#FF4500]/50 rounded-xl p-3 text-white text-sm font-bold" />
            </div>
            <button type="button" onClick={handleAddGroup} className="bg-zinc-800 text-white px-6 py-3 rounded-xl font-bold text-sm h-[46px] hover:bg-zinc-700 shadow-lg">➕ إضافة مجموعة</button>
          </div>

          <div className="space-y-6">
            {modifierGroups.map((group, gIndex) => (
              <div key={gIndex} className="bg-[#100609] p-5 rounded-2xl border border-[#FF4500]/20 relative mt-8">
                <div className="absolute -top-3 left-4 flex gap-2">
                  <button type="button" onClick={() => setEditingGrp({ gIndex, name: group.name, nameAr: group.nameAr || '', min: group.min, max: group.max })} className="bg-[#FFB800] text-black px-3 py-1 rounded-lg text-xs font-bold shadow-lg">✏️ تعديل المجموعة</button>
                  <button type="button" onClick={() => handleRemoveGroup(gIndex)} className="bg-red-500 text-white px-3 py-1 rounded-lg text-xs font-bold shadow-lg">🗑️ حذف المجموعة</button>
                </div>

                {editingGrp.gIndex === gIndex ? (
                  <div className="flex flex-wrap gap-2 mb-4 items-end bg-[#050304] p-3 rounded-xl border border-[#FFB800]">
                    <div className="flex-1 min-w-[150px]">
                      <label className="text-xs text-zinc-400 block mb-1">تعديل الاسم</label>
                      <input value={editingGrp.name} onChange={e => setEditingGrp({ ...editingGrp, name: e.target.value })} className="w-full bg-[#100609] border border-[#1F0A0E] rounded p-2 text-white text-sm focus:border-[#FFB800] outline-none" />
                    </div>
                    <div className="flex-1 min-w-[150px]">
                      <label className="text-xs text-zinc-400 block mb-1">الاسم بالعربي</label>
                      <input value={editingGrp.nameAr || ''} onChange={e => setEditingGrp({ ...editingGrp, nameAr: e.target.value })} className="w-full bg-[#100609] border border-[#1F0A0E] rounded p-2 text-white text-sm focus:border-[#FFB800] outline-none" />
                    </div>
                    <div className="w-16">
                      <label className="text-xs text-zinc-400 block mb-1">أدنى</label>
                      <input type="number" value={editingGrp.min} onChange={e => setEditingGrp({ ...editingGrp, min: e.target.value })} className="w-full bg-[#100609] border border-[#1F0A0E] rounded p-2 text-white text-sm text-center" />
                    </div>
                    <div className="w-16">
                      <label className="text-xs text-zinc-400 block mb-1">أقصى</label>
                      <input type="number" value={editingGrp.max} onChange={e => setEditingGrp({ ...editingGrp, max: e.target.value })} className="w-full bg-[#100609] border border-[#1F0A0E] rounded p-2 text-white text-sm text-center" />
                    </div>
                    <button type="button" onClick={saveEditedGroup} className="bg-[#25D366] text-black px-4 py-2 rounded font-bold text-sm h-[38px]">حفظ</button>
                    <button type="button" onClick={() => setEditingGrp({ gIndex: -1, name: '', nameAr: '', min: 0, max: 0 })} className="bg-zinc-700 text-white px-4 py-2 rounded font-bold text-sm h-[38px]">إلغاء</button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-3 mb-1 mt-2">
                      <h5 className="font-bold text-[#FFB800] text-lg">{group.name}{group.nameAr ? ` — ${group.nameAr}` : ''}</h5>
                      {group.min > 0 ? (
                        <span className="bg-red-500/20 text-red-400 text-xs px-2 py-0.5 rounded border border-red-500/30">إجباري</span>
                      ) : (
                        <span className="bg-zinc-800 text-zinc-400 text-xs px-2 py-0.5 rounded border border-zinc-700">اختياري</span>
                      )}
                    </div>
                    <p className="text-zinc-500 text-xs mb-4">الحد الأدنى: {group.min} | الحد الأقصى: {group.max}</p>
                  </>
                )}

                <div className="flex gap-2 mb-4 items-end border-b border-[#1F0A0E] pb-4">
                  <input type="text" placeholder="اسم الخيار الجديد (مثال: بدون جبنة)" value={newOptionNames[gIndex] || ''} onChange={(e) => setNewOptionNames({ ...newOptionNames, [gIndex]: e.target.value })} className="flex-1 bg-[#050304] border border-[#1F0A0E] rounded-xl p-2.5 text-white text-sm" />
                  <input type="text" placeholder="الخيار بالعربي (اختياري)" value={newOptionNamesAr[gIndex] || ''} onChange={(e) => setNewOptionNamesAr({ ...newOptionNamesAr, [gIndex]: e.target.value })} className="flex-1 bg-[#050304] border border-[#1F0A0E] rounded-xl p-2.5 text-white text-sm" />
                  <input type="number" placeholder="السعر الإضافي (0 لو مجاني)" value={newOptionPrices[gIndex] || ''} onChange={(e) => setNewOptionPrices({ ...newOptionPrices, [gIndex]: e.target.value })} className="w-32 bg-[#050304] border border-[#1F0A0E] rounded-xl p-2.5 text-white text-sm" />
                  <button type="button" onClick={() => handleAddOption(gIndex)} className="bg-zinc-800 text-white px-4 py-2.5 rounded-xl font-bold text-sm hover:bg-zinc-700">➕ خيار</button>
                </div>

                {group.options.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
                    {group.options.map((opt, oIndex) => (
                      <div key={oIndex} className={`px-4 py-2 rounded-xl text-sm transition-all ${editingOpt.gIndex === gIndex && editingOpt.oIndex === oIndex ? 'bg-[#100609] border border-[#FFB800]' : 'bg-[#050304] border border-[#1F0A0E] hover:border-zinc-700'}`}>
                        {editingOpt.gIndex === gIndex && editingOpt.oIndex === oIndex ? (
                          <div className="flex gap-2 items-center w-full">
                            <input value={editingOpt.name} onChange={e => setEditingOpt({ ...editingOpt, name: e.target.value })} className="flex-1 bg-black border border-[#1F0A0E] rounded p-1 text-white text-xs outline-none focus:border-[#FFB800]" placeholder="الاسم" />
                            <input value={editingOpt.nameAr || ''} onChange={e => setEditingOpt({ ...editingOpt, nameAr: e.target.value })} className="flex-1 bg-black border border-[#1F0A0E] rounded p-1 text-white text-xs outline-none focus:border-[#FFB800]" placeholder="الاسم بالعربي" />
                            <input type="number" value={editingOpt.price} onChange={e => setEditingOpt({ ...editingOpt, price: e.target.value })} className="w-16 bg-black border border-[#1F0A0E] rounded p-1 text-white text-xs outline-none focus:border-[#FFB800] text-center" placeholder="السعر" />
                            <button type="button" onClick={saveEditedOption} className="text-[#25D366] font-bold text-xs bg-[#25D366]/10 px-2 py-1 rounded">حفظ</button>
                            <button type="button" onClick={() => setEditingOpt({ gIndex: -1, oIndex: -1, name: '', nameAr: '', price: 0 })} className="text-zinc-500 font-bold text-xs bg-zinc-800 px-2 py-1 rounded">✕</button>
                          </div>
                        ) : (
                          <div className="flex justify-between items-center w-full">
                            <span className="font-medium">{opt.name}{opt.nameAr ? ` (${opt.nameAr})` : ''} {opt.price > 0 && <span className="text-[#FFB800]">(+{opt.price} ج)</span>}</span>
                            <div className="flex gap-1.5">
                              <button type="button" onClick={() => setEditingOpt({ gIndex, oIndex, name: opt.name, nameAr: opt.nameAr || '', price: opt.price })} className="text-[#FFB800] bg-[#FFB800]/10 hover:bg-[#FFB800]/20 w-7 h-7 rounded flex items-center justify-center transition">✏️</button>
                              <button type="button" onClick={() => handleRemoveOption(gIndex, oIndex)} className="text-red-400 bg-red-500/10 hover:bg-red-500/20 w-7 h-7 rounded flex items-center justify-center transition">✕</button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="md:col-span-2">
          <label className="block text-sm mb-2 text-[#FFB800] font-bold">وصف الصنف *</label>
          <textarea rows="3" value={description} onChange={(e) => setDescription(e.target.value)} className="w-full bg-[#050304] border border-[#1F0A0E] rounded-2xl p-4 text-white" placeholder="طعم ولا في الخيال..." />
        </div>
        <div className="md:col-span-2">
          <label className="block text-sm mb-2 text-[#FFB800] font-bold">وصف الصنف بالعربي</label>
          <textarea rows="3" value={descriptionAr} onChange={(e) => setDescriptionAr(e.target.value)} className="w-full bg-[#050304] border border-[#1F0A0E] rounded-2xl p-4 text-white" placeholder="مثال: عيش بريوش - لحم سماش - مخلل..." />
        </div>

        <div className="md:col-span-2 mt-4 flex gap-4">
          <button type="submit" className="flex-1 bg-[#FF4500] text-white font-bold py-4 rounded-2xl hover:bg-[#E03D00] transition shadow-lg">{editId ? t.save : t.addItem}</button>
          {editId && <button type="button" onClick={resetForm} className="bg-zinc-700 text-white px-6 rounded-2xl font-bold">{t.cancel}</button>}
        </div>
      </form>

      <TempPricePanel menuItems={menuItems} categories={categories} adminFetch={adminFetch} fetchItems={fetchItems} />
      <BulkDiscountPanel menuItems={menuItems} categories={categories} adminFetch={adminFetch} fetchItems={fetchItems} />
      <ImageOptimizerPanel menuItems={menuItems} siteSettings={siteSettings} adminFetch={adminFetch} fetchItems={fetchItems} fetchSettings={fetchSettings} />

      <div className="space-y-12 mt-12">
        <h3 className="text-2xl font-bold text-[#FFB800] border-b border-[#1A0B0E] pb-3">📋 إدارة وترتيب الأصناف حسب الأقسام</h3>
        {categories.map(cat => {
          const catItems = menuItems.filter(item => item.category === cat.name).sort((a, b) => (a.order || 0) - (b.order || 0));
          return (
            <div key={cat._id} className="bg-[#100609] border border-[#1F0A0E] rounded-[2.5rem] p-8 shadow-2xl">
              <h4 className="text-xl font-black text-[#FFB800] mb-6 border-r-4 border-[#FF4500] pr-4">📁 قسم: {cat.name} ({catItems.length} صنف)</h4>
              {catItems.length === 0 ? <p className="text-zinc-500 text-sm">لا توجد أصناف في هذا القسم حالياً.</p> : <div className="space-y-4">{catItems.map((item, itemIndex) => renderItemCard(item, itemIndex, catItems))}</div>}
            </div>
          );
        })}
      </div>
    </section>
  );
};

export const AdminDashboard = (props) => {
  const [session, setSession] = useState(readSession);
  const handleLogout = () => { clearSession(); setSession(null); };

  if (!session?.token || session.user?.role !== 'admin') {
    return <StaffLogin title="🔒 دخول لوحة الإدارة" requireAdmin onLogin={(data) => { saveSession(data); setSession(data); }} />;
  }
  return <AdminPanel {...props} token={session.token} onUnauthorized={handleLogout} onLogout={handleLogout} />;
};

export default AdminDashboard;
