'use client';

import { useEffect, useState } from 'react';
import { connectionErrorMessage } from '@/lib/http/connection-error';
import { toUserMessage } from '@/lib/http/user-messages';

type Compliance = { foreign_training_exempt: boolean; foreign_training_exempt_reason: string | null };

/**
 * Temporary company exemption from the 3א foreign-worker training (owner decision 2026-12-08: Eilat
 * has no recognised training institution yet). While on, foreign workers show "פטור זמני" instead of
 * a defect; turning it off brings the requirement back on every foreign worker immediately.
 */
export default function ForeignTrainingExemptionCard({ canManage }: { canManage: boolean }) {
  const [state, setState] = useState<Compliance | null>(null);
  const [reason, setReason] = useState('');
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    fetch('/api/company/compliance')
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as Compliance & { error?: string };
        if (!alive) return;
        if (!res.ok) { setLoadError(toUserMessage(data.error, 'שגיאה בטעינת הגדרות הפטור.')); return; }
        setState(data);
        setReason(data.foreign_training_exempt_reason ?? '');
      })
      .catch(() => { if (alive) setLoadError(connectionErrorMessage()); });
    return () => { alive = false; };
  }, []);

  async function save(exempt: boolean) {
    setBusy(true); setError('');
    try {
      let res: Response;
      try {
        res = await fetch('/api/company/compliance', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ foreign_training_exempt: exempt, foreign_training_exempt_reason: exempt ? reason : null }),
        });
      } catch {
        throw new Error(connectionErrorMessage());
      }
      const data = (await res.json().catch(() => ({}))) as Compliance & { error?: string };
      if (!res.ok) { setError(toUserMessage(data.error, 'שמירת הפטור נכשלה — נסה שוב.')); return; }
      setState(data);
      setReason(data.foreign_training_exempt_reason ?? '');
    } catch (e) {
      setError(toUserMessage(e, 'שמירת הפטור נכשלה — נסה שוב.'));
    } finally {
      setBusy(false);
    }
  }

  if (loadError) return <p role="alert" className="text-sm text-red-600">{loadError}</p>;
  if (!state) return null;

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-gray-900">הדרכה נוספת לעובד זר (8 שעות) — פטור זמני לחברה</p>
          <p className="text-xs text-gray-500 mt-1">
            תקנה 3א (הוראת שעה, 16.10.2026–15.10.2028): עובד זר בבנייה חייב בהדרכה של 8 שעות במוסד מוכר.
            כשהפטור פעיל — לא יוצג ליקוי לעובדים הזרים, ובכרטיס כל עובד תופיע הסיבה.
          </p>
        </div>
        {state.foreign_training_exempt
          ? <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-700">פטור פעיל</span>
          : <span className="rounded-full bg-green-50 px-2 py-0.5 text-xs text-green-700">הדרישה פעילה</span>}
      </div>

      {canManage ? (
        <>
          <div>
            <label htmlFor="ft-exempt-reason" className="mb-1 block text-xs font-medium text-gray-700">סיבת הפטור</label>
            <input id="ft-exempt-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500}
              placeholder="למשל: אין עדיין מוסד הדרכה מוכר באזור"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-400" />
          </div>
          <div className="flex flex-wrap gap-2">
            {state.foreign_training_exempt ? (
              <>
                <button type="button" disabled={busy} onClick={() => void save(true)}
                  className="px-4 py-2 border border-gray-300 text-sm rounded-lg hover:bg-gray-50 disabled:opacity-50">עדכן סיבה</button>
                <button type="button" disabled={busy} onClick={() => void save(false)}
                  className="px-4 py-2 bg-orange-500 text-white text-sm rounded-lg hover:bg-orange-600 disabled:opacity-50">
                  בטל פטור — החזר את הדרישה
                </button>
              </>
            ) : (
              <button type="button" disabled={busy} onClick={() => void save(true)}
                className="px-4 py-2 border border-amber-300 text-amber-800 text-sm rounded-lg hover:bg-amber-50 disabled:opacity-50">
                הפעל פטור זמני
              </button>
            )}
          </div>
        </>
      ) : (
        state.foreign_training_exempt && state.foreign_training_exempt_reason &&
          <p className="text-sm text-gray-700">סיבה: {state.foreign_training_exempt_reason}</p>
      )}
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    </section>
  );
}
