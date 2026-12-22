'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { EQUIPMENT_KINDS } from '@/lib/compliance/equipment-kinds';
import { connectionErrorMessage } from '@/lib/http/connection-error';
import { toUserMessage } from '@/lib/http/user-messages';

interface Existing { id: string; name: string; number: string }

/** "העבר לרכבים" / "העבר לכלי צמ"ה" — for a record that was entered in the wrong list. */
export default function MoveEquipmentButton({ sourceId, direction, defaultName, defaultNumber, defaultKind }: {
  sourceId: string;
  direction: 'to_vehicle' | 'to_heavy';
  defaultName: string;
  defaultNumber: string;
  defaultKind?: string | null;
}) {
  const router = useRouter();
  const toVehicle = direction === 'to_vehicle';
  const target = toVehicle ? 'רכבים' : 'כלי צמ"ה';
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(defaultName);
  const [number, setNumber] = useState(defaultNumber);
  const [kind, setKind] = useState(defaultKind ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [existing, setExisting] = useState<Existing | null>(null);

  function show() {
    setName(defaultName); setNumber(defaultNumber); setKind(defaultKind ?? '');
    setError(''); setExisting(null); setOpen(true);
  }

  async function submit(mergeInto?: string) {
    setBusy(true); setError('');
    try {
      const res = await fetch('/api/equipment-move', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source_id: sourceId, direction, name, number,
          ...(toVehicle || !kind ? {} : { equipment_kind: kind }),
          ...(mergeInto ? { merge_into: mergeInto } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) { router.push(data.url); router.refresh(); return; }
      if (data.existing) setExisting(data.existing);
      else setError(toUserMessage(data.error, 'ההעברה לא בוצעה — נסה שוב בעוד רגע.'));
    } catch { setError(connectionErrorMessage()); }
    setBusy(false);
  }

  const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-400';
  return (
    <>
      <button type="button" onClick={show}
        className="px-4 py-2 text-sm border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors">
        העבר ל{target}
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" dir="rtl"
          onClick={(e) => { if (e.target === e.currentTarget && !busy) setOpen(false); }}>
          <div role="dialog" aria-modal="true" aria-label={`העברה ל${target}`} className="bg-white rounded-2xl shadow-xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-2">העברה ל{target}</h2>

            {existing ? (
              <>
                <p className="text-sm text-gray-700 mb-3">
                  הכלי הזה כבר רשום גם ב{target}: <strong>{existing.name} ({existing.number})</strong>. אפשר למזג את שני הכרטיסים לאחד.
                </p>
                <ul className="list-disc pr-5 text-sm text-gray-600 space-y-1 mb-4">
                  <li>יישאר הכרטיס שב{target}, עם השם והפרטים שלו.</li>
                  <li>רישיון וביטוחים: יישאר המסמך עם התוקף המאוחר יותר.</li>
                  <li>התמונה תעבור אם אין שם תמונה.</li>
                  <li>הכרטיס הנוכחי ייעלם מהרשימה.</li>
                </ul>
              </>
            ) : (
              <>
                <p className="text-sm text-gray-600 mb-4">
                  הרישיון, הביטוחים, התמונה וההערות עוברים.{' '}
                  {toVehicle
                    ? 'תסקיר, אישור תנועה וקבלן משנה לא קיימים ברכבים. הם נשמרים ויחזרו אם תעביר בחזרה.'
                    : 'מנהל משויך לא קיים בכלי צמ"ה. הוא נשמר ויחזור אם תעביר בחזרה.'}
                </p>
                <div className="space-y-3 mb-4">
                  <div>
                    <label htmlFor="move-name" className="block text-sm font-medium text-gray-700 mb-1">{toVehicle ? 'סוג רכב' : 'תיאור הכלי'}</label>
                    <input id="move-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} className={input} />
                  </div>
                  <div>
                    <label htmlFor="move-number" className="block text-sm font-medium text-gray-700 mb-1">{toVehicle ? 'מספר רכב' : 'מספר רישוי'}</label>
                    <input id="move-number" value={number} onChange={(e) => setNumber(e.target.value)} maxLength={50} dir="ltr" className={input} />
                  </div>
                  {!toVehicle && (
                    <div>
                      <label htmlFor="move-kind" className="block text-sm font-medium text-gray-700 mb-1">סוג כלי <span className="text-gray-400 text-xs">(אופציונלי)</span></label>
                      <select id="move-kind" value={kind} onChange={(e) => setKind(e.target.value)} className={input}>
                        <option value="">לא נבחר</option>
                        {EQUIPMENT_KINDS.map((k) => <option key={k.code} value={k.code}>{k.label}</option>)}
                      </select>
                    </div>
                  )}
                </div>
              </>
            )}

            {error && <p role="alert" className="text-sm text-red-600 mb-3">{error}</p>}
            <div className="flex gap-2">
              <button type="button" disabled={busy} onClick={() => submit(existing?.id)}
                className="flex-1 py-2.5 bg-orange-500 text-white rounded-lg text-sm font-medium hover:bg-orange-600 disabled:opacity-50">
                {busy ? 'מעביר...' : existing ? 'מזג לכרטיס אחד' : `העבר ל${target}`}
              </button>
              <button type="button" disabled={busy} onClick={() => setOpen(false)}
                className="flex-1 py-2.5 border border-gray-300 text-gray-700 rounded-lg text-sm hover:bg-gray-50 disabled:opacity-50">ביטול</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
