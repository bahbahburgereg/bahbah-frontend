import React, { useEffect, useMemo, useState } from 'react';
import { POS_PAYS, loginRequest, money, qrEncode, splitError, splitLeft } from '../shared';

export const StaffLogin = ({ title, onLogin, onBeforeSubmit, requireAdmin = false }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (onBeforeSubmit) onBeforeSubmit();
    setError('');
    setLoading(true);
    try {
      const data = await loginRequest(username, password);
      if (requireAdmin && data.user?.role !== 'admin') {
        setError('الحساب ده مش أدمن، ادخل بحساب الأدمن.');
        return;
      }
      setPassword('');
      onLogin(data);
    } catch (err) {
      setError(err.message === 'Failed to fetch' ? 'مشكلة في الاتصال بالسيرفر' : err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#050304] flex items-center justify-center p-4">
      <form onSubmit={submit} className="bg-[#100609] border border-[#FF4500]/50 p-8 rounded-[2rem] w-full max-w-md shadow-2xl text-center">
        <h2 className="text-2xl font-black text-[#FFB800] mb-6">{title}</h2>
        <input type="text" placeholder="اسم المستخدم" value={username} onChange={(e) => setUsername(e.target.value)} autoCapitalize="none" autoComplete="username" className="w-full bg-[#050304] border border-[#1F0A0E] rounded-xl p-3 text-white text-center mb-4 text-lg" />
        <input type="password" placeholder="كلمة المرور" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" className="w-full bg-[#050304] border border-[#1F0A0E] rounded-xl p-3 text-white text-center mb-4 text-lg tracking-widest" />
        {error && <p className="text-red-400 text-sm font-bold mb-4">{error}</p>}
        <button type="submit" disabled={loading} className="w-full bg-[#FF4500] text-white font-bold py-3 rounded-xl hover:bg-[#E03D00] transition shadow disabled:opacity-60">
          {loading ? 'جاري الدخول...' : 'دخول النظام'}
        </button>
      </form>
    </div>
  );
};

export const QrSvg = ({ value, mm = 38 }) => {
  const m = useMemo(() => { try { return qrEncode(value, 'M') || qrEncode(value, 'L'); } catch (e) { return null; } }, [value]);
  if (!m) return null;
  const n = m.length;
  let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (m[y][x]) d += `M${x + 4} ${y + 4}h1v1h-1z`;
  return (
    <svg viewBox={`0 0 ${n + 8} ${n + 8}`} width={`${mm}mm`} height={`${mm}mm`} shapeRendering="crispEdges" style={{ display: 'block', margin: '0 auto', width: `${mm}mm`, height: `${mm}mm` }}>
      <rect width={n + 8} height={n + 8} fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  );
};

export const OpenShiftForm = ({ authFetch, onDone, pendingHandover = null }) => {
  const [cash, setCash] = useState(pendingHandover ? String(pendingHandover.amount ?? 0) : '');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (pendingHandover) setCash(String(pendingHandover.amount ?? 0)); }, [pendingHandover?.shiftId]);

  const submit = async () => {
    if (busy) return;
    if (cash === '' || Number(cash) < 0) return alert('اكتب الكاش اللي في الدرج دلوقتي (لو مفيش اكتب 0)');
    setBusy(true);
    try {
      const r = await authFetch('/api/shifts/open', { method: 'POST', body: JSON.stringify({ openingCash: Number(cash) }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) alert(d.error || 'حصل خطأ'); else { setCash(''); await onDone(); }
    } catch (e) {}
    setBusy(false);
  };

  return (
    <div className="space-y-3">
      {pendingHandover && <div className="rounded-xl border border-green-500/40 bg-green-500/10 p-3 text-sm text-green-200">استلام وردية من {pendingHandover.from}. النقدية المسلّمة المسجلة: <strong>{money(pendingHandover.amount)}</strong>. لازم تأكد نفس المبلغ عند الاستلام.</div>}
      <label className="block text-sm font-bold text-zinc-300">{pendingHandover ? 'أكد النقدية اللي استلمتها فعليًا' : 'الكاش الموجود في الدرج وقت الاستلام (رصيد الافتتاح)'}</label>
      <input type="number" min="0" value={cash} onChange={(e) => setCash(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') submit(); }} placeholder="مثال: 500" className="w-full bg-[#050304] border border-[#1F0A0E] rounded-xl px-4 py-3 text-white text-lg text-center" dir="ltr" />
      <button type="button" disabled={busy} onClick={submit} className="w-full bg-green-600 hover:bg-green-700 disabled:opacity-60 text-white font-black py-3.5 rounded-xl">{busy ? '...' : '🟢 فتح الوردية'}</button>
    </div>
  );
};

export const SplitEditor = ({ total, rows, setRows }) => {
  const left = splitLeft(rows, total);
  const setRow = (i, patch) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const setAmount = (i, v) => {
    const clean = v.replace(/[^\d.]/g, '');
    if (rows.length === 2) {
      const other = Math.max(0, Math.round((Number(total) - (Number(clean) || 0)) * 100) / 100);
      setRows(rows.map((r, j) => (j === i ? { ...r, amount: clean } : { ...r, amount: clean === '' ? '' : String(other) })));
    } else setRow(i, { amount: clean });
  };
  return (
    <div className="space-y-2 bg-[#050304] border border-green-500/40 rounded-xl p-2.5">
      <p className="text-[11px] text-zinc-400 font-bold">✂️ قسّم {total} ج على طرق الدفع (المجموع لازم يساوي الإجمالي)</p>
      {rows.map((r, i) => (
        <div key={i} className="flex gap-1.5 items-center">
          <select value={r.method} onChange={(e) => setRow(i, { method: e.target.value })} className="bg-[#100609] border border-[#1F0A0E] rounded-lg px-2 py-2 text-white text-xs">
            {POS_PAYS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
          <input value={r.amount} onChange={(e) => setAmount(i, e.target.value)} inputMode="decimal" placeholder="المبلغ" className="flex-1 min-w-0 bg-[#100609] border border-[#1F0A0E] rounded-lg px-2 py-2 text-white text-sm" dir="ltr" />
          {rows.length > 2 && <button type="button" onClick={() => setRows(rows.filter((_, j) => j !== i))} className="text-red-400 px-2 font-black">✖</button>}
        </div>
      ))}
      {rows.length < 4 && <button type="button" onClick={() => setRows([...rows, { method: POS_PAYS.map(p => p[0]).find(k => !rows.some(r => r.method === k)) || 'wallet', amount: left > 0 ? String(left) : '' }])} className="text-xs text-green-300 font-bold">＋ طريقة دفع تالتة</button>}
      <div className={`text-xs font-black ${left === 0 && !splitError(rows, total) ? 'text-green-400' : 'text-red-400'}`}>{left === 0 ? (splitError(rows, total) || '✅ التقسيم مظبوط') : left > 0 ? `⚠️ المتبقي ${left} ج` : `⚠️ زيادة ${-left} ج`}</div>
    </div>
  );
};