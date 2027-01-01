'use client';

import { useState } from 'react';
import { COUNTRY_CHOICES, LISTED_COUNTRIES } from '@/lib/workers/country';

const TYPED = '__typed__';

/** ארץ של עובד זר: בחירה מרשימה, או הקלדה של ארץ שאינה ברשימה. */
export default function CountrySelect({ id, value, onChange, className }: {
  id: string; value: string; onChange: (v: string) => void; className: string;
}) {
  const [typing, setTyping] = useState(!!value && !LISTED_COUNTRIES.has(value));
  return (
    <div className="space-y-2">
      <select id={id} className={`${className} bg-white`} value={typing ? TYPED : value}
        onChange={(e) => {
          const typed = e.target.value === TYPED;
          setTyping(typed);
          onChange(typed ? '' : e.target.value);
        }}>
        <option value="">לא נבחרה ארץ</option>
        {COUNTRY_CHOICES.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.countries.map((c) => <option key={c} value={c}>{c}</option>)}
          </optgroup>
        ))}
        <option value={TYPED}>ארץ אחרת...</option>
      </select>
      {typing && (
        <input type="text" aria-label="שם הארץ" placeholder="שם הארץ" value={value} maxLength={60}
          onChange={(e) => onChange(e.target.value)} className={className} />
      )}
    </div>
  );
}
