'use client';

/** Signing a site check in the app: every line checked, who checked, signature → PDF → record. */
import { useState } from 'react';
import type { SiteCheck, SiteItem } from '@/types';
import SignaturePad from '@/components/documents/SignaturePad';
import type { CheckAnswer, SiteCheckType } from '@/lib/compliance/site-checks';
import { generateSiteCheckPdf } from '@/lib/compliance/site-check-document';
import { uploadGeneratedPdf } from '@/lib/uploads/client-upload';
import { toUserMessage } from '@/lib/http/user-messages';
import { todayIsrael } from '@/lib/validation/fields';
import type { SiteWithCompany } from './SiteDetailClient';
import { send } from './site-api';

export default function SignCheckForm({ site, item, type, onCancel, onAdded }: {
  site: SiteWithCompany; item: SiteItem | null; type: SiteCheckType; onCancel: () => void; onAdded: (c: SiteCheck) => void;
}) {
  const sign = type.sign!;
  const today = todayIsrael();
  const [date, setDate] = useState(today);
  const [answers, setAnswers] = useState<Array<CheckAnswer | null>>(() => sign.checklist.map(() => null));
  const [name, setName] = useState(sign.role === 'מנהל עבודה' ? site.manager?.full_name ?? '' : '');
  const [license, setLicense] = useState('');
  const [notes, setNotes] = useState('');
  const [signature, setSignature] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  const missing = [
    answers.some((a) => a === null) && 'סמן "תקין" בכל סעיף',
    name.trim().length < 2 && 'כתוב את שם הבודק',
    sign.license && !license.trim() && 'כתוב מספר רישיון או תעודה',
    !signature && 'חתום',
  ].filter(Boolean) as string[];

  async function save() {
    if (missing.length) return;
    setError(''); setStatus('מייצר מסמך...');
    let path: string;
    try {
      const pdf = await generateSiteCheckPdf({
        company: site.company_name ?? '', site, item, type, date, answers: answers as CheckAnswer[],
        signerName: name.trim(), signerLicense: license.trim() || null, notes: notes.trim() || null, signatureDataUrl: signature,
      });
      setStatus('שומר...');
      path = await uploadGeneratedPdf(pdf, 'documents', 'site-check.pdf');
    } catch (e) {
      console.error('[site-check] document failed:', e);
      setError(toUserMessage(e, 'שמירת המסמך נכשלה — נסה שוב.')); setStatus('');
      return;
    }
    const r = await send(`/api/sites/${site.id}/checks`, 'POST', {
      check_type: type.code, item_id: item?.id ?? null, performed_at: date, file_url: path, notes: notes || null,
      method: 'signed', answers, signer_name: name, signer_license: license || null,
    });
    setStatus('');
    if (!r.ok) { setError(r.userMessage); return; }
    onAdded(r.data as SiteCheck);
  }

  const input = 'w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm';
  return (
    <div className="border border-orange-200 rounded-xl p-3 space-y-3">
      <p className="text-sm text-gray-700">חותם: <strong>{sign.role}</strong>. נמצא ליקוי? אל תחתום עד שהוא מתוקן.</p>
      <ul className="space-y-2">
        {sign.checklist.map((line, i) => (
          <li key={line} className="flex items-center justify-between gap-2 text-sm">
            <span className="text-gray-800">{line}</span>
            <span className="flex shrink-0 gap-1" role="group" aria-label={line}>
              {([['ok', 'תקין'], ['na', 'לא רלוונטי']] as [CheckAnswer, string][]).filter(([v]) => v === 'ok' || sign.optional?.includes(i)).map(([v, label]) => (
                <button key={v} type="button" aria-pressed={answers[i] === v}
                  onClick={() => setAnswers((a) => a.map((x, k) => (k === i ? v : x)))}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${answers[i] === v ? (v === 'ok' ? 'border-green-500 bg-green-50 text-green-800' : 'border-gray-400 bg-gray-100 text-gray-700') : 'border-gray-200 text-gray-500'}`}>
                  {label}
                </button>
              ))}
            </span>
          </li>
        ))}
      </ul>
      <label className="block">
        <span className="block text-xs text-gray-500 mb-1">תאריך הבדיקה</span>
        <input type="date" aria-label="תאריך הבדיקה" dir="ltr" value={date} max={today} onChange={(e) => setDate(e.target.value)} className={input} />
      </label>
      <label className="block">
        <span className="block text-xs text-gray-500 mb-1">שם הבודק</span>
        <input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} className={input} />
      </label>
      {sign.license && (
        <label className="block">
          <span className="block text-xs text-gray-500 mb-1">מספר רישיון או תעודה</span>
          <input value={license} maxLength={60} onChange={(e) => setLicense(e.target.value)} className={input} />
        </label>
      )}
      <label className="block">
        <span className="block text-xs text-gray-500 mb-1">הערות (רשות)</span>
        <input value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} className={input} />
      </label>
      <SignaturePad onCapture={setSignature} label="חתימת הבודק" />
      {missing.length > 0 && <p className="text-xs text-gray-500">חסר: {missing.join(' · ')}</p>}
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} disabled={!!status} className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg text-gray-600">ביטול</button>
        <button type="button" onClick={() => void save()} disabled={missing.length > 0 || !!status}
          className="px-5 py-1.5 bg-orange-500 text-white text-sm rounded-lg hover:bg-orange-600 disabled:opacity-50">
          {status || 'אישור ושמירה'}
        </button>
      </div>
    </div>
  );
}
