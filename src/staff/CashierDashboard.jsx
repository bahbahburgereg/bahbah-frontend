import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { API_BASE, LIGHT_THEME_CSS, RESTAURANT_NAME, RESTAURANT_PHONE, TYPE_LABELS, authRequest, cashPartOf, clearSession, cashSplitOf, dayCashSummary, dayLabelOf, dayLines, dayShiftSub, dayTime, deliveryEtaOf, discountLabel, fmtDT, isEgMobile, money, normalizeEgPhoneInput, normalizePhoneDigits, orderMapUrl, payText, playChatSound, readSession, saveSession, splitError, stripMoney, typeLabel } from '../shared';

// توجيه تبويب التوصيل: التوصيل العادي وطلبات «توصيل المطعم» فقط يخرجان مع سائق
// المطعم إلى تبويب التوصيل. طلبات «توصيل طلبات» يُتمَّ مباشرة ويذهب إلى الأرشيف.
const isOwnDelivery = (ord) => ord?.orderType === 'delivery' || (ord?.orderType === 'talabat' && ord?.talabatDelivery === 'own');
const isTalabatRider = (ord) => ord?.orderType === 'talabat' && ord?.talabatDelivery !== 'own';
// بيانات العميل الإلزامية قبل إتمام الطلب (المطبخ أولًا: يُحضَّر الطلب ولو نقصت، ولا يُتمّ قبل استكمالها)
const missingCustomerData = (ord) => {
  if (!ord || ord.status === 'completed' || ord.status === 'cancelled') return [];
  const blank = (v) => !v || String(v).trim() === '' || String(v).trim() === '-' || String(v).trim() === 'استلام من الفرع';
  const m = [];
  if (isOwnDelivery(ord)) {
    if (blank(ord.customerName) || String(ord.customerName).trim() === 'طلبات') m.push('الاسم');
    if (blank(ord.customerPhone)) m.push('رقم الهاتف');
    if (blank(ord.customerAddress)) m.push('العنوان');
    if (ord.orderType === 'delivery' && !(Number(ord.deliveryFee) > 0)) m.push('رسوم التوصيل');
    if (ord.orderType === 'talabat' && !(Number(ord.talabatDriverFee) > 0)) m.push('أجرة السائق');
  } else if (ord.orderType === 'talabat') {
    if (blank(ord.customerName) || String(ord.customerName).trim() === 'طلبات') m.push('الاسم');
    if (blank(ord.customerPhone)) m.push('رقم الهاتف');
  }
  return m;
};
// تسوية طلب التوصيل مع السائق:
// - توصيل عادي: النقد المحصَّل ناقص أجرة التوصيل، ويحتفظ السائق بالأجرة من النقد.
// - طلبات «توصيل المطعم»: النقد كاملًا مستحق تحصيله، وأجرة السائق مستحقة له
//   (تُسجَّل حركة خروج من الدرج مرة واحدة عند الإتمام كما كان الحساب دائمًا).
const deliverySettlementOf = (ord) => {
  const cash = cashPartOf(ord);
  if (ord?.orderType === 'talabat' && ord?.talabatDelivery === 'own') {
    const fee = Number(ord?.talabatDriverFee) || 0;
    const net = Math.round((cash - fee) * 100) / 100;
    return { fee, cash, net, collectDue: Math.max(0, cash), feeOwed: fee };
  }
  const fee = Number(ord?.deliveryFee) || 0;
  const net = Math.round((cash - fee) * 100) / 100;
  return { fee, cash, net, collectDue: Math.max(0, net), feeOwed: Math.max(0, -net) };
};
// تسميات فصحى لطرق الدفع في تبويب التوصيل وملخص السائق
const PAY_LABELS_FUSHA = { cash: 'نقدًا', visa: 'فيزا', instapay: 'إنستاباي', wallet: 'محفظة' };
const payLabelOf = (ord) => {
  if (Array.isArray(ord?.paymentSplit) && ord.paymentSplit.length) {
    return ord.paymentSplit.map((x) => `${PAY_LABELS_FUSHA[x.method] || x.method} ${money(x.amount)}`).join(' + ');
  }
  return PAY_LABELS_FUSHA[ord?.paymentMethod] || ord?.paymentMethod || '';
};
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
// ملخص سائق واحد: نفس حساب «يرجع للمحل» على الشاشة حرفيًا
// (صافي = مجموع المستحق تحصيله − مجموع الأجرة المستحقة)، وتستخدمه الشاشة
// والطباعة معًا حتى تتطابق الأرقام دائمًا بعد أي تعديل أو تغيير دفع.
const driverSummaryOf = (list) => {
  const rows = (list || []).map((ord) => {
    const st = deliverySettlementOf(ord);
    const total = r2(ord?.grandTotal);
    const parts = Array.isArray(ord?.paymentSplit) && ord.paymentSplit.length
      ? ord.paymentSplit.map((x) => ({ method: x.method, amount: r2(x.amount) }))
      : (ord?.paymentMethod ? [{ method: ord.paymentMethod, amount: total }] : []);
    return { ord, st, total, parts };
  });
  const byMethod = { cash: 0, visa: 0, instapay: 0, wallet: 0, other: 0 };
  rows.forEach(({ parts }) => parts.forEach(({ method, amount }) => {
    if (byMethod[method] === undefined) byMethod.other = r2(byMethod.other + amount);
    else byMethod[method] = r2(byMethod[method] + amount);
  }));
  const collectDue = r2(rows.reduce((a, x) => a + x.st.collectDue, 0));
  const feeOwed = r2(rows.reduce((a, x) => a + x.st.feeOwed, 0));
  return {
    rows,
    count: rows.length,
    byMethod,
    cashTotal: byMethod.cash,
    nonCashTotal: r2(byMethod.visa + byMethod.instapay + byMethod.wallet + byMethod.other),
    feeTotal: r2(rows.reduce((a, x) => a + x.st.fee, 0)),
    collectDue,
    feeOwed,
    net: r2(collectDue - feeOwed),
  };
};
import { QrSvg, SplitEditor, StaffLogin } from './shared';
import { PosScreen } from './PosScreen';
import { ShiftPanel } from './ShiftPanel';

const StoreToggle = ({ authFetch }) => {
  const [st, setSt] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try { const r = await fetch(`${API_BASE}/api/store-status`, { cache: 'no-store' }); const d = await r.json(); if (alive) setSt(d); } catch (e) {}
    };
    load();
    const t = setInterval(load, 30000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  const setMode = async (mode) => {
    if (busy || st?.mode === mode) return;
    const msgs = { open: 'تفتح استقبال الأوردرات دلوقتي؟', closed: 'تقفل استقبال الأوردرات من الموقع دلوقتي؟', auto: 'ترجّعه تلقائي حسب المواعيد؟' };
    if (!window.confirm(msgs[mode])) return;
    setBusy(true);
    try {
      const r = await authFetch('/api/store-mode', { method: 'PUT', body: JSON.stringify({ mode }) });
      const d = await r.json();
      if (r.ok) setSt(d); else alert(d.error || 'حصل خطأ');
    } catch (e) {}
    setBusy(false);
  };

  if (!st) return null;
  const btn = (mode, label, on) => (
    <button type="button" disabled={busy} onClick={() => setMode(mode)} className={`px-3 py-1.5 rounded-lg text-xs font-black transition ${st.mode === mode ? on : 'bg-[#050304] text-zinc-400 hover:text-white'}`}>{label}</button>
  );
  return (
    <div className="flex items-center gap-1 bg-[#100609] border border-[#1F0A0E] rounded-xl p-1">
      <span className={`px-3 py-1.5 rounded-lg text-xs font-black text-white ${st.isOpen ? 'bg-green-600' : 'bg-red-600'}`}>{st.isOpen ? '🟢 الموقع مفتوح' : '🔴 الموقع مقفول'}</span>
      {btn('open', 'فتح', 'bg-green-700 text-white')}
      {btn('closed', 'قفل', 'bg-red-700 text-white')}
      {btn('auto', '⏰ تلقائي', 'bg-[#FF4500] text-white')}
    </div>
  );
};

