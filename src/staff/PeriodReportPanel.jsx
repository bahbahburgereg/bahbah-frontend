import React, { useEffect, useState } from 'react';
import { RESTAURANT_NAME, money, periodAddDays, periodBizToday, periodCsvCell, periodDateTime, periodDownload, periodEsc, periodLocalYMD, periodTime, periodWeekday } from '../shared';

export const PeriodReportPanel = ({ authFetch, card, inp, base, sharedFrom, sharedTo, fetchReport }) => {
  const [from, setFrom] = useState(() => periodAddDays(periodBizToday(), -6));
  const [to, setTo] = useState(() => periodBizToday());
  const [rep, setRep] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [area, setArea] = useState('');
  // فلتر المنطقة: الشروق / مدينتي / وصال بتتبعت للسيرفر؛ "غير محددة" ملهاش
  // فلتر مدعوم من السيرفر فبتتعامل زي "الكل" (من غير باراميتر).
  const areaParam = (a) => {
    const v = a !== undefined ? a : area;
    if (!v || v === 'الكل' || v === 'غير محددة') return '';
    return v;
  };

  const load = async (f, t, a) => {
    const ff = f || from, tt = t || to;
    const ap = areaParam(a);
    if (!ff || !tt || tt < ff) return alert('اختار فترة صحيحة (تاريخ النهاية بعد البداية)');
    setBusy(true); setMsg(''); setRep(null);
    try {
      if (fetchReport) {
        // صفحة المحاسب المجمّعة بتجيب التقرير (أو التقريرين المدموجين) بنفسها.
        const d = await fetchReport(ff, tt, ap);
        setRep(d);
      } else {
        const r = await authFetch(`${base || '/api/reports/period'}?from=${encodeURIComponent(ff)}&to=${encodeURIComponent(tt)}${ap ? `&area=${encodeURIComponent(ap)}` : ''}`);
        const d = await r.json().catch(() => ({}));
        if (!r.ok) setMsg(d.error || 'حصل خطأ'); else setRep(d);
      }
    } catch (e) { if (e.message !== 'unauthorized') setMsg(e.message || 'تعذر الاتصال بالسيرفر'); }
    setBusy(false);
  };

  // لو الصفحة اللي مستضيفة البانل بتديله فترة مشتركة (صفحة المحاسب)، الفترة
  // بتتحدد من برّه والبانل بيحمّل لوحده كل ما الفترة تتغير — من غير أزرار التواريخ بتاعته.
  const shared = Boolean(sharedFrom && sharedTo);
  useEffect(() => {
    if (!shared) return;
    setFrom(sharedFrom); setTo(sharedTo); load(sharedFrom, sharedTo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharedFrom, sharedTo]);

  const preset = (kind) => {
    const today = periodBizToday();
    let f = today, t = today;
    if (kind === 'week') f = periodAddDays(today, -6);
    if (kind === 'month') f = periodAddDays(today, -29);
    if (kind === 'thisMonth') f = `${today.slice(0, 7)}-01`;
    if (kind === 'lastMonth') { const d = new Date(`${today.slice(0, 7)}-01T12:00:00`); d.setDate(0); t = periodLocalYMD(d); f = `${t.slice(0, 7)}-01`; }
    setFrom(f); setTo(t); load(f, t);
  };

  // ملخص بسيط بالعربي — جمل كاملة من أرقام التقرير اللي جاية من السيرفر
  const plainNum = (v) => Number(v) || 0;
  const plainNetCash = (tt) => plainNum(tt.payments?.cash) - plainNum(tt.expensesTotal) + plainNum(tt.depositsTotal);
  const plainShiftSentence = (d) => {
    const shifts = d.shifts || [];
    if (!shifts.length) return '';
    const closed = shifts.filter((sh) => sh.closedAt && sh.expectedCash !== null && sh.expectedCash !== undefined);
    const openShift = shifts.find((sh) => !sh.closedAt);
    let out = '';
    if (closed.length) out += ` والوردية قفلت والمتوقع في الدرج ${money(closed[closed.length - 1].expectedCash)}.`;
    if (openShift) out += ' والوردية لسه مفتوحة.';
    return out;
  };
  const plainDayClosing = (d) => {
    const shifts = d.shifts || [];
    if (!shifts.length) return '—';
    const closed = shifts.filter((sh) => sh.closedAt && sh.expectedCash !== null && sh.expectedCash !== undefined);
    const openShift = shifts.find((sh) => !sh.closedAt);
    if (closed.length) return money(closed[closed.length - 1].expectedCash);
    if (openShift) return 'لسه مفتوحة';
    return '—';
  };
  const plainDaySentence = (d) => {
    const dp = d.payments || {};
    const hasActivity = (d.count || 0) > 0 || (d.expenses || []).length > 0 || (d.deposits || []).length > 0 || (d.shifts || []).length > 0;
    if (!hasActivity) return `يوم ${d.date} (${periodWeekday(d.date)}): مفيش نشاط مسجل في اليوم ده.`;
    return `يوم ${d.date} (${periodWeekday(d.date)}): بعت بـ ${money(d.total)} في ${d.count || 0} أوردر، كاش ${money(dp.cash)}، فيزا ${money(dp.visa)}، انستا ${money(dp.instapay)}، سلف ${money(d.advancesTotal)}، مصروفات تانية ${money(d.otherExpensesTotal)}.${plainShiftSentence(d)}`;
  };

  const printReport = () => {
    if (!rep) return;
    const t = rep.totals || {};
    const pays = t.payments || {};
    const plainPrintDayRow = (d) => {
      const dp = d.payments || {};
      const hasActivity = (d.count || 0) > 0 || (d.expenses || []).length > 0 || (d.deposits || []).length > 0 || (d.shifts || []).length > 0;
      const shifts = d.shifts || [];
      const closed = shifts.filter((sh) => sh.closedAt && sh.expectedCash !== null && sh.expectedCash !== undefined);
      const openShift = shifts.find((sh) => !sh.closedAt);
      const closing = !shifts.length ? '-' : (closed.length ? money(closed[closed.length - 1].expectedCash) : (openShift ? 'لسه مفتوحة' : '-'));
      if (!hasActivity) return `<tr><td><strong>${periodEsc(d.date)}</strong> (${periodWeekday(d.date)})</td><td colspan="8" class="muted">مفيش نشاط مسجل في اليوم ده.</td></tr>`;
      return `<tr><td><strong>${periodEsc(d.date)}</strong> (${periodWeekday(d.date)})</td><td>${d.count || 0}</td><td>${money(d.total)}</td><td>${money(dp.cash)}</td><td>${money(dp.visa)}</td><td>${money(dp.instapay)}</td><td>${money(d.advancesTotal)}</td><td>${money(d.otherExpensesTotal)}</td><td><strong>${closing}</strong></td></tr>`;
    };
    const plainNetPrint = (Number(pays.cash) || 0) - (Number(t.expensesTotal) || 0) + (Number(t.depositsTotal) || 0);
    const tbl = (head, rows) => `<table><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>`;
    const plainSummaryRows = [
      `<tr><td>إجمالي المبيعات (${t.count || 0} أوردر)</td><td><strong>${money(t.total)}</strong></td></tr>`,
      `<tr><td>كاش</td><td><strong>${money(pays.cash)}</strong></td></tr>`,
      `<tr><td>فيزا</td><td><strong>${money(pays.visa)}</strong></td></tr>`,
      `<tr><td>انستا باي</td><td><strong>${money(pays.instapay)}</strong></td></tr>`,
      `<tr><td>محفظة</td><td><strong>${money(pays.wallet)}</strong></td></tr>`,
      `<tr><td>طلبات (من ضمن المبيعات)</td><td><strong>${money(t.talabat)}</strong> <span class="muted">(كاش طلبات ${money(t.talabatCash)} · فيزا طلبات ${money(t.talabatVisa)})</span></td></tr>`,
      `<tr><td>إجمالي السلف (${t.advancesCount || 0} سلفة)</td><td><strong>${money(t.advancesTotal)}</strong></td></tr>`,
      `<tr><td>مصروفات أخرى</td><td><strong>${money(t.otherExpensesTotal)}</strong></td></tr>`,
      `<tr><td>خارج من الدرج</td><td><strong>${money(t.expensesTotal)}</strong></td></tr>`,
      `<tr><td>إيداعات</td><td><strong>${money(t.depositsTotal)}</strong></td></tr>`,
      `<tr><td>خصومات</td><td><strong>${money(t.discounts)}</strong></td></tr>`,
      `<tr><td>ملغي (${t.cancelled || 0})</td><td><strong>${money(t.cancelledTotal)}</strong></td></tr>`,
    ].join('');
    const plainSummaryPrint = `<h2>ملخص الفترة ببساطة</h2>`
      + `<div class="hero"><p class="hero-label">صافي كاش الفترة</p><p class="hero-num">${money(plainNetPrint)}</p><p class="hero-formula">كاش ${money(pays.cash)} − اللي طلع من الدرج ${money(t.expensesTotal)} + الإيداعات ${money(t.depositsTotal)}</p><p class="muted">ده صافي كاش الفترة بس، غير الفلوس اللي كانت في الدرج قبل الفترة.</p></div>`
      + tbl(['البيان', 'المبلغ'], plainSummaryRows)
      + `<p class="line">في الفترة من ${periodEsc(rep.from)} إلى ${periodEsc(rep.to)}، بعت بـ ${money(t.total)} في ${t.count || 0} أوردر. طلع من الدرج ${money(t.expensesTotal)} (سلف ${money(t.advancesTotal)} ومصروفات تانية ${money(t.otherExpensesTotal)})، ودخل الدرج إيداعات ${money(t.depositsTotal)}.</p>`
      + `<h2>كل يوم باختصار</h2>`
      + tbl(['اليوم', 'أوردرات', 'مبيعات', 'كاش', 'فيزا', 'انستا', 'سلف', 'مصروفات', 'المتوقع في الدرج'], (rep.days || []).map(plainPrintDayRow).join(''));
    const advRows = (list) => list.map((a) => `<tr><td>${periodEsc(a.day || '')}</td><td>${periodTime(a.at)}</td><td><strong>${periodEsc(a.person)}</strong></td><td>${money(a.amount)}</td><td>${periodEsc(a.reason)}</td><td>${periodEsc(a.by)}</td><td>${periodEsc(a.shiftBy)}</td></tr>`).join('');
    const expRows = (list) => list.filter((m) => !m.isAdvance).map((m) => `<tr><td>${periodTime(m.at)}</td><td>${periodEsc(m.reason)}</td><td>${money(m.amount)}</td><td>${periodEsc(m.by)}</td></tr>`).join('');
    const daysHtml = (rep.days || []).map((d) => {
      const dp = d.payments || {};
      const parts = [];
      parts.push(`<div class="day"><h2>📅 ${d.date} — ${periodWeekday(d.date)}</h2>`);
      parts.push(`<p class="line">أوردرات: <strong>${d.count || 0}</strong> · مبيعات: <strong>${money(d.total)}</strong> · كاش ${money(dp.cash || 0)} · فيزا ${money(dp.visa || 0)} · انستا ${money(dp.instapay || 0)} · محفظة ${money(dp.wallet || 0)} · طلبات ${money(d.talabat)} · خصومات ${money(d.discounts)} · ملغي ${d.cancelled || 0} (${money(d.cancelledTotal)}) · مصروفات ${money(d.expensesTotal)} · سلف ${money(d.advancesTotal)}</p>`);
      if ((d.shifts || []).length > 0) {
        parts.push('<h3>الورديات</h3>' + tbl(['الكاشير', 'الشيفت', 'فتح', 'قفل', 'أوردرات', 'مبيعات', 'متوقع الدرج', 'سلف الوردية'], (d.shifts || []).map((s) => `<tr><td>${periodEsc(s.openedBy)}</td><td>${periodEsc(s.label)}</td><td>${periodDateTime(s.openedAt)}</td><td>${s.closedAt ? periodDateTime(s.closedAt) : 'لسه مفتوحة'}</td><td>${s.count || 0}</td><td>${money(s.total)}</td><td>${s.expectedCash === null || s.expectedCash === undefined ? '-' : money(s.expectedCash)}</td><td>${money(s.advancesTotal)}</td></tr>`).join('')));
      }
      if ((d.advances || []).length > 0) parts.push('<h3>💰 السلف</h3>' + tbl(['التاريخ', 'الوقت', 'الاسم', 'المبلغ', 'السبب', 'سجّلها', 'وردية'], advRows(d.advances)));
      const others = (d.expenses || []).filter((m) => !m.isAdvance);
      if (others.length > 0) parts.push('<h3>💸 مصروفات أخرى</h3>' + tbl(['الوقت', 'البيان', 'المبلغ', 'سجّلها'], expRows(d.expenses)));
      if ((d.advances || []).length === 0 && others.length === 0 && (d.shifts || []).length === 0 && !(d.count > 0)) parts.push('<p class="muted">مفيش نشاط مسجل في اليوم ده.</p>');
      parts.push('</div>');
      return parts.join('');
    }).join('');

    const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>تقرير فترة ${rep.from} - ${rep.to}</title><style>
      body{font-family:Tahoma,Arial,sans-serif;color:#111;margin:24px} h1{font-size:22px;margin:0} h2{font-size:17px;margin:22px 0 6px} h3{font-size:14px;margin:14px 0 4px}
      .sub{color:#555;font-size:13px} table{width:100%;border-collapse:collapse;margin:6px 0 10px} th,td{border:1px solid #999;padding:6px 8px;font-size:13px;text-align:right} th{background:#eee}
      .line{font-size:13px;line-height:1.9} .muted{color:#777;font-size:13px} .day{page-break-inside:avoid} .hero{border:2px solid #111;padding:16px 20px;text-align:center;margin:10px 0} .hero-label{font-size:13px;color:#555;margin:0} .hero-num{font-size:30px;font-weight:900;margin:6px 0} .hero-formula{font-size:13px;color:#333;margin:0} hr{border:none;border-top:2px solid #333;margin:14px 0}
      @media print{ body{margin:12px} }
    </style></head><body>
      <h1>${periodEsc(RESTAURANT_NAME)} — تقرير فترة تفصيلي</h1>
      <p class="sub">من ${rep.from} إلى ${rep.to} (${rep.daysCount} يوم) · اتعمل بتاريخ ${periodDateTime(rep.generatedAt)} · اليوم بيتحسب من 6 الصبح لـ 6 الصبح</p>
      <hr>
      ${plainSummaryPrint}
      <hr>
      <h2>📌 إجمالي الفترة</h2>
      <p class="line">أوردرات: <strong>${t.count || 0}</strong> · مبيعات: <strong>${money(t.total)}</strong> · كاش ${money(pays.cash || 0)} · فيزا ${money(pays.visa || 0)} · انستا ${money(pays.instapay || 0)} · محفظة ${money(pays.wallet || 0)} · طلبات ${money(t.talabat)} · خصومات ${money(t.discounts)} · ملغي ${t.cancelled || 0} (${money(t.cancelledTotal)}) · إيداعات ${money(t.depositsTotal)}</p>
      <p class="line">💰 إجمالي السلف: <strong>${money(t.advancesTotal)}</strong> (${t.advancesCount || 0} سلفة) · 💸 مصروفات أخرى: <strong>${money(t.otherExpensesTotal)}</strong> · إجمالي الخارج من الدرج: <strong>${money(t.expensesTotal)}</strong></p>
      ${(rep.advancesByPerson || []).length > 0 ? `<h2>💰 السلف حسب الشخص</h2>` + tbl(['الاسم', 'عدد السلف', 'الإجمالي', 'آخر سلفة'], (rep.advancesByPerson || []).map((p) => `<tr><td><strong>${periodEsc(p.person)}</strong></td><td>${p.count}</td><td>${money(p.total)}</td><td>${periodDateTime(p.lastAt)}</td></tr>`).join('')) : ''}
      ${(rep.advances || []).length > 0 ? `<h2>💰 كل السلف بالتفصيل</h2>` + tbl(['التاريخ', 'الوقت', 'الاسم', 'المبلغ', 'السبب', 'سجّلها', 'وردية'], advRows(rep.advances)) : '<p class="muted">مفيش سلف في الفترة دي.</p>'}
      <hr>
      ${daysHtml}
      <script>window.onload = function () { setTimeout(function () { window.print(); }, 250); };<\/script>
    </body></html>`;
    const w = window.open('', '_blank');
    if (!w) return alert('المتصفح منع فتح نافذة الطباعة. اسمح بالنوافذ المنبثقة وحاول تاني.');
    w.document.write(html);
    w.document.close();
    w.focus();
  };

  const downloadExcel = () => {
    if (!rep) return;
    const t = rep.totals || {};
    const lines = [];
    lines.push(['التاريخ', 'اليوم', 'نوع الصف', 'الوقت', 'البيان / الاسم', 'المبلغ (ج)', 'سجّلها', 'ملاحظات'].map(periodCsvCell).join(','));
    lines.push([rep.from, '', 'إجمالي الفترة', '', `مبيعات ${t.total || 0} — أوردرات ${t.count || 0} — سلف ${t.advancesTotal || 0} (${t.advancesCount || 0}) — مصروفات أخرى ${t.otherExpensesTotal || 0}`, t.total || 0, '', ''].map(periodCsvCell).join(','));
    (rep.days || []).forEach((d) => {
      const dp = d.payments || {};
      lines.push([d.date, periodWeekday(d.date), 'ملخص يوم', '', `أوردرات ${d.count || 0} — كاش ${dp.cash || 0} — فيزا ${dp.visa || 0} — انستا ${dp.instapay || 0} — محفظة ${dp.wallet || 0} — طلبات ${d.talabat || 0} — خصومات ${d.discounts || 0} — ملغي ${d.cancelled || 0}`, d.total || 0, '', ''].map(periodCsvCell).join(','));
      (d.shifts || []).forEach((s) => lines.push([d.date, periodWeekday(d.date), 'وردية', `${periodTime(s.openedAt)} - ${s.closedAt ? periodTime(s.closedAt) : 'مفتوحة'}`, `${s.label} — ${s.openedBy}`, s.total || 0, s.openedBy, `متوقع الدرج: ${s.expectedCash ?? '-'} — سلف الوردية: ${s.advancesTotal || 0} — ${s.notes || ''}`].map(periodCsvCell).join(',')));
      (d.advances || []).forEach((a) => lines.push([d.date, periodWeekday(d.date), 'سلفة', periodTime(a.at), a.person, a.amount, a.by, `${a.reason} — وردية: ${a.shiftBy}`].map(periodCsvCell).join(',')));
      (d.expenses || []).filter((m) => !m.isAdvance).forEach((m) => lines.push([d.date, periodWeekday(d.date), 'مصروف', periodTime(m.at), m.reason, m.amount, m.by, `وردية: ${m.shiftBy}`].map(periodCsvCell).join(',')));
      (d.deposits || []).forEach((m) => lines.push([d.date, periodWeekday(d.date), 'إيداع', periodTime(m.at), m.reason, m.amount, m.by, `وردية: ${m.shiftBy}`].map(periodCsvCell).join(',')));
    });
    periodDownload(`period-report-${rep.from}_to_${rep.to}.csv`, '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8');
  };

  const downloadAdvances = () => {
    if (!rep) return;
    const lines = [];
    lines.push(['التاريخ', 'اليوم', 'الوقت', 'الاسم', 'المبلغ (ج)', 'السبب', 'سجّلها', 'وردية الكاشير'].map(periodCsvCell).join(','));
    (rep.advances || []).forEach((a) => lines.push([a.day || '', periodWeekday(a.day || rep.from), periodTime(a.at), a.person, a.amount, a.reason, a.by, a.shiftBy].map(periodCsvCell).join(',')));
    lines.push(['', '', '', 'الإجمالي', rep.totals?.advancesTotal || 0, '', '', ''].map(periodCsvCell).join(','));
    periodDownload(`advances-${rep.from}_to_${rep.to}.csv`, '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8');
  };

  const t = rep?.totals || {};
  const kpi2 = (label, value, hot) => (
    <div className={`rounded-xl px-4 py-3 border ${hot ? 'bg-amber-500/10 border-amber-500/50' : 'bg-black/20 border-white/10'}`}>
      <p className="text-xs text-zinc-400 font-bold">{label}</p>
      <p className={`text-xl font-black mt-1 ${hot ? 'text-amber-300' : 'text-white'}`}>{value}</p>
    </div>
  );
  const plainKpi = (label, value, sub, hot) => (
    <div className={`rounded-xl px-4 py-3 border ${hot ? 'bg-amber-500/10 border-amber-500/50' : 'bg-black/20 border-white/10'}`}>
      <p className="text-xs text-zinc-400 font-bold">{label}</p>
      <p className={`text-xl font-black mt-1 ${hot ? 'text-amber-300' : 'text-white'}`}>{value}</p>
      {sub ? <p className="text-[11px] text-zinc-500 font-bold mt-1 leading-4">{sub}</p> : null}
    </div>
  );

  return (
    <div className={card + ' space-y-4'}>
      <div>
        <h4 className="font-black text-lg text-white">📋 تقرير فترة تفصيلي + السلف</h4>
        <p className="text-xs text-zinc-400 mt-1 leading-5">اختار أي فترة (أسبوع، شهر كامل، لحد 92 يوم) وشوف كل يوم لوحده: المبيعات والورديات والمصروفات، والسلف بالاسم والمبلغ والوقت ومين سجّلها. اليوم بيتحسب من 6 الصبح لـ 6 الصبح.</p>
      </div>

      <div className="flex flex-wrap gap-3 items-end">
        <div>
          <label className="block text-xs text-zinc-400 mb-1">المنطقة</label>
          <select value={area} onChange={(e) => { const v = e.target.value; setArea(v); load(from, to, v); }} className={inp}>
            <option value="">الكل</option>
            <option value="الشروق">الشروق</option>
            <option value="مدينتي">مدينتي</option>
            <option value="وصال">وصال</option>
            <option value="غير محددة">غير محددة</option>
          </select>
        </div>
      </div>

      {!shared && (<>
      <div className="flex flex-wrap gap-3 items-end">
        <div><label className="block text-xs text-zinc-400 mb-1">من يوم</label><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inp} /></div>
        <div><label className="block text-xs text-zinc-400 mb-1">إلى يوم</label><input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inp} /></div>
        <button type="button" disabled={busy} onClick={() => load()} className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white px-5 py-2.5 rounded-xl font-black text-sm">{busy ? '... جاري التحميل' : '📈 عرض التقرير'}</button>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => preset('today')} className="bg-zinc-700 hover:bg-zinc-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold">اليوم</button>
        <button type="button" onClick={() => preset('week')} className="bg-zinc-700 hover:bg-zinc-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold">آخر 7 أيام</button>
        <button type="button" onClick={() => preset('month')} className="bg-zinc-700 hover:bg-zinc-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold">آخر 30 يوم</button>
        <button type="button" onClick={() => preset('thisMonth')} className="bg-zinc-700 hover:bg-zinc-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold">الشهر الحالي</button>
        <button type="button" onClick={() => preset('lastMonth')} className="bg-zinc-700 hover:bg-zinc-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold">الشهر اللي فات</button>
      </div>
      </>)}

      {msg && <p className="text-red-400 text-sm font-bold">{msg}</p>}

      {rep && (
        <>
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/5 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h5 className="font-black text-emerald-300 text-base">ملخص الفترة ببساطة</h5>
              <span className="text-xs text-zinc-400 font-bold">من {rep.from} إلى {rep.to} · {rep.daysCount || (rep.days || []).length} يوم</span>
            </div>
            <div className="rounded-xl bg-emerald-600/15 border border-emerald-500/40 px-4 py-5 text-center">
              <p className="text-xs text-emerald-300 font-black">صافي كاش الفترة</p>
              <p className="text-3xl sm:text-4xl font-black text-white mt-1">{money(plainNetCash(t))}</p>
              <p className="text-xs text-zinc-400 font-bold mt-2">كاش {money(t.payments?.cash)} − اللي طلع من الدرج {money(t.expensesTotal)} + الإيداعات {money(t.depositsTotal)}</p>
              <p className="text-[11px] text-zinc-500 mt-1">ده صافي كاش الفترة بس، غير الفلوس اللي كانت في الدرج قبل الفترة.</p>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {plainKpi('إجمالي المبيعات', money(t.total), `${t.count || 0} أوردر`)}
              {plainKpi('💵 كاش', money(t.payments?.cash || 0))}
              {plainKpi('💳 فيزا', money(t.payments?.visa || 0))}
              {plainKpi('📱 انستا باي', money(t.payments?.instapay || 0))}
              {plainKpi('👛 محفظة', money(t.payments?.wallet || 0))}
              {plainKpi('🛍️ طلبات', money(t.talabat), `كاش طلبات ${money(t.talabatCash)} · فيزا طلبات ${money(t.talabatVisa)} — من ضمن المبيعات اللي فوق`)}
              {plainKpi('💰 إجمالي السلف', money(t.advancesTotal), `${t.advancesCount || 0} سلفة`, true)}
              {plainKpi('💸 مصروفات أخرى', money(t.otherExpensesTotal))}
              {plainKpi('خارج من الدرج', money(t.expensesTotal))}
              {plainKpi('➕ إيداعات', money(t.depositsTotal))}
              {plainKpi('🏷️ خصومات', money(t.discounts))}
              {plainKpi('❌ ملغي', `${t.cancelled || 0} · ${money(t.cancelledTotal)}`)}
            </div>
            <div className="space-y-2 border-t border-white/10 pt-3">
              <p className="font-black text-white text-sm">الخلاصة</p>
              <p className="text-sm text-zinc-200 leading-8">في الفترة من {rep.from} إلى {rep.to}، بعت بـ {money(t.total)} في {t.count || 0} أوردر.</p>
              <p className="text-sm text-zinc-200 leading-8">ومنهم طلبات بـ {money(t.talabat)} (كاش طلبات {money(t.talabatCash)} وفيزا طلبات {money(t.talabatVisa)})، ودي من ضمن المبيعات مش زيادة عليها.</p>
              <p className="text-sm text-zinc-200 leading-8">طلع من الدرج {money(t.expensesTotal)}: سلف {money(t.advancesTotal)} ومصروفات تانية {money(t.otherExpensesTotal)}، ودخل الدرج إيداعات {money(t.depositsTotal)}.</p>
              <p className="text-sm text-zinc-200 leading-8">خصومات {money(t.discounts)}، وأوردرات ملغية {t.cancelled || 0} بقيمة {money(t.cancelledTotal)}.</p>
            </div>
          </div>

          {(rep.ordersByArea || []).length > 0 && (
            <div className="rounded-xl border border-white/10 bg-black/20 p-4 space-y-3">
              <h5 className="font-black text-white text-sm">📍 الأوردرات حسب المنطقة</h5>
              <div className="overflow-x-auto -mx-1 px-1">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="text-zinc-400 text-xs border-b border-white/10">
                      <th className="text-right font-bold py-2 px-2">المنطقة</th>
                      <th className="text-center font-bold py-2 px-2">عدد الأوردرات</th>
                      <th className="text-left font-bold py-2 px-2">الإجمالي</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(rep.ordersByArea || []).map((row, i) => (
                      <tr key={row.area || i} className={`border-b border-white/5 last:border-0 ${i % 2 ? 'bg-white/[0.03]' : ''}`}>
                        <td className="py-2.5 px-2 font-black text-white">{row.area || 'الشروق'}</td>
                        <td className="py-2.5 px-2 text-center text-zinc-200 font-bold">{row.count || 0}</td>
                        <td className="py-2.5 px-2 text-zinc-200 font-bold whitespace-nowrap">{money(row.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-white/10 bg-black/20 p-4 space-y-3">
            <h5 className="font-black text-white text-sm">كل يوم باختصار</h5>
            <div className="overflow-x-auto -mx-1 px-1">
              <table className="w-full min-w-[760px] border-collapse text-sm">
                <thead>
                  <tr className="text-zinc-400 text-xs border-b border-white/10">
                    <th className="text-right font-bold py-2 px-2">اليوم</th>
                    <th className="text-center font-bold py-2 px-2">أوردرات</th>
                    <th className="text-left font-bold py-2 px-2">مبيعات</th>
                    <th className="text-left font-bold py-2 px-2">كاش</th>
                    <th className="text-left font-bold py-2 px-2">فيزا</th>
                    <th className="text-left font-bold py-2 px-2">انستا</th>
                    <th className="text-left font-bold py-2 px-2">سلف</th>
                    <th className="text-left font-bold py-2 px-2">مصروفات</th>
                    <th className="text-left font-bold py-2 px-2">المتوقع في الدرج</th>
                  </tr>
                </thead>
                <tbody>
                  {(rep.days || []).map((d, i) => {
                    const dp = d.payments || {};
                    const hasActivity = (d.count || 0) > 0 || (d.expenses || []).length > 0 || (d.deposits || []).length > 0 || (d.shifts || []).length > 0;
                    return (
                      <tr key={d.date} className={`border-b border-white/5 last:border-0 ${i % 2 ? 'bg-white/[0.03]' : ''}`}>
                        <td className="py-2.5 px-2 font-black text-white whitespace-nowrap">{periodWeekday(d.date)} · {d.date}</td>
                        {hasActivity ? (
                          <>
                            <td className="py-2.5 px-2 text-center text-zinc-200 font-bold">{d.count || 0}</td>
                            <td className="py-2.5 px-2 text-zinc-200 font-bold whitespace-nowrap">{money(d.total)}</td>
                            <td className="py-2.5 px-2 text-zinc-200 whitespace-nowrap">{money(dp.cash)}</td>
                            <td className="py-2.5 px-2 text-zinc-200 whitespace-nowrap">{money(dp.visa)}</td>
                            <td className="py-2.5 px-2 text-zinc-200 whitespace-nowrap">{money(dp.instapay)}</td>
                            <td className="py-2.5 px-2 text-amber-300 whitespace-nowrap">{money(d.advancesTotal)}</td>
                            <td className="py-2.5 px-2 text-zinc-200 whitespace-nowrap">{money(d.otherExpensesTotal)}</td>
                            <td className="py-2.5 px-2 text-emerald-300 font-bold whitespace-nowrap">{plainDayClosing(d)}</td>
                          </>
                        ) : (
                          <td colSpan={8} className="py-2.5 px-2 text-zinc-500 text-xs">مفيش نشاط مسجل في اليوم ده.</td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={printReport} className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl font-black text-sm">🖨️ طباعة التقرير (A4 / PDF)</button>
            <button type="button" onClick={downloadExcel} className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl font-black text-sm">📥 تحميل Excel — كل التفاصيل</button>
            <button type="button" onClick={downloadAdvances} className="bg-amber-600 hover:bg-amber-700 text-white px-4 py-2.5 rounded-xl font-black text-sm">💰 تحميل السلف فقط (Excel)</button>
          </div>
          <p className="text-[11px] text-zinc-500">ملف الـ Excel بصيغة CSV وبيفتح في Excel و Google Sheets بالعربي عادي. من الطباعة تقدر تختار "حفظ كـ PDF".</p>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {kpi2('عدد الأوردرات', t.count || 0)}
            {kpi2('إجمالي المبيعات', money(t.total))}
            {kpi2('💰 إجمالي السلف', `${money(t.advancesTotal)} (${t.advancesCount || 0})`, true)}
            {kpi2('💸 مصروفات أخرى', money(t.otherExpensesTotal))}
            {kpi2('💵 كاش', money(t.payments?.cash || 0))}
            {kpi2('💳 فيزا', money(t.payments?.visa || 0))}
            {kpi2('📱 انستا باي', money(t.payments?.instapay || 0))}
            {kpi2('🛍️ طلبات', money(t.talabat))}
            {kpi2('🏷️ خصومات', money(t.discounts))}
            {kpi2('❌ ملغي', `${t.cancelled || 0} · ${money(t.cancelledTotal)}`)}
            {kpi2('➕ إيداعات', money(t.depositsTotal))}
            {kpi2('خارج من الدرج', money(t.expensesTotal))}
          </div>

          {(rep.advancesByPerson || []).length > 0 && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4 space-y-2">
              <h5 className="font-black text-amber-300">💰 السلف حسب الشخص — {money(t.advancesTotal)}</h5>
              {(rep.advancesByPerson || []).map((p) => (
                <div key={p.person} className="flex flex-wrap items-center justify-between gap-2 text-sm py-1.5 border-b border-white/5 last:border-0">
                  <span className="font-black text-white">{p.person}</span>
                  <span className="text-zinc-400 text-xs">{p.count} سلفة · آخر سلفة {periodDateTime(p.lastAt)}</span>
                  <span className="font-black text-amber-300">{money(p.total)}</span>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-3">
            {(rep.days || []).map((d) => (
              <details key={d.date} open={(rep.days || []).length <= 7} className="rounded-xl border border-white/10 bg-black/20 p-4">
                <summary className="cursor-pointer flex flex-wrap items-center justify-between gap-2 font-black text-white text-sm">
                  <span>📅 {d.date} — {periodWeekday(d.date)}</span>
                  <span className="text-xs font-bold text-zinc-300">{d.count || 0} أوردر · مبيعات {money(d.total)} · سلف <span className="text-amber-300">{money(d.advancesTotal)}</span></span>
                </summary>
                <div className="mt-3 space-y-3 text-sm">
                  <p className="text-xs text-zinc-400 leading-5">كاش {money(d.payments?.cash || 0)} · فيزا {money(d.payments?.visa || 0)} · انستا {money(d.payments?.instapay || 0)} · محفظة {money(d.payments?.wallet || 0)} · طلبات {money(d.talabat)} · خصومات {money(d.discounts)} · ملغي {d.cancelled || 0} ({money(d.cancelledTotal)}) · إيداعات {money(d.depositsTotal)}</p>

                  {(d.shifts || []).length > 0 && (
                    <div className="space-y-1">
                      <p className="font-black text-white text-xs">🕒 الورديات</p>
                      {(d.shifts || []).map((s) => (
                        <div key={s.id} className="flex flex-wrap justify-between gap-2 text-xs bg-black/30 rounded-lg px-3 py-2">
                          <span className="text-zinc-200">{s.label} — <strong className="text-white">{s.openedBy}</strong> · {periodTime(s.openedAt)} ← {s.closedAt ? periodTime(s.closedAt) : 'لسه مفتوحة'}</span>
                          <span className="text-zinc-300">{s.count || 0} أوردر · {money(s.total)}{s.expectedCash !== null && s.expectedCash !== undefined ? ` · متوقع الدرج ${money(s.expectedCash)}` : ''} · سلف {money(s.advancesTotal)}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {(d.advances || []).length > 0 && (
                    <div className="space-y-1">
                      <p className="font-black text-amber-300 text-xs">💰 سلف اليوم — {money(d.advancesTotal)}</p>
                      {(d.advances || []).map((a, i) => (
                        <div key={i} className="flex flex-wrap justify-between gap-2 text-xs bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
                          <span className="text-zinc-200"><strong className="text-white">{a.person}</strong> · {periodTime(a.at)} · {a.reason} <span className="text-zinc-500">(سجّلها {a.by} · وردية {a.shiftBy})</span></span>
                          <span className="font-black text-amber-300">{money(a.amount)}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {(d.expenses || []).filter((m) => !m.isAdvance).length > 0 && (
                    <div className="space-y-1">
                      <p className="font-black text-white text-xs">💸 مصروفات أخرى — {money(d.otherExpensesTotal)}</p>
                      {(d.expenses || []).filter((m) => !m.isAdvance).map((m, i) => (
                        <div key={i} className="flex flex-wrap justify-between gap-2 text-xs px-3 py-1.5 border-b border-white/5 last:border-0">
                          <span className="text-zinc-300">{m.reason} <span className="text-zinc-500">({periodTime(m.at)} · {m.by})</span></span>
                          <span className="font-black text-red-400">- {money(m.amount)}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {!(d.count > 0) && (d.shifts || []).length === 0 && (d.expenses || []).length === 0 && (d.deposits || []).length === 0 && (
                    <p className="text-xs text-zinc-500">مفيش نشاط مسجل في اليوم ده.</p>
                  )}
                </div>
              </details>
            ))}
          </div>
        </>
      )}
    </div>
  );
};