import React, { useEffect, useState } from 'react';
import { TYPE_LABELS, cashSplitOf, dayCashSummary, dayLines, dayShiftSub, dayText, dayTime, fmtDT, makePrint, money, printForClosed, toLocalInput } from '../shared';
import { OpenShiftForm } from './shared';
import { PeriodReportPanel } from './PeriodReportPanel';

const DayDashboardCard = ({ authFetch, card, inp }) => {
  const [date, setDate] = useState('');
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const n = (x) => Number(x) || 0;

  const load = async (silent = false) => {
    if (!silent) setBusy(true);
    setMsg('');
    try {
      const r = await authFetch(`/api/reports/dashboard${date ? `?date=${date}` : ''}`);
      const j = await r.json().catch(() => ({}));
      if (r.ok) setD(j); else { setD(null); setMsg(j.error || 'حصل خطأ'); }
    } catch (e) { if (e.message !== 'unauthorized') setMsg('تعذر الاتصال بالسيرفر'); }
    setBusy(false);
  };
  useEffect(() => {
    load();
    const t = setInterval(() => { if (!date) load(true); }, 60000);
    return () => clearInterval(t);
  }, [date]);

  const t = d?.totals || {};
  const p = t.payments || {};
  const cashSplit = cashSplitOf(t);
  const payBoxes = [
    ['💵 كاش', cashSplit.cash],
    ['🛍️ كاش طلبات', cashSplit.talabatInDrawer],
    ['💳 فيزا', n(p.visa)],
    ['🛍️ طلبات فيزا', n(t.talabatVisa)],
    ['📱 انستا باي', n(p.instapay)],
    ['👛 محفظة', n(p.wallet)]
  ];
  const paySum = payBoxes.reduce((a, b) => a + b[1], 0);
  // مجموع طرق الدفع = الإجمالي + أجرة الأوردرات المدفوعة إلكترونياً بالكامل (العميل دفعها للمطعم، والأجرة بتطلع من الدرج كمصروف)
  const payMismatch = paySum < n(t.total) - 0.5 || paySum > n(t.total) + n(t.delivery) + 0.5;
  const avg = n(t.count) > 0 ? n(t.total) / n(t.count) : 0;
  const prevTotal = n(d?.prev?.total);
  const growth = prevTotal > 0 ? Math.round(((n(t.total) - prevTotal) / prevTotal) * 100) : null;

  return (
    <div className={card + ' space-y-4'}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h4 className="font-black text-[#FFB800] text-lg">📊 داش بورد اليوم <span className="text-xs font-bold text-zinc-400">(للأدمن فقط)</span></h4>
        <div className="flex items-center gap-2">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inp + ' !w-auto'} />
          <button type="button" disabled={busy} onClick={() => load()} className="bg-zinc-700 hover:bg-zinc-600 disabled:opacity-60 text-white px-4 py-2 rounded-xl text-sm font-black">{busy ? '...' : '🔄 تحديث'}</button>
        </div>
      </div>
      {msg && <p className="text-sm font-bold text-orange-300">{msg}</p>}
      {d && (
        <>
          <p className="text-[11px] text-zinc-500">يوم {d.day} (من 6 الصبح لـ 6 الصبح) · كل الأوردرات في كل الورديات{d.isToday ? ' · بيتحدث لوحده كل دقيقة' : ''}</p>
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-3 sm:col-span-2 rounded-2xl border border-[#FFB800]/40 bg-black/20 p-5">
              <p className="text-sm font-bold text-zinc-400">إجمالي مبيعات اليوم</p>
              <p className="text-4xl font-black text-[#FFB800] mt-1">{money(t.total)}</p>
              <p className="text-xs text-zinc-400 mt-1">
                {growth === null ? 'مفيش أرقام أمس للمقارنة' : growth === 0 ? 'زي أمس بالظبط' : (<span className={growth > 0 ? 'text-green-400 font-bold' : 'text-red-400 font-bold'}>{growth > 0 ? '▲' : '▼'} {Math.abs(growth)}% {growth > 0 ? 'أكتر' : 'أقل'} من أمس ({money(prevTotal)})</span>)}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/20 p-4 text-center flex flex-col justify-center">
              <p className="text-xs font-bold text-zinc-400">الأوردرات</p>
              <p className="text-3xl font-black text-white">{n(t.count)}</p>
              <p className="text-[11px] text-zinc-400">متوسط {money(avg)}</p>
            </div>
          </div>

          <div>
            <p className="text-sm font-black text-white mb-2">طرق الدفع</p>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
              {payBoxes.map(([label, v]) => (
                <div key={label} className="rounded-xl border border-white/10 bg-black/20 px-3 py-2.5">
                  <p className="text-[11px] font-bold text-zinc-400">{label}</p>
                  <p className="text-lg font-black text-white">{money(v)}</p>
                </div>
              ))}
            </div>
            {payMismatch && <p className="text-[11px] text-orange-300 mt-1">⚠️ مجموع طرق الدفع ({money(paySum)}) مختلف عن إجمالي اليوم، في طريقة دفع مش متسجلة.</p>}
          </div>

          <div className="flex flex-wrap gap-2 text-xs font-bold">
            <span className="rounded-full border border-white/10 bg-black/20 px-3 py-1.5 text-zinc-300">🛵 رسوم توصيل: <span className="text-white">{money(t.delivery)}</span></span>
            <span className="rounded-full border border-white/10 bg-black/20 px-3 py-1.5 text-zinc-300">🏷️ خصومات: <span className="text-orange-300">{money(t.discounts)}</span></span>
            <span className="rounded-full border border-white/10 bg-black/20 px-3 py-1.5 text-zinc-300">✖ ملغي ({n(t.cancelled)}): <span className="text-red-300">{money(t.cancelledTotal)}</span></span>
            {n(t.expensesTotal) > 0 && <span className="rounded-full border border-white/10 bg-black/20 px-3 py-1.5 text-zinc-300">💸 مصروفات الدرج: <span className="text-red-300">{money(t.expensesTotal)}</span></span>}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="rounded-xl border border-white/10 bg-black/20 p-3">
              <p className="text-sm font-black text-white mb-1">📦 حسب نوع الأوردر</p>
              {Object.keys(d.byType || {}).length === 0 ? <p className="text-xs text-zinc-500">لسه مفيش أوردرات.</p> : Object.entries(d.byType).map(([k, v]) => (
                <div key={k} className="flex justify-between text-sm py-1 border-b border-white/5 last:border-0"><span className="text-zinc-300">{TYPE_LABELS[k] || k} ({v.count})</span><span className="font-bold text-white">{money(v.total)}</span></div>
              ))}
            </div>
            <div className="rounded-xl border border-white/10 bg-black/20 p-3">
              <p className="text-sm font-black text-white mb-1">👥 حسب الكاشير</p>
              {Object.keys(d.byCashier || {}).length === 0 ? <p className="text-xs text-zinc-500">لسه مفيش أوردرات.</p> : Object.entries(d.byCashier).map(([k, v]) => (
                <div key={k} className="flex justify-between text-sm py-1 border-b border-white/5 last:border-0"><span className="text-zinc-300">{k} ({v.count})</span><span className="font-bold text-white">{money(v.total)}</span></div>
              ))}
            </div>
            <div className="rounded-xl border border-white/10 bg-black/20 p-3">
              <p className="text-sm font-black text-white mb-1">🔥 الأكتر مبيعاً</p>
              {(d.topItems || []).length === 0 ? <p className="text-xs text-zinc-500">لسه مفيش مبيعات.</p> : d.topItems.map((it) => (
                <div key={it.name} className="flex justify-between text-sm py-1 border-b border-white/5 last:border-0"><span className="text-zinc-300">{it.name}</span><span className="font-bold text-white">× {it.qty}</span></div>
              ))}
            </div>
          </div>
          {d.isToday && (d.openShifts || []).length > 0 && <p className="text-xs text-zinc-400">🟢 ورديات مفتوحة دلوقتي: {d.openShifts.map((s) => `${s.openedBy} (من ${dayTime(s.openedAt)})`).join(' · ')}</p>}
        </>
      )}
    </div>
  );
};

