'use client';

import { useState } from 'react';
import { todayIsrael } from '@/lib/validation/fields';
import { connectionErrorMessage } from '@/lib/http/connection-error';
import { toUserMessage } from '@/lib/http/user-messages';
import type { RegisterData } from '@/lib/briefings/register';

const INPUT = 'px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-400';

function yearStart(today: string): string {
  return `${today.slice(0, 4)}-01-01`;
}

/** פנקס הדרכה (reg. 6) — briefings + 3א foreign-worker trainings + signed declarations, as one PDF. */
export default function BriefingRegisterCard() {
  const today = todayIsrael();
  const [from, setFrom] = useState(yearStart(today));
  const [to, setTo] = useState(today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  async function exportRegister() {
    setBusy(true); setError(''); setNote('');
    try {
      let res: Response;
      try {
        res = await fetch(`/api/briefing-register?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
      } catch {
        throw new Error(connectionErrorMessage());
      }
      const data = (await res.json().catch(() => ({}))) as RegisterData & { error?: string };
      if (!res.ok) { setError(toUserMessage(data.error, 'הפקת הפנקס נכשלה — נסה שוב.')); return; }

      const { generateRegisterPdf } = await import('@/lib/briefings/register-pdf');
      const { blob, missing } = await generateRegisterPdf(data);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `פנקס הדרכה - ${data.company.name} - ${from} עד ${to}.pdf`;
      a.style.display = 'none';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setNote(`הופק: ${data.briefings.length} תדריכים, ${data.foreignTrainings.length} הדרכות לעובדים זרים.` +
        (missing.length ? ` לא צורפה הצהרה של: ${missing.join(', ')}.` : ''));
    } catch (e) {
      setError(toUserMessage(e, 'הפקת הפנקס נכשלה — נסה שוב.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 space-y-3">
      <div>
        <p className="font-semibold text-gray-900">פנקס הדרכה</p>
        <p className="text-xs text-gray-500 mt-1">
          לפי תקנה 6: כל תדריכי הבטיחות בתקופה (עובד, ת&quot;ז/דרכון, תאריך, שפה, מדריך), נספח הדרכות 8 שעות לעובדים זרים,
          והצהרות המדריכים החתומות — בקובץ PDF אחד להצגה למפקח עבודה.
        </p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="reg-from" className="mb-1 block text-xs font-medium text-gray-700">מתאריך</label>
          <input id="reg-from" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className={INPUT} />
        </div>
        <div>
          <label htmlFor="reg-to" className="mb-1 block text-xs font-medium text-gray-700">עד תאריך</label>
          <input id="reg-to" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className={INPUT} />
        </div>
        <button type="button" onClick={() => void exportRegister()} disabled={busy || !from || !to}
          className="px-4 py-2 bg-orange-500 text-white text-sm rounded-lg hover:bg-orange-600 disabled:opacity-50">
          {busy ? 'מפיק...' : 'הפק פנקס הדרכה (PDF)'}
        </button>
      </div>
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
      {note && <p className="text-xs text-gray-600">{note}</p>}
    </section>
  );
}
