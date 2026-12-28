'use client';

/**
 * Signing a site check in the app: a result for every line, who checked, photos, signature → PDF → record.
 * With `fixes` it records a repair: what was fixed and the check after it, closing the open defects.
 */
import { useState } from 'react';
import type { SiteCheck, SiteItem } from '@/types';
import SignaturePad from '@/components/documents/SignaturePad';
import { DEFAULT_FIX_ROLE, takesCertificate, type CheckAnswer, type SiteCheckType } from '@/lib/compliance/site-checks';
import { generateSiteCheckPdf, loadPhotos } from '@/lib/compliance/site-check-document';
import { fetchStoredFile } from '@/lib/storage/share-file';
import { uploadGeneratedPdf } from '@/lib/uploads/client-upload';
import { toUserMessage } from '@/lib/http/user-messages';
import { todayIsrael } from '@/lib/validation/fields';
import type { SiteWithCompany } from './SiteDetailClient';
import CertificateField, { type Certificate } from './CertificateField';
import CheckPhotos, { type CheckPhoto } from './CheckPhotos';
import { send } from './site-api';

const NO_LINES: readonly string[] = [];
const ANSWERS: ReadonlyArray<[CheckAnswer, string, string]> = [
  ['ok', 'תקין', 'border-green-500 bg-green-50 text-green-800'],
  ['bad', 'לא תקין', 'border-red-500 bg-red-50 text-red-800'],
  ['na', 'לא רלוונטי', 'border-gray-400 bg-gray-100 text-gray-700'],
];
/** Same-origin only: an image from another site would block saving the page as a PDF. */
const logoSrc = (logo: string | null | undefined) => (!logo || /^https?:/.test(logo) ? null : logo.startsWith('/') ? logo : `/${logo}`);

/** What was already filled in the upload form before switching to signing in the app */
export interface SignDraft { date: string; note: string; notes: string; photos: CheckPhoto[]; certificate: Certificate | null }

