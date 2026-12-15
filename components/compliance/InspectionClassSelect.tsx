'use client';

/**
 * סוג הכלי לעניין בדיקת בודק מוסמך — קובע את התדירות (6/14/26 חודשים) ואת חובת התסקיר.
 * נשמר מיד בבחירה (PATCH inspection_class). הכללים: lib/compliance/inspection-classes.ts.
 */
import { useState } from 'react';
import { INSPECTION_CLASSES, inspectionClass } from '@/lib/compliance/inspection-classes';
import { toUserMessage } from '@/lib/http/user-messages';
import { connectionErrorMessage } from '@/lib/http/connection-error';
import { intervalLabel } from '@/lib/compliance/interval-label';

export default function InspectionClassSelect<T>({
  apiPath, equipmentId, value, allowNone, onSaved,
}: {
  apiPath: 'heavy-equipment' | 'lifting-equipment';
  equipmentId: string;
  value: string | null | undefined;
  /** כלי צמ"ה יכול להיות "לא חייב בבדיקה"; ציוד הרמה תמיד נבדק */
  allowNone: boolean;
  onSaved: (row: T) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const options = INSPECTION_CLASSES.filter((c) => allowNone || c.code !== 'none');
  const current = inspectionClass(value);

  async function change(next: string) {
    setSaving(true); setError('');
    try {
      const res = await fetch(`/api/${apiPath}/${equipmentId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inspection_class: next || null }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(toUserMessage(data.error, 'השמירה נכשלה — נסה שוב.')); return; }
      onSaved(data as T);
    } catch { setError(connectionErrorMessage()); }
    finally { setSaving(false); }
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-2">
      <label htmlFor={`insp-class-${equipmentId}`} className="block text-sm font-medium text-gray-900">
        סוג הכלי לעניין בדיקת בודק מוסמך
      </label>
      <select
        id={`insp-class-${equipmentId}`}
        value={value ?? ''}
        disabled={saving}
        onChange={(e) => change(e.target.value)}
        className="w-full px-2 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-orange-400"
      >
        <option value="">לא נבחר</option>
        {options.map((c) => (
          <option key={c.code} value={c.code}>
            {c.label}{c.months ? ` — ${intervalLabel(c.months)}` : ''}
          </option>
        ))}
      </select>
      <p className="text-xs text-gray-500">
        {current?.months
          ? `תסקיר חובה. תוקף הבדיקה לא יכול להיות יותר מ-${current.months} חודשים קדימה.`
          : current
            ? 'לא נדרש תסקיר בודק מוסמך.'
            : 'בחירת הסוג קובעת אם נדרש תסקיר ובאיזו תדירות.'}
      </p>
      {saving && <p className="text-xs text-gray-400">שומר...</p>}
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