const OrderEtaControl = ({ ord, zones, activeCount, authFetch, onSaved }) => {
  const zone = (zones || []).find((z) => z.name === ord.zoneName);
  const autoEta = zone ? deliveryEtaOf(zone, activeCount).low : null;
  const initial = Number(ord.etaMinutes) > 0 ? String(Number(ord.etaMinutes)) : (autoEta ? String(autoEta) : '');
  const [minutes, setMinutes] = useState(initial);
  const [savedBy, setSavedBy] = useState(ord.etaSetBy || '');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const v = Number(minutes);
    if (!Number.isInteger(v) || v < 5 || v > 180) return alert('وقت التوصيل لازم يكون من 5 لـ 180 دقيقة');
    setBusy(true);
    try {
      const r = await authFetch(`/api/orders/${ord._id || ord.orderId}/eta`, { method: 'PUT', body: JSON.stringify({ etaMinutes: v }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return alert(d.error || 'تعذر حفظ الوقت');
      setSavedBy(d.etaSetBy || '');
      setMinutes(String(Number(d.etaMinutes)));
      if (onSaved) onSaved();
    } catch { alert('تعذر الاتصال بالسيرفر'); }
    finally { setBusy(false); }
  };
  return (
    <div className="bg-[#050304] border border-[#1F0A0E] rounded-xl p-3 mb-4">
      <label className="block text-xs font-bold text-zinc-300 mb-2">🕐 وقت التوصيل (دقيقة)</label>
      <div className="flex gap-2">
        <input type="number" min="5" max="180" value={minutes} onChange={(e) => setMinutes(e.target.value)} placeholder="مثال: 45" className="flex-1 bg-[#100609] border border-[#1F0A0E] rounded-xl px-3 py-2 text-white text-sm" dir="ltr" />
        <button type="button" onClick={save} disabled={busy} className="bg-[#FFB800] hover:bg-[#e6a800] disabled:opacity-60 text-black font-black px-4 py-2 rounded-xl text-sm">💾 حفظ الوقت</button>
      </div>
      {savedBy && <p className="text-[11px] text-zinc-400 mt-2">آخر تعديل: {savedBy}</p>}
    </div>
  );
};

const ItemExtras = ({ it, big = false }) => (
  <>
    {(it.modifiers || []).map((m, i) => (
      <small key={i} style={{ display: 'block', fontSize: big ? '14px' : '10px', fontWeight: 600 }}>- {stripMoney(m)}</small>
    ))}
    {it.notes && <small style={{ display: 'block', fontSize: big ? '14px' : '10px', fontWeight: 700 }}>📝 {it.notes}</small>}
  </>
);

const ReportBody = ({ order }) => {
  const r = order.report || {};
  const m = order.meta || {};
  const pays = r.payments || {};
  const num = (v) => Number(v) || 0;
  const row = (label, value, cls = '') => <div className={`rc-row ${cls}`}><span>{label}</span><span>{value}</span></div>;
  const section = (t) => (<><div className="rc-line" /><div className="rc-big rc-center">{t}</div></>);
  const talabatCash = num(r.talabatCash);
  const talabatVisa = r.talabatVisa !== undefined ? num(r.talabatVisa) : Math.max(0, num(r.talabat) - talabatCash);
  const hasTalabatSplit = r.talabatCash !== undefined || r.talabatVisa !== undefined;
  const cashSplit = cashSplitOf(r);
  const advancesTotal = r.advancesTotal !== undefined ? num(r.advancesTotal) : (r.expenses || []).filter((e) => e.category === 'advance' || /سلف/.test(String(e.reason || ''))).reduce((sum, e) => sum + num(e.amount), 0);
  const otherExpensesTotal = r.otherExpensesTotal !== undefined ? num(r.otherExpensesTotal) : Math.max(0, num(r.expensesTotal) - advancesTotal);
  const net = r.grossSales ?? r.total; // التقارير القديمة كان netSales فيها مطروح منه المصروفات، فبنتجاهله
  const hasDrawer = r.openingCash !== undefined;
  const expected = m.expectedCash ?? r.expectedCash;
  const hasCounted = m.countedCash !== undefined && m.countedCash !== null;
  const diff = hasCounted ? (m.difference ?? (num(m.countedCash) - num(expected))) : null;
  const diffText = diff === null ? '' : Math.abs(diff) < 0.005 ? 'مظبوط ✓' : diff < 0 ? `عجز ${money(-diff)}` : `زيادة ${money(diff)}`;

  return (
    <div className="rc-shift">
      <div className="rc-shift-block">
      <div className="rc-center"><h1 className="rc-title">{RESTAURANT_NAME}</h1><p className="rc-big">{order.title}</p></div>
      <div className="rc-line" />
      <div>من: {fmtDT(r.from)}</div>
      <div>إلى: {fmtDT(r.to)}</div>
      {r.openedBy && <div>الكاشير: {r.openedBy}{m.closedBy && m.closedBy !== r.openedBy ? ` (قفلها ${m.closedBy})` : ''}</div>}

      <div className="rc-line" />
      <div className="rc-center rc-sub">إجمالي المبيعات بعد الخصم (المصروفات بتتخصم من الدرج)</div>
      <div className="rc-center rc-kid">{money(net)}</div>
      {row('عدد الأوردرات', r.count || 0, 'rc-big')}
      {row('رسوم توصيل للسواق', money(r.delivery))}
      {num(r.discounts) > 0 && row('خصومات اتحسبت فعلاً', money(r.discounts))}
      {num(r.cancelled) > 0 && row(`ملغي (${r.cancelled}) مش محسوب`, money(r.cancelledTotal))}
      </div>

      <div className="rc-shift-block">
      {section('السلف')}
      {(r.expenses || []).filter((e) => e.category === 'advance' || /سلف/.test(String(e.reason || ''))).map((e, i) => <div key={i} className="rc-row rc-small"><span>- {e.reason} ({e.by})</span><span>{money(e.amount)}</span></div>)}
      {row('إجمالي السلف', money(advancesTotal), 'rc-big')}
      {section('المصروفات')}
      {(r.expenses || []).filter((e) => !(e.category === 'advance' || /سلف/.test(String(e.reason || '')))).map((e, i) => <div key={i} className="rc-row rc-small"><span>- {e.reason} ({e.by})</span><span>{money(e.amount)}</span></div>)}
      {row('إجمالي المصروفات', money(otherExpensesTotal), 'rc-big')}
      <div className="rc-line" />
      {row('إجمالي المصروفات والسلف', money(num(r.expensesTotal) || advancesTotal + otherExpensesTotal), 'rc-total')}
      </div>
      <div className="rc-shift-block">
      {section('طرق الدفع')}
      {pays.cash !== undefined && row('كاش', money(cashSplit.cash))}
      {pays.cash !== undefined && cashSplit.talabatInDrawer > 0 && row('كاش طلبات', money(cashSplit.talabatInDrawer))}
      {num(pays.visa) > 0 && row('فيزا', money(pays.visa))}
      {num(pays.instapay) > 0 && row('انستا باي', money(pays.instapay))}
      {num(pays.wallet) > 0 && row('محفظة', money(pays.wallet))}
      {(hasTalabatSplit ? talabatVisa > 0 : num(r.talabat) > 0) && row(hasTalabatSplit ? 'طلبات فيزا (مستحق من طلبات)' : 'طلبات', money(hasTalabatSplit ? talabatVisa : r.talabat))}
      </div>

      {Object.keys(r.byType || {}).length > 0 && (
        <div className="rc-shift-block">
          {section('حسب نوع الأوردر')}
          {Object.entries(r.byType).map(([k, v]) => row(`${TYPE_LABELS[k] || k} (${v.count})`, money(v.total)))}
        </div>
      )}

      {Object.keys(r.byCashier || {}).length > 1 && (
        <div className="rc-shift-block">
          {section('حسب الكاشير')}
          {Object.entries(r.byCashier).map(([k, v]) => row(`${k} (${v.count})`, money(v.total)))}
        </div>
      )}

      {hasDrawer && (
        <div className="rc-shift-block">
          {section('حساب الدرج (كاش)')}
          {row('رصيد الافتتاح', money(r.openingCash))}
          {row('+ كاش المبيعات', money(pays.cash || 0))}
          {num(r.cashIn) > 0 && row('+ إيداعات', money(r.cashIn))}
          {num(r.cashOut) > 0 && row('- مصروفات وسحب', money(r.cashOut))}
          <div className="rc-line" />
          {row('المتوقع في الدرج', money(expected), 'rc-big')}
          {hasCounted && row('اللي اتعدّ فعلاً', money(m.countedCash), 'rc-big')}
          {hasCounted && row('الفرق', diffText, 'rc-total')}
        </div>
      )}
      {m.notes && (<div className="rc-shift-block"><div className="rc-note">ملاحظة: {m.notes}</div></div>)}

      {(r.movements || []).filter((mv) => mv.type !== 'driver_settlement').length > 0 && (
        <div className="rc-shift-block">
          {section('حركات الدرج')}
          {r.movements.filter((mv) => mv.type !== 'driver_settlement').map((mv, i) => <div key={i} className="rc-row rc-small"><span>{mv.type === 'in' ? '+' : '-'} {mv.reason} ({mv.by})</span><span>{money(mv.amount)}</span></div>)}
        </div>
      )}

      {m.showItems && (r.categories || []).length > 0 && (
        <div className="rc-shift-block">
          {section('جرد الأصناف المباعة')}
          {r.categories.map((c, i) => (
            <div key={i} style={{ marginTop: 6 }}>
              <div className="rc-row rc-big"><span>{c.name}</span><span>{c.qty} قطعة</span></div>
              {(c.items || []).map((it, j) => <div key={j} className="rc-row rc-small"><span>{it.name}</span><span>× {it.qty}</span></div>)}
            </div>
          ))}
        </div>
      )}

      <div className="rc-shift-block">
      <div className="rc-line" />
      <div className="rc-center rc-sub">طُبع: {fmtDT(order.createdAt)}</div>
      </div>
    </div>
  );
};

const DayReportBody = ({ order }) => {
  const d = order.day || { shifts: [], totals: {} };
  const c = dayCashSummary(d);
  const row = (label, value, cls = '') => <div className={`rc-row ${cls}`}><span>{label}</span><span>{value}</span></div>;
  const lines = (v, drawer) => dayLines(v, drawer).map(([a, b], i) => <React.Fragment key={i}>{row(a, b, i === 1 ? 'rc-big' : '')}</React.Fragment>);
  return (
    <div className="rc-day">
      <div className="rc-center"><h1 className="rc-title">{RESTAURANT_NAME}</h1><p className="rc-big">تقرير اليوم {d.day}</p></div>
      {(d.shifts || []).map((s) => (
        <div key={s.id} className="rc-day-block">
          <div className="rc-line" />
          <div className="rc-big rc-center">{s.label}</div>
          <div className="rc-center rc-sub">{dayShiftSub(s)}</div>
          {lines(s, true)}
        </div>
      ))}
      {d.outside && <div className="rc-note">⚠️ {d.outside.count} أوردر ({money(d.outside.total)}) خارج الورديات، محسوبين في الإجمالي</div>}
      <div className="rc-day-block">
        <div className="rc-line" />
        <div className="rc-big rc-center">إجمالي اليوم</div>
        {dayLines(d.totals || {}, false).map(([a, b], i) => <React.Fragment key={i}>{row(a, b, i === 1 ? 'rc-total' : '')}</React.Fragment>)}
        {row('صافي كاش الشيفتين', money(c.net))}
        <div className="rc-line" />
        {row('المتوقع في الدرج آخر اليوم', money(c.last), 'rc-total')}
      </div>
      <div className="rc-line" />
      <div className="rc-center rc-sub">طُبع: {fmtDT(order.createdAt)}</div>
    </div>
  );
};

// CSS طباعة الريسيت/التقارير — بيُستخدم في الطباعة وفي قياس طول الريسيت قبل الطباعة
// عشان الصفحة تبقى بطول المحتوى بالظبط والتقرير الطويل يطلع حتة واحدة من غير تقطيع
const RECEIPT_CSS = `
#receipt-print {
  display: block; box-sizing: border-box; width: 60mm; margin: 0 auto; padding: 2mm 0 3mm;
  background: #fff; color: #000; font-family: Tahoma, Arial, sans-serif;
  font-size: 12px; line-height: 1.45; font-weight: 600; overflow-wrap: anywhere; height: auto; overflow: visible;
}
#receipt-print .rc-center { text-align: center; }
#receipt-print .rc-title { font-size: 24px; font-weight: 900; margin: 0; }
#receipt-print .rc-sub { font-size: 12px; margin: 2px 0; }
#receipt-print .rc-small { font-size: 11px; }
#receipt-print .rc-line { border-top: 1px dashed #000; margin: 4px 0; }
#receipt-print .rc-row { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 6px; }
#receipt-print table { width: 100%; border-collapse: collapse; }
#receipt-print th { font-size: 12px; text-align: right; border-bottom: 1px solid #000; padding: 2px 0; }
#receipt-print td { padding: 3px 0; vertical-align: top; }
#receipt-print .rc-num { text-align: left; white-space: nowrap; padding-right: 4px; }
#receipt-print .rc-total { font-size: 18px; font-weight: 900; }
#receipt-print .rc-big { font-size: 15px; font-weight: 900; }
#receipt-print .rc-kid { font-size: 28px; font-weight: 900; text-align: center; margin: 4px 0; }
#receipt-print .rc-kitem { display: flex; gap: 8px; font-size: 18px; font-weight: 900; padding: 4px 0; border-bottom: 1px dotted #000; }
#receipt-print .rc-kqty { min-width: 30px; }
#receipt-print .rc-note { border: 2px solid #000; padding: 4px 6px; margin: 6px 0; font-size: 16px; font-weight: 900; }
#receipt-print .rc-day { font-size: 11px; line-height: 1.3; }
#receipt-print .rc-day .rc-title { font-size: 18px; }
#receipt-print .rc-day .rc-big { font-size: 13px; }
#receipt-print .rc-day .rc-sub { font-size: 11px; margin: 1px 0; }
#receipt-print .rc-day .rc-line { margin: 2px 0; }
#receipt-print .rc-day .rc-total { font-size: 15px; }
#receipt-print .rc-day .rc-note { font-size: 12px; padding: 3px 5px; margin: 4px 0; }
#receipt-print .rc-day-block { break-inside: auto; page-break-inside: auto; }
#receipt-print .rc-shift { font-size: 11px; line-height: 1.3; }
#receipt-print .rc-shift .rc-title { font-size: 18px; }
#receipt-print .rc-shift .rc-big { font-size: 13px; }
#receipt-print .rc-shift .rc-sub { font-size: 11px; margin: 1px 0; }
#receipt-print .rc-shift .rc-line { margin: 2px 0; }
#receipt-print .rc-shift .rc-total { font-size: 15px; }
#receipt-print .rc-shift .rc-note { font-size: 12px; padding: 3px 5px; margin: 4px 0; }
#receipt-print .rc-shift .rc-kid { font-size: 22px; margin: 2px 0; }
#receipt-print .rc-shift-block { break-inside: auto; page-break-inside: auto; }
#receipt-print .rc-day .rc-row, #receipt-print .rc-shift .rc-row { break-inside: avoid; }
`;

// ملخص السائق للطباعة الحرارية: طلباته التي خرج بها، وطريقة دفع كل طلب،
// والمستحق تحصيله، ثم الإجماليات والسطر الأخير: يُحصَّل منه أو يُدفع له.
const DriverSummaryBody = ({ summary }) => {
  const list = summary?.orders || [];
  const sum = driverSummaryOf(list);
  const printedAt = summary?.printedAt ? new Date(summary.printedAt) : new Date();
  const row = (a, b, cls = '') => <div className={`rc-row ${cls}`}><span>{a}</span><span>{b}</span></div>;
  return (
    <>
      <div className="rc-center">
        <h1 className="rc-title">{RESTAURANT_NAME}</h1>
        <p className="rc-big">ملخص التوصيل</p>
        <p className="rc-big">🛵 السائق: {summary?.driverName || 'سائق غير محدد'}</p>
        <p className="rc-sub">{printedAt.toLocaleDateString('ar-EG')} · {printedAt.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}</p>
      </div>
      <div className="rc-line" />
      {row('عدد الطلبات', sum.count, 'rc-big')}
      <div className="rc-line" />
      {sum.rows.map(({ ord, st, total }) => (
        <div key={ord._id || ord.orderId} style={{ breakInside: 'avoid', padding: '4px 0', borderBottom: '1px dotted #000' }}>
          <div className="rc-row rc-big">
            <span>طلب <span dir="ltr">#{ord.shiftReceiptNo || ord.orderId}</span>{ord.orderType === 'talabat' ? ' — طلبات (توصيل المطعم)' : ''}</span>
            <span>{money(total)}</span>
          </div>
          <div className="rc-row"><span>{ord.customerName && ord.customerName !== '-' && ord.customerName !== 'طلبات' ? ord.customerName : 'عميل'}</span><span>{payLabelOf(ord) || '—'}</span></div>
          {row('إجمالي الطلب', money(total))}
          {row('هيحصّل', money(st.collectDue), 'rc-big')}
          {st.feeOwed > 0 && row('أجرة مستحقة للسائق', money(st.feeOwed))}
        </div>
      ))}
      <div className="rc-line" />
      {row('إجمالي الكاش', money(sum.cashTotal), 'rc-big')}
      {sum.byMethod.visa > 0 && row('إجمالي الفيزا', money(sum.byMethod.visa), 'rc-big')}
      {sum.byMethod.instapay > 0 && row('إجمالي إنستاباي', money(sum.byMethod.instapay), 'rc-big')}
      {sum.byMethod.wallet > 0 && row('إجمالي المحفظة', money(sum.byMethod.wallet), 'rc-big')}
      {sum.byMethod.other > 0 && row('إجمالي غير النقدي', money(sum.byMethod.other), 'rc-big')}
      {row('إجمالي أجرة التوصيل', money(sum.feeTotal), 'rc-big')}
      <div className="rc-line" />
      <div className="rc-note rc-center">
        {sum.net > 0
          ? <>يُحصَّل من السائق: {money(sum.net)}</>
          : sum.net < 0
            ? <>يُدفع للسائق من الدرج: {money(Math.abs(sum.net))}</>
            : <>لا يُحصَّل من السائق ولا يُدفع له: {money(0)}</>}
      </div>
    </>
  );
};

const Receipt80 = ({ order, type, cashierName }) => {
  if (!order) return null;
  const items = order.items || [];
  const fee = Number(order.deliveryFee) || 0;
  const total = Number(order.grandTotal) || 0;
  const discount = Number(order.discountAmount) || 0;
  const talabatOwn = order.orderType === 'talabat' && order.talabatDelivery === 'own';
  const tServiceFee = talabatOwn ? (Number(order.talabatServiceFee) || 0) : 0;
  const tDeliveryFee = talabatOwn ? (Number(order.talabatDeliveryFee) || 0) : 0;
  const subtotal = total - fee - tServiceFee - tDeliveryFee + discount;
  const dt = order.createdAt ? new Date(order.createdAt) : new Date();
  const dateText = dt.toLocaleDateString('ar-EG');
  const timeText = dt.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  const isDelivery = order.orderType === 'delivery';
  const mapUrl = orderMapUrl(order);

  // جرد المطبخ (كميات بس): الأقسام + إجمالي كل مكوّن من محتويات البوكسات + إجمالي الأصناف
  const kCats = order.report?.categories || [];
  const kBoxCat = kCats.find((c) => c.name === 'محتويات البوكسات');
  const kComps = Array.isArray(order.report?.componentTotals) ? order.report.componentTotals : [];
  const kTotalItems = kCats.filter((c) => c.name !== 'محتويات البوكسات').reduce((sum, c) => sum + (Number(c.qty) || 0), 0);
  const kClosed = order.meta?.status === 'closed' || !!order.meta?.closedAt;
  const isDay = !!order.meta?.dayKitchen;

  return createPortal(
    <div id="receipt-print" dir="rtl">
      <style>{`
        #receipt-print { display: none; }
        @page { size: 80mm 2000mm; margin: 0; }
        @media print {
          body > *:not(#receipt-print) { display: none !important; }
          html, body { margin: 0 !important; padding: 0 !important; height: auto !important; background: #fff !important; }
${RECEIPT_CSS}
        }
      `}</style>

      {type === 'driver-summary' ? (
        <DriverSummaryBody summary={order.driverSummary} />
      ) : type === 'day' ? (
        <DayReportBody order={order} />
      ) : type === 'report' ? (
        <ReportBody order={order} />
      ) : type === 'kitchen-summary' ? (
        <>
          <div className="rc-center"><h1 className="rc-title">{RESTAURANT_NAME}</h1><p className="rc-big">{isDay ? 'جرد مطبخ — اليوم الكامل' : 'جرد مطبخ — نيت سيلز'}</p>{isDay && <p className="rc-sub">{order.meta?.dayLabel || ''}</p>}</div>
          <div className="rc-line" />
          <div>الكاشير: {order.meta?.closedBy || order.report?.openedBy || '-'}</div>
          {isDay ? <div>اليوم: {order.meta?.dayLabel || fmtDT(order.report?.from)}</div> : <div>فتح الوردية: {fmtDT(order.report?.from)}</div>}
          {!isDay && kClosed && <div>تقفيل الوردية: {fmtDT(order.meta?.closedAt)}</div>}
          {isDay ? <div>اليوم الكامل — كل الورديات</div> : <div>الحالة: {kClosed ? 'مقفولة' : 'مفتوحة'}</div>}
          <div className="rc-line" />
          <div className="rc-row rc-big"><span>عدد الأوردرات</span><span>{order.report?.count || 0}</span></div>
          <div className="rc-line" />
          <div className="rc-center rc-big">الأصناف المباعة والكميات</div>
          {kCats.length === 0 ? <div className="rc-center">{isDay ? 'مفيش أصناف مباعة النهارده' : 'مفيش أصناف مباعة في الوردية'}</div> : kCats.map((c, i) => (
            <div key={i} style={{ marginTop: 8, breakInside: 'avoid' }}>
              <div className="rc-row" style={{ fontSize: 17, fontWeight: 900 }}><span>{c.name}</span><span>{c.qty} قطعة</span></div>
              {(c.items || []).map((it, j) => <div key={j} className="rc-row" style={{ fontSize: 15, fontWeight: 900 }}><span>{it.name}</span><span>× {it.qty}</span></div>)}
            </div>
          ))}
          {(order.report?.burgerLevels || []).length > 0 && (
            <>
              <div className="rc-line" />
              <div className="rc-center rc-big">البرجر حسب الحجم</div>
              {order.report.burgerLevels.map((l, i) => <div key={i} className="rc-row rc-big"><span>{l.name}</span><span>× {l.qty}</span></div>)}
            </>
          )}
          {kComps.length > 0 ? (
            <div style={{ breakInside: 'avoid' }}>
              <div className="rc-line" />
              <div className="rc-center rc-big">إجمالي المكونات</div>
              {kComps.map((it, j) => <div key={j} className="rc-row rc-total"><span>إجمالي {it.name}</span><span>{it.qty} قطعة</span></div>)}
            </div>
          ) : kBoxCat && (kBoxCat.items || []).length > 0 && (
            <>
              <div className="rc-line" />
              <div className="rc-center rc-big">إجمالي محتويات البوكسات</div>
              {(kBoxCat.items || []).map((it, j) => <div key={j} className="rc-row rc-total"><span>إجمالي {it.name}</span><span>{it.qty} قطعة</span></div>)}
            </>
          )}
          <div style={{ breakInside: 'avoid' }}>
            <div className="rc-line" />
            <div className="rc-row rc-total"><span>إجمالي الأصناف</span><span>{kTotalItems} قطعة</span></div>
            <div className="rc-center rc-sub">{isDay ? 'الكميات تخص اليوم الكامل — من غير الأوردرات الملغية' : 'الكميات تخص الوردية دي فقط — من غير الأوردرات الملغية'}</div>
          </div>
        </>
      ) : type === 'kitchen' ? (
        <>
          <div className="rc-center rc-big">🍳 أوردر المطبخ{order.editedAt ? ' — ✏️ معدّل' : ''}</div>
          <div className="rc-kid" dir="ltr">#{order.shiftReceiptNo ? order.shiftReceiptNo : order.orderId}</div>
          {order.offline && <div className="rc-note">📴 أوفلاين — الرقم المؤقت: <span dir="ltr">{order.tempNo || order.orderId}</span></div>}
          {(order.shiftReceiptNo || (order.orderType === 'talabat' && order.talabatNo)) && <div className="rc-center rc-small">{order.shiftReceiptNo ? `رقم النظام: #${order.orderId}` : ''}{order.orderType === 'talabat' && order.talabatNo ? `${order.shiftReceiptNo ? ' | ' : ''}رقم طلبات: ${order.talabatNo}` : ''}</div>}
          <div className="rc-row rc-big"><span>{typeLabel(order)}</span><span>{timeText}</span></div>
          {order.deliveryDriverName && <div className="rc-big">🛵 السائق: {order.deliveryDriverName}</div>}
          <div className="rc-line" />
          {items.map((it, i) => (
            <div key={i} className="rc-kitem">
              <span className="rc-kqty">{it.quantity}×</span>
              <span>{it.name}<ItemExtras it={it} big /></span>
            </div>
          ))}
          {order.orderNote && <div className="rc-note">💬 {order.orderNote}</div>}
          <div className="rc-line" />
          <div className="rc-center rc-sub">{dateText}</div>
        </>
      ) : (
        <>
          <div className="rc-center"><h1 className="rc-title">{RESTAURANT_NAME}</h1><p className="rc-sub">📞 {RESTAURANT_PHONE}</p></div>
          <div className="rc-line" />
          <div className="rc-row rc-big"><span>رقم الإيصال</span><span dir="ltr">#{order.shiftReceiptNo ? order.shiftReceiptNo : order.orderId}</span></div>
          {(order.shiftReceiptNo || (order.orderType === 'talabat' && order.talabatNo)) && <div className="rc-small">{order.shiftReceiptNo ? `رقم النظام: #${order.orderId}` : ''}{order.orderType === 'talabat' && order.talabatNo ? `${order.shiftReceiptNo ? ' | ' : ''}رقم طلبات: ${order.talabatNo}` : ''}</div>}
          <div className="rc-row"><span>التاريخ: {dateText}</span><span>الوقت: {timeText}</span></div>
          {cashierName && <div className="rc-row"><span>الكاشير: {cashierName}</span></div>}
          <div className="rc-line" />
          <div className="rc-big">{typeLabel(order)}</div>
          {order.customerName && order.customerName !== '-' && order.customerName !== 'طلبات' && <div>الاسم: {order.customerName}</div>}
          {order.customerPhone && order.customerPhone !== '-' && <div className={order.orderType === 'talabat' ? 'rc-big' : undefined}>التليفون: <span dir="ltr">{order.customerPhone}</span></div>}
          {isDelivery && <div>المنطقة: {order.area || order.zoneName || 'الشروق'}</div>}
          {(isDelivery || order.orderType === 'talabat') && order.customerAddress && order.customerAddress !== '-' && order.customerAddress !== 'استلام من الفرع' && <div className={order.orderType === 'talabat' ? 'rc-big' : undefined}>العنوان{order.addressLabel ? ` (${order.addressLabel})` : ''}: {order.customerAddress}</div>}
          {order.deliveryDriverName && <div className="rc-big">🛵 السائق: {order.deliveryDriverName}</div>}
          {isDelivery && mapUrl && (
            <div className="rc-center" style={{ margin: '6px 0' }}>
              <QrSvg value={mapUrl} mm={38} />
              <div className="rc-small">📍 امسح الكود لفتح موقع العميل</div>
            </div>
          )}
          <div className="rc-line" />
          <table>
            <thead><tr><th>الصنف</th><th style={{ textAlign: 'center' }}>كمية</th><th className="rc-num">السعر</th></tr></thead>
            <tbody>
              {items.map((it, i) => (
                <tr key={i}>
                  <td>{it.name}<ItemExtras it={it} /></td>
                  <td style={{ textAlign: 'center' }}>{it.quantity}</td>
                  <td className="rc-num">{(Number(it.price) || 0) * (Number(it.quantity) || 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {order.orderNote && <div className="rc-note">💬 {order.orderNote}</div>}
          <div className="rc-line" />
          <div className="rc-row"><span>المجموع</span><span>{subtotal} ج</span></div>
          {discount > 0 && <div className="rc-row"><span>خصم {discountLabel(order)}</span><span>- {discount} ج</span></div>}
          {isDelivery && <div className="rc-row"><span>التوصيل</span><span>{fee} ج</span></div>}
          {talabatOwn && tServiceFee > 0 && <div className="rc-row"><span>رسوم الخدمة</span><span>{tServiceFee} ج</span></div>}
          {talabatOwn && tDeliveryFee > 0 && <div className="rc-row"><span>رسوم التوصيل</span><span>{tDeliveryFee} ج</span></div>}
          <div className="rc-row rc-total"><span>الإجمالي</span><span>{total} ج</span></div>
          {order.paymentMethod && <div className="rc-row"><span>الدفع</span><span>{payText(order)}</span></div>}
          <div className="rc-line" />
          <div className="rc-center rc-sub">شكراً لاختياركم {RESTAURANT_NAME} ❤️</div>
          <div className="rc-center rc-sub">بالهنا والشفا</div>
        </>
      )}
    </div>,
    document.body
  );
};

const ChatStaffPanel = ({ authFetch, conversations, refreshConversations }) => {
  const [selectedPhone, setSelectedPhone] = useState(null);
  const [thread, setThread] = useState([]);
  const [threadLoading, setThreadLoading] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replyBusy, setReplyBusy] = useState(false);
  const [replyError, setReplyError] = useState('');
  const scrollRef = useRef(null);

  const fetchThread = async (phone) => {
    try {
      const res = await authFetch(`/api/chat/conversations/${encodeURIComponent(phone)}/messages`);
      const data = await res.json();
      if (Array.isArray(data.messages)) setThread(data.messages);
    } catch (err) {}
  };

  const selectConv = (phone) => {
    setSelectedPhone(phone);
    setReplyText('');
    setReplyError('');
    setThreadLoading(true);
    fetchThread(phone).finally(() => { setThreadLoading(false); refreshConversations(); });
  };

  // تحديث المحادثة المفتوحة كل 5 ثواني عشان الكاشير تشوف الرسايل الجديدة وهي بترد
  useEffect(() => {
    if (!selectedPhone) return;
    const iv = setInterval(() => fetchThread(selectedPhone), 5000);
    return () => clearInterval(iv);
  }, [selectedPhone]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [thread, selectedPhone]);

  const sendReply = async () => {
    const text = replyText.trim();
    if (!text || !selectedPhone || replyBusy) return;
    setReplyBusy(true);
    setReplyError('');
    try {
      const res = await authFetch(`/api/chat/conversations/${encodeURIComponent(selectedPhone)}/reply`, { method: 'POST', body: JSON.stringify({ text: text.slice(0, 500) }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setReplyError(data.error || 'تعذر إرسال الرد، حاول تاني.'); setReplyBusy(false); return; }
      setReplyText('');
      await fetchThread(selectedPhone);
      refreshConversations();
    } catch (err) { setReplyError('تعذر الاتصال بالسيرفر، حاول تاني.'); }
    setReplyBusy(false);
  };

  const selected = conversations.find((c) => c.phone === selectedPhone);

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {/* قايمة المحادثات */}
      <div className={`bg-[#100609] border border-[#1F0A0E] rounded-2xl overflow-hidden ${selectedPhone ? 'hidden md:block' : ''}`}>
        <h3 className="px-4 py-3 font-black text-[#FFB800] border-b border-[#1F0A0E]">💬 محادثات العملاء</h3>
        {conversations.length === 0 && <p className="text-zinc-500 text-sm text-center py-10">لسه مفيش رسايل من عملاء ✨</p>}
        <div className="max-h-[60vh] overflow-y-auto">
          {conversations.map((c) => (
            <button key={c.phone} type="button" onClick={() => selectConv(c.phone)} className={`w-full text-right px-4 py-3 border-b border-[#1F0A0E] hover:bg-[#1F0A0E] transition ${selectedPhone === c.phone ? 'bg-[#1F0A0E]' : ''}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-white text-sm">{c.name || 'عميل'} <span className="text-zinc-400 font-normal" dir="ltr">{c.phone}</span></span>
                {c.unread > 0 && <span className="bg-red-600 text-white text-[11px] font-black px-2 py-0.5 rounded-full shrink-0">{c.unread} جديد</span>}
              </div>
              <p className="text-zinc-400 text-xs truncate mt-1">{c.lastFrom === 'staff' ? 'أنت: ' : ''}{c.lastText}</p>
              <p className="text-zinc-500 text-[11px] mt-0.5">{fmtDT(c.lastAt)}</p>
            </button>
          ))}
        </div>
      </div>

      {/* المحادثة المفتوحة */}
      <div className={`md:col-span-2 bg-[#100609] border border-[#1F0A0E] rounded-2xl overflow-hidden flex flex-col ${!selectedPhone ? 'hidden md:flex' : ''}`}>
        {!selectedPhone ? (
          <p className="text-zinc-500 text-center py-20">اختار محادثة من القايمة عشان تشوف الرسايل وترد 👈</p>
        ) : (
          <>
            <div className="px-4 py-3 border-b border-[#1F0A0E] flex items-center gap-3">
              <button type="button" onClick={() => setSelectedPhone(null)} className="md:hidden text-zinc-300 bg-zinc-800 px-3 py-1.5 rounded-lg text-xs font-bold">→ رجوع</button>
              <div>
                <p className="font-black text-white">{selected?.name || 'عميل'} <span className="text-zinc-400 font-normal text-sm" dir="ltr">{selectedPhone}</span></p>
                <p className="text-zinc-500 text-xs">ردّك بيوصل للعميل على طول وبيعمل صوت عنده 🔊</p>
              </div>
            </div>
            <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 max-h-[55vh] min-h-[300px] bg-[#050304]">
              {threadLoading && thread.length === 0 && <p className="text-zinc-500 text-center text-sm py-8">بيحمّل الرسايل...</p>}
              {thread.map((m) => (
                <div key={m.id} className={`flex ${m.from === 'staff' ? 'justify-start' : 'justify-end'}`}>
                  <div className={`max-w-[80%] px-3 py-2 rounded-2xl text-sm whitespace-pre-wrap break-words ${m.from === 'staff' ? 'bg-[#FF4500] text-white rounded-tr-sm' : 'bg-zinc-800 text-zinc-100 rounded-tl-sm'}`}>
                    {m.from === 'staff' && m.staffName && <p className="text-[11px] font-bold text-white/70 mb-0.5">{m.staffName}</p>}
                    <p>{m.text}</p>
                    <p className={`text-[10px] mt-1 ${m.from === 'staff' ? 'text-white/60' : 'text-zinc-500'}`}>{dayTime(m.createdAt)}</p>
                  </div>
                </div>
              ))}
            </div>
            {replyError && <p className="text-red-400 text-xs px-4 pt-2">{replyError}</p>}
            <div className="p-3 border-t border-[#1F0A0E] flex gap-2">
              <input value={replyText} onChange={(e) => setReplyText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') sendReply(); }} maxLength={500} placeholder="اكتب ردّك للعميل..." className="flex-1 bg-[#050304] border border-[#1F0A0E] rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-[#FF4500]" />
              <button type="button" onClick={sendReply} disabled={replyBusy || !replyText.trim()} className="bg-[#FF4500] hover:bg-[#E03D00] disabled:opacity-50 text-white font-black px-5 rounded-xl text-sm">إرسال 📤</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export const CashierDashboard = ({ initialTab = 'active' }) => {
  const [session, setSession] = useState(readSession);
  const [orders, setOrders] = useState([]);

  // زر Enter يأكد أي رسالة/نافذة مفتوحة بدل الماوس
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Enter') return;
      const tag = (e.target?.tagName || '').toLowerCase();
      if (tag === 'textarea') return;
      const btns = [...document.querySelectorAll('button')].filter((b) => b.offsetParent !== null && !b.disabled);
      const ok = btns.find((b) => /^(حسنًا|حسنا|موافق|تأكيد|OK|تمام)$/.test(b.textContent.trim()));
      if (ok) { e.preventDefault(); ok.click(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const [editingOrder, setEditingOrder] = useState(null);
  const editReturnTabRef = useRef(null); // الرجوع لتبويب التوصيل بعد تعديل طلب خرج مع السائق
  const [etaZones, setEtaZones] = useState([]); // مناطق التوصيل (لاقتراح وقت تلقائي في خانة وقت التوصيل)
  const [cashierTab, setCashierTab] = useState(initialTab === 'archive' ? 'active' : initialTab); // pos | active | shift | archive | delivery | stock | staff | chat
  const [soundReady, setSoundReady] = useState(false);

  // شات دعم العملاء: قايمة المحادثات + صوت عند رسالة عميل جديدة
  const [chatConvs, setChatConvs] = useState([]);
  const chatLastSeenRef = useRef({});
  const chatLoadedRef = useRef(false);
  const chatUnreadTotal = chatConvs.reduce((s, c) => s + (c.unread || 0), 0);

  const [theme, setTheme] = useState(() => { try { return localStorage.getItem('bahbahPosTheme') || 'light'; } catch (e) { return 'light'; } });
  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    try { localStorage.setItem('bahbahPosTheme', next); } catch (e) {}
  };

  const [shiftData, setShiftData] = useState(null); // { shift, report } | null (لسه بيتحمل)

  const [stockItems, setStockItems] = useState([]);
  const [stockCats, setStockCats] = useState([]);
  const [stockSearch, setStockSearch] = useState('');
  const [stockLoading, setStockLoading] = useState(false);

  const [paymentModal, setPaymentModal] = useState(null); // تأكيد طريقة الدفع فقط لو مش مسجلة
  const [completionPay, setCompletionPay] = useState('cash');
  const [cancelModal, setCancelModal] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelPin, setCancelPin] = useState('');
  const [payModal, setPayModal] = useState(null);
  const [custModal, setCustModal] = useState(null); // { ord, name, phone, address, area, location }
  const [custSavedHint, setCustSavedHint] = useState(false); // ✓ بيانات محفوظة ظهرت من رقم الهاتف
  const custAutoRef = useRef({ name: '', address: '', area: '', location: '' });
  const custModalRef = useRef(null);
  useEffect(() => { custModalRef.current = custModal; }, [custModal]);
  const [custBusy, setCustBusy] = useState(false);
  const [custToast, setCustToast] = useState('');
  const [paySplitRows, setPaySplitRows] = useState(null);

  const [driverNames, setDriverNames] = useState([]);
  const [deliveryModal, setDeliveryModal] = useState(null); // طلب التوصيل الجاري إخراجه مع سائق
  const [deliveryPay, setDeliveryPay] = useState('');
  const [newDriverName, setNewDriverName] = useState('');
  const [deliveryBusy, setDeliveryBusy] = useState(false);
  const deliveryBusyRef = useRef(false);
  const [staff, setStaff] = useState([]);
  const [newName, setNewName] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const audioCtxRef = useRef(null);
  const token = session?.token;
  const user = session?.user;
  const isAdmin = user?.role === 'admin';

  // ===== الطباعة =====
  const [shiftClosings, setShiftClosings] = useState([]);
  // الأرشيف: أيام متتالية الأحدث أولًا بلا منتقي تاريخ، وبحث برقم الهاتف أو الطلب.
  // totals داخل كل يوم للمدير فقط، ولا تصل إلى الكاشير أصلًا.
  const [archiveDays, setArchiveDays] = useState([]);
  const [archiveToday, setArchiveToday] = useState('');
  const [archiveNextBefore, setArchiveNextBefore] = useState(null);
  const [archiveHasMore, setArchiveHasMore] = useState(false);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [archiveLoadingMore, setArchiveLoadingMore] = useState(false);
  const [archiveQuery, setArchiveQuery] = useState('');
  const [archiveSearchDays, setArchiveSearchDays] = useState(null); // null = بلا بحث
  const [archiveSearching, setArchiveSearching] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState({}); // مفاتيح الطلبات المفتوحة في الأرشيف
  const [deliveryOpen, setDeliveryOpen] = useState({}); // تفاصيل طلبات التوصيل المفتوحة
  const archiveSeqRef = useRef(0);
  const [printJob, setPrintJob] = useState(null);
  const [printTick, setPrintTick] = useState(0);
  const [autoPrint, setAutoPrint] = useState(() => {
    try { return localStorage.getItem('bahbahAutoPrint') !== 'off'; } catch (e) { return true; }
  });
  const autoPrintRef = useRef(autoPrint);
  const printQueueRef = useRef([]);
  const printedRef = useRef(null);
  const seededRef = useRef(false);

  const loadPrinted = () => {
    if (printedRef.current) return printedRef.current;
    let arr = null;
    try { arr = JSON.parse(localStorage.getItem('bahbahPrintedOrderIds')); } catch (e) {}
    printedRef.current = new Set(Array.isArray(arr) ? arr : []);
    printedRef.current.hadStorage = Array.isArray(arr);
    return printedRef.current;
  };

  const savePrinted = () => {
    try { localStorage.setItem('bahbahPrintedOrderIds', JSON.stringify(Array.from(printedRef.current).slice(-500))); } catch (e) {}
  };

  const printKeyOf = (ord) => String(ord?.clientUuid || ord?._id || ord?.orderId || '');
  const requestPrint = (ord, type = 'customer') => {
    if (type === 'kitchen' && printQueueRef.current.some(j => j.type === 'kitchen' && printKeyOf(j.order) === printKeyOf(ord))) return;
    printQueueRef.current.push({ order: ord, type });
    setPrintTick(t => t + 1);
  };

  const toggleAutoPrint = () => {
    const next = !autoPrint;
    setAutoPrint(next);
    autoPrintRef.current = next;
    try { localStorage.setItem('bahbahAutoPrint', next ? 'on' : 'off'); } catch (e) {}
  };

  const handleAutoPrint = (list) => {
    const printed = loadPrinted();
    if (!seededRef.current) {
      seededRef.current = true;
      if (!printed.hadStorage) {
        list.forEach(o => printed.add(o._id || o.orderId));
        savePrinted();
        return;
      }
    }
    const fresh = list.filter(o => !printed.has(o._id || o.orderId) && !o.printedAt).sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    if (fresh.length === 0) return;
    fresh.forEach(o => {
      if (o.status === 'completed' || o.status === 'cancelled') {
        printed.add(o._id || o.orderId);
      } else if (autoPrintRef.current) {
        printed.add(o._id || o.orderId);
        requestPrint(o, 'kitchen');
      }
      // لو الطباعة التلقائية مقفولة: الأوردر بيفضل برّه المجموعة عشان يطبع لما تتفتح
    });
    savePrinted();
  };

  useEffect(() => {
    if (printJob || printQueueRef.current.length === 0) return;
    setPrintJob(printQueueRef.current.shift());
  }, [printTick, printJob]);

  useEffect(() => {
    if (!printJob) return;
    const t1 = setTimeout(() => {
      // قيس طول الريسيت/التقرير واعمل صفحة الطباعة بطوله بالظبط (80مم × الطول)
      // عشان التقرير الطويل يطلع حتة واحدة على الرول من غير ما يتقسم على صفحتين
      try {
        const el = document.getElementById('receipt-print');
        // سقف طول الصفحة حسب نوع الطباعة: الريسيتات القصيرة سقفها صغير
        // عشان أي قياس غلط ميعملش صفحة عملاقة تسحب ورق فاضي وتلف الريسيت
        const longPrint = ['report', 'day', 'kitchen-summary', 'driver-summary'].includes(printJob.type);
        const capMm = longPrint ? 3000 : 400;
        let h = 0;
        if (el) {
          const measureStyle = document.createElement('style');
          measureStyle.textContent = RECEIPT_CSS.replaceAll('#receipt-print', '#receipt-print.rc-measure')
            + '\n#receipt-print.rc-measure { display: block !important; position: fixed !important; left: -9999px !important; top: 0 !important; right: auto !important; bottom: auto !important; height: auto !important; min-height: 0 !important; max-height: none !important; margin: 0 !important; visibility: hidden !important; }';
          document.body.appendChild(measureStyle);
          el.classList.add('rc-measure');
          // الطول الحقيقي للعنصر نفسه — مش scrollHeight اللي ممكن يكبر
          // بسبب محتوى فايض أو طول الصفحة اللي وراه
          h = Math.max(el.getBoundingClientRect().height || 0, el.scrollHeight || 0, el.offsetHeight || 0);
          el.classList.remove('rc-measure');
          measureStyle.remove();
        }
        // دايماً حدّد حجم الصفحة حتى لو القياس فشل، عشان ميتبقاش
        // حجم قديم عملاق من طبعة سابقة
        let pageStyle = document.getElementById('receipt-page-size');
        if (!pageStyle) { pageStyle = document.createElement('style'); pageStyle.id = 'receipt-page-size'; document.body.appendChild(pageStyle); }
        const mm = longPrint && h <= 0 ? 2000 : Math.min(capMm, Math.max(120, Math.ceil(h * 25.4 / 96) + 15));
        pageStyle.textContent = `@page { size: 80mm ${mm}mm; margin: 0; }`;
      } catch (e) {}
      try { window.print(); } catch (e) {}
      // علّم الأوردر كمطبوع بعد ما مهمة الطباعة اشتغلت، مش قبلها
      if (!['report', 'day', 'kitchen-summary', 'driver-summary'].includes(printJob.type) && token && !printJob.order?.offline && (printJob.order?._id || printJob.order?.orderId)) {
        const printId = printJob.order._id || printJob.order.orderId;
        void authFetch(`/api/orders/${printId}/printed`, { method: 'POST' }).catch(() => {});
      }
      setTimeout(() => setPrintJob(null), 300);
    }, ['report', 'day', 'kitchen-summary', 'driver-summary'].includes(printJob.type) ? 350 : 50);
    return () => clearTimeout(t1);
  }, [printJob]);

  useEffect(() => {
    if (!token) return;
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [token]);

  useEffect(() => {
    if (!token) return;
    unlockAudio();
    const t = setTimeout(() => {
      if (audioCtxRef.current && audioCtxRef.current.state === 'running') setSoundReady(true);
    }, 400);
    return () => clearTimeout(t);
  }, [token]);

  const logout = () => {
    clearSession();
    setSession(null);
    setOrders([]);
    setStaff([]);
    setShiftData(null);
    setSoundReady(false);
    setCashierTab('active');
  };

  const authFetch = (path, options = {}) => authRequest(token, path, options, logout);

  const unlockAudio = () => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current) {
        const c = new AudioCtx();
        c.onstatechange = () => setSoundReady(c.state === 'running');
        audioCtxRef.current = c;
      }
      audioCtxRef.current.resume();
      if (audioCtxRef.current.state === 'running') setSoundReady(true);
    } catch (err) {}
  };

  const enableSound = async () => {
    unlockAudio();
    try {
      await audioCtxRef.current.resume();
      setSoundReady(audioCtxRef.current.state === 'running');
    } catch (err) { setSoundReady(false); }
  };

  const playBeep = () => {
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    const beep = (start, freq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.connect(gain);
      gain.connect(ctx.destination);
      const t0 = ctx.currentTime + start;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.8, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.4);
      osc.start(t0);
      osc.stop(t0 + 0.45);
    };
    beep(0, 880); beep(0.5, 1100); beep(1.0, 880);
  };

  const handleLoggedIn = (data) => {
    saveSession(data);
    setSession(data);
    enableSound();
  };

  const fetchOrdersSeqRef = useRef(0);
  const fetchOrders = async () => {
    const seq = ++fetchOrdersSeqRef.current;
    try {
      const res = await authFetch('/api/orders?scope=live');
      const data = await res.json();
      // رد قديم وصل متأخرًا لا يرجّع حالة الطلبات لورا (كان يرجّع الطلب بعد خروجه)
      if (seq !== fetchOrdersSeqRef.current) return;
      if (Array.isArray(data)) {
        const merged = data.map((o) => {
          const pend = pendingStatusRef.current.get(String(o._id || o.orderId));
          return pend ? { ...o, ...pend } : o;
        });
        // ما نعيدش رسم الشاشة كل ثانيتين لو مفيش حاجة اتغيرت — ده كان بيعلّق الدوسات
        const sig = JSON.stringify(merged.map((o) => [o._id || o.orderId, o.status, o.phoneStatus, o.grandTotal, o.outForDeliveryAt || '', o.deliveryDriverName || '', o.paymentMethod || '', JSON.stringify(o.paymentSplit || []), o.deliveryFee || 0, o.etaMinutes || '', o.orderType || '', o.talabatDelivery || '', o.talabatDriverFee || 0, o.talabatDeliveryFee || 0, o.customerName || '', o.customerPhone || '', o.customerAddress || '']));
        if (sig !== fetchOrders._sig) { fetchOrders._sig = sig; setOrders(merged); }
        handleAutoPrint(merged);
      }
    } catch (err) {}
  };

  // الأرشيف: تحميل آخر 7 أيام عمل، ثم أيام أقدم عند الطلب، وبحث في كل الأيام.
  const fetchArchiveFirst = async () => {
    const seq = ++archiveSeqRef.current;
    setArchiveLoading(true);
    try {
      const res = await authFetch('/api/orders/archive?days=2');
      const d = await res.json().catch(() => null);
      if (seq !== archiveSeqRef.current) return;
      if (res.ok && d && Array.isArray(d.days)) {
        setArchiveDays(d.days);
        setArchiveToday(d.today || '');
        setArchiveNextBefore(d.nextBefore || null);
        setArchiveHasMore(!!d.hasMore);
      }
    } catch (err) {}
    if (seq === archiveSeqRef.current) setArchiveLoading(false);
  };
  const fetchArchiveOlder = async () => {
    if (!archiveNextBefore || archiveLoadingMore) return;
    setArchiveLoadingMore(true);
    try {
      const res = await authFetch(`/api/orders/archive?days=7&before=${archiveNextBefore}`);
      const d = await res.json().catch(() => null);
      if (res.ok && d && Array.isArray(d.days)) {
        setArchiveDays((prev) => {
          const seen = new Set(prev.map((x) => x.day));
          return [...prev, ...d.days.filter((x) => !seen.has(x.day))];
        });
        setArchiveNextBefore(d.nextBefore || null);
        setArchiveHasMore(!!d.hasMore);
      }
    } catch (err) {}
    setArchiveLoadingMore(false);
  };
  useEffect(() => {
    if (!token || cashierTab !== 'archive') return;
    if (archiveDays.length === 0) fetchArchiveFirst(); // اتحمّل مرة، ما نعيدش التحميل كل ما نفتح التبويب
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, cashierTab]);
  useEffect(() => {
    if (!token || cashierTab !== 'archive') return;
    const q = archiveQuery.trim();
    if (!q) { setArchiveSearchDays(null); setArchiveSearching(false); return; }
    let cancelled = false;
    setArchiveSearching(true);
    const t = setTimeout(async () => {
      try {
        const res = await authFetch(`/api/orders/archive?q=${encodeURIComponent(q)}`);
        const d = await res.json().catch(() => null);
        if (cancelled) return;
        if (res.ok && d && Array.isArray(d.days)) {
          setArchiveSearchDays(d.days);
          if (d.today) setArchiveToday(d.today);
        } else setArchiveSearchDays([]);
      } catch (err) { if (!cancelled) setArchiveSearchDays([]); }
      if (!cancelled) setArchiveSearching(false);
    }, 350);
    return () => { cancelled = true; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, cashierTab, archiveQuery]);

  // الوردية المفتوحة + تقرير X اللحظي
  const refreshShiftSeqRef = useRef(0);
  const refreshShift = async () => {
    const seq = ++refreshShiftSeqRef.current;
    try {
      const res = await authFetch('/api/shifts/current');
      const d = await res.json();
      if (res.ok && seq === refreshShiftSeqRef.current) setShiftData(d);
    } catch (err) {}
  };

  // سجل الورديات المقفولة
  const fetchShifts = async () => {
    if (!isAdmin) return;
    try {
      const res = await authFetch('/api/shifts');
      const data = await res.json();
      if (Array.isArray(data)) setShiftClosings(data);
    } catch (err) {}
  };

  const fetchStock = async () => {
    setStockLoading(true);
    try {
      const [ri, rc] = await Promise.all([fetch(`${API_BASE}/api/items`), fetch(`${API_BASE}/api/categories`)]);
      const di = await ri.json();
      const dc = await rc.json();
      if (Array.isArray(di)) setStockItems(di.map(({ _id, name, category, available, order }) => ({ _id, name, category, available, order })));
      if (Array.isArray(dc)) setStockCats(dc);
    } catch (err) {}
    setStockLoading(false);
  };

  const toggleStock = async (item) => {
    const next = item.available === false;
    setStockItems(prev => prev.map(i => (i._id === item._id ? { ...i, available: next } : i)));
    try {
      const res = await authFetch(`/api/items/${item._id}/availability`, { method: 'PUT', body: JSON.stringify({ available: next }) });
      if (!res.ok) throw new Error('fail');
    } catch (err) {
      setStockItems(prev => prev.map(i => (i._id === item._id ? { ...i, available: !next } : i)));
      alert('تعذر تغيير حالة الصنف، حاول تاني');
    }
  };

  const fetchDriverNames = async () => {
    try {
      const res = await authFetch('/api/driver-names');
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.driverNames)) setDriverNames(data.driverNames);
    } catch (err) {}
  };

  const fetchStaff = async () => {
    if (!isAdmin) return;
    try {
      const res = await authFetch('/api/staff');
      const data = await res.json();
      if (Array.isArray(data)) setStaff(data);
    } catch (err) {}
  };

  useEffect(() => {
    if (!token) return;
    fetchOrders();
    if (isAdmin) fetchShifts();
    fetch(`${API_BASE}/api/zones`).then((r) => r.json()).then((d) => { if (Array.isArray(d)) setEtaZones(d); }).catch(() => {});
    const interval = setInterval(fetchOrders, 2000);
    return () => clearInterval(interval);
  }, [token]);

  const fetchChatConvs = async () => {
    try {
      const res = await authFetch('/api/chat/conversations');
      const data = await res.json();
      if (!Array.isArray(data.conversations)) return;
      // صوت عند رسالة عميل جديدة بس (مش عند أول تحميل، ومش عند ردود الكاشير نفسها)
      const alreadyLoaded = chatLoadedRef.current;
      let hasNew = false;
      data.conversations.forEach((c) => {
        const prev = chatLastSeenRef.current[c.phone];
        if (alreadyLoaded && c.lastFrom === 'customer' && c.unread > 0 && (!prev || new Date(c.lastAt) > new Date(prev))) hasNew = true;
        chatLastSeenRef.current[c.phone] = c.lastAt;
      });
      if (hasNew) playChatSound();
      chatLoadedRef.current = true;
      setChatConvs(data.conversations);
    } catch (err) {}
  };

  // تحديث محادثات الشات كل 5 ثواني طول ما شاشة الكاشير مفتوحة (من أي تبويب)
  useEffect(() => {
    if (!token) return;
    fetchChatConvs();
    const interval = setInterval(() => { if (!document.hidden) fetchChatConvs(); }, 5000);
    return () => clearInterval(interval);
  }, [token]);

  // الوردية: كل 20 ثانية، وكل 6 ثواني لو فاتح تبويب الوردية
  useEffect(() => {
    if (!token) return;
    refreshShift();
    const interval = setInterval(refreshShift, cashierTab === 'shift' ? 6000 : 20000);
    return () => clearInterval(interval);
  }, [token, cashierTab]);

  useEffect(() => {
    if (token && isAdmin && cashierTab === 'shift') fetchShifts();
    if (token && cashierTab === 'stock') fetchStock();
  }, [token, cashierTab]);

  useEffect(() => {
    if (token && isAdmin && cashierTab === 'staff') fetchStaff();
  }, [token, cashierTab]);

  useEffect(() => {
    if (token) fetchDriverNames();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const statusBusyRef = useRef(new Set());
  const pendingStatusRef = useRef(new Map()); // حالة متفائلة لسه السيرفر ما أكدهاش — البولينج ما يرجعهاش لورا
  const [actingKey, setActingKey] = useState(null);
  const updateOrderStatus = async (orderId, newStatus, extra = {}) => {
    const statusKey = `${orderId}::${newStatus || 'extra'}`;
    if (statusBusyRef.current.has(statusKey)) return false;
    statusBusyRef.current.add(statusKey);
    setActingKey(statusKey);
    if (newStatus) {
      pendingStatusRef.current.set(String(orderId), { status: newStatus, ...extra });
      setOrders((prev) => prev.map((o) => String(o._id || o.orderId) === String(orderId) ? { ...o, status: newStatus, ...extra } : o));
    }
    try {
      try {
        const res = await authFetch(`/api/orders/${orderId}`, { method: 'PUT', body: JSON.stringify(newStatus ? { status: newStatus, ...extra } : extra) });
        if (!res.ok) {
          const d = await res.json().catch(() => ({}));
          alert(d.error || 'حدث خطأ، حاول مرة أخرى');
          pendingStatusRef.current.delete(String(orderId));
          fetchOrders();
          return false;
        }
        // البولينج كل ثانيتين هيجيب الحالة المؤكدة؛ ما نعملش طلبات زيادة تبطأ الزرار
        setTimeout(() => pendingStatusRef.current.delete(String(orderId)), 5000);
        return true;
      } catch (err) {
        pendingStatusRef.current.delete(String(orderId));
        fetchOrders();
        if (err.message !== 'unauthorized') alert('تعذر الاتصال بالخادم، حاول مرة أخرى');
        return false;
      }
    } finally {
      statusBusyRef.current.delete(statusKey);
      setActingKey((cur) => (cur === statusKey ? null : cur));
    }
  };

  // إنهاء الطلب: طلب التوصيل يخرج أولًا مع السائق، ثم يُتمَّ من تبويب التوصيل.
  const doFinish = async (ord, extra = {}) => {
    const ok = await updateOrderStatus(ord._id || ord.orderId, 'completed', extra);
    if (ok && autoPrint) requestPrint({ ...ord, ...extra }, 'customer');
    return ok;
  };
  const openDeliveryModal = (ord) => {
    const miss = missingCustomerData(ord);
    if (miss.length) return alert(`لا يمكن إخراج الطلب قبل استكمال: ${miss.join('، ')}`);
    setDeliveryPay(ord.paymentMethod && ord.paymentMethod !== 'split' ? ord.paymentMethod : '');
    setNewDriverName('');
    setDeliveryModal(ord);
    fetchDriverNames();
  };
  const finishOrder = (ord) => {
    const miss = missingCustomerData(ord);
    if (miss.length) return alert(`لا يمكن إتمام الطلب قبل استكمال: ${miss.join('، ')}`);
    if (isOwnDelivery(ord)) {
      if (ord.outForDeliveryAt) { setCashierTab('delivery'); return; }
      openDeliveryModal(ord);
      return;
    }
    // طلبات «توصيل طلبات» والاستلام: إتمام مباشر إلى الأرشيف، دون تبويب التوصيل
    if (!ord.paymentMethod) {
      setCompletionPay('');
      setPaymentModal(ord);
      return;
    }
    doFinish(ord);
  };
  // خروج الطلب مع السائق بلمسة واحدة على اسمه، ثم طباعة إيصال العميل وانتقال الطلب إلى تبويب التوصيل
  const sendOutForDelivery = async (driverName) => {
    const ord = deliveryModal;
    const name = String(driverName || '').trim();
    if (!ord || deliveryBusyRef.current) return;
    if (name.length < 2) return alert('اختر اسم السائق قبل خروج الطلب');
    if (!ord.paymentMethod && !(ord.orderType === 'talabat' ? ['cash', 'visa'] : ['cash', 'visa', 'instapay', 'wallet']).includes(deliveryPay)) return alert(ord.orderType === 'talabat' ? 'طلبات: كاش أو فيزا بس' : 'اختر طريقة الدفع قبل خروج الطلب');
    deliveryBusyRef.current = true;
    setDeliveryBusy(true);
    try {
      const res = await authFetch(`/api/orders/${ord._id || ord.orderId}/out-for-delivery`, {
        method: 'PUT',
        body: JSON.stringify({ driverName: name, ...(ord.paymentMethod ? {} : { paymentMethod: deliveryPay }) })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { fetchOrders(); return alert(data.error || 'تعذر إخراج الطلب، حاول مرة أخرى'); }
      const updated = { ...ord, ...data };
      setOrders((prev) => prev.map((o) => String(o._id || o.orderId) === String(updated._id || updated.orderId) ? updated : o));
      if (!driverNames.includes(name)) setDriverNames((prev) => (prev.includes(name) ? prev : [...prev, name]));
      fetchDriverNames();
      setDeliveryModal(null);
      requestPrint(updated, 'customer');
      refreshShift();
    } catch (err) {
      if (err.message !== 'unauthorized') alert('تعذر الاتصال بالخادم، حاول مرة أخرى');
    } finally {
      deliveryBusyRef.current = false;
      setDeliveryBusy(false);
    }
  };
  const paymentBusyRef = useRef(false);
  const [paymentBusy, setPaymentBusy] = useState(false);
  const confirmPayment = async () => {
    const ord = paymentModal;
    if (!ord || paymentBusyRef.current) return;
    const extra = {};
    if (!ord.paymentMethod) {
      if (!['cash', 'visa', 'instapay', 'wallet'].includes(completionPay)) return alert('اختر طريقة الدفع قبل تأكيد التسليم');
      extra.paymentMethod = completionPay;
    }
    paymentBusyRef.current = true;
    setPaymentBusy(true);
    try {
      setPaymentModal(null);
      if (isOwnDelivery(ord)) {
        setDeliveryPay(extra.paymentMethod || ord.paymentMethod || '');
        setNewDriverName('');
        setDeliveryModal(ord);
        fetchDriverNames();
        return;
      }
      await doFinish(ord, extra);
    } finally {
      paymentBusyRef.current = false;
      setPaymentBusy(false);
    }
  };
  // إتمام طلب التوصيل من تبويبه: لا طباعة جديدة، فإيصال العميل طُبع عند الخروج
  const completeDeliveryOrder = async (ord) => {
    const miss = missingCustomerData(ord);
    if (miss.length) return alert(`لا يمكن إتمام الطلب قبل استكمال: ${miss.join('، ')}`);
    const ok = await updateOrderStatus(ord._id || ord.orderId, 'completed', {});
    if (ok) refreshShift();
  };

  const startCancel = (ord) => {
    setCancelReason(''); setCancelPin('');
    setCancelModal({ ...ord, requiresPin: !isAdmin && (ord.source === 'pos' || !!ord.printedAt || !!ord.paymentMethod) });
  };
  const cancelBusyRef = useRef(false);
  const [cancelBusy, setCancelBusy] = useState(false);
  const submitCancel = async () => {
    if (cancelBusyRef.current) return;
    const reason = cancelReason.trim();
    if (reason.length < 2) return alert('اكتب سبب الإلغاء');
    if (cancelModal?.requiresPin && !cancelPin.trim()) return alert('اكتب PIN الأدمن لإلغاء الأوردر المدفوع أو المطبوع');
    const ord = cancelModal;
    if (!ord) return;
    cancelBusyRef.current = true;
    setCancelBusy(true);
    setCancelModal(null);
    try {
      await updateOrderStatus(ord._id || ord.orderId, 'cancelled', { cancelReason: reason, adminPin: ord.requiresPin ? cancelPin.trim() : undefined });
      refreshShift();
    } finally {
      cancelBusyRef.current = false;
      setCancelBusy(false);
    }
    setCancelPin('');
  };

  const payBusyRef = useRef(false);
  const [payBusy, setPayBusy] = useState(false);
  const saveSplitPayment = async (ord) => {
    if (payBusyRef.current) return;
    const se = splitError(paySplitRows || [], Number(ord.grandTotal) || 0);
    if (se) return alert(se);
    const rows = paySplitRows.map(r => ({ method: r.method, amount: Number(r.amount) }));
    payBusyRef.current = true;
    setPayBusy(true);
    setPayModal(null); setPaySplitRows(null);
    try {
      const res = await authFetch(`/api/pos/orders/${ord._id || ord.orderId}`, { method: 'PUT', body: JSON.stringify({ paymentMethod: 'split', paymentSplit: rows }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return alert(d.error || 'تعذر حفظ التقسيم');
      fetchOrders(); refreshShift();
    } catch (err) { if (err.message !== 'unauthorized') alert('تعذر الاتصال بالسيرفر'); }
    finally { payBusyRef.current = false; setPayBusy(false); }
  };
  const changePayment = async (ord, method) => {
    setPayModal(null); setPaySplitRows(null);
    if (!method || method === ord.paymentMethod) return;
    if (payBusyRef.current) return;
    payBusyRef.current = true;
    setPayBusy(true);
    // تحديث فوري على الشاشة: هيحصّل ويرجع للمحل يتحسبوا من جديد في نفس اللحظة،
    // ثم يأتي تأكيد الخادم. أجرة التوصيل لا تتحرك من الدرج إلا عند التحصيل.
    setOrders((prev) => prev.map((o) => (String(o._id || o.orderId) === String(ord._id || ord.orderId) ? { ...o, paymentMethod: method, paymentSplit: undefined } : o)));
    try {
      const res = await authFetch(`/api/pos/orders/${ord._id || ord.orderId}`, { method: 'PUT', body: JSON.stringify({ paymentMethod: method }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { fetchOrders(); return alert(d.error || 'تعذر تغيير طريقة الدفع'); }
      if (d.order) setOrders((prev) => prev.map((o) => (String(o._id || o.orderId) === String(d.order._id || d.order.orderId) ? d.order : o)));
      fetchOrders(); refreshShift();
    } catch (err) { fetchOrders(); if (err.message !== 'unauthorized') alert('تعذر الاتصال بالسيرفر'); }
    finally { payBusyRef.current = false; setPayBusy(false); }
  };

  // استكمال بيانات العميل لطلب نشط ناقص البيانات — رقم الهاتف أولًا دائمًا
  const openCustModal = (ord) => { setCustSavedHint(false); custAutoRef.current = { name: '', address: '', area: '', location: '' }; setCustModal({
    ord,
    // طلب استلام لم يُختَر نوعه وقت الضرب: يمكن تحويله هنا إلى توصيل عادي
    kind: ord.orderType === 'pickup' ? 'pickup' : ord.orderType,
    name: ord.customerName && ord.customerName !== '-' && ord.customerName !== 'طلبات' ? ord.customerName : '',
    phone: ord.customerPhone && ord.customerPhone !== '-' ? ord.customerPhone : '',
    address: ord.customerAddress && ord.customerAddress !== '-' && ord.customerAddress !== 'استلام من الفرع' ? ord.customerAddress : '',
    area: ord.area || (ord.zoneName && ord.zoneName !== 'استلام من الفرع' ? ord.zoneName : ''),
    location: ord.locationUrl || '',
    deliveryFee: Number(ord.deliveryFee) > 0 ? String(ord.deliveryFee) : '',
    talabatDriverFee: Number(ord.talabatDriverFee) > 0 ? String(ord.talabatDriverFee) : '',
    talabatDeliveryFee: ord.talabatDeliveryFee !== undefined && ord.talabatDeliveryFee !== null ? String(ord.talabatDeliveryFee) : ''
  }); };
  // عند اكتمال رقم الهاتف تظهر البيانات المحفوظة فورًا (الاسم، والعنوان مع التوصيل
  // وتوصيل المطعم). الرقم غير المعروف يترك الحقول كما هي، ولا يُمسح ما كتبه الكاشير بيده.
  useEffect(() => {
    if (!custModal) return;
    const phone = normalizePhoneDigits(custModal.phone);
    if (!isEgMobile(phone)) { setCustSavedHint(false); return; }
    let cancelled = false;
    const t = setTimeout(() => {
      authFetch(`/api/pos/customers/lookup?phone=${phone}`).then((r) => r.json()).then((d) => {
        if (cancelled) return;
        const cur = custModalRef.current;
        if (!cur || normalizePhoneDigits(cur.phone) !== phone) return;
        const auto = custAutoRef.current;
        const needsAddress = true; // العنوان المحفوظ يظهر دائمًا وقابل للتعديل، أيًا كان نوع الطلب
        if (!d || !d.known || (!String(d.name || '').trim() && !String(d.address || '').trim())) {
          setCustSavedHint(false);
          const patch = {};
          if (auto.name && cur.name === auto.name) patch.name = '';
          if (auto.address && cur.address === auto.address) patch.address = '';
          if (auto.area && cur.area === auto.area) patch.area = '';
          if (auto.location && cur.location === auto.location) patch.location = '';
          custAutoRef.current = { name: '', address: '', area: '', location: '' };
          if (Object.keys(patch).length) setCustModal({ ...cur, ...patch });
          return;
        }
        setCustSavedHint(true);
        const patch = {};
        const nextAuto = { ...auto };
        if (String(d.name || '').trim()) { if (!cur.name.trim() || cur.name === auto.name) { patch.name = d.name; nextAuto.name = d.name; } }
        else if (auto.name && cur.name === auto.name) { patch.name = ''; nextAuto.name = ''; }
        if (needsAddress) {
          if (String(d.address || '').trim()) { if (!cur.address.trim() || cur.address === auto.address) { patch.address = d.address; nextAuto.address = d.address; } }
          else if (auto.address && cur.address === auto.address) { patch.address = ''; nextAuto.address = ''; }
          const areaName = d.area || d.zoneName || '';
          if (areaName && (cur.ord.orderType === 'delivery' || cur.kind === 'delivery') && (!cur.area || cur.area === auto.area)) { patch.area = areaName; nextAuto.area = areaName; }
          if (String(d.locationUrl || '').trim() && (cur.ord.orderType === 'delivery' || cur.kind === 'delivery') && (!cur.location.trim() || cur.location === auto.location)) { patch.location = d.locationUrl; nextAuto.location = d.locationUrl; }
        }
        custAutoRef.current = nextAuto;
        if (Object.keys(patch).length) setCustModal({ ...cur, ...patch });
      }).catch(() => {});
    }, 250);
    return () => { cancelled = true; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [custModal && custModal.phone, custModal && custModal.kind, custModal && (custModal.ord._id || custModal.ord.orderId)]);
  const saveCustModal = async () => {
    if (!custModal || custBusy) return;
    const ord = custModal.ord;
    const converting = ord.orderType === 'pickup' && custModal.kind === 'delivery';
    const effType = converting ? 'delivery' : ord.orderType;
    const draft = {
      ...ord, orderType: effType,
      customerName: custModal.name.trim(), customerPhone: normalizePhoneDigits(custModal.phone),
      customerAddress: custModal.address.trim(),
      deliveryFee: effType === 'delivery' ? (Number(custModal.deliveryFee) || 0) : ord.deliveryFee,
      talabatDriverFee: effType === 'talabat' && ord.talabatDelivery === 'own' ? (Number(custModal.talabatDriverFee) || 0) : ord.talabatDriverFee
    };
    const miss = missingCustomerData(draft);
    if (miss.length) { setCustToast(`⚠️ ما زالت بيانات ناقصة: ${miss.join('، ')}`); return; }
    if (custModal.phone.trim() && !isEgMobile(normalizePhoneDigits(custModal.phone))) { setCustToast('⚠️ رقم الهاتف غير صحيح (11 رقمًا يبدأ بـ 01)'); return; }
    setCustBusy(true);
    try {
      const res = await authFetch(`/api/orders/${ord._id || ord.orderId}/customer`, { method: 'PUT', body: JSON.stringify({
        customerName: custModal.name.trim() || ord.customerName || '',
        customerPhone: normalizePhoneDigits(custModal.phone),
        customerAddress: custModal.address.trim() || (converting ? '' : ord.customerAddress || ''),
        area: custModal.area || undefined, location: custModal.location.trim() || undefined,
        ...(converting ? { orderType: 'delivery' } : {}),
        ...(effType === 'delivery' ? { deliveryFee: Number(custModal.deliveryFee) || 0 } : {}),
        ...(effType === 'talabat' && ord.talabatDelivery === 'own' ? { talabatDriverFee: Number(custModal.talabatDriverFee) || 0, talabatDeliveryFee: custModal.talabatDeliveryFee === '' ? 0 : Number(custModal.talabatDeliveryFee) || 0 } : {})
      }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { setCustToast(`⚠️ ${d.error || 'تعذّر حفظ البيانات'}`); return; }
      if (d.order) setOrders((list) => list.map((o) => (String(o._id || o.orderId) === String(d.order._id || d.order.orderId) ? d.order : o)));
      setCustModal(null);
      setCustToast('✓ اكتملت البيانات، ويمكن الآن إتمام الطلب');
      fetchOrders();
    } catch (err) { if (err.message !== 'unauthorized') setCustToast('⚠️ تعذّر الاتصال بالسيرفر، حاول مرة أخرى'); }
    finally { setCustBusy(false); }
  };
  useEffect(() => {
    if (!custToast) return;
    const t = setTimeout(() => setCustToast(''), 3500);
    return () => clearTimeout(t);
  }, [custToast]);

  // أوردر اتعمل من شاشة الـPOS: نطبع المطبخ على طول ونعلّمه متطبوع عشان الاستعلام ما يطبعوش تاني
  const handlePosCreated = (ord) => {
    const printed = loadPrinted();
    // مفتاح فريد لكل طلب: الرقم المؤقت OF-001 يتكرر كل يوم فكان يمنع طباعة أول طلب أوفلاين
    const key = printKeyOf(ord);
    const alreadyPrinted = printed.has(key);
    printed.add(key);
    savePrinted();
    // طلب أوفلاين يطبع للمطبخ فورًا حتى لو الطباعة التلقائية مقفولة: لا نسخة منه على السيرفر بعد
    if ((autoPrintRef.current || ord.forcePrint) && !alreadyPrinted && !ord.printedLocally) requestPrint(ord, 'kitchen');
    if (!ord.offline) fetchOrders();
  };
  // أوردر أوفلاين اترفع للسيرفر: حدّث القايمة والوردية، من غير ما نطبع تاني
  // (الإيصال اتطبع وهو أوفلاين) — وعلّم الرقم الحقيقي إنه اتطبع عشان ميتطبعش مرتين.
  const handleOfflineUploaded = (ord) => {
    const printed = loadPrinted();
    printed.add(ord._id || ord.orderId);
    if (ord.tempNo) printed.add(ord.tempNo);
    if (ord.clientUuid) printed.add(ord.clientUuid);
    savePrinted();
    fetchOrders(); refreshShift();
  };


  // بعد حفظ تعديل أوردر: نطبع ورقة المطبخ لو الأصناف اتغيّرت، ونسأل عن فاتورة العميل
  const handleOrderEdited = (ord, info) => {
    setEditingOrder(null);
    // طلب خرج مع السائق يبقى معه (لا يتغير السائق ولا وقت الخروج) ونرجع لتبويب التوصيل
    if (editReturnTabRef.current) { setCashierTab(editReturnTabRef.current); editReturnTabRef.current = null; }
    if (info && info.changed === false) { fetchOrders(); return; }
    if (info && info.itemsChanged && autoPrintRef.current) requestPrint(ord, 'kitchen');
    if (window.confirm('اطبع فاتورة العميل المعدّلة؟')) requestPrint(ord, 'customer');
    fetchOrders();
    refreshShift();
  };

  const deleteOrder = async (id) => {
    if (!window.confirm('مسح الأوردر نهائياً؟')) return;
    try { await authFetch(`/api/orders/${id}`, { method: 'DELETE' }); fetchOrders(); refreshShift(); } catch (err) {}
  };

  // ===== إدارة الموظفين =====
  const handleAddStaff = async (e) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/staff', { method: 'POST', body: JSON.stringify({ name: newName, username: newUsername, password: newPassword }) });
      const data = await res.json();
      if (!res.ok) return alert(data.error || 'حصل خطأ');
      setNewName(''); setNewUsername(''); setNewPassword('');
      fetchStaff();
    } catch (err) {}
  };

  const handleResetPassword = async (s) => {
    const pass = window.prompt(`باسورد جديد لـ ${s.name}:`);
    if (!pass) return;
    try {
      const res = await authFetch(`/api/staff/${s._id}`, { method: 'PUT', body: JSON.stringify({ password: pass }) });
      const data = await res.json();
      if (!res.ok) return alert(data.error || 'حصل خطأ');
      alert('تم تغيير الباسورد ✅');
    } catch (err) {}
  };

  const handleToggleStaff = async (s) => {
    try {
      const res = await authFetch(`/api/staff/${s._id}`, { method: 'PUT', body: JSON.stringify({ active: !s.active }) });
      const data = await res.json();
      if (!res.ok) return alert(data.error || 'حصل خطأ');
      fetchStaff();
    } catch (err) {}
  };

  const handleDeleteStaff = async (s) => {
    if (!window.confirm(`مسح حساب ${s.name}؟`)) return;
    try {
      const res = await authFetch(`/api/staff/${s._id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) return alert(data.error || 'حصل خطأ');
      fetchStaff();
    } catch (err) {}
  };

  const newCount = orders.filter(o => o.status === 'pending').length;
  const preparingCount = orders.filter(o => (o.status === 'accepted' || o.status === 'preparing') && !(isOwnDelivery(o) && o.outForDeliveryAt)).length;
  const hasNewOrders = newCount > 0;

  useEffect(() => {
    if (!token || !soundReady || !hasNewOrders) return;
    playBeep();
    const ringInterval = setInterval(playBeep, 2500);
    return () => clearInterval(ringInterval);
  }, [token, soundReady, hasNewOrders]);

  // تبويب التوصيل: توصيل عادي + طلبات «توصيل المطعم» خرجا مع سائق فقط.
  // رايدر طلبات لا يدخله أبدًا ولو وُجد outForDeliveryAt قديمًا؛ يبقى نشطًا حتى يُتمَّ للأرشيف.
  const deliveryOrders = orders.filter(o => isOwnDelivery(o) && o.outForDeliveryAt && o.status !== 'completed' && o.status !== 'cancelled')
    .sort((a, b) => new Date(a.outForDeliveryAt) - new Date(b.outForDeliveryAt));
  const activeOrders = orders.filter(o => o.status !== 'completed' && o.status !== 'cancelled' && !(isOwnDelivery(o) && o.outForDeliveryAt));
  const shiftOpen = isAdmin ? true : (shiftData ? (shiftData.shift?.status === 'open' && shiftData.isOwnShift !== false) : null); // ضرب أوردر جديد للكاشير بوردية مفتوحة باسمه بس؛ الشيفت المقفول للتسجيل والتحصيل

  const renderOrderCard = (ord) => {
    const missingData = missingCustomerData(ord);
    return (
    <div key={ord._id || ord.orderId} className={`bg-[#100609] border rounded-2xl p-5 shadow-xl flex flex-col justify-between ${ord.status === 'cancelled' && ord.cancelledAfterPrint ? 'border-red-500 border-2 bg-red-950/30' : ord.status === 'cancelled' ? 'border-zinc-700 opacity-70' : ord.status === 'completed' ? 'border-[#1F0A0E]' : ['accepted', 'preparing', 'ready'].includes(ord.status) ? 'border-yellow-500/60' : 'border-red-500 animate-pulse'}`}>
      <div>
        <div className="flex justify-between items-center mb-3 border-b border-[#1F0A0E] pb-2">
          <span className="font-black text-[#FFB800] text-lg" dir="ltr">#{ord.shiftReceiptNo || ord.orderId || ord.talabatNo || ord.tempNo || ord._id || '—'}</span>
          <span className={`text-xs px-2.5 py-1 rounded-full font-bold ${ord.status === 'cancelled' ? 'bg-zinc-700 text-zinc-300' : ord.status === 'completed' ? 'bg-green-500/20 text-green-400' : (ord.status === 'accepted' || ord.status === 'preparing') && ord.outForDeliveryAt ? 'bg-orange-500/30 text-orange-300' : ord.status === 'preparing' ? 'bg-yellow-500/20 text-yellow-400' : ord.status === 'ready' ? 'bg-green-500/20 text-green-400' : ord.status === 'accepted' ? 'bg-yellow-500/20 text-yellow-400' : 'bg-red-500/20 text-red-400'}`}>
            {ord.status === 'cancelled' && ord.cancelledAfterPrint ? '⚠️ ملغي بعد الطباعة' : ord.status === 'cancelled' ? 'ملغي ✖' : ord.status === 'completed' ? 'مكتمل ✅' : (ord.status === 'accepted' || ord.status === 'preparing') && ord.outForDeliveryAt ? '🛵 مع السائق' : ord.status === 'preparing' ? 'قيد التحضير 👨‍🍳' : ord.status === 'ready' ? '📦 جاهز للاستلام' : ord.status === 'accepted' ? 'تم القبول ✅' : 'جديد 🔔'}
          </span>
          {missingData.length > 0 && <span className="text-xs px-2.5 py-1 rounded-full font-black bg-red-500/20 text-red-400">⚠️ بيانات ناقصة</span>}
        </div>

        <div className="text-sm space-y-1 mb-4 text-zinc-300">
          {ord.customerName && ord.customerName !== '-' && ord.customerName !== 'طلبات' && <p>👤 <strong className="text-white">{ord.customerName}</strong></p>}
          {ord.customerPhone && ord.customerPhone !== '-' && <p>📞 <strong className="text-white">{ord.customerPhone}</strong></p>}
          {ord.deliveryDriverName && <p>🛵 السائق: <strong className="text-white">{ord.deliveryDriverName}</strong></p>}
          {ord.orderType === 'talabat' && ord.talabatNo && <p>🛍️ <span className="text-zinc-300 text-xs">رقم طلبات: <strong className="text-white">{ord.talabatNo}</strong></span></p>}
          {ord.orderType === 'talabat' && <p className="text-xs font-black text-zinc-300">{ord.talabatDelivery === 'own' ? '🚗 توصيل المطعم — يخرج مع السائق إلى تبويب التوصيل' : '🛵 توصيل طلبات — يُتمَّ مباشرة إلى الأرشيف'}</p>}
          {ord.orderType === 'talabat' && ord.customerAddress && ord.customerAddress !== '-' && ord.customerAddress !== 'استلام من الفرع' && <p>📍 <span className="text-zinc-400 text-xs">{ord.customerAddress}</span></p>}
          <p>📦 <strong className="text-white">{ord.orderType === 'delivery' ? `توصيل (${ord.area || ord.zoneName || 'الشروق'})` : typeLabel(ord)}</strong>{ord.source === 'pos' && <span className="text-[10px] text-zinc-500 mr-2">من الكاشير</span>}</p>
          {ord.paymentMethod && <p>💰 <span className="text-zinc-300 text-xs">{payText(ord)}{ord.discountAmount > 0 ? ` · خصم ${discountLabel(ord)}${ord.discountType === 'amount' ? '' : ` (${ord.discountAmount} ج)`}` : ''}</span></p>}
          {ord.source !== 'pos' && <p>🔗 <span className="text-zinc-300 text-xs">المصدر: {ord.attribution?.source || '—'}</span></p>}
          {ord.status === 'cancelled' && <p>✖ <span className="text-red-400 text-xs">سبب الإلغاء: {ord.cancelReason} ({ord.cancelledBy})</span></p>}
          {ord.orderType === 'delivery' && <p>📍 {ord.addressLabel && <span className="text-[#FFB800] text-xs font-bold">{ord.addressLabel === 'بيت' ? '🏠 بيت' : ord.addressLabel === 'شغل' ? '💼 شغل' : ord.addressLabel} — </span>}<span className="text-zinc-400 text-xs">{ord.customerAddress}</span></p>}
          {ord.orderType === 'delivery' && orderMapUrl(ord) && (
            <div className="mt-3 mb-3 rounded-xl border border-zinc-700 bg-white p-3 text-center">
              <p className="text-black font-bold text-xs mb-2">📍 QR موقع العميل — امسحه لفتح Google Maps</p>
              <div className="flex justify-center"><QrSvg value={orderMapUrl(ord)} mm={42} /></div>
              <a href={orderMapUrl(ord)} target="_blank" rel="noreferrer" className="mt-2 inline-block text-blue-700 underline text-xs">فتح الموقع على الخريطة</a>
            </div>
          )}
          {ord.orderType === 'delivery' && !orderMapUrl(ord) && <p className="text-amber-400 text-xs">⚠️ العميل لم يرسل موقعًا؛ لن يظهر QR إلا بعد إضافة رابط الموقع.</p>}
          {ord.orderType === 'delivery' && ord.customerPhone && ord.customerPhone !== '-' && ord.phoneStatus !== 'verified' && ord.phoneStatus !== 'known' && <p className="bg-orange-500/15 border border-orange-500/50 text-orange-300 rounded-lg px-2 py-1 text-xs font-bold">🆕 رقم غير موثّق — اتصل بالعميل، وبعد التأكيد اضغط زر توثيق الرقم</p>}
          {(ord.phoneStatus === 'verified' || ord.phoneStatus === 'known') && <p className="text-green-400 text-xs font-bold">✅ رقم موثّق ({ord.phoneOrders || 0} أوردر مكتمل)</p>}
          {ord.promoPendingVerification && <p className="bg-amber-500/15 border border-amber-500/50 text-amber-300 rounded-lg px-2 py-1 text-xs font-bold">🎟️ كود {ord.promoCode || ''} مستني التحقق{ord.promoInvalidReason ? ` — ${ord.promoInvalidReason}` : ' — الأوردر اتسجل من غير خصم'}</p>}
          {ord.createdAt && <p>🕒 <span className="text-zinc-400 text-xs">{new Date(ord.createdAt).toLocaleString('ar-EG')}</span></p>}
          {ord.acceptedBy && <p>✅ <span className="text-zinc-400 text-xs">قبله: {ord.acceptedBy}</span></p>}
          {ord.completedBy && <p>🏁 <span className="text-zinc-400 text-xs">أنهاه: {ord.completedBy}</span></p>}
        </div>

        <div className="bg-[#050304] p-3 rounded-xl border border-[#1F0A0E] mb-4 space-y-2 max-h-48 overflow-y-auto">
          {ord.items && ord.items.map((it, idx) => (
            <div key={idx} className="text-xs">
              <div className="flex justify-between">
                <span className="text-white font-medium">{it.quantity}× {it.name}</span>
                <span className="text-[#FFB800]">{it.price * it.quantity} ج</span>
              </div>
              {(it.modifiers || []).map((m, i) => (<p key={i} className="text-zinc-400 pr-3">- {stripMoney(m)}</p>))}
              {it.notes && <p className="text-[#FFB800] pr-3">📝 {it.notes}</p>}
            </div>
          ))}
        </div>
        {ord.rating && Number(ord.rating.stars) > 0 && (
          <div className="bg-amber-500/10 border border-amber-500/40 rounded-xl p-2 mb-3 text-xs">
            <span className="text-amber-300 font-bold">⭐ تقييم العميل: {'★'.repeat(Number(ord.rating.stars))}{'☆'.repeat(Math.max(0, 5 - Number(ord.rating.stars)))}</span>
            {ord.rating.comment && <p className="text-zinc-300 mt-1">💬 {ord.rating.comment}</p>}
          </div>
        )}
        {ord.editedAt && <p className="text-[11px] text-orange-300 mb-2">✏️ معدّل بواسطة {ord.editedBy}</p>}
        {ord.orderNote && <div className="bg-[#FFB800]/15 border border-[#FFB800]/50 text-[#FFB800] rounded-xl p-2 mb-3 text-xs font-bold">💬 {ord.orderNote}</div>}
      </div>

      <div>
        <div className="flex justify-between items-center pt-3 border-t border-[#1F0A0E] mb-4 text-sm font-bold">
          <span>الإجمالي:</span>
          <span className="text-[#FFB800] text-lg font-black">{ord.grandTotal} ج</span>
        </div>

        {ord.orderType === 'delivery' && ord.status !== 'completed' && ord.status !== 'cancelled' && (
          <OrderEtaControl key={`${ord.orderId}:${ord.etaMinutes || ''}:${ord.etaSetAt || ''}`} ord={ord} zones={etaZones} activeCount={activeOrders.length} authFetch={authFetch} onSaved={fetchOrders} />
        )}

        {missingData.length > 0 && (
          <div className="space-y-2 mb-3">
            <p className="bg-red-500/10 border border-red-500/40 text-red-400 rounded-xl px-3 py-2 text-xs font-black">لا يمكن إتمام الطلب قبل استكمال: {missingData.join('، ')}</p>
            <button type="button" onClick={() => openCustModal(ord)} className="w-full py-2.5 rounded-xl text-sm font-black border-2 border-[#FF4500] bg-[#050304] text-[#FFB800] hover:border-[#FFB800] transition">استكمال البيانات</button>
          </div>
        )}
        {ord.orderType === 'pickup' && ['pending', 'accepted', 'preparing', 'ready'].includes(ord.status) && (
          <button type="button" onClick={() => openCustModal(ord)} className="w-full py-2.5 rounded-xl text-sm font-black border border-[#FF4500]/60 bg-[#050304] text-[#FFB800] hover:border-[#FFB800] transition mb-3">استكمال البيانات</button>
        )}
        <div className="flex gap-2 flex-wrap">
          {ord.orderType === 'delivery' && ord.customerPhone && ord.customerPhone !== '-' && ord.phoneStatus !== 'verified' && ord.phoneStatus !== 'known' && ord.status !== 'cancelled' && (
            <button onClick={async () => {
              pendingStatusRef.current.set(String(ord._id || ord.orderId), { ...(pendingStatusRef.current.get(String(ord._id || ord.orderId)) || {}), phoneStatus: 'verified' }); setTimeout(() => pendingStatusRef.current.delete(String(ord._id || ord.orderId)), 8000); setOrders((prev) => prev.map((o) => o.customerPhone === ord.customerPhone ? { ...o, phoneStatus: 'verified' } : o));
              try {
                const r = await authFetch('/api/customers/verify-by-call', { method: 'POST', body: JSON.stringify({ phone: ord.customerPhone }) });
                if (!r.ok) fetchOrders();
              } catch { fetchOrders(); }
            }} className="w-full bg-emerald-700 hover:bg-emerald-600 text-white py-2 rounded-xl text-xs font-black">📞 اتصلت بالعميل — توثيق الرقم</button>
          )}
          {ord.status === 'pending' && (
            <button disabled={(ord.orderType === 'delivery' && ord.customerPhone && ord.customerPhone !== '-' && ord.phoneStatus !== 'verified' && ord.phoneStatus !== 'known') || actingKey === `${ord._id || ord.orderId}::accepted`} title={ord.orderType === 'delivery' && ord.customerPhone && ord.customerPhone !== '-' && ord.phoneStatus !== 'verified' && ord.phoneStatus !== 'known' ? 'اتصل بالعميل وأكّد الرقم الأول' : 'قبول الأوردر'} onClick={() => updateOrderStatus(ord._id || ord.orderId, 'accepted')} className="flex-1 disabled:opacity-40 disabled:cursor-not-allowed bg-green-600 hover:bg-green-700 text-white py-3 rounded-xl text-sm font-black transition shadow-lg">✅ قبول الأوردر (إيقاف الصوت)</button>
          )}
          {ord.status === 'accepted' && !ord.outForDeliveryAt && (
            <button disabled={actingKey === `${ord._id || ord.orderId}::preparing`} onClick={() => updateOrderStatus(ord._id || ord.orderId, 'preparing')} className="flex-1 bg-yellow-600 hover:bg-yellow-500 disabled:opacity-60 text-white py-2.5 rounded-xl text-sm font-bold transition">👨‍🍳 بدء التحضير</button>
          )}
          {['accepted', 'preparing', 'ready'].includes(ord.status) && !ord.outForDeliveryAt && isOwnDelivery(ord) && (
            <button disabled={missingData.length > 0} onClick={() => openDeliveryModal(ord)} className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white py-3 rounded-xl text-sm font-black transition shadow-lg">🛵 خروج للتوصيل</button>
          )}
          {ord.status === 'preparing' && !isOwnDelivery(ord) && (
            <button disabled={missingData.length > 0 || actingKey === `${ord._id || ord.orderId}::completed`} onClick={() => finishOrder(ord)} className="flex-1 bg-green-600 hover:bg-green-700 disabled:opacity-40 disabled:cursor-not-allowed text-white py-2.5 rounded-xl text-sm font-bold transition">📦 جاهز وتم الاستلام</button>
          )}
          {ord.status === 'ready' && !isOwnDelivery(ord) && (
            <button disabled={missingData.length > 0 || actingKey === `${ord._id || ord.orderId}::completed`} onClick={() => finishOrder(ord)} className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white py-2.5 rounded-xl text-sm font-bold transition">🏁 تم التسليم</button>
          )}
          {ord.status === 'cancelled' && <span className="flex-1 text-center text-zinc-400 text-xs font-bold py-2">الأوردر ملغي</span>}
          {ord.status === 'completed' && <span className="flex-1 text-center text-green-400 text-xs font-bold py-2">تم تسليم الأوردر</span>}
          {(ord.status === 'pending' || ord.status === 'accepted' || ord.status === 'preparing' || ord.status === 'ready') && <button onClick={() => startCancel(ord)} title="إلغاء الأوردر" className="text-red-300 bg-red-500/15 hover:bg-red-500/30 px-3 rounded-xl text-xs font-bold">✖ إلغاء</button>}
          {(isAdmin || (ord.source === 'pos' && ord.status !== 'cancelled' && shiftData?.shift && String(ord.shiftId) === String(shiftData.shift._id))) && (
            <button onClick={() => { setEditingOrder(ord); setCashierTab('pos'); }} title="تعديل الأوردر (أصناف / دفع)" className="text-yellow-300 bg-yellow-500/15 hover:bg-yellow-500/30 px-3 rounded-xl text-xs font-bold">✏️ تعديل</button>
          )}
          {(isAdmin || (ord.source === 'pos' && ord.status !== 'cancelled' && shiftData?.shift && String(ord.shiftId) === String(shiftData.shift._id))) && (
            <button onClick={() => setPayModal(ord)} title="تغيير طريقة الدفع" className="text-green-300 bg-green-500/15 hover:bg-green-500/30 px-3 rounded-xl text-xs font-bold">💳 الدفع</button>
          )}
          <button onClick={() => requestPrint(ord, 'kitchen')} title="طباعة ورقة المطبخ" className="text-white bg-zinc-700 hover:bg-zinc-600 px-3 rounded-xl text-sm font-bold">🍳</button>
          <button onClick={() => requestPrint(ord, 'customer')} title="طباعة فاتورة العميل" className="text-white bg-zinc-700 hover:bg-zinc-600 px-3 rounded-xl text-sm font-bold">🧾</button>
          {isAdmin && <button onClick={() => deleteOrder(ord._id)} className="text-red-400 bg-red-500/10 px-3 rounded-xl text-xs font-bold">🗑️</button>}
        </div>
      </div>
    </div>
    );
  };

  if (!token) {
    return <StaffLogin title="🔒 دخول شاشة الكاشير" onBeforeSubmit={unlockAudio} onLogin={handleLoggedIn} />;
  }

  const tabBtn = (key, label) => (
    <button type="button" onClick={() => setCashierTab(key)} className={`flex-1 md:flex-none ${cashierTab === 'pos' ? 'px-4 py-2 text-sm' : 'px-6 py-3 text-base'} rounded-xl font-black transition border ${cashierTab === key ? 'bg-[#FF4500] text-white border-[#FFB800] shadow-[0_0_15px_rgba(255,69,0,0.5)]' : 'bg-[#100609] text-zinc-300 border-[#1F0A0E] hover:border-[#FF4500]'}`}>{label}</button>
  );

  return (
    <section className={`${theme === 'light' ? 'pos-light' : ''} ${cashierTab === 'pos' ? 'px-3 py-3 w-full' : 'px-8 py-12 max-w-7xl mx-auto'} min-h-screen bg-[#050304] text-white`}>
      <style>{LIGHT_THEME_CSS}</style>
      <div className={`flex flex-wrap gap-3 justify-between items-center border-b border-[#1F0A0E] ${cashierTab === 'pos' ? 'mb-2 pb-2' : 'mb-8 pb-4'}`}>
        <h2 className={`${cashierTab === 'pos' ? 'text-xl' : 'text-3xl'} font-bold text-[#FFB800]`}>
          🖥️ شاشة الكاشير
          {newCount > 0 && <span className="bg-red-600 text-white text-base px-3 py-1 rounded-full mr-3 animate-pulse">🔔 {newCount} جديد</span>}
          {preparingCount > 0 && <span className="bg-yellow-500/20 text-yellow-400 text-base px-3 py-1 rounded-full mr-2">{preparingCount} قيد التحضير</span>}
        </h2>
        <div className="flex flex-wrap gap-2 items-center">
          {shiftData && (shiftData.shift ? (
            <button type="button" onClick={() => setCashierTab('shift')} className={`${shiftData.shift.status === 'open' ? 'bg-green-600' : 'bg-amber-600'} text-white px-3 py-2 rounded-xl text-xs font-black`} title="سياق الوردية الحالي">{shiftData.shift.status === 'open' ? (shiftData.isOwnShift === false ? `🟢 وردية ${shiftData.shift.openedBy} المفتوحة` : `🟢 ورديتك: ${shiftData.shift.openedBy}`) : shiftData.shift.adminNoShift ? '🟡 المدير' : `🟡 شيفت ${shiftData.shift.openedBy} المقفول — التسجيل فيه`}{` · درج ${money(shiftData.report?.expectedCash)}`}</button>
          ) : isAdmin ? (
            <button type="button" onClick={() => setCashierTab('shift')} className="bg-amber-600 text-white px-3 py-2 rounded-xl text-xs font-black">🟡 المدير — تقدر تضرب وتحصّل</button>
          ) : (
            <button type="button" onClick={() => setCashierTab('shift')} className="bg-red-600 text-white px-3 py-2 rounded-xl text-xs font-black animate-pulse">🔴 مفيش وردية — افتح</button>
          ))}
          {isAdmin && <StoreToggle authFetch={authFetch} />}
          <button type="button" onClick={toggleTheme} className="bg-[#100609] border border-[#1F0A0E] text-white px-3 py-2 rounded-xl text-xs font-black">{theme === 'light' ? '🌙 داكن' : '☀️ فاتح'}</button>
          <span className="text-sm text-zinc-300 bg-[#100609] border border-[#1F0A0E] px-3 py-2 rounded-xl">
            👤 {user.name} {isAdmin && <span className="text-[#FFB800] font-bold">(أدمن)</span>}
          </span>
          {soundReady && <button onClick={playBeep} className="bg-zinc-800 px-4 py-2 rounded-xl text-sm font-bold text-white">🔊 تجربة الصوت</button>}
          <button onClick={toggleAutoPrint} className={`px-4 py-2 rounded-xl text-sm font-bold text-white ${autoPrint ? 'bg-green-700' : 'bg-zinc-700'}`}>🖨️ طباعة تلقائية: {autoPrint ? 'شغالة' : 'مقفولة'}</button>
          <button onClick={() => { fetchOrders(); refreshShift(); }} className="bg-[#FF4500] px-4 py-2 rounded-xl text-sm font-bold text-white">🔄 تحديث</button>
          {isAdmin && <Link to="/secret-admin-dashboard" className="bg-zinc-800 px-4 py-2 rounded-xl text-sm font-bold text-white">⚙️ الإدارة</Link>}
          <button onClick={logout} className="bg-zinc-700 px-4 py-2 rounded-xl text-sm font-bold text-white">🚪 خروج</button>
        </div>
      </div>

      {!soundReady && (
        <button type="button" onClick={enableSound} className="w-full mb-6 bg-red-600 hover:bg-red-700 animate-pulse text-white font-black text-lg py-4 rounded-2xl shadow-lg">
          🔕 الصوت مقفول — اضغط هنا عشان تسمع تنبيه الأوردرات الجديدة
        </button>
      )}

      <div className={`flex flex-wrap gap-3 ${cashierTab === 'pos' ? 'mb-2' : 'mb-8'}`}>
        {tabBtn('pos', '🧾 كاشير (POS)')}
        {tabBtn('active', `🔥 الأوردرات النشطة (${activeOrders.length})`)}
        {tabBtn('shift', '🕒 الوردية والتقفيل')}
        {tabBtn('archive', '📦 الأرشيف')}
        {tabBtn('delivery', `🛵 التوصيل (${deliveryOrders.length})`)}
        {tabBtn('stock', '🍽️ الأصناف المتاحة')}
        {isAdmin && tabBtn('staff', '👥 إدارة الكاشيرات')}
        {tabBtn('chat', `💬 رسايل العملاء${chatUnreadTotal > 0 ? ` (${chatUnreadTotal})` : ''}`)}
      </div>

      {cashierTab === 'pos' && <PosScreen authFetch={authFetch} isAdmin={isAdmin} onCreated={(o) => { handlePosCreated(o); if (!o.offline) refreshShift(); }} shiftOpen={shiftOpen} onShiftOpened={refreshShift} shift={shiftData?.shift || null} onOfflineUploaded={handleOfflineUploaded} editOrder={editingOrder} onEditFinished={() => { setEditingOrder(null); if (editReturnTabRef.current) { setCashierTab(editReturnTabRef.current); editReturnTabRef.current = null; } }} onEditSaved={handleOrderEdited} />}

      {cashierTab === 'active' && (
        activeOrders.length === 0 ? (
          <p className="text-zinc-500 text-center py-20 text-xl bg-[#100609] border border-[#1F0A0E] rounded-2xl">لا توجد أوردرات نشطة حالياً ✨</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">{activeOrders.map(renderOrderCard)}</div>
        )
      )}

      {cashierTab === 'shift' && (
        <ShiftPanel
          authFetch={authFetch} isAdmin={isAdmin} shiftData={shiftData} refreshShift={refreshShift}
          closedShifts={shiftClosings} refreshClosed={fetchShifts} requestPrint={requestPrint} activeCount={activeOrders.length}
        />
      )}

      {cashierTab === 'archive' && (() => {
        const searching = archiveQuery.trim().length > 0;
        const shownDays = (searching ? (archiveSearchDays || []) : archiveDays).filter((d) => d.orders && d.orders.length > 0);
        const addDays = (key, n) => { const d = new Date(`${key}T12:00:00`); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
        const dayHead = (day) => {
          const label = dayLabelOf(`${day}T12:00:00`);
          if (archiveToday && day === archiveToday) return `اليوم — ${label}`;
          if (archiveToday && day === addDays(archiveToday, -1)) return `أمس — ${label}`;
          return label;
        };
        const busy = searching ? archiveSearching : archiveLoading;
        return (
        <div className="space-y-6">
          <div className="bg-[#100609] border border-[#1F0A0E] rounded-2xl p-4 space-y-3">
            <div>
              <p className="font-black text-white text-lg">📦 أرشيف الطلبات</p>
              <p className="text-zinc-400 text-sm mt-1">جميع الأيام السابقة ظاهرة تحت بعضها، الأحدث أولًا، من غير اختيار تاريخ. اضغط على أي طلب لعرضه كاملًا وطباعة إيصال المطبخ أو إيصال العميل. حسابات الوردية والدرج في تبويب <strong className="text-white">🕒 الوردية والتقفيل</strong>.</p>
            </div>
            <div className="flex gap-2">
              <input value={archiveQuery} onChange={(e) => setArchiveQuery(e.target.value)} placeholder="ابحث برقم الهاتف أو رقم الطلب…" inputMode="search" className="flex-1 min-w-0 bg-[#050304] border border-[#1F0A0E] rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-[#FF4500]" />
              {searching && <button type="button" onClick={() => setArchiveQuery('')} className="shrink-0 bg-zinc-700 hover:bg-zinc-600 px-4 py-2 rounded-xl text-sm font-bold text-white">مسح البحث</button>}
            </div>
          </div>

          {busy && shownDays.length === 0 ? (
            <p className="text-zinc-500 text-center py-20 text-xl bg-[#100609] border border-[#1F0A0E] rounded-2xl">{searching ? 'جارٍ البحث…' : 'جارٍ تحميل الأرشيف…'}</p>
          ) : shownDays.length === 0 ? (
            <p className="text-zinc-500 text-center py-20 text-xl bg-[#100609] border border-[#1F0A0E] rounded-2xl">{searching ? 'لا توجد طلبات مطابقة للبحث' : 'لا توجد طلبات منتهية في الأيام المحمّلة.'}</p>
          ) : shownDays.map((dayGroup) => (
            <div key={dayGroup.day} className="space-y-2">
              <div className="flex flex-wrap justify-between items-center gap-2 bg-[#FF4500] text-white rounded-2xl px-5 py-3">
                <span className="font-black text-base sm:text-lg">📅 {dayHead(dayGroup.day)}</span>
                {isAdmin && dayGroup.totals && <span className="text-sm font-black">إجمالي مبيعات اليوم: {dayGroup.totals.total} ج</span>}
              </div>
              {dayGroup.orders.map((ord) => {
                const key = String(ord._id || ord.orderId);
                const open = !!archiveOpen[key];
                const cancelled = ord.status === 'cancelled';
                const custName = ord.customerName && ord.customerName !== '-' && ord.customerName !== 'طلبات' ? ord.customerName : '';
                const custPhone = ord.customerPhone && ord.customerPhone !== '-' ? ord.customerPhone : '';
                return (
                  <div key={key} className={`bg-[#100609] border rounded-2xl overflow-hidden ${cancelled ? 'border-red-900/60' : 'border-[#1F0A0E]'}`}>
                    <button type="button" onClick={() => setArchiveOpen((prev) => ({ ...prev, [key]: !prev[key] }))} className="w-full flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-3 text-right hover:bg-[#1F0A0E] transition">
                      <span className={`font-black whitespace-nowrap ${cancelled ? 'text-red-400' : 'text-[#FFB800]'}`}>#{ord.shiftReceiptNo || ord.orderId}</span>
                      <span className="flex-1 min-w-0">
                        <span className="block font-bold text-white text-sm truncate">{typeLabel(ord)}{custName ? ` — ${custName}` : ''}</span>
                        <span className="block text-zinc-400 text-xs truncate">{dayTime(ord.completedAt || ord.cancelledAt || ord.createdAt)}{custPhone ? <> · <span dir="ltr">{custPhone}</span></> : ''}{ord.deliveryDriverName ? ` · 🛵 السائق: ${ord.deliveryDriverName}` : ''}</span>
                      </span>
                      <span className={`shrink-0 text-[11px] px-2.5 py-1 rounded-full font-black ${cancelled ? 'bg-red-500/20 text-red-400' : 'bg-green-500/20 text-green-400'}`}>{cancelled ? 'ملغي' : 'مكتمل'}</span>
                      <span className={`shrink-0 font-black whitespace-nowrap ${cancelled ? 'text-red-400' : 'text-white'}`}>{ord.grandTotal} ج</span>
                      <span className={`shrink-0 text-zinc-400 transition-transform ${open ? 'rotate-180' : ''}`}>▾</span>
                    </button>
                    {open && (
                      <div className="border-t border-dashed border-[#1F0A0E] p-3 sm:p-4 space-y-3">
                        {renderOrderCard(ord)}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <button type="button" onClick={() => requestPrint(ord, 'kitchen')} className="py-3 rounded-xl border-2 border-[#FF4500] bg-[#050304] text-[#FFB800] font-black text-sm hover:border-[#FFB800] transition">🖨️ طباعة إيصال المطبخ</button>
                          <button type="button" onClick={() => requestPrint(ord, 'customer')} className="py-3 rounded-xl border-2 border-[#FF4500] bg-[#050304] text-[#FFB800] font-black text-sm hover:border-[#FFB800] transition">🖨️ طباعة إيصال العميل</button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}

          {!searching && archiveHasMore && (
            <button type="button" disabled={archiveLoadingMore} onClick={fetchArchiveOlder} className="w-full py-4 rounded-2xl border-2 border-dashed border-zinc-600 bg-[#100609] text-white font-black text-base disabled:opacity-50 hover:border-[#FF4500] transition">{archiveLoadingMore ? 'جارٍ التحميل…' : 'تحميل أيام أقدم'}</button>
          )}
          {!searching && !archiveHasMore && archiveDays.length > 0 && !archiveLoading && (
            <p className="text-zinc-500 text-center text-sm font-bold">لا توجد أيام أقدم من ذلك في الأرشيف.</p>
          )}
        </div>
        );
      })()}

      {cashierTab === 'delivery' && (() => {
        const byDriver = new Map();
        deliveryOrders.forEach((ord) => {
          const name = String(ord.deliveryDriverName || '').trim() || 'سائق غير محدد';
          if (!byDriver.has(name)) byDriver.set(name, []);
          byDriver.get(name).push(ord);
        });
        const groups = [...byDriver.entries()].sort((a, b) => a[0].localeCompare(b[0], 'ar'));
        const grandNet = driverSummaryOf(deliveryOrders).net;
        return (
          <div className="space-y-5 max-w-5xl mx-auto w-full">
            {isAdmin && <p className="bg-amber-500/15 border border-amber-500/50 text-amber-200 rounded-xl px-4 py-2 text-sm font-black text-center">التحصيل هيتسجل ف الشيفت ال اتقفل نفسه — فلوسه وأجرة السائق في تقريره ومتوقع الدرج، مش وردية جديدة.</p>}
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="bg-[#100609] border border-[#1F0A0E] rounded-2xl p-3">
                <p className="text-xs font-bold text-zinc-400">طلبات بره</p>
                <p className="text-2xl font-black text-white">{deliveryOrders.length}</p>
              </div>
              <div className="bg-[#100609] border border-[#1F0A0E] rounded-2xl p-3">
                <p className="text-xs font-bold text-zinc-400">سائقين بره</p>
                <p className="text-2xl font-black text-white">{groups.length}</p>
              </div>
              <div className="bg-green-800 rounded-2xl p-3">
                <p className="text-xs font-bold text-green-100">{grandNet >= 0 ? 'إجمالي التحصيل' : 'إجمالي المستحق للسائقين'}</p>
                <p className="text-2xl font-black text-white">{money(Math.abs(grandNet))}</p>
              </div>
            </div>
            {groups.length === 0 ? (
              <p className="text-zinc-500 text-center py-20 text-xl bg-[#100609] border border-[#1F0A0E] rounded-2xl">لا توجد طلبات توصيل جارية الآن ✨</p>
            ) : groups.map(([driverName, list]) => {
              const totals = driverSummaryOf(list);
              const net = totals.net;
              return (
                <div key={driverName} className="bg-[#100609] border-2 border-[#1F0A0E] rounded-2xl overflow-hidden">
                  <div className="flex flex-wrap justify-between items-center gap-2 bg-[#1a0b10] px-5 py-3 border-b border-[#1F0A0E]">
                    <div>
                      <p className="font-black text-white text-lg">🛵 {driverName}</p>
                      <p className="text-xs font-bold text-zinc-400">{list.length} {list.length === 1 ? 'طلب بره' : 'طلبات بره'}{totals.feeOwed > 0 ? ` · أجرة مستحقة له: ${money(totals.feeOwed)}` : ''}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="text-left">
                        <p className="text-xs font-bold text-zinc-400">{net >= 0 ? 'يرجع للمحل' : 'يستحق من الدرج'}</p>
                        <p className="text-2xl font-black text-green-400">{money(Math.abs(net))}</p>
                      </div>
                      <button type="button" onClick={() => requestPrint({ driverSummary: { driverName, orders: list, printedAt: new Date().toISOString() } }, 'driver-summary')} className="bg-blue-700 hover:bg-blue-800 text-white px-4 py-3 rounded-xl text-sm font-black transition">🖨️ طباعة ملخص السائق</button>
                    </div>
                  </div>
                  <div>
                    {list.map((ord) => {
                      const st = deliverySettlementOf(ord);
                      const key = ord._id || ord.orderId;
                      const open = !!deliveryOpen[key];
                      const missing = missingCustomerData(ord);
                      const address = ord.orderType === 'talabat' ? (ord.customerAddress || '') : `${ord.area || ord.zoneName || 'الشروق'}${ord.customerAddress ? ` — ${ord.customerAddress}` : ''}`;
                      return (
                        <div key={key} className="px-5 py-4 border-b border-[#1F0A0E] last:border-b-0">
                          <div className="flex justify-between items-start gap-3">
                            <div className="min-w-0">
                              <p className="flex flex-wrap items-center gap-2">
                                <span className="font-black text-white text-lg">طلب <span dir="ltr">#{ord.shiftReceiptNo || ord.orderId}</span></span>
                                <span className={`text-xs px-2.5 py-1 rounded-full font-black ${ord.orderType === 'talabat' ? 'bg-amber-500/20 text-amber-300' : 'bg-blue-500/20 text-blue-300'}`}>{ord.orderType === 'talabat' ? 'طلبات — توصيل المطعم' : 'توصيل عادي'}</span>
                              </p>
                              <p className="text-sm text-zinc-200 mt-1">
                                {ord.customerName && ord.customerName !== '-' && ord.customerName !== 'طلبات' ? ord.customerName : 'عميل'}
                                {ord.customerPhone && ord.customerPhone !== '-' ? <> · <span dir="ltr">{ord.customerPhone}</span></> : ''}
                              </p>
                              <p className="text-xs text-zinc-400 mt-0.5 truncate">{address} · خرج {dayTime(ord.outForDeliveryAt)} · {payLabelOf(ord) || '—'}</p>
                            </div>
                            <div className="text-left shrink-0">
                              <p className="text-xs font-bold text-zinc-400">{st.collectDue > 0 ? 'هيحصّل' : 'أجرة مستحقة له'}</p>
                              <p className="text-2xl font-black text-[#FFB800]">{money(st.collectDue > 0 ? st.collectDue : st.feeOwed)}</p>
                            </div>
                          </div>
                          {missing.length > 0 && (
                            <div className="space-y-2 mt-3">
                              <p className="bg-red-500/10 border border-red-500/40 text-red-400 rounded-xl px-3 py-2 text-xs font-black">لا يمكن إتمام الطلب قبل استكمال: {missing.join('، ')}</p>
                              <button type="button" onClick={() => openCustModal(ord)} className="w-full py-2.5 rounded-xl text-sm font-black border-2 border-[#FF4500] bg-[#050304] text-[#FFB800] hover:border-[#FFB800] transition">استكمال البيانات</button>
                            </div>
                          )}
                          <div className="flex gap-2 flex-wrap mt-3">
                            <button type="button" disabled={missing.length > 0 || actingKey === `${key}::completed`} onClick={() => completeDeliveryOrder(ord)} className="flex-[2] min-w-[170px] bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white py-3 rounded-xl text-sm font-black transition shadow-lg">✅ تم التسليم والتحصيل</button>
                            <button type="button" onClick={() => {
                              const canEdit = isAdmin || (ord.source === 'pos' && ord.status !== 'cancelled' && shiftData?.shift && String(ord.shiftId) === String(shiftData.shift._id));
                              if (!canEdit) return alert('تعديل الطلب للمدير أو لكاشير وردية الطلب. تغيير طريقة الدفع متاح من زر «تغيير طريقة الدفع».');
                              editReturnTabRef.current = 'delivery';
                              setEditingOrder(ord);
                              setCashierTab('pos');
                            }} className="flex-[1.4] min-w-[130px] bg-yellow-500 hover:bg-yellow-400 text-black py-3 rounded-xl text-sm font-black transition">✏️ تعديل الطلب</button>
                            <button type="button" onClick={() => { setPaySplitRows(null); setPayModal(ord); }} className="flex-[1.6] min-w-[160px] bg-green-500/15 hover:bg-green-500/30 border border-green-500/50 text-green-300 py-3 rounded-xl text-sm font-black transition">💳 تغيير طريقة الدفع</button>
                          </div>
                          <div className="flex gap-2 flex-wrap mt-2">
                            <button type="button" onClick={() => requestPrint(ord, 'customer')} className="flex-[1.4] min-w-[150px] bg-blue-700 hover:bg-blue-800 text-white py-2.5 rounded-xl text-sm font-black transition">🧾 طباعة إيصال العميل</button>
                            <button type="button" onClick={() => setDeliveryOpen((m) => ({ ...m, [key]: !m[key] }))} className="flex-1 min-w-[90px] bg-zinc-800 hover:bg-zinc-700 text-white py-2.5 rounded-xl text-sm font-black transition">{open ? 'إخفاء التفاصيل' : 'التفاصيل'}</button>
                          </div>
                          {open && (
                            <div className="mt-3 bg-[#050304] border border-[#1F0A0E] rounded-xl p-3 text-sm space-y-2">
                              {ord.orderType === 'talabat' && ord.talabatNo ? <div className="flex justify-between"><span className="text-zinc-400">رقم طلبات</span><span className="font-black text-white" dir="ltr">{ord.talabatNo}</span></div> : null}
                              <div className="space-y-1 max-h-36 overflow-y-auto">
                                {(ord.items || []).map((it, idx) => (
                                  <div key={idx} className="flex justify-between text-xs">
                                    <span className="text-white font-medium">{it.quantity}× {it.name}</span>
                                    <span className="text-[#FFB800]">{it.price * it.quantity} ج</span>
                                  </div>
                                ))}
                              </div>
                              <div className="flex justify-between border-t border-[#1F0A0E] pt-2"><span className="text-zinc-400">إجمالي الطلب</span><span className="font-black text-white">{money(ord.grandTotal)}</span></div>
                              <div className="flex justify-between"><span className="text-zinc-400">طريقة الدفع</span><span className="font-bold text-white">{payLabelOf(ord) || '—'}</span></div>
                              <div className="flex justify-between"><span className="text-zinc-400">{ord.orderType === 'talabat' ? 'أجرة السائق' : 'أجرة التوصيل'}</span><span className="font-bold text-white">{money(st.fee)}</span></div>
                              {ord.orderType === 'talabat' && Number(ord.talabatDeliveryFee) > 0 && <div className="flex justify-between"><span className="text-zinc-400">رسوم التوصيل في الإيصال</span><span className="font-bold text-white">{money(ord.talabatDeliveryFee)}</span></div>}
                              <div className="flex justify-between"><span className="font-black text-orange-300">المبلغ المستحق تحصيله</span><span className="font-black text-orange-300">{money(st.collectDue)}</span></div>
                              {st.feeOwed > 0 && <div className="flex justify-between"><span className="font-black text-green-400">أجرة التوصيل المستحقة للسائق</span><span className="font-black text-green-400">{money(st.feeOwed)}</span></div>}
                              {ord.orderType !== 'talabat' && st.fee > 0 && st.feeOwed === 0 && <p className="text-[11px] text-zinc-500 font-bold">يحتفظ السائق بأجرة التوصيل، والمستحق تحصيله هو ثمن الطعام فقط.</p>}
                              {ord.orderType !== 'talabat' && st.feeOwed > 0 && <p className="text-[11px] text-zinc-500 font-bold">الدفع إلكتروني: أجرة التوصيل مستحقة للسائق من الدرج عند رجوعه، وتُسجَّل مصروفًا مرة واحدة عند «تم التسليم والتحصيل».</p>}
                              {ord.orderType === 'talabat' && <p className="text-[11px] text-zinc-500 font-bold">يُحصَّل النقد كاملًا، وتُسجَّل أجرة السائق خروجًا من الدرج مرة واحدة عند الإتمام.</p>}
                              <div className="flex gap-2 flex-wrap pt-1">
                                <button type="button" onClick={() => startCancel(ord)} className="flex-1 min-w-[120px] py-2.5 rounded-xl text-sm font-black border border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20 transition">✖ إلغاء الطلب</button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        );
      })()}

      {cashierTab === 'stock' && (
        <div className="space-y-6">
          <div className="bg-[#100609] border border-[#1F0A0E] rounded-2xl p-4 flex flex-wrap gap-3 items-center justify-between">
            <div>
              <p className="font-black text-[#FFB800] text-lg">🍽️ إدارة الأصناف</p>
              <p className="text-zinc-400 text-sm mt-1">
                اضغط على الصنف عشان تقفله (خلص) أو تفتحه. الصنف الخالص بيظهر للعميل "غير متاح" ومايقدرش يطلبه.
                {' '}<span className="text-red-400 font-bold">{stockItems.filter(i => i.available === false).length} صنف خالص حالياً</span>
              </p>
            </div>
            <div className="flex gap-2 items-center">
              <input value={stockSearch} onChange={(e) => setStockSearch(e.target.value)} placeholder="🔍 دوّر على صنف" className="bg-[#050304] border border-[#1F0A0E] rounded-xl px-3 py-2 text-white text-sm" />
              <button onClick={fetchStock} className="bg-[#FF4500] px-4 py-2 rounded-xl text-sm font-bold text-white">{stockLoading ? '...' : '🔄 تحديث'}</button>
            </div>
          </div>

          {stockCats.map(cat => {
            const list = stockItems
              .filter(i => i.category === cat.name && (!stockSearch.trim() || i.name.toLowerCase().includes(stockSearch.trim().toLowerCase())))
              .sort((a, b) => (a.order || 0) - (b.order || 0));
            if (list.length === 0) return null;
            return (
              <div key={cat._id} className="bg-[#100609] border border-[#1F0A0E] rounded-2xl p-5">
                <h4 className="text-lg font-black text-[#FFB800] mb-4 border-r-4 border-[#FF4500] pr-3">{cat.name}</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {list.map(it => {
                    const off = it.available === false;
                    return (
                      <button key={it._id} type="button" onClick={() => toggleStock(it)} className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3 border text-right transition ${off ? 'bg-red-950/60 border-red-500/60' : 'bg-[#050304] border-[#1F0A0E] hover:border-green-500/60'}`}>
                        <span className={`font-bold ${off ? 'text-zinc-400 line-through' : 'text-white'}`}>{it.name}</span>
                        <span className={`shrink-0 text-xs font-black px-3 py-1.5 rounded-full ${off ? 'bg-red-600 text-white' : 'bg-green-600 text-white'}`}>{off ? '⛔ خلص' : '✅ متاح'}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {stockItems.length === 0 && !stockLoading && (
            <p className="text-zinc-500 text-center py-16 bg-[#100609] border border-[#1F0A0E] rounded-2xl">مفيش أصناف متحملة. اضغط تحديث.</p>
          )}
        </div>
      )}

      {cashierTab === 'staff' && isAdmin && (
        <div className="space-y-8">
          <form onSubmit={handleAddStaff} className="bg-[#100609] border border-[#FF4500]/50 rounded-2xl p-6 grid grid-cols-1 md:grid-cols-4 gap-4">
            <h3 className="md:col-span-4 text-xl font-bold text-[#FFB800]">➕ إضافة كاشير جديد</h3>
            <input required type="text" placeholder="الاسم (مثلاً: أحمد)" value={newName} onChange={(e) => setNewName(e.target.value)} className="bg-[#050304] border border-[#1F0A0E] rounded-xl p-3 text-white text-sm" />
            <input required type="text" placeholder="اسم المستخدم (إنجليزي)" value={newUsername} onChange={(e) => setNewUsername(e.target.value)} autoCapitalize="none" className="bg-[#050304] border border-[#1F0A0E] rounded-xl p-3 text-white text-sm" />
            <input required type="text" placeholder="الباسورد" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="bg-[#050304] border border-[#1F0A0E] rounded-xl p-3 text-white text-sm" />
            <button type="submit" className="bg-[#FF4500] text-white font-bold rounded-xl hover:bg-[#E03D00] transition">إضافة</button>
          </form>

          <div className="space-y-3">
            {staff.map((s) => (
              <div key={s._id} className="bg-[#100609] border border-[#1F0A0E] rounded-xl px-4 py-3 flex flex-wrap gap-3 items-center justify-between">
                <div>
                  <span className="font-bold text-white">{s.name}</span>
                  <span className="text-zinc-400 text-sm mr-3">@{s.username}</span>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-bold mr-2 ${s.role === 'admin' ? 'bg-[#FFB800] text-black' : 'bg-zinc-700 text-zinc-200'}`}>{s.role === 'admin' ? 'أدمن' : 'كاشير'}</span>
                  {!s.active && <span className="text-xs text-red-400 font-bold mr-2">⛔ موقوف</span>}
                </div>
                <div className="flex gap-2">
                  <button onClick={() => handleResetPassword(s)} className="text-[#FFB800] bg-[#FF4500]/20 px-3 py-1.5 rounded-lg text-xs font-bold">🔑 تغيير الباسورد</button>
                  {s._id !== user.id && (
                    <>
                      <button onClick={() => handleToggleStaff(s)} className="text-yellow-400 bg-yellow-500/10 px-3 py-1.5 rounded-lg text-xs font-bold">{s.active ? '⏸️ إيقاف' : '▶️ تفعيل'}</button>
                      <button onClick={() => handleDeleteStaff(s)} className="text-red-400 bg-red-500/10 px-3 py-1.5 rounded-lg text-xs font-bold">✕ مسح</button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {cashierTab === 'chat' && (
        <ChatStaffPanel authFetch={authFetch} conversations={chatConvs} refreshConversations={fetchChatConvs} />
      )}

      {paymentModal && (
        <div className="fixed inset-0 z-[130] bg-black/75 flex items-center justify-center p-4" onClick={() => setPaymentModal(null)}>
          <div dir="rtl" className="bg-[#100609] border border-[#FF4500]/60 rounded-2xl w-full max-w-md p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-xl font-black text-[#FFB800]">{isOwnDelivery(paymentModal) ? `🛵 خروج طلب للتوصيل #${paymentModal.shiftReceiptNo || paymentModal.orderId}` : `💳 تأكيد الدفع للطلب #${paymentModal.shiftReceiptNo || paymentModal.orderId}`}</h3>
            {!paymentModal.paymentMethod && (
              <div className="space-y-2">
                <p className="text-sm text-zinc-300 font-bold">اختار طريقة الدفع *</p>
                <div className="grid grid-cols-3 gap-2">
                  {[['cash', '💵 نقدًا'], ['visa', '💳 فيزا'], ['instapay', '📱 إنستاباي'], ['wallet', '👛 محفظة']].filter(([key]) => paymentModal.orderType !== 'talabat' || ['cash', 'visa'].includes(key)).map(([key, label]) => <button key={key} type="button" onClick={() => setCompletionPay(key)} className={`py-3 rounded-xl text-xs font-black border ${completionPay === key ? 'bg-green-600 text-white border-green-400' : 'bg-[#050304] text-zinc-300 border-[#1F0A0E]'}`}>{label}</button>)}
                </div>
              </div>
            )}
            <div className="flex gap-3">
              <button type="button" onClick={confirmPayment} disabled={paymentBusy} className="flex-1 bg-green-600 hover:bg-green-700 disabled:opacity-60 text-white font-black py-3 rounded-xl">{isOwnDelivery(paymentModal) ? '✅ تأكيد خروج الطلب' : '✅ تأكيد الإتمام'}</button>
              <button type="button" onClick={() => setPaymentModal(null)} className="px-5 bg-zinc-700 text-white font-bold rounded-xl">رجوع</button>
            </div>
          </div>
        </div>
      )}

      {deliveryModal && (
        <div className="fixed inset-0 z-[130] bg-black/75 flex items-center justify-center p-4" onClick={() => !deliveryBusy && setDeliveryModal(null)}>
          <div dir="rtl" className="bg-[#100609] border border-[#FF4500]/60 rounded-2xl w-full max-w-md p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div>
              <h3 className="text-xl font-black text-[#FFB800]">🛵 خروج للتوصيل — طلب #{deliveryModal.shiftReceiptNo || deliveryModal.orderId}</h3>
              <p className="text-zinc-400 text-sm mt-1">اختر السائق بلمسة واحدة، وسيُطبع إيصال العميل وينتقل الطلب إلى تبويب التوصيل.</p>
            </div>
            {!deliveryModal.paymentMethod ? (
              <div className="space-y-2">
                <p className="text-sm text-zinc-300 font-bold">طريقة الدفع *</p>
                <div className={`grid ${deliveryModal.orderType === 'talabat' ? 'grid-cols-2' : 'grid-cols-4'} gap-2`}>
                  {[['cash', '💵 نقدًا'], ['visa', '💳 فيزا'], ['instapay', '📱 إنستاباي'], ['wallet', '👛 محفظة']].filter(([key]) => deliveryModal.orderType !== 'talabat' || ['cash', 'visa'].includes(key)).map(([key, label]) => (
                    <button key={key} type="button" onClick={() => setDeliveryPay(key)} className={`py-3 rounded-xl text-xs font-black border ${deliveryPay === key ? 'bg-green-600 text-white border-green-400' : 'bg-[#050304] text-zinc-300 border-[#1F0A0E]'}`}>{label}</button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-sm text-zinc-300 font-bold">طريقة الدفع: <span className="text-white">{payText(deliveryModal)}</span> · الإجمالي {money(deliveryModal.grandTotal)}</p>
            )}
            {driverNames.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm text-zinc-300 font-bold">السائق *</p>
                <div className="grid grid-cols-2 gap-2">
                  {driverNames.map((name) => (
                    <button key={name} type="button" disabled={deliveryBusy} onClick={() => sendOutForDelivery(name)} className="py-4 rounded-xl text-base font-black border bg-[#050304] text-white border-[#FF4500]/60 hover:bg-[#FF4500] disabled:opacity-50 transition">🛵 {name}</button>
                  ))}
                </div>
              </div>
            )}
            <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); sendOutForDelivery(newDriverName); }}>
              <p className="text-sm text-zinc-300 font-bold">{driverNames.length > 0 ? 'سائق جديد؟ اكتب اسمه مرة واحدة وسيُحفظ للمرة التالية.' : 'لا توجد أسماء سائقين محفوظة بعد. اكتب اسم السائق وسيُحفظ للمرة التالية.'}</p>
              <input autoFocus={driverNames.length === 0} value={newDriverName} onChange={(e) => setNewDriverName(e.target.value)} placeholder="اسم سائق جديد" className="w-full bg-[#050304] border border-[#1F0A0E] rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-[#FF4500]" />
              <button type="submit" disabled={deliveryBusy || newDriverName.trim().length < 2} className="w-full bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white font-black py-3 rounded-xl">حفظ الاسم وخروج الطلب</button>
            </form>
            <button type="button" disabled={deliveryBusy} onClick={() => setDeliveryModal(null)} className="w-full py-2.5 bg-zinc-700 text-white font-bold rounded-xl disabled:opacity-50">إلغاء</button>
          </div>
        </div>
      )}

      {cancelModal && (
        <div className="fixed inset-0 z-[130] bg-black/75 flex items-center justify-center p-4" onClick={() => setCancelModal(null)}>
          <div dir="rtl" className="bg-[#100609] border border-red-500/60 rounded-2xl w-full max-w-md p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-xl font-black text-red-400">✖ إلغاء أوردر #{cancelModal.orderId}</h3>
            <p className="text-zinc-400 text-xs">الأوردر مش هيتمسح، هيفضل في الأرشيف بحالة "ملغي" وسببه ومين لغاه، ومش بيتحسب في الإيراد.</p>
            <div className="flex flex-wrap gap-2">
              {['العميل لغى', 'غلط في الأوردر', 'الصنف خلص', 'اتأخر', 'تجربة'].map(r => <button key={r} type="button" onClick={() => setCancelReason(r)} className={`px-3 py-2 rounded-xl text-sm font-bold border ${cancelReason === r ? 'bg-red-600 text-white border-red-400' : 'bg-[#050304] text-zinc-200 border-[#1F0A0E]'}`}>{r}</button>)}
            </div>
            <input value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="سبب الإلغاء (إجباري)" className="w-full bg-[#050304] border border-[#1F0A0E] rounded-xl px-4 py-3 text-white" />
            {cancelModal.requiresPin && <input type="password" inputMode="numeric" value={cancelPin} onChange={(e) => setCancelPin(e.target.value)} placeholder="PIN الأدمن لإتمام الإلغاء" className="w-full bg-[#050304] border border-red-500/40 rounded-xl px-4 py-3 text-white" dir="ltr" />}
            <div className="flex gap-3">
              <button type="button" onClick={submitCancel} disabled={cancelBusy} className="flex-1 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-black py-3 rounded-xl">تأكيد الإلغاء</button>
              <button type="button" onClick={() => setCancelModal(null)} className="px-5 bg-zinc-700 text-white font-bold rounded-xl">رجوع</button>
            </div>
          </div>
        </div>
      )}

      {payModal && (
        <div className="fixed inset-0 z-[130] bg-black/75 flex items-center justify-center p-4" onClick={() => setPayModal(null)}>
          <div dir="rtl" className="bg-[#100609] border border-green-500/60 rounded-2xl w-full max-w-sm p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-xl font-black text-green-400">💳 تغيير طريقة الدفع — أوردر #{payModal.shiftReceiptNo || payModal.orderId}</h3>
            <p className="text-xs text-zinc-400">الحالية: {payLabelOf(payModal) || '-'} · الإجمالي {payModal.grandTotal} ج</p>
            {payModal.outForDeliveryAt && <p className="text-xs font-bold text-zinc-300 bg-[#050304] border border-[#1F0A0E] rounded-xl px-3 py-2">الطلب مع السائق: يتعدّل «هيحصّل» و«يرجع للمحل» فورًا، وأجرة التوصيل تخرج من الدرج مرة واحدة عند «تم التسليم والتحصيل».</p>}
            <div className="grid grid-cols-2 gap-2">
              {[['cash', '💵 نقدًا'], ['visa', '💳 فيزا'], ['instapay', '📱 إنستاباي'], ['wallet', '👛 محفظة']].filter(([k]) => payModal.orderType !== 'talabat' || ['cash', 'visa'].includes(k)).map(([k, label]) => (
                <button key={k} type="button" disabled={payBusy} onClick={() => changePayment(payModal, k)} className={`py-3 rounded-xl text-sm font-black border disabled:opacity-60 ${payModal.paymentMethod === k ? 'bg-green-600 text-white border-green-400' : 'bg-[#050304] text-zinc-300 border-[#1F0A0E]'}`}>{label}</button>
              ))}
            </div>
            {payModal.orderType !== 'talabat' && !payModal.outForDeliveryAt && (
              <div className="space-y-2">
                <button type="button" onClick={() => setPaySplitRows(payModal.paymentSplit && payModal.paymentSplit.length ? payModal.paymentSplit.map(p => ({ method: p.method, amount: String(p.amount) })) : (paySplitRows || [{ method: 'cash', amount: '' }, { method: 'instapay', amount: '' }]))} className="w-full py-2.5 rounded-xl text-sm font-black border bg-[#050304] text-green-300 border-green-500/40">✂️ دفع مقسّم</button>
                {paySplitRows && (
                  <>
                    <SplitEditor total={Number(payModal.grandTotal) || 0} rows={paySplitRows} setRows={setPaySplitRows} />
                    <button type="button" onClick={() => saveSplitPayment(payModal)} disabled={payBusy} className="w-full py-2.5 bg-green-600 disabled:opacity-60 text-white font-black rounded-xl">حفظ التقسيم</button>
                  </>
                )}
              </div>
            )}
            <button type="button" onClick={() => { setPayModal(null); setPaySplitRows(null); }} className="w-full py-2.5 bg-zinc-700 text-white font-bold rounded-xl">رجوع</button>
          </div>
        </div>
      )}

      {custToast && <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[140] bg-green-600 text-white font-black px-6 py-3 rounded-2xl shadow-2xl text-sm max-w-[92vw] text-center">{custToast}</div>}

      {custModal && (
        <div className="fixed inset-0 z-[130] bg-black/75 flex items-start justify-center p-4 pt-[8vh]" onClick={() => setCustModal(null)}>
          <div dir="rtl" className="bg-[#100609] border border-[#FF4500]/60 rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <div>
              <h3 className="text-lg font-black text-[#FFB800]">استكمال بيانات العميل — طلب #{custModal.ord.shiftReceiptNo || custModal.ord.orderId}</h3>
              <p className="text-xs text-zinc-400 font-bold leading-relaxed mt-1">أدخل رقم الهاتف أولًا، وإن كان العميل قد طلب من قبل ستظهر بياناته تلقائيًا. أكمل البيانات الإلزامية، وبعد الحفظ يمكن إتمام الطلب.</p>
            </div>
            {custModal.ord.orderType === 'talabat' && (
              <p className="text-xs font-black text-zinc-300">{custModal.ord.talabatDelivery === 'own' ? '🚗 توصيل المطعم — يخرج مع السائق إلى تبويب التوصيل' : '🛵 توصيل طلبات — يُتمَّ مباشرة إلى الأرشيف'}</p>
            )}
            {custModal.ord.orderType === 'pickup' && (
              <div className="space-y-1">
                <p className="text-xs text-zinc-400 font-black">نوع الطلب</p>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setCustModal({ ...custModal, kind: 'pickup' })} className={`py-2.5 rounded-xl text-sm font-black border transition ${custModal.kind === 'pickup' ? 'bg-[#FF4500] text-white border-[#FFB800]' : 'bg-[#050304] text-zinc-300 border-[#1F0A0E]'}`}>🏪 استلام</button>
                  <button type="button" onClick={() => setCustModal({ ...custModal, kind: 'delivery' })} className={`py-2.5 rounded-xl text-sm font-black border transition ${custModal.kind === 'delivery' ? 'bg-[#FF4500] text-white border-[#FFB800]' : 'bg-[#050304] text-zinc-300 border-[#1F0A0E]'}`}>🛵 توصيل</button>
                </div>
                {custModal.kind === 'delivery' && <p className="text-[11px] text-zinc-400 font-bold">سيتحول الطلب إلى توصيل عادي، وستُضاف رسوم التوصيل إلى الإجمالي مرة واحدة، ويخرج مع السائق إلى تبويب التوصيل.</p>}
              </div>
            )}
            <div className="space-y-1"><p className="text-xs text-zinc-400 font-black">📞 {custModal.ord.orderType === 'talabat' ? 'رقم هاتف العميل أولًا' : 'رقم الهاتف أولًا'} <span className="text-red-400">*</span></p>
              <input autoFocus value={custModal.phone} onChange={(e) => setCustModal({ ...custModal, phone: normalizeEgPhoneInput(e.target.value) })} placeholder="01xxxxxxxxx" autoComplete="tel" inputMode="tel" className="w-full bg-[#050304] border border-[#1F0A0E] rounded-xl px-3 py-2 text-white text-sm" dir="ltr" /></div>
            {custSavedHint && <p className="bg-green-500/15 border border-green-500/50 text-green-400 rounded-xl px-3 py-2 text-[11px] font-bold">✓ بيانات محفوظة — ظهرت من رقم الهاتف</p>}
            {(
              <div className="space-y-1"><p className="text-xs text-zinc-400 font-black">الاسم {(isOwnDelivery(custModal.ord) || custModal.kind === 'delivery' || custModal.ord.orderType === 'talabat') ? <span className="text-red-400">*</span> : <span className="text-zinc-500">(اختياري)</span>}</p>
                <input value={custModal.name} onChange={(e) => setCustModal({ ...custModal, name: e.target.value })} placeholder="الاسم" autoComplete="name" className="w-full bg-[#050304] border border-[#1F0A0E] rounded-xl px-3 py-2 text-white text-sm" /></div>
            )}
            {(
              <div className="space-y-1"><p className="text-xs text-zinc-400 font-black">{custModal.ord.orderType === 'talabat' ? 'العنوان' : 'العنوان بالتفصيل'} {(isOwnDelivery(custModal.ord) || custModal.kind === 'delivery') ? <span className="text-red-400">*</span> : <span className="text-zinc-500">(اختياري — يطبع على الإيصال لو اتكتب)</span>}</p>
                <input value={custModal.address} onChange={(e) => setCustModal({ ...custModal, address: e.target.value })} placeholder="العنوان بالتفصيل" className="w-full bg-[#050304] border border-[#1F0A0E] rounded-xl px-3 py-2 text-white text-sm" /></div>
            )}
            {(custModal.ord.orderType === 'delivery' || custModal.kind === 'delivery') && (
              <div className="space-y-1"><p className="text-xs text-zinc-400 font-black">رسوم التوصيل (جنيه) <span className="text-red-400">*</span></p>
                <input value={custModal.deliveryFee} onChange={(e) => setCustModal({ ...custModal, deliveryFee: e.target.value.replace(/[^\d.]/g, '') })} placeholder="رسوم التوصيل" className="w-full bg-[#050304] border border-[#1F0A0E] rounded-xl px-3 py-2 text-white text-sm" dir="ltr" inputMode="decimal" /></div>
            )}
            {custModal.ord.orderType === 'talabat' && custModal.ord.talabatDelivery === 'own' && (
              <>
                <div className="space-y-1"><p className="text-xs text-zinc-400 font-black">أجرة السائق (جنيه) <span className="text-red-400">*</span></p>
                  <input value={custModal.talabatDriverFee} onChange={(e) => setCustModal({ ...custModal, talabatDriverFee: e.target.value.replace(/[^\d.]/g, '') })} placeholder="أجرة السائق" className="w-full bg-[#050304] border border-[#1F0A0E] rounded-xl px-3 py-2 text-white text-sm" dir="ltr" inputMode="decimal" /></div>
                <div className="space-y-1"><p className="text-xs text-zinc-400 font-black">رسوم التوصيل في الإيصال (جنيه)</p>
                  <input value={custModal.talabatDeliveryFee} onChange={(e) => setCustModal({ ...custModal, talabatDeliveryFee: e.target.value.replace(/[^\d.]/g, '') })} placeholder="0" className="w-full bg-[#050304] border border-[#1F0A0E] rounded-xl px-3 py-2 text-white text-sm" dir="ltr" inputMode="decimal" /></div>
              </>
            )}
            {(custModal.ord.orderType === 'delivery' || custModal.kind === 'delivery') && (
              <>
                <div className="space-y-1"><p className="text-xs text-zinc-400 font-black">المنطقة</p>
                  <select value={custModal.area} onChange={(e) => setCustModal({ ...custModal, area: e.target.value })} className="w-full bg-[#050304] border border-[#1F0A0E] rounded-xl px-3 py-2 text-white text-sm">
                    <option value="">اختر المنطقة</option>
                    {etaZones.map(z => <option key={z._id} value={z.name}>{z.name} ({z.fee} ج)</option>)}
                    {custModal.area && !etaZones.some(z => z.name === custModal.area) && <option value={custModal.area}>{custModal.area}</option>}
                  </select></div>
                <div className="space-y-1"><p className="text-xs text-zinc-400 font-black">🗺️ رابط الموقع على الخريطة (اختياري)</p>
                  <input value={custModal.location} onChange={(e) => setCustModal({ ...custModal, location: e.target.value })} placeholder="الصق رابط خرائط جوجل" className="w-full bg-[#050304] border border-[#1F0A0E] rounded-xl px-3 py-2 text-white text-sm" dir="ltr" /></div>
              </>
            )}
            <div className="flex gap-2 pt-2">
              <button type="button" disabled={custBusy} onClick={saveCustModal} className="flex-1 py-3 rounded-xl bg-green-600 hover:bg-green-700 disabled:opacity-60 text-white font-black">حفظ ✓</button>
              <button type="button" onClick={() => setCustModal(null)} className="px-6 py-3 rounded-xl bg-zinc-700 text-white font-black">إلغاء</button>
            </div>
          </div>
        </div>
      )}

      <Receipt80 order={printJob?.order} type={printJob?.type} cashierName={user?.name} />
    </section>
  );
};

export default CashierDashboard;