export default function SignCheckForm({ site, item, type, fixes, draft, onCancel, onAdded }: {
  site: SiteWithCompany; item: SiteItem | null; type: SiteCheckType;
  /** The open defects this record closes, newest first; empty = a regular check */
  fixes: SiteCheck[]; draft?: SignDraft | null; onCancel: () => void; onAdded: (c: SiteCheck) => void;
}) {
  const checklist = type.sign?.checklist ?? NO_LINES;
  const role = type.sign?.role ?? DEFAULT_FIX_ROLE;
  const today = todayIsrael();
  const [date, setDate] = useState(draft?.date || today);
  const [answers, setAnswers] = useState<Array<CheckAnswer | null>>(() => checklist.map(() => null));
  const [defectNotes, setDefectNotes] = useState<string[]>(() => checklist.map(() => ''));
  const [fixNote, setFixNote] = useState(draft?.note ?? '');
  const [name, setName] = useState(role === 'מנהל עבודה' ? site.manager?.full_name ?? '' : '');
  const [license, setLicense] = useState('');
  const [notes, setNotes] = useState(draft?.notes ?? '');
  const [photos, setPhotos] = useState<CheckPhoto[]>(draft?.photos ?? []);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [certificate, setCertificate] = useState<Certificate | null>(draft?.certificate ?? null);
  const [certificateBusy, setCertificateBusy] = useState(false);
  const [signature, setSignature] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  /** Certificates saved on this site for the same role, the latest check of each file, up to 3 */
  const saved = (site.site_checks ?? [])
    .filter((c) => c.license_file_url && c.signer_name && c.signer_role === role)
    .sort((a, b) => b.performed_at.localeCompare(a.performed_at))
    .filter((c, i, all) => all.findIndex((x) => x.license_file_url === c.license_file_url) === i).slice(0, 3);

  const bad = answers.some((a) => a === 'bad');
  // Still not in order: saved as another failed check, and the defect stays open
  const isFix = fixes.length > 0 && !bad;

  const missing = [
    answers.some((a) => a === null) && 'סמן תוצאה בכל סעיף',
    answers.some((a, i) => a === 'bad' && !defectNotes[i].trim()) && 'כתוב מה לא תקין',
    isFix && !fixNote.trim() && 'כתוב מה תוקן',
    !date && 'בחר תאריך',
    name.trim().length < 2 && 'כתוב את שם הבודק',
    type.sign?.license && !license.trim() && 'כתוב מספר רישיון או תעודה',
    photoBusy && 'התמונה עוד עולה',
    certificateBusy && 'התעודה עוד עולה',
    !signature && 'חתום',
  ].filter(Boolean) as string[];

  /** Photos of the defects themselves, printed next to the photos after the repair. */
  async function photosBefore(): Promise<string[]> {
    const files = await Promise.all(fixes.flatMap((d) => d.photo_urls ?? []).slice(0, 4).map(fetchStoredFile));
    return files.map((f) => URL.createObjectURL(f));
  }

  async function certificateContent() {
    if (!certificate) return null;
    const file = certificate.file ?? await fetchStoredFile(certificate.path);
    if (/\.pdf$/i.test(certificate.path)) return { pdf: await file.arrayBuffer() };
    const url = URL.createObjectURL(file);
    try {
      const { images } = await loadPhotos([url]);
      if (!images[0]) throw new Error('certificate could not be drawn');
      return { image: images[0] };
    } finally { URL.revokeObjectURL(url); }
  }

  async function save() {
    if (missing.length) return;
    setError(''); setStatus('מייצר מסמך...');
    let path: string;
    let beforeUrls: string[] = [];
    try {
      if (isFix) beforeUrls = await photosBefore();
      const [after, before] = await Promise.all([loadPhotos(photos.map((p) => p.url)), loadPhotos(beforeUrls)]);
      if (after.failed + before.failed > 0) throw new Error('photo could not be drawn');
      const pdf = await generateSiteCheckPdf({
        company: site.company_name ?? '', logoUrl: logoSrc(site.company_logo), site, item, type, date,
        answers: answers as CheckAnswer[], defectNotes: defectNotes.map((n) => n.trim()),
        signerName: name.trim(), signerRole: role, signerLicense: license.trim() || null, notes: notes.trim() || null, signatureDataUrl: signature,
        photos: after.images, certificate: await certificateContent(), fix: isFix ? { defects: fixes, note: fixNote.trim(), beforePhotos: before.images } : null,
      });
      setStatus('שומר...');
      path = await uploadGeneratedPdf(pdf, 'documents', 'site-check.pdf');
    } catch (e) {
      console.error('[site-check] document failed:', e);
      setError(toUserMessage(e, 'שמירת המסמך נכשלה — נסה שוב.')); setStatus('');
      return;
    } finally {
      beforeUrls.forEach((u) => URL.revokeObjectURL(u));
    }
    const r = await send(`/api/sites/${site.id}/checks`, 'POST', {
      check_type: type.code, item_id: item?.id ?? null, performed_at: date, file_url: path, notes: notes || null,
      method: 'signed', signer_name: name, signer_license: license || null, photo_urls: photos.map((p) => p.path),
      license_file_url: certificate?.path ?? null,
      ...(type.sign ? { answers, defect_notes: defectNotes } : {}),
      result: bad ? 'defect' : 'ok',
      ...(isFix ? { fixes_id: fixes[0].id, fix_note: fixNote } : {}),
    });
    setStatus('');
    if (!r.ok) { setError(r.userMessage); return; }
    photos.forEach((p) => URL.revokeObjectURL(p.url));
    onAdded(r.data as SiteCheck);
  }

  const input = 'w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm';
  return (
    <div className="border border-orange-200 rounded-xl p-3 space-y-3">
      <p className="text-sm text-gray-700">
        חותם: <strong>{role}</strong>.{' '}
        {fixes.length > 0
          ? checklist.length > 0 ? 'בדוק שוב את כל הסעיפים אחרי התיקון.' : 'רשום מה תוקן, וחתום.'
          : 'נמצא ליקוי? סמן "לא תקין" וכתוב מה נמצא. הבדיקה תישמר, ואחרי התיקון תרשום שהליקוי הוסר.'}
      </p>
      <ul className="space-y-2">
        {checklist.map((line, i) => (
          <li key={line} className="space-y-2 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 flex-1 basis-48 text-gray-800">{line}</span>
            <span className="flex shrink-0 gap-1" role="group" aria-label={line}>
              {ANSWERS.filter(([v]) => v !== 'na' || type.sign?.optional?.includes(i)).map(([v, label, on]) => (
                <button key={v} type="button" aria-pressed={answers[i] === v}
                  onClick={() => setAnswers((a) => a.map((x, k) => (k === i ? v : x)))}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${answers[i] === v ? on : 'border-gray-200 text-gray-500'}`}>
                  {label}
                </button>
              ))}
            </span>
            </div>
            {answers[i] === 'bad' && (
              <textarea aria-label={`מה לא תקין: ${line}`} placeholder="מה לא תקין?" rows={2} maxLength={500} value={defectNotes[i]}
                onChange={(e) => setDefectNotes((n) => n.map((x, k) => (k === i ? e.target.value : x)))}
                className="w-full rounded-lg border border-red-300 px-2 py-1.5 text-sm" />
            )}
          </li>
        ))}
      </ul>
      {bad && (
        <p className="rounded-lg bg-red-50 p-2 text-sm text-red-800">
          הבדיקה תישמר כ&quot;לא תקין&quot;. אין להשתמש עד שהליקוי יתוקן.{fixes.length > 0 && ' הליקוי הקודם יישאר פתוח.'}
        </p>
      )}
      {isFix && (
        <label className="block">
          <span className="block text-xs text-gray-500 mb-1">מה תוקן</span>
          <textarea value={fixNote} rows={2} maxLength={1000} onChange={(e) => setFixNote(e.target.value)} className={input} />
        </label>
      )}
      <label className="block">
        <span className="block text-xs text-gray-500 mb-1">{isFix ? 'תאריך התיקון' : 'תאריך הבדיקה'}</span>
        <input type="date" aria-label={isFix ? 'תאריך התיקון' : 'תאריך הבדיקה'} dir="ltr" value={date} min={fixes[0]?.performed_at} max={today} onChange={(e) => setDate(e.target.value)} className={input} />
      </label>
      <label className="block">
        <span className="block text-xs text-gray-500 mb-1">שם הבודק</span>
        <input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} className={input} />
      </label>
      {type.sign?.license && (
        <label className="block">
          <span className="block text-xs text-gray-500 mb-1">מספר רישיון או תעודה</span>
          <input value={license} maxLength={60} onChange={(e) => setLicense(e.target.value)} className={input} />
        </label>
      )}
      {takesCertificate(type) && (
        <CertificateField value={certificate} onChange={setCertificate} onBusy={setCertificateBusy} saved={saved}
          onUseSaved={(c) => {
            setCertificate({ path: c.license_file_url!, label: c.signer_name!, file: null });
            setName(c.signer_name!); setLicense(c.signer_license ?? '');
          }} />
      )}
      <label className="block">
        <span className="block text-xs text-gray-500 mb-1">הערות (רשות)</span>
        <input value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} className={input} />
      </label>
      <CheckPhotos photos={photos} onChange={setPhotos} onBusy={setPhotoBusy}
        label={bad ? 'תמונות של הליקוי (רשות)' : isFix ? 'תמונות אחרי התיקון (רשות)' : 'תמונות (רשות)'} />
      <SignaturePad onCapture={setSignature} label="חתימת הבודק" />
      {missing.length > 0 && <p className="text-xs text-gray-500">חסר: {missing.join(' · ')}</p>}
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} disabled={!!status} className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg text-gray-600">ביטול</button>
        <button type="button" onClick={() => void save()} disabled={missing.length > 0 || !!status}
          className={`px-5 py-1.5 text-white text-sm rounded-lg disabled:opacity-50 ${bad ? 'bg-red-600 hover:bg-red-700' : 'bg-orange-500 hover:bg-orange-600'}`}>
          {status || (bad ? 'שמור כלא תקין' : isFix ? 'הליקוי תוקן, שמור' : 'אישור ושמירה')}
        </button>
      </div>
    </div>
  );
}