const DayReportCard = ({ authFetch, isAdmin, requestPrint, card, inp }) => {
  const [date, setDate] = useState('');
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const load = async () => {
    setBusy(true); setMsg('');
    let result = null;
    try {
      const r = await authFetch(`/api/reports/day${isAdmin && date ? `?date=${date}` : ''}`);
      const d = await r.json().catch(() => ({}));
      if (r.ok) { setData(d); result = d; } else { setData(null); setMsg(d.error || 'حصل خطأ'); }
    } catch (e) { if (e.message !== 'unauthorized') setMsg('تعذر الاتصال بالسيرفر'); }
    setBusy(false);
    return result;
  };
  const printIt = async () => {
    const d = await load();
    if (!d) return;
    if ((d.shifts || []).length === 0) return setMsg('مفيش ورديات في اليوم ده');
    requestPrint({ title: 'تقرير اليوم', day: d, createdAt: new Date().toISOString() }, 'day');
  };
  const copyIt = async () => {
    const d = await load();
    if (!d) return;
    const text = dayText(d);
    try { await navigator.clipboard.writeText(text); setMsg('✅ اتنسخ، الصقه في الجروب'); }
    catch (e) { window.prompt('انسخ التقرير:', text); }
  };

  const box = (key, title, sub, lines, gold) => (
    <div key={key} className={`bg-[#050304] border border-[#1F0A0E] rounded-xl p-4 ${gold ? 'border-2 !border-[#FFB800]' : ''}`}>
      <p className="font-black text-white text-base">{title}</p>
      {sub && <p className="text-[11px] text-zinc-400 mb-2">{sub}</p>}
      {lines.map(([a, b], i) => (
        <div key={i} className={`flex justify-between gap-2 py-1 text-sm border-b border-white/5 last:border-0 ${i === 1 ? 'font-black text-[#FFB800]' : 'text-zinc-300'}`}><span>{a}</span><span className="font-bold text-white">{b}</span></div>
      ))}
    </div>
  );

  return (
    <div className={card + ' space-y-4'}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h4 className="font-black text-[#FFB800] text-lg">📅 تقرير اليوم (كل الشيفتات)</h4>
        {isAdmin && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-zinc-400">اليوم (فاضي = النهارده)</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inp + ' !w-auto'} />
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={load} className="bg-zinc-700 hover:bg-zinc-600 disabled:opacity-60 text-white px-4 py-2.5 rounded-xl text-sm font-black">{busy ? '...' : '👁️ عرض'}</button>
        <button type="button" disabled={busy} onClick={printIt} className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white px-4 py-2.5 rounded-xl text-sm font-black">🖨️ طباعة تقرير اليوم</button>
        <button type="button" disabled={busy} onClick={copyIt} className="bg-green-600 hover:bg-green-700 disabled:opacity-60 text-white px-4 py-2.5 rounded-xl text-sm font-black">📋 نسخ للجروب</button>
      </div>
      <p className="text-[11px] text-zinc-500">إجمالي اليوم بيتحسب من كل أوردرات اليوم (من 6 الصبح لـ 6 الصبح)، وتحته تفصيل كل وردية. لو وردية لسه مفتوحة بتاخد أرقامها لحد دلوقتي.</p>
      {msg && <p className="text-sm font-bold text-orange-300">{msg}</p>}
      {data && data.outside && <p className="text-sm font-bold text-orange-300 bg-orange-500/10 border border-orange-500/30 rounded-xl p-3">⚠️ في {data.outside.count} أوردر بقيمة {money(data.outside.total)} اتعملوا في اليوم ده من غير ما يتحسبوا على أي وردية (مثلاً أوردر اتسلّم والكاشير مش فاتح وردية). هما محسوبين في إجمالي اليوم تحت.</p>}
      {data && ((data.shifts || []).length === 0 ? (
        <p className="text-zinc-500 text-sm">مفيش ورديات في يوم {data.day}.</p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {data.shifts.map((s) => box(s.id, s.label, dayShiftSub(s), dayLines(s, true), false))}
          {box('total', `إجمالي اليوم ${data.day}`, `${data.shifts.length} ورديات`, [...dayLines(data.totals || {}, false), ['صافي كاش الشيفتين', money(dayCashSummary(data).net)], ['المتوقع في الدرج آخر اليوم', money(dayCashSummary(data).last)]], true)}
        </div>
      ))}
    </div>
  );
};

// محاسبة السائقين لكل طلعة: رصيد لحظي لكل سائق، وزر «تحاسب» يعرض
// أوردراته من آخر تحاسب والصافي قبل التأكيد. التأكيد متفائل: الرصيد
// بيتصفّر على الشاشة فورًا والحفظ وراه، ولو فشل بيرجع زي ما كان.
const DriverSettleCard = ({ authFetch, isAdmin, shiftOpen, refreshShift, card }) => {
  const [drivers, setDrivers] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [msg, setMsg] = useState('');
  const [modal, setModal] = useState(null); // { driverName, orders }
  const [picked, setPicked] = useState({});
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState([]);

  const load = async () => {
    try {
      const r = await authFetch('/api/driver-settlements/balances');
      const j = await r.json().catch(() => ({}));
      if (r.ok && Array.isArray(j.drivers)) setDrivers(j.drivers);
    } catch (e) {}
    setLoaded(true);
  };
  const loadHistory = async () => {
    if (!isAdmin) return;
    try {
      const r = await authFetch('/api/driver-settlements/history?limit=50');
      const j = await r.json().catch(() => ({}));
      if (r.ok && Array.isArray(j.settlements)) setHistory(j.settlements);
    } catch (e) {}
  };
  useEffect(() => {
    load(); loadHistory();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openSettle = (d) => {
    const all = {};
    (d.orders || []).forEach((o) => { all[o.id] = true; });
    setPicked(all);
    setMsg('');
    setModal(d);
  };
  const pickedOrders = modal ? (modal.orders || []).filter((o) => picked[o.id]) : [];
  const totals = pickedOrders.reduce((a, o) => ({
    cashToReturn: a.cashToReturn + (Number(o.cashToReturn) || 0),
    alreadyReceived: a.alreadyReceived + (Number(o.alreadyReceived) || 0),
    feesOwed: a.feesOwed + (Number(o.feesOwed) || 0)
  }), { cashToReturn: 0, alreadyReceived: 0, feesOwed: 0 });
  const net = Math.round((totals.cashToReturn - totals.feesOwed) * 100) / 100;
  const netText = (n) => n > 0 ? `يُسلّم ${money(n)}` : n < 0 ? `يستلم ${money(-n)}` : 'الصافي صفر';

  const confirmSettle = async () => {
    if (!modal || busy || pickedOrders.length === 0) return;
    const driverName = modal.driverName;
    const orderIds = pickedOrders.map((o) => o.id);
    const prev = drivers;
    setBusy(true);
    setModal(null);
    // متفائل: شيل الأوردرات المتحاسبة من الرصيد فورًا
    setDrivers((list) => list.map((d) => {
      if (d.driverName !== driverName) return d;
      const orders = (d.orders || []).filter((o) => !orderIds.includes(o.id));
      const cashToReturn = orders.reduce((a, o) => a + (Number(o.cashToReturn) || 0), 0);
      const feesOwed = orders.reduce((a, o) => a + (Number(o.feesOwed) || 0), 0);
      return { ...d, orders, count: orders.length, cashToReturn, feesOwed, net: Math.round((cashToReturn - feesOwed) * 100) / 100 };
    }));
    try {
      const r = await authFetch('/api/driver-settlements/settle', { method: 'POST', body: JSON.stringify({ driverName, orderIds }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setDrivers(prev); setMsg(j.error || 'حصل خطأ، لم تتم المحاسبة'); load(); }
      else {
        setMsg(`✅ تم تحاسب ${driverName}: ${netText(Number(j.settlement?.net) || 0)}`);
        load(); loadHistory();
        if (refreshShift) refreshShift();
      }
    } catch (e) {
      setDrivers(prev);
      setMsg('تعذر الاتصال بالسيرفر، لم تتم المحاسبة');
      load();
    }
    setBusy(false);
  };

  useEffect(() => {
    if (!modal) return;
    const onKey = (e) => { if (e.key === 'Enter') { e.preventDefault(); confirmSettle(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modal, picked, busy]);

  return (
    <div className={card + ' space-y-3'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-black text-[#FFB800] text-lg">🛵 محاسبة السائقين (كل طلعة)</h4>
        <button type="button" onClick={() => { load(); loadHistory(); }} className="bg-zinc-700 text-white px-3 py-1.5 rounded-xl text-xs font-black">🔄 تحديث</button>
      </div>
      <p className="text-[11px] text-zinc-500">كل سائق يتحاسب أول ما يرجع من الطلعة، مش آخر الوردية. الكاش: يرجّع قيمة الأكل وأجرته معاه. فيزا/إنستاباي/محفظة وطلبات فيزا: أجرته مستحقة له من الدرج. الصافي بيجمع الطلعة كلها.</p>
      {msg && <p className="text-sm font-bold text-orange-300">{msg}</p>}
      {!shiftOpen && <p className="text-[12px] text-orange-300 font-bold">افتح وردية أولًا عشان التحاسب يتسجل عليها.</p>}
      {loaded && drivers.length === 0 && <p className="text-zinc-500 text-sm">لا توجد أسماء سائقين مسجلة بعد{isAdmin ? ' — أضف الأسماء من قسم «أسماء السائقين» بالأعلى' : ' — يرجى إبلاغ المدير لإضافة الأسماء'}.</p>}
      <div className="space-y-2">
        {drivers.map((d) => (
          <div key={d.driverName} className="flex flex-wrap items-center gap-3 bg-[#050304] border border-[#1F0A0E] rounded-xl px-4 py-3">
            <div className="flex-1 min-w-[160px]">
              <p className="font-black text-white">{d.driverName} <span className="text-zinc-500 text-xs font-bold">({d.count} أوردر من آخر تحاسب)</span></p>
              <p className="text-[11px] text-zinc-400">نقدية تُسلَّم: {money(d.cashToReturn)} · أجور مستحقة: {money(d.feesOwed)}{Number(d.alreadyReceived) > 0 ? ` · مستلم قبل كده: ${money(d.alreadyReceived)}` : ''}</p>
            </div>
            <span className={`font-black ${Number(d.net) > 0 ? 'text-green-400' : Number(d.net) < 0 ? 'text-orange-300' : 'text-zinc-400'}`}>{netText(Number(d.net) || 0)}</span>
            <button type="button" disabled={!shiftOpen || busy || d.count === 0} onClick={() => openSettle(d)} className="bg-[#FF4500] hover:bg-[#E03D00] disabled:opacity-40 disabled:cursor-not-allowed text-white px-5 py-2.5 rounded-xl text-sm font-black">تحاسب</button>
          </div>
        ))}
      </div>

      {isAdmin && history.length > 0 && (
        <details className="border-t border-[#1F0A0E] pt-3">
          <summary className="cursor-pointer font-black text-[#FFB800] text-sm">📜 سجل محاسبات السائقين (للمدير)</summary>
          <div className="space-y-2 mt-3 max-h-80 overflow-y-auto">
            {history.map((h) => (
              <div key={h.id} className="bg-[#050304] border border-[#1F0A0E] rounded-xl px-3 py-2 text-xs">
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="font-black text-white">{h.driverName}</span>
                  <span className="text-zinc-400">{fmtDT(h.at)} · بواسطة {h.by}</span>
                  <span className="font-black text-[#FFB800]">{netText(Number(h.net) || 0)}</span>
                </div>
                <p className="text-zinc-400 mt-1">نقدية: {money(h.cashToReturn)}{Number(h.alreadyReceived) > 0 ? ` + مستلم ${money(h.alreadyReceived)}` : ''} · أجور: {money(h.feesOwed)} · أوردرات: {(h.orders || []).map((o) => `#${o.receiptNo || o.orderId}`).join('، ')}</p>
              </div>
            ))}
          </div>
        </details>
      )}

      {modal && (
        <div className="fixed inset-0 z-[130] bg-black/75 flex items-center justify-center p-4" onClick={() => !busy && setModal(null)}>
          <div dir="rtl" className="bg-[#100609] border border-[#FF4500]/60 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-xl font-black text-[#FFB800]">🛵 تحاسب السائق: {modal.driverName}</h3>
            <p className="text-xs text-zinc-400 font-bold">أوردرات من آخر تحاسب. ألغِ تحديد أي أوردر لسه ما رجعش بيه، وهيبقى للطلعة الجاية.</p>
            <div className="space-y-2">
              {(modal.orders || []).map((o) => (
                <label key={o.id} className="flex items-start gap-3 bg-[#050304] border border-[#1F0A0E] rounded-xl px-3 py-2.5 cursor-pointer">
                  <input type="checkbox" checked={!!picked[o.id]} onChange={(e) => setPicked({ ...picked, [o.id]: e.target.checked })} className="mt-1 w-5 h-5 accent-[#FF4500]" />
                  <span className="flex-1 text-sm">
                    <span className="font-black text-white">#{o.receiptNo || o.orderId}</span>
                    <span className="text-zinc-400 text-xs"> · {o.typeLabel}{o.talabatNo ? ` (${o.talabatNo})` : ''} · {o.payment} · الإجمالي {money(o.grandTotal)} · الأجرة {money(o.fee)}{o.outForDelivery ? ' · مع السائق' : ''}</span>
                    <span className="block text-xs font-bold mt-0.5">
                      {Number(o.cashToReturn) > 0 && <span className="text-green-400">يُسلّم نقدية {money(o.cashToReturn)} </span>}
                      {Number(o.alreadyReceived) > 0 && <span className="text-zinc-400">نقدية مستلمة {money(o.alreadyReceived)} </span>}
                      {Number(o.feesOwed) > 0 && <span className="text-orange-300">أجرة مستحقة {money(o.feesOwed)}</span>}
                      {Number(o.cashToReturn) === 0 && Number(o.alreadyReceived) === 0 && Number(o.feesOwed) === 0 && <span className="text-zinc-400">لا نقدية ولا أجرة مستحقة</span>}
                    </span>
                  </span>
                </label>
              ))}
            </div>
            <div className="bg-[#050304] border border-[#1F0A0E] rounded-xl p-4 space-y-1.5 text-sm">
              <div className="flex justify-between"><span className="text-zinc-400">نقدية تُسلَّم للكاشير</span><span className="font-black text-green-400">{money(totals.cashToReturn)}</span></div>
              {totals.alreadyReceived > 0 && <div className="flex justify-between"><span className="text-zinc-400">نقدية مستلمة قبل التحاسب</span><span className="font-bold text-zinc-300">{money(totals.alreadyReceived)}</span></div>}
              <div className="flex justify-between"><span className="text-zinc-400">أجور مستحقة للسائق</span><span className="font-black text-orange-300">{money(totals.feesOwed)}</span></div>
              <div className="flex justify-between border-t border-[#1F0A0E] pt-2 text-base"><span className="font-black text-white">الصافي</span><span className="font-black text-[#FFB800]">{netText(net)}</span></div>
            </div>
            <div className="flex gap-3">
              <button type="button" disabled={busy || pickedOrders.length === 0} onClick={confirmSettle} className="flex-1 bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white font-black py-3 rounded-xl">{busy ? 'جارٍ التحاسب...' : `تأكيد التحاسب — ${netText(net)}`}</button>
              <button type="button" disabled={busy} onClick={() => setModal(null)} className="px-5 bg-zinc-700 text-white font-bold rounded-xl">رجوع</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const ShiftPanel = ({ authFetch, isAdmin, shiftData, refreshShift, closedShifts, refreshClosed, requestPrint, activeCount }) => {
  const shift = shiftData?.shift;
  const rep = shiftData?.report;

  const [mv, setMv] = useState({ type: 'out', kind: 'expense', amount: '', reason: '', recipient: '' });
  const [staffNames, setStaffNames] = useState([]);
  const [newStaffName, setNewStaffName] = useState('');
  useEffect(() => { authFetch('/api/staff-names').then(r => r.json()).then(j => setStaffNames(Array.isArray(j.staffNames) ? j.staffNames : [])).catch(() => {}); }, []);
  const saveStaffNames = async (names) => {
    const prev = staffNames;
    setStaffNames(names); // يظهر فورًا، والحفظ وراه في الخلفية
    try {
      const r = await authFetch('/api/staff-names', { method: 'PUT', body: JSON.stringify({ staffNames: names }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setStaffNames(prev); alert(j.error || 'حصل خطأ'); }
    } catch (e) { setStaffNames(prev); alert('تعذر الاتصال بالسيرفر، جرّب تاني'); }
  };
  const [driverNames, setDriverNames] = useState([]);
  const [newDriverName, setNewDriverName] = useState('');
  useEffect(() => { authFetch('/api/driver-names').then(r => r.json()).then(j => setDriverNames(Array.isArray(j.driverNames) ? j.driverNames : [])).catch(() => {}); }, []);
  const saveDriverNames = async (names) => {
    const prev = driverNames;
    setDriverNames(names); // يظهر فورًا، والحفظ وراه في الخلفية
    try {
      const r = await authFetch('/api/driver-names', { method: 'PUT', body: JSON.stringify({ driverNames: names }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setDriverNames(prev); alert(j.error || 'حصل خطأ'); }
    } catch (e) { setDriverNames(prev); alert('تعذر الاتصال بالسيرفر، جرّب تاني'); }
  };
  const [closeOpen, setCloseOpen] = useState(false);
  const [notes, setNotes] = useState('');
  // علم مشغول منفصل لكل إجراء عشان إجراء ميمنعش أو يكرر إجراء تاني
  const [mvBusy, setMvBusy] = useState(false);
  const [closeBusy, setCloseBusy] = useState(false);


  const defRange = () => {
    const n = new Date(); const f = new Date(n); f.setHours(6, 0, 0, 0);
    if (n < f) f.setDate(f.getDate() - 1);
    return [toLocalInput(f), toLocalInput(new Date(f.getTime() + 24 * 3600 * 1000))];
  };
  const [rangeFrom, setRangeFrom] = useState(() => defRange()[0]);
  const [rangeTo, setRangeTo] = useState(() => defRange()[1]);
  const [rangeRep, setRangeRep] = useState(null);
  const [rangeBusy, setRangeBusy] = useState(false);

  const inp = 'w-full bg-[#050304] border border-[#1F0A0E] rounded-xl px-3 py-2 text-white text-sm';
  const card = 'bg-[#100609] border border-[#1F0A0E] rounded-2xl p-5';
  const pays = rep?.payments || {};
  const num = (v) => Number(v) || 0;

  const addMovement = async () => {
    if (mvBusy) return;
    const amount = Number(mv.amount);
    const isAdvance = mv.type === 'out' && mv.kind === 'advance';
    const recipient = (mv.recipient || '').trim();
    if (!(amount > 0)) return alert('اكتب مبلغ صحيح');
    if (isAdvance && !staffNames.includes(recipient)) return alert(staffNames.length ? 'يرجى اختيار اسم الموظف المستلم للسلفة' : 'لا توجد أسماء موظفين مسجلة بعد — يرجى إضافتها أولًا');
    const note = mv.reason.trim();
    if (!isAdvance && note.length < 2) return alert('اكتب السبب');
    if (!isAdvance && mv.type === 'out' && (/سلف/.test(note) || staffNames.some(n => note.includes(n)))) return alert('هذه سلفة، يرجى تسجيلها من قسم السلف واختيار اسم الموظف');
    // السبب بيتكتب فيه اسم اللي خد السلفة عشان يظهر في كل التقارير القديمة والجديدة
    const reason = isAdvance ? (note ? `سلفة ${recipient} — ${note}` : `سلفة: ${recipient}`) : note;
    setMvBusy(true);
    try {
      const r = await authFetch('/api/shifts/movement', { method: 'POST', body: JSON.stringify({ type: mv.type, amount, reason, category: isAdvance ? 'advance' : 'cash_movement', recipient: isAdvance ? recipient : '' }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) alert(d.error || 'حصل خطأ'); else { setMv({ type: mv.type, kind: mv.kind, amount: '', reason: '', recipient: '' }); await refreshShift(); }
    } catch (e) {}
    setMvBusy(false);
  };

  // طباعة ملخص المبيعات (Net Sales) من غير تقفيل — متاحة للكاشير والأدمن
  const printNet = () => {
    if (!rep) return;
    requestPrint(makePrint('تقرير الوردية (X) - لحظي', rep, { expectedCash: rep.expectedCash }), 'report');
  };

  // جرد المطبخ (كميات بس، من غير أي فلوس) — للوردية المفتوحة لحد دلوقتي، من غير تقفيل
  const printKitchen = () => {
    if (!rep) return;
    requestPrint(makePrint('جرد مطبخ — نيت سيلز (لحظي)', rep, { status: 'open' }), 'kitchen-summary');
  };

  const doClose = async () => {
    if (closeBusy) return;
    setCloseBusy(true);
    try {
      const r = await authFetch('/api/shifts/close', { method: 'POST', body: JSON.stringify({ notes: notes.trim() }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        alert(d.error || 'حصل خطأ أثناء تقفيل الوردية');
      } else {
        const closedReport = d.report || d.reportSnapshot || rep || {};
        const netSales = Number(closedReport.grossSales ?? closedReport.total ?? d.total ?? 0);
        const closedMeta = { closedBy: d.closedBy || '', closedAt: d.closedAt || new Date().toISOString(), expectedCash: d.expectedCash ?? closedReport.expectedCash, notes: d.notes };
        // ورقتين: تقرير تقفيل الكاشير (Z) ثم تقرير المطبخ (الأصناف والكميات)
        requestPrint(makePrint('تقرير تقفيل الوردية (Z)', closedReport, closedMeta), 'report');
        requestPrint(makePrint('تقرير المطبخ - جرد الوردية', closedReport, closedMeta), 'kitchen-summary');
        setCloseOpen(false);
        alert(`تم تقفيل الوردية\nإجمالي المبيعات: ${money(netSales)}`);
        setNotes('');
        await refreshShift(); await refreshClosed();
      }
    } catch (e) {
      alert('تعذر الاتصال بالسيرفر. جرّب مرة تانية.');
    }
    setCloseBusy(false);
  };

  const loadRange = async () => {
    setRangeBusy(true); setRangeRep(null);
    try {
      const q = `from=${encodeURIComponent(new Date(rangeFrom).toISOString())}&to=${encodeURIComponent(new Date(rangeTo).toISOString())}`;
      const r = await authFetch(`/api/reports/range?${q}`);
      const d = await r.json().catch(() => ({}));
      if (!r.ok) alert(d.error || 'حصل خطأ'); else setRangeRep(d);
    } catch (e) {}
    setRangeBusy(false);
  };

  const kpi = (label, value, extra = '') => (
    <div className={`bg-[#100609] border border-[#1F0A0E] rounded-xl px-4 py-3 ${extra}`}>
      <p className="text-xs text-zinc-400 font-bold">{label}</p>
      <p className="text-xl font-black text-[#FFB800] mt-1">{value}</p>
    </div>
  );

  const payRow = (label, value, sub = false) => (
    <div className={`flex justify-between items-center py-2 border-b border-[#1F0A0E] last:border-0 ${sub ? 'pr-4 text-xs text-zinc-400' : 'text-sm'}`}>
      <span className={sub ? '' : 'text-zinc-200 font-bold'}>{label}</span>
      <span className={sub ? '' : 'font-black text-white'}>{money(value)}</span>
    </div>
  );

  const expected = num(rep?.expectedCash);
  const cashSplit = cashSplitOf(rep || {});
  const talabatVisa = num(rep?.talabatVisa);

  const staffBox = isAdmin ? (
    <div className="max-w-md mx-auto bg-[#100609] border border-[#1F0A0E] rounded-2xl p-4 space-y-2">
      <p className="text-sm text-[#FFB800] font-black">👥 أسماء الموظفين (للسلف فقط)</p>
      <div className="flex flex-wrap gap-1.5">{staffNames.map(n => <span key={n} className="px-2 py-1 rounded-lg bg-zinc-800 text-zinc-200 text-[11px] font-bold">{n} <button type="button" onClick={() => saveStaffNames(staffNames.filter(x => x !== n))} className="text-red-400">✕</button></span>)}</div>
      <div className="flex gap-2">
        <input value={newStaffName} onChange={(e) => setNewStaffName(e.target.value)} placeholder="اسم جديد" className={inp} />
        <button type="button" onClick={() => { const n = newStaffName.trim(); if (n.length >= 2 && !staffNames.includes(n)) { saveStaffNames([...staffNames, n]); setNewStaffName(''); } }} className="bg-zinc-700 text-white px-3 rounded-lg text-xs font-black shrink-0">إضافة</button>
      </div>
    </div>
  ) : null;

  const driverBox = isAdmin ? (
    <div className="max-w-md mx-auto bg-[#100609] border border-[#1F0A0E] rounded-2xl p-4 space-y-2">
      <p className="text-sm text-[#FFB800] font-black">🛵 أسماء السائقين (لمحاسبة كل طلعة)</p>
      <div className="flex flex-wrap gap-1.5">{driverNames.map(n => <span key={n} className="px-2 py-1 rounded-lg bg-zinc-800 text-zinc-200 text-[11px] font-bold">{n} <button type="button" onClick={() => saveDriverNames(driverNames.filter(x => x !== n))} className="text-red-400">✕</button></span>)}</div>
      <div className="flex gap-2">
        <input value={newDriverName} onChange={(e) => setNewDriverName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { const n = newDriverName.trim(); if (n.length >= 2 && !driverNames.includes(n)) { saveDriverNames([...driverNames, n]); setNewDriverName(''); } } }} placeholder="اسم سائق جديد" className={inp} />
        <button type="button" onClick={() => { const n = newDriverName.trim(); if (n.length >= 2 && !driverNames.includes(n)) { saveDriverNames([...driverNames, n]); setNewDriverName(''); } }} className="bg-zinc-700 text-white px-3 rounded-lg text-xs font-black shrink-0">إضافة</button>
      </div>
      {driverNames.length === 0 && <p className="text-[11px] text-orange-300 font-bold">أضف أسماء السائقين هنا أولًا، وبعدها اختيار السائق في كل أوردر توصيل هيبقى من القائمة دي.</p>}
    </div>
  ) : null;

  return (
    <div className="space-y-5">
      {staffBox}
      {driverBox}
      <DriverSettleCard authFetch={authFetch} isAdmin={isAdmin} shiftOpen={!!shift} refreshShift={refreshShift} card={card} />
      {!shift ? (
        <div className="max-w-md mx-auto bg-[#100609] border border-[#FF4500]/50 rounded-2xl p-6 space-y-4">
          <h3 className="text-xl font-black text-[#FFB800] text-center">🕒 مفيش وردية مفتوحة</h3>
          <p className="text-zinc-400 text-sm text-center">افتح وردية عشان تقدر تبيع من الكاشير ويتحسب الدرج والتقارير.</p>
          <OpenShiftForm authFetch={authFetch} onDone={async () => { await refreshShift(); await refreshClosed(); }} pendingHandover={shiftData?.pendingHandover || null} />
        </div>
      ) : (
        <>
          {/* الشريط العلوي: حالة الوردية + الأزرار */}
          <div className="bg-[#100609] border border-green-600/50 rounded-2xl p-4 md:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-black text-green-400 text-lg">🟢 وردية مفتوحة</p>
                <p className="text-zinc-300 text-sm mt-1">فتحها <strong className="text-white">{shift.openedBy}</strong> · {fmtDT(shift.openedAt)}{` · افتتاح ${money(shift.openingCash)}`}</p>
              </div>
              <button type="button" onClick={refreshShift} className="bg-zinc-700 text-white px-4 py-2 rounded-xl text-sm font-bold">🔄 تحديث</button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button type="button" onClick={printNet} disabled={!rep} className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white py-3 rounded-xl font-black text-sm">🖨️ اطبع ملخص المبيعات<span className="block text-[11px] font-bold text-blue-100">من غير ما تقفل الوردية</span></button>
              <button type="button" onClick={printKitchen} disabled={!rep} className="col-span-2 bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white py-3 rounded-xl font-black text-sm">🍳 🖨️ جرد المطبخ<span className="block text-[11px] font-bold text-green-100">كميات بس من غير فلوس — لحد دلوقتي، من غير تقفيل</span></button>
              <button type="button" onClick={() => setCloseOpen(true)} className="bg-red-600 hover:bg-red-700 text-white py-3 rounded-xl font-black text-sm">🔒 تقفيل الوردية<span className="block text-[11px] font-bold text-red-100">وطباعة تقرير الوردية</span></button>
            </div>
          </div>

          {rep && (
            <>
              {/* الرقم الأهم: صافي المبيعات */}
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2 bg-[#100609] border border-[#FFB800]/40 rounded-2xl p-5">
                  <p className="text-sm text-zinc-400 font-bold">إجمالي المبيعات (بعد الخصم)</p>
                  <p className="text-4xl font-black text-[#FFB800] mt-1">{money(rep.grossSales ?? rep.total)}</p>
                  <p className="text-[11px] text-zinc-500 mt-1">من غير رسوم التوصيل (بتروح للسواق)، بعد الخصم، من غير الملغي. المصروفات بتتخصم من كاش الدرج مش من المبيعات.</p>
                </div>
                <div className="bg-[#100609] border border-[#1F0A0E] rounded-2xl p-5 flex flex-col justify-center text-center">
                  <p className="text-sm text-zinc-400 font-bold">الأوردرات</p>
                  <p className="text-4xl font-black text-white mt-1">{rep.count}</p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 text-xs font-bold">
                <span className="bg-[#100609] border border-[#1F0A0E] rounded-full px-3 py-1.5 text-zinc-300">🛵 رسوم توصيل: <span className="text-white">{money(rep.delivery)}</span></span>
                <span className="bg-[#100609] border border-[#1F0A0E] rounded-full px-3 py-1.5 text-zinc-300">🏷️ خصومات: <span className="text-orange-300">{money(rep.discounts)}</span></span>
                <span className="bg-[#100609] border border-[#1F0A0E] rounded-full px-3 py-1.5 text-zinc-300">✖ ملغي ({rep.cancelled}): <span className="text-red-300">{money(rep.cancelledTotal)}</span></span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* المبيعات حسب طريقة الدفع */}
                <div className={card}>
                  <h4 className="font-black text-[#FFB800] text-lg mb-2">💳 المبيعات حسب الدفع</h4>
                  {payRow('💵 كاش', cashSplit.cash)}
                  {cashSplit.talabatInDrawer > 0 && payRow('🛍️ كاش طلبات', cashSplit.talabatInDrawer)}
                  {payRow('💳 فيزا', pays.visa || 0)}
                  {payRow('📱 انستا باي', pays.instapay || 0)}
                  {payRow('👛 محفظة', pays.wallet || 0)}
                  {payRow('🛍️ طلبات فيزا (مستحق من طلبات)', talabatVisa)}
                </div>

                {/* الدرج */}
                <div className={card + ' space-y-3'}>
                  <h4 className="font-black text-[#FFB800] text-lg">💰 الدرج</h4>
                  {rep.openingCash !== undefined ? (
                    <div className="space-y-1.5 text-sm">
                      <div className="flex justify-between"><span className="text-zinc-400">رصيد الافتتاح</span><span className="font-bold text-white">{money(rep.openingCash)}</span></div>
                      <div className="flex justify-between"><span className="text-zinc-400">+ كاش المبيعات</span><span className="font-bold text-white">{money(pays.cash || 0)}</span></div>
                      <div className="flex justify-between"><span className="text-zinc-400">+ إيداعات</span><span className="font-bold text-green-400">{money(rep.cashIn)}</span></div>
                      <div className="flex justify-between"><span className="text-zinc-400">- مصروفات وسحب</span><span className="font-bold text-red-400">{money(rep.cashOut)}</span></div>
                      {num(rep.driverCash) > 0 && <div className="flex justify-between"><span className="text-zinc-400">- أجرة التوصيل مع السواقين</span><span className="font-bold text-orange-300">{money(rep.driverCash)}</span></div>}
                      <div className="flex justify-between border-t border-[#1F0A0E] pt-2 text-base"><span className="font-black text-white">المتوقع في الدرج</span><span className="font-black text-[#FFB800]">{money(rep.expectedCash)}</span></div>
                    </div>
                  ) : <p className="text-xs text-zinc-500">أي مصروف أو إيداع من الدرج سجّله هنا عشان الحساب يتظبط وقت التقفيل.</p>}

                  <div className={`${'border-t border-[#1F0A0E] pt-3'} space-y-2`}>
                    <p className="text-xs font-bold text-zinc-400">تسجيل مصروف أو إيداع</p>
                    <p className="text-[11px] text-orange-300 font-bold">المصروف بيطلع من كاش الدرج بس. لو مفيش كاش في الدرج (أوردرات انستا / فيزا / طلبات فيزا) السيستم مش هيقبله.</p>
                    <div className="flex flex-wrap gap-1.5 items-center"><span className="text-[11px] text-zinc-500">مصروف سريع:</span>{['ثلج', 'غاز', 'خضار', 'بقشيش', 'صيانة', 'مواصلات', 'أخرى'].map(x => <button key={x} type="button" onClick={() => setMv({ ...mv, type: 'out', kind: 'expense', reason: x })} className="px-2.5 py-1 rounded-lg text-[11px] font-black border border-red-500/40 text-red-300">{x}</button>)}</div>

                    <div className="flex gap-2">
                      <button type="button" onClick={() => setMv({ ...mv, type: 'out' })} className={`flex-1 py-2 rounded-lg text-xs font-black border ${mv.type === 'out' ? 'bg-red-600 text-white border-red-400' : 'bg-[#050304] text-zinc-400 border-[#1F0A0E]'}`}>➖ مصروف / سحب</button>
                      <button type="button" onClick={() => setMv({ ...mv, type: 'in' })} className={`flex-1 py-2 rounded-lg text-xs font-black border ${mv.type === 'in' ? 'bg-green-600 text-white border-green-400' : 'bg-[#050304] text-zinc-400 border-[#1F0A0E]'}`}>➕ إيداع</button>
                    </div>
                    {mv.type === 'out' && (
                      <div className="flex gap-2">
                        <button type="button" onClick={() => setMv({ ...mv, kind: 'expense' })} className={`flex-1 py-2 rounded-lg text-xs font-black border ${mv.kind === 'advance' ? 'bg-zinc-800 text-zinc-300 border-zinc-600' : 'bg-red-600 text-white border-red-400'}`}>💸 مصروف عادي</button>
                        <button type="button" onClick={() => setMv({ ...mv, kind: 'advance' })} className={`flex-1 py-2 rounded-lg text-xs font-black border ${mv.kind === 'advance' ? 'bg-amber-600 text-white border-amber-400' : 'bg-zinc-800 text-zinc-300 border-zinc-600'}`}>💰 سلفة موظف</button>
                      </div>
                    )}
                    {mv.type === 'out' && mv.kind === 'advance' && (staffNames.length ? (
                      <select value={mv.recipient} onChange={(e) => setMv({ ...mv, recipient: e.target.value })} className={inp}>
                        <option value="">اختر اسم الموظف</option>
                        {staffNames.map(n => <option key={n} value={n}>{n}</option>)}
                      </select>
                    ) : <p className="text-[12px] text-orange-300 font-bold">لا توجد أسماء موظفين مسجلة بعد{isAdmin ? ' — يرجى إضافة الأسماء' : ' — يرجى إبلاغ المدير لإضافة الأسماء'}</p>)}
                    <div className="flex gap-2">
                      <input type="number" min="0" value={mv.amount} onChange={(e) => setMv({ ...mv, amount: e.target.value })} placeholder="المبلغ" className={inp + ' !w-24'} dir="ltr" />
                      <input value={mv.reason} onChange={(e) => setMv({ ...mv, reason: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') addMovement(); }} placeholder={mv.type === 'out' && mv.kind === 'advance' ? 'ملاحظة اختيارية عن السلفة' : 'السبب (ثلج، غاز، بقشيش...)'} className={inp} />
                      <button type="button" disabled={mvBusy} onClick={addMovement} className="bg-[#FF4500] text-white px-4 rounded-lg text-sm font-black shrink-0">حفظ</button>
                    </div>
                  </div>

                  {(rep.movements || []).length > 0 && (
                    <div className="border-t border-[#1F0A0E] pt-3 space-y-1.5 max-h-40 overflow-y-auto">
                      {rep.movements.map((m, i) => (
                        <div key={i} className="flex justify-between text-xs">
                          <span className="text-zinc-300">{m.type === 'driver_settlement' ? '🛵' : m.type === 'in' ? '➕' : (m.category === 'advance' ? '💰' : '➖')} {m.reason} <span className="text-zinc-500">({m.by} · {new Date(m.at).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })})</span></span>
                          <span className={`font-black ${m.type === 'driver_settlement' ? 'text-[#FFB800]' : m.type === 'in' ? 'text-green-400' : 'text-red-400'}`}>{m.type === 'driver_settlement' ? (Number(m.amount) > 0 ? `يُسلّم ${money(m.amount)}` : Number(m.amount) < 0 ? `يستلم ${money(-Number(m.amount))}` : money(0)) : money(m.amount)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {(rep.expenses || []).length > 0 && (
                <div className="bg-[#100609] border border-[#1F0A0E] rounded-2xl p-5 space-y-2">
                  <h4 className="font-black text-[#FFB800] text-lg">💸 مصروفات الوردية — {money(rep.expensesTotal)}</h4>
                  {rep.expenses.map((e, i) => (
                    <div key={i} className="flex justify-between text-sm py-1 border-b border-[#1F0A0E] last:border-0"><span className="text-zinc-300">{e.reason} <span className="text-zinc-500 text-xs">({e.by} · {new Date(e.at).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })})</span></span><span className="font-black text-red-400">- {money(e.amount)}</span></div>
                  ))}
                  <p className="text-[11px] text-zinc-500">بتتخصم من كاش الدرج بس، مش من المبيعات.</p>
                </div>
              )}
              {(rep.driverSettlements || []).length > 0 && (
                <div className="bg-[#100609] border border-[#1F0A0E] rounded-2xl p-5 space-y-2">
                  <h4 className="font-black text-[#FFB800] text-lg">🛵 محاسبات السائقين في الوردية — {rep.driverSettlements.length} طلعة</h4>
                  {rep.driverSettlements.map((d) => (
                    <div key={d.id} className="text-sm py-1.5 border-b border-[#1F0A0E] last:border-0">
                      <div className="flex flex-wrap justify-between gap-2">
                        <span className="font-black text-white">{d.driverName} <span className="text-zinc-500 text-xs">({new Date(d.at).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })} · {d.by})</span></span>
                        <span className="font-black text-[#FFB800]">{Number(d.net) > 0 ? `سلّم ${money(d.net)}` : Number(d.net) < 0 ? `استلم ${money(-Number(d.net))}` : 'الصافي صفر'}</span>
                      </div>
                      <p className="text-[11px] text-zinc-400">أوردرات: {(d.orders || []).map((o) => `#${o.receiptNo || o.orderId}`).join('، ')} · نقدية {money(d.cashToReturn)}{Number(d.alreadyReceived) > 0 ? ` + مستلم ${money(d.alreadyReceived)}` : ''} · أجور {money(d.feesOwed)}</p>
                    </div>
                  ))}
                  <p className="text-[11px] text-zinc-500">المحاسبات دي للتوثيق بس — كاش الدرج وأجور السائقين محسوبين أصلًا من الأوردرات، فمش بيتخصموا تاني.</p>
                </div>
              )}
              {(rep.waitingDriverCash || []).length > 0 && (
                <div className="bg-red-950/40 border-2 border-red-500 rounded-2xl p-5 space-y-2">
                  <h4 className="font-black text-red-300 text-lg">🛵 فيه {rep.waitingDriverCash.length} أوردر دليفري لسه النقدية ماوصلتش</h4>
                  <p className="text-xs text-zinc-300 leading-5">روح على <strong className="text-white">الأوردرات النشطة</strong> ودوس "💵 استلمت النقدية" على كل أوردر أول ما السواق يسلّمك الفلوس. مش هتقدر تقفل الوردية قبل كده.</p>
                  {rep.waitingDriverCash.map((w) => <div key={w.orderId} className="flex justify-between text-sm bg-[#050304] rounded-xl px-3 py-2"><span className="text-white font-black">#{w.receiptNo || w.orderId} · {w.driverName}</span><span className="text-orange-300 font-black">{money(w.due)}</span></div>)}
                </div>
              )}

              {/* تفاصيل إضافية (مطوية عشان الصفحة تفضل بسيطة) */}
              <details className={card}>
                <summary className="cursor-pointer font-black text-[#FFB800] text-base">📊 تفاصيل أكتر (حسب الكاشير ونوع الأوردر)</summary>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-4">
                  <div>
                    <h5 className="font-black text-white text-sm mb-2">👥 حسب الكاشير</h5>
                    {Object.keys(rep.byCashier || {}).length === 0 ? <p className="text-zinc-500 text-sm">لسه مفيش أوردرات.</p> : Object.entries(rep.byCashier).map(([k, v]) => (
                      <div key={k} className="flex justify-between items-center gap-3 text-sm py-1.5 border-b border-[#1F0A0E] last:border-0"><span className="text-white font-bold">{k} <span className="text-zinc-500 font-normal">({v.count})</span></span><span className="text-[#FFB800] font-black">{money(v.total)}</span></div>
                    ))}
                  </div>
                  <div>
                    <h5 className="font-black text-white text-sm mb-2">📦 حسب نوع الأوردر</h5>
                    {Object.keys(rep.byType || {}).length === 0 ? <p className="text-zinc-500 text-sm">لسه مفيش أوردرات.</p> : Object.entries(rep.byType).map(([k, v]) => (
                      <div key={k} className="flex justify-between text-sm py-1.5 border-b border-[#1F0A0E] last:border-0"><span className="text-white font-bold">{TYPE_LABELS[k] || k} <span className="text-zinc-500 font-normal">({v.count})</span></span><span className="text-[#FFB800] font-black">{money(v.total)}</span></div>
                    ))}
                  </div>
                </div>
              </details>

              <details className={card}>
                <summary className="cursor-pointer font-black text-[#FFB800] text-base">📦 جرد الأصناف المباعة في الوردية</summary>
                <p className="text-zinc-500 text-xs my-3">كل قسم اتباع منه كام قطعة — للمطابقة مع المخزون.</p>
                {(rep.categories || []).length === 0 ? <p className="text-zinc-500 text-sm">لسه مفيش مبيعات.</p> : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {rep.categories.map((c, i) => (
                      <div key={i} className="bg-[#050304] border border-[#1F0A0E] rounded-xl p-3">
                        <div className="flex justify-between items-center font-black text-white text-sm"><span>{c.name}</span><span className="text-[#FFB800]">{c.qty} قطعة · {money(c.total)}</span></div>
                        <div className="mt-2 space-y-1">
                          {(c.items || []).map((it, j) => <div key={j} className="flex justify-between text-xs text-zinc-300"><span>{it.name}</span><span className="font-black text-white">× {it.qty}</span></div>)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </details>
            </>
          )}
        </>
      )}

      {isAdmin && <DayDashboardCard authFetch={authFetch} card={card} inp={inp} />}
      <DayReportCard authFetch={authFetch} isAdmin={isAdmin} requestPrint={requestPrint} card={card} inp={inp} />

      {/* سجل الورديات (الأدمن فقط) */}
      {isAdmin && (
      <div className="bg-[#100609] border border-[#1F0A0E] rounded-2xl p-5">
        <h4 className="font-black text-[#FFB800] text-lg mb-3">📜 سجل الورديات المقفولة</h4>
        {(closedShifts || []).length === 0 ? <p className="text-zinc-500 text-sm">مفيش ورديات مقفولة لسه.</p> : (
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {closedShifts.map(c => {
              return (
                <div key={c._id} className="flex flex-wrap items-center justify-between gap-2 bg-[#050304] border border-[#1F0A0E] rounded-xl px-4 py-2.5 text-sm">
                  <span className="text-zinc-300">{fmtDT(c.openedAt || c.from)} ← {fmtDT(c.closedAt)} · {c.closedBy}</span>
                  <span className="text-zinc-400">{c.count} أوردر</span>
                  <span className="text-[#FFB800] font-black">{money(c.report?.grossSales ?? c.total)}</span>
                  <button type="button" onClick={() => requestPrint(printForClosed(c), 'report')} className="bg-zinc-700 text-white px-3 py-1 rounded-lg text-xs font-bold">🖨️ طباعة</button>
                  <button type="button" onClick={() => requestPrint(printForClosed(c), 'kitchen-summary')} className="bg-green-700 text-white px-3 py-1 rounded-lg text-xs font-bold">🍳 جرد المطبخ</button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      )}

      {/* تقرير فترة (أدمن) */}
      {isAdmin && (
        <div className="bg-[#100609] border border-[#FF4500]/40 rounded-2xl p-5 space-y-4">
          <h4 className="font-black text-[#FFB800] text-lg">📊 تقرير فترة / يوم كامل (للأدمن)</h4>
          <div className="flex flex-wrap gap-3 items-end">
            <div><label className="block text-xs text-zinc-400 mb-1">من</label><input type="datetime-local" value={rangeFrom} onChange={(e) => setRangeFrom(e.target.value)} className={inp} /></div>
            <div><label className="block text-xs text-zinc-400 mb-1">إلى</label><input type="datetime-local" value={rangeTo} onChange={(e) => setRangeTo(e.target.value)} className={inp} /></div>
            <button type="button" disabled={rangeBusy} onClick={loadRange} className="bg-[#FF4500] text-white px-5 py-2.5 rounded-xl font-black text-sm">{rangeBusy ? '...' : '📈 عرض التقرير'}</button>
            {rangeRep && <button type="button" onClick={() => requestPrint(makePrint('تقرير فترة', rangeRep, { showItems: true }), 'report')} className="bg-blue-600 text-white px-4 py-2.5 rounded-xl font-bold text-sm">🖨️ طباعة</button>}
          </div>
          {rangeRep && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {kpi('عدد الأوردرات', rangeRep.count)}
                {kpi('إجمالي المبيعات', money(rangeRep.grossSales ?? rangeRep.total))}{kpi('💸 مصروفات (من الدرج)', money(rangeRep.expensesTotal))}
                {kpi('💵 كاش', money(rangeRep.payments?.cash || 0))}
                {kpi('💳 فيزا', money(rangeRep.payments?.visa || 0))}
                {kpi('📱 انستا باي', money(rangeRep.payments?.instapay || 0))}
                {kpi('👛 محفظة', money(rangeRep.payments?.wallet || 0))}
                {kpi('🛍️ طلبات', money(rangeRep.talabat))}
                {kpi('🏷️ خصومات', money(rangeRep.discounts))}
              </div>
              {(rangeRep.burgerLevels || []).length > 0 && <div className="bg-[#050304] border border-[#FFB800]/40 rounded-xl p-3 text-sm text-white font-black">🍔 البرجر حسب الحجم: {rangeRep.burgerLevels.map(l => `${l.name} × ${l.qty}`).join(' · ')}</div>}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {(rangeRep.categories || []).map((c, i) => (
                  <details open key={i} className="bg-[#050304] border border-[#1F0A0E] rounded-xl p-3">
                    <summary className="cursor-pointer flex justify-between font-black text-white text-sm"><span>{c.name}</span><span className="text-[#FFB800]">{c.qty} قطعة · {money(c.total)}</span></summary>
                    <div className="mt-2 space-y-1">{(c.items || []).map((it, j) => <div key={j} className="flex justify-between text-xs text-zinc-300"><span>{it.name}</span><span className="font-black text-white">× {it.qty}</span></div>)}</div>
                  </details>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {isAdmin && <PeriodReportPanel authFetch={authFetch} card={card} inp={inp} />}

      {/* نافذة التقفيل */}
      {closeOpen && shift && (
        <div className="fixed inset-0 z-[130] bg-black/75 flex items-center justify-center p-4" onClick={() => !closeBusy && setCloseOpen(false)}>
          <div dir="rtl" className="bg-[#100609] border border-red-500/60 rounded-2xl w-full max-w-sm p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-xl font-black text-red-400">🔒 تقفيل الوردية</h3>
            <div className="bg-[#050304] border border-[#1F0A0E] rounded-xl p-4 text-center space-y-1">
              <div className="text-sm text-zinc-400">إجمالي المبيعات (بعد الخصم)</div>
              <div className="text-3xl font-black text-[#FFB800]">{money(rep?.grossSales ?? rep?.total ?? 0)}</div>
              <div className="text-xs text-zinc-400">{rep?.count || 0} أوردر{Number(rep?.discounts) > 0 ? ` · خصومات ${money(rep.discounts)}` : ''}</div>
            </div>
            {<div className="text-xs bg-[#050304] border border-[#1F0A0E] rounded-lg p-2 text-zinc-400">المتوقع في الدرج: <b className="text-white">{money(expected)}</b></div>}
            {(rep?.driverUnsettled || []).length > 0 && (
              <div className="text-xs bg-orange-500/10 border border-orange-500/40 rounded-lg p-2 text-orange-300 font-bold">
                ⚠️ لسه فيه سائقين ما اتحاسبوش: {rep.driverUnsettled.map((d) => `${d.driverName} (${d.count} أوردر، ${Number(d.net) > 0 ? `يُسلّم ${money(d.net)}` : Number(d.net) < 0 ? `يستلم ${money(-Number(d.net))}` : 'صافي صفر'})`).join(' · ')} — رصيدهم هيكمّل للوردية الجاية.
              </div>
            )}
            <div className="space-y-2">
              <label className="block text-sm font-black text-white">ملاحظة (اختياري)</label>
              <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="اكتب هنا لو في حاجة" className={inp} />
            </div>
            <p className="text-[11px] text-zinc-500 text-center">هتطلع ورقتين: تقرير التقفيل وتقرير المطبخ.</p>
            <div className="flex gap-3">
              <button type="button" disabled={closeBusy} onClick={doClose} className="flex-1 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-black py-3 rounded-xl">{closeBusy ? 'جاري التقفيل...' : 'تقفيل الوردية'}</button>
              <button type="button" disabled={closeBusy} onClick={() => setCloseOpen(false)} className="px-5 bg-zinc-700 text-white font-bold rounded-xl">رجوع</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};