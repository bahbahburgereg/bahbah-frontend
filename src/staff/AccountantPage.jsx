import React, { useState } from 'react';
import { API_BASE, OTHER_API_BASE, clearAccountantSession, readAccountantSession, saveAccountantSession } from '../shared';
import { AccountantReports } from './AccountantReports';

const AccountantLogin = ({ onLogin }) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const tryAccountantLogin = async (base) => {
    const res = await fetch(`${base}/api/auth/accountant-login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: pin.trim() }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'بيانات الدخول غلط!');
    return data;
  };
  const submit = async (e) => {
    e.preventDefault();
    setError(''); setLoading(true);
    try {
      // الدخول برقم سري واحد على المطعمين (لازم نفس الرقم في الباك-إند بتاع الاتنين).
      // لو المطعم التاني مفتحش (رقم مختلف أو لسه متظبطش)، بندخل بالمطعم ده بس
      // وبنعرض زرار توصيل من جوه الصفحة.
      const own = await tryAccountantLogin(API_BASE);
      let otherToken = null, otherError = '';
      try { const other = await tryAccountantLogin(OTHER_API_BASE); otherToken = other.token; }
      catch (err) { otherError = err.message === 'Failed to fetch' ? 'مشكلة في الاتصال بسيرفر نص كفتة' : err.message; }
      setPin('');
      onLogin({ ownToken: own.token, otherToken, user: own.user, otherError });
    } catch (err) { setError(err.message === 'Failed to fetch' ? 'مشكلة في الاتصال بالسيرفر' : err.message); }
    setLoading(false);
  };
  return (
    <div dir="rtl" className="min-h-screen bg-[#050304] flex items-center justify-center p-4">
      <form onSubmit={submit} className="bg-[#100609] border border-[#FFB800]/40 p-8 rounded-[2rem] w-full max-w-md shadow-2xl text-center">
        <h2 className="text-2xl font-black text-[#FFB800] mb-2">📊 صفحة المحاسب — المطعمين</h2>
        <p className="text-xs text-zinc-400 mb-6 leading-5">صفحة خاصة بالمحاسب بس — تقارير المبيعات والأصناف وقنوات البيع للمطعمين مع بعض أو كل مطعم لوحده.</p>
        <input type="password" placeholder="الرقم السري" value={pin} onChange={(e) => setPin(e.target.value)} autoComplete="current-password" inputMode="numeric" className="w-full bg-[#050304] border border-[#1F0A0E] rounded-xl p-3 text-white text-center mb-4 text-lg tracking-widest" />
        {error && <p className="text-red-400 text-sm font-bold mb-4">{error}</p>}
        <button type="submit" disabled={loading} className="w-full bg-[#FFB800] text-black font-black py-3 rounded-xl hover:bg-[#e6a800] transition shadow disabled:opacity-60">{loading ? 'جاري الدخول...' : 'دخول'}</button>
      </form>
    </div>
  );
};

const normalizeAccountantSession = (s) => {
  if (!s) return null;
  if (s.ownToken) return s;
  if (s.token) return { ownToken: s.token, otherToken: s.otherToken || null, user: s.user };
  return null;
};

export const AccountantPage = () => {
  const [session, setSession] = useState(() => normalizeAccountantSession(readAccountantSession()));
  const logout = () => { clearAccountantSession(); setSession(null); };
  const updateSession = (patch) => {
    setSession((prev) => {
      const next = { ...(prev || {}), ...patch };
      saveAccountantSession(next);
      return next;
    });
  };
  if (!session?.ownToken) {
    return <AccountantLogin
      onLogin={(data) => { saveAccountantSession(data); setSession(data); }}
    />;
  }
  return (
    <AccountantReports
      tokens={{ own: session.ownToken, other: session.otherToken || null }}
      userName={session.user?.name || 'المحاسب'}
      onLogout={logout}
      onOtherConnected={(token) => updateSession({ otherToken: token })}
      onOtherDown={() => updateSession({ otherToken: null })}
    />
  );
};

export default AccountantPage;
