'use client';

import { MAX_OCCUPATIONS, MAX_OCCUPATIONS_MESSAGE, OCCUPATIONS } from '@/lib/briefings/info-summary/catalog';

/** "מה העובד עושה באתר?" — several occupations may be marked; the summary covers all of them. */
export default function OccupationPicker({ value, onChange, title = 'מה העובד עושה באתר? אפשר לסמן כמה עבודות' }: {
  value: readonly string[];
  onChange: (codes: string[]) => void;
  title?: string;
}) {
  function toggle(code: string) {
    onChange(value.includes(code) ? value.filter((c) => c !== code) : [...value, code]);
  }
  const full = value.length >= MAX_OCCUPATIONS;
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-gray-700">{title}</legend>
      <div className="flex flex-wrap gap-2">
        {OCCUPATIONS.map((o) => {
          const on = value.includes(o.code);
          return (
            <button key={o.code} type="button" aria-pressed={on} disabled={full && !on} onClick={() => toggle(o.code)}
              className={`rounded-lg border px-3 py-2 text-sm font-medium disabled:opacity-40 ${on ? 'border-orange-400 bg-orange-50 text-orange-700' : 'border-gray-200 text-gray-600 hover:border-gray-300'}`}>
              {on ? '✓ ' : ''}{o.label}
            </button>
          );
        })}
      </div>
      {full && <p className="mt-1.5 text-xs text-gray-500">{MAX_OCCUPATIONS_MESSAGE}.</p>}
    </fieldset>
  );
}
