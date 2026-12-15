'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { BriefingInstructor } from '@/types';
import { isInstructorQualified, instructorLine } from '@/lib/briefings/instructors';
import { toUserMessage } from '@/lib/http/user-messages';
import { connectionErrorMessage } from '@/lib/http/connection-error';

export type SelectedInstructor = Pick<BriefingInstructor, 'id' | 'full_name' | 'id_number' | 'role'>;

/**
 * Instructor of a briefing — only one who signed the "בעל מקצוע מתאים" declaration (תקנה 3(א3),
 * תיקון 2026; owner decision 2026-12-08: blocked otherwise). Replaces the free-text instructor name.
 */
export default function InstructorSelect({ id, value, onChange, label = 'המדריך (בעל מקצוע מתאים)' }: {
  id: string;
  value: SelectedInstructor | null;
  onChange: (instructor: SelectedInstructor | null) => void;
  label?: string;
}) {
  const [options, setOptions] = useState<SelectedInstructor[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    fetch('/api/briefing-instructors')
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as { instructors?: BriefingInstructor[]; error?: string };
        if (cancelled) return;
        if (!res.ok) { setError(toUserMessage(data.error, 'שגיאה בטעינת המדריכים — נסה שוב.')); return; }
        setOptions((data.instructors ?? []).filter(isInstructorQualified)
          .map(({ id: iid, full_name, id_number, role }) => ({ id: iid, full_name, id_number, role })));
      })
      .catch(() => { if (!cancelled) setError(connectionErrorMessage()); });
    return () => { cancelled = true; };
  }, []);

  if (error) return <p role="alert" className="text-xs text-red-600">{error}</p>;
  if (options === null) return <p className="text-xs text-gray-500">טוען מדריכים...</p>;
  if (options.length === 0) {
    return (
      <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
        אין מדריך שחתם על הצהרת בעל מקצוע מתאים, ולכן לא ניתן לשמור תדריך.{' '}
        <Link href="/instructors" className="font-medium underline">הוסף מדריך במסך &quot;מדריכים&quot;</Link>
      </p>
    );
  }

  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-gray-700">{label}</label>
      <select id={id} value={value?.id ?? ''}
        onChange={(e) => onChange(options.find((o) => o.id === e.target.value) ?? null)}
        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-orange-400">
        <option value="">בחר מדריך</option>
        {options.map((o) => <option key={o.id} value={o.id}>{instructorLine(o)}</option>)}
      </select>
    </div>
  );
}
