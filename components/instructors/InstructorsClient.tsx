'use client';

import { useCallback, useEffect, useState } from 'react';
import type { BriefingInstructor } from '@/types';
import SignaturePad from '@/components/documents/SignaturePad';
import DownloadFileButton from '@/components/DownloadFileButton';
import { INSTRUCTOR_TOPICS, instructorTopicLabels } from '@/lib/briefings/instructor-topics';
import { isInstructorQualified } from '@/lib/briefings/instructors';
import {
  declarationSections, signDeclaration, DECLARATION_HEADINGS, DECLARATION_SCHEDULE_LINE, DECLARATION_TITLE,
  type DeclarationCompany,
} from '@/lib/briefings/declaration-pdf';
import { formatDateIL } from '@/lib/utils/date';
import { connectionErrorMessage } from '@/lib/http/connection-error';
import { toUserMessage } from '@/lib/http/user-messages';

const INPUT = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-400';
const BTN = 'px-4 py-2 bg-orange-500 text-white text-sm rounded-lg hover:bg-orange-600 disabled:opacity-50';
const BTN2 = 'px-4 py-2 border border-gray-300 text-sm rounded-lg hover:bg-gray-50 disabled:opacity-50';

type FormValues = {
  full_name: string; id_number: string; role: string; experience: string; training: string;
  other_qualifications: string; phone: string; email: string; topics: string[]; other_topics: string;
};

const EMPTY: FormValues = {
  full_name: '', id_number: '', role: '', experience: '', training: '',
  other_qualifications: '', phone: '', email: '', topics: [], other_topics: '',
};

function toForm(i: BriefingInstructor): FormValues {
  return {
    full_name: i.full_name, id_number: i.id_number, role: i.role, experience: i.experience, training: i.training,
    other_qualifications: i.other_qualifications ?? '', phone: i.phone, email: i.email ?? '',
    topics: i.topics, other_topics: i.other_topics ?? '',
  };
}

async function send(url: string, method: string, body?: unknown): Promise<{ ok: boolean; data: Record<string, unknown> }> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error(connectionErrorMessage());
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok, data };
}

export default function InstructorsClient({ canManage }: { canManage: boolean }) {
  const [instructors, setInstructors] = useState<BriefingInstructor[]>([]);
  const [company, setCompany] = useState<DeclarationCompany | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [editing, setEditing] = useState<BriefingInstructor | 'new' | null>(null);
  const [signing, setSigning] = useState<BriefingInstructor | null>(null);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const { ok, data } = await send('/api/briefing-instructors', 'GET');
      if (!ok) { setLoadError(toUserMessage(data.error, 'שגיאה בטעינת המדריכים — נסה שוב.')); return; }
      setInstructors((data.instructors as BriefingInstructor[]) ?? []);
      setCompany(data.company as DeclarationCompany);
    } catch (e) {
      setLoadError(toUserMessage(e, 'שגיאה בטעינת המדריכים — נסה שוב.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  function upsert(i: BriefingInstructor) {
    setInstructors((list) => {
      const rest = list.filter((x) => x.id !== i.id);
      return [...rest, i].sort((a, b) => a.full_name.localeCompare(b.full_name, 'he'));
    });
  }

  if (loading) return <p className="text-sm text-gray-500">טוען...</p>;
  if (loadError) return <p role="alert" className="text-sm text-red-600">{loadError}</p>;

  const companyMissing = company && (!company.address?.trim() || !company.registration?.trim());

  return (
    <div className="space-y-4">
      {companyMissing && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          חסרים פרטי החברה להצהרה (כתובת או ח&quot;פ). פנה למנהל המערכת כדי להשלים אותם — עד אז יופיע בהצהרה &quot;—&quot;.
        </p>
      )}

      {canManage && editing === null && signing === null && (
        <button type="button" onClick={() => setEditing('new')} className={BTN}>+ מדריך חדש</button>
      )}

      {editing !== null && (
        <InstructorForm
          initial={editing === 'new' ? EMPTY : toForm(editing)}
          instructorId={editing === 'new' ? null : editing.id}
          onCancel={() => setEditing(null)}
          onSaved={(i) => { upsert(i); setEditing(null); if (!i.signed_at) setSigning(i); }}
        />
      )}

      {signing && company && (
        <SignDeclaration
          instructor={signing}
          company={company}
          onCancel={() => setSigning(null)}
          onSigned={(i) => { upsert(i); setSigning(null); }}
        />
      )}

      {instructors.length === 0 && editing === null && (
        <p className="rounded-lg border border-dashed border-gray-300 p-6 text-center text-sm text-gray-500">
          עדיין אין מדריכים. בלי מדריך שחתם על ההצהרה לא ניתן לשמור תדריך בטיחות.
        </p>
      )}

      <ul className="space-y-3">
        {instructors.map((i) => (
          <InstructorCard
            key={i.id}
            instructor={i}
            canManage={canManage && editing === null && signing === null}
            onEdit={() => setEditing(i)}
            onSign={() => setSigning(i)}
            onChanged={upsert}
            onDeleted={() => setInstructors((list) => list.filter((x) => x.id !== i.id))}
          />
        ))}
      </ul>
    </div>
  );
}

function InstructorCard({ instructor: i, canManage, onEdit, onSign, onChanged, onDeleted }: {
  instructor: BriefingInstructor;
  canManage: boolean;
  onEdit: () => void;
  onSign: () => void;
  onChanged: (i: BriefingInstructor) => void;
  onDeleted: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const qualified = isInstructorQualified(i);

  async function act(method: string, body?: unknown) {
    setBusy(true); setError('');
    try {
      const { ok, data } = await send(`/api/briefing-instructors/${i.id}`, method, body);
      if (!ok) { setError(toUserMessage(data.error, 'הפעולה נכשלה — נסה שוב.')); return; }
      if (method === 'DELETE') onDeleted(); else onChanged(data as unknown as BriefingInstructor);
    } catch (e) {
      setError(toUserMessage(e, 'הפעולה נכשלה — נסה שוב.'));
    } finally {
      setBusy(false);
    }
  }

  const badge = qualified
    ? <span className="rounded-full bg-green-50 px-2 py-0.5 text-xs text-green-700">הצהרה חתומה · {formatDateIL(i.signed_at)}</span>
    : i.signed_at
      ? <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">לא פעיל</span>
      : <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-700">ממתין לחתימה על ההצהרה</span>;

  return (
    <li className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-gray-900">{i.full_name}</p>
          <p className="text-sm text-gray-500">ת.ז. {i.id_number} · {i.role}</p>
        </div>
        {badge}
      </div>
      <p className="mt-2 text-xs text-gray-600">נושאים: {instructorTopicLabels(i.topics, i.other_topics).join(' · ')}</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {i.declaration_pdf_url && <DownloadFileButton path={i.declaration_pdf_url} view="הצהרת מדריך" label="הורד הצהרה" />}
        {canManage && !i.signed_at && (
          <>
            <button type="button" onClick={onSign} className="text-sm font-medium text-orange-600 hover:text-orange-700">חתימה על ההצהרה</button>
            <button type="button" onClick={onEdit} className="text-sm text-gray-600 hover:text-gray-800">עריכה</button>
            <button type="button" disabled={busy} onClick={() => void act('DELETE')} className="text-sm text-red-600 hover:text-red-700 disabled:opacity-50">מחיקה</button>
          </>
        )}
        {canManage && i.signed_at && (
          <button type="button" disabled={busy} onClick={() => void act('PATCH', { is_active: !i.is_active })}
            className="text-sm text-gray-600 hover:text-gray-800 disabled:opacity-50">
            {i.is_active ? 'השבת' : 'הפעל מחדש'}
          </button>
        )}
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-red-600">{error}</p>}
    </li>
  );
}

function InstructorForm({ initial, instructorId, onCancel, onSaved }: {
  initial: FormValues;
  instructorId: string | null;
  onCancel: () => void;
  onSaved: (i: BriefingInstructor) => void;
}) {
  const [v, setV] = useState<FormValues>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (k: keyof FormValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value });

  function toggleTopic(code: string) {
    setV({ ...v, topics: v.topics.includes(code) ? v.topics.filter((t) => t !== code) : [...v.topics, code] });
  }

  async function save() {
    setSaving(true); setError('');
    try {
      const { ok, data } = instructorId
        ? await send(`/api/briefing-instructors/${instructorId}`, 'PATCH', v)
        : await send('/api/briefing-instructors', 'POST', v);
      if (!ok) { setError(toUserMessage(data.error, 'שמירת המדריך נכשלה — נסה שוב.')); return; }
      onSaved(data as unknown as BriefingInstructor);
    } catch (e) {
      setError(toUserMessage(e, 'שמירת המדריך נכשלה — נסה שוב.'));
    } finally {
      setSaving(false);
    }
  }

  const field = (k: keyof FormValues, label: string, opts: { required?: boolean; multiline?: boolean; dir?: 'ltr'; placeholder?: string } = {}) => (
    <div>
      <label htmlFor={`ins-${k}`} className="mb-1 block text-sm font-medium text-gray-700">{label}{opts.required ? ' *' : ''}</label>
      {opts.multiline
        ? <textarea id={`ins-${k}`} value={v[k] as string} onChange={set(k)} rows={3} className={INPUT} placeholder={opts.placeholder} />
        : <input id={`ins-${k}`} value={v[k] as string} onChange={set(k)} className={INPUT} dir={opts.dir} placeholder={opts.placeholder} />}
    </div>
  );

  return (
    <div className="space-y-3 rounded-xl border border-orange-200 bg-white p-4">
      <p className="font-semibold text-gray-900">{instructorId ? 'עריכת פרטי מדריך' : 'מדריך חדש'}</p>
      <p className="text-xs text-gray-500">הפרטים יופיעו בהצהרה שהמדריך יחתום עליה. אחרי החתימה לא ניתן לשנות אותם.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {field('full_name', 'שם מלא', { required: true })}
        {field('id_number', 'מספר זהות / דרכון', { required: true, dir: 'ltr' })}
        {field('role', 'תפקיד', { required: true, placeholder: 'ממונה בטיחות / מנהל עבודה' })}
        {field('phone', 'טלפון נייד', { required: true, dir: 'ltr' })}
        {field('email', 'דואר אלקטרוני', { dir: 'ltr' })}
      </div>
      {field('experience', 'ניסיון', { required: true, multiline: true, placeholder: 'שנות ניסיון ותחומים' })}
      {field('training', 'הכשרה', { required: true, multiline: true, placeholder: 'קורסים, הסמכות, אישורי כשירות' })}
      {field('other_qualifications', 'כישורים נוספים', { multiline: true })}
      <fieldset>
        <legend className="mb-1 text-sm font-medium text-gray-700">נושאי ההדרכה *</legend>
        <p className="mb-2 text-xs text-gray-500">לפי &quot;תמצית מידע לעובדים בענף הבנייה&quot; של המוסד לבטיחות ולגיהות ותקנה 3א לתקנות.</p>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {INSTRUCTOR_TOPICS.map((t) => (
            <label key={t.code} className="flex items-start gap-2 text-sm text-gray-700">
              <input type="checkbox" className="mt-0.5" checked={v.topics.includes(t.code)} onChange={() => toggleTopic(t.code)} />
              <span>{t.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {field('other_topics', 'נושאים נוספים', { placeholder: 'אם יש נושא שלא מופיע ברשימה' })}
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={() => void save()} disabled={saving} className={BTN}>
          {saving ? 'שומר...' : instructorId ? 'שמור' : 'שמור והמשך לחתימה'}
        </button>
        <button type="button" onClick={onCancel} className={BTN2}>ביטול</button>
      </div>
    </div>
  );
}

function SignDeclaration({ instructor, company, onCancel, onSigned }: {
  instructor: BriefingInstructor;
  company: DeclarationCompany;
  onCancel: () => void;
  onSigned: (i: BriefingInstructor) => void;
}) {
  const [signature, setSignature] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const s = declarationSections(company, instructor);

  async function sign() {
    if (!signature) { setError('יש לחתום ולאשר את החתימה'); return; }
    setSaving(true); setError('');
    try {
      onSigned(await signDeclaration(instructor.id, company, instructor, signature));
    } catch (e) {
      setError(toUserMessage(e, 'שמירת ההצהרה נכשלה — נסה שוב.'));
    } finally {
      setSaving(false);
    }
  }

  const rows = (pairs: Array<[string, string]>) => (
    <dl className="grid grid-cols-[auto,1fr] gap-x-3 gap-y-1 text-sm">
      {pairs.map(([k, val]) => (
        <div key={k} className="contents"><dt className="font-medium text-gray-600">{k}:</dt><dd className="whitespace-pre-wrap text-gray-900">{val}</dd></div>
      ))}
    </dl>
  );

  return (
    <div className="space-y-4 rounded-xl border border-orange-200 bg-white p-4">
      <div>
        <p className="text-xs text-gray-500">{DECLARATION_SCHEDULE_LINE}. המדריך קורא וחותם בעצמו.</p>
        <p className="mt-2 text-center font-semibold text-gray-900">{DECLARATION_TITLE}</p>
      </div>
      <section><p className="mb-1 text-sm font-semibold text-gray-800">{DECLARATION_HEADINGS.workplace}</p>{rows(s.workplace)}</section>
      <section><p className="mb-1 text-sm font-semibold text-gray-800">{DECLARATION_HEADINGS.person}</p>{rows(s.person)}</section>
      <section>
        <p className="mb-1 text-sm font-semibold text-gray-800">{DECLARATION_HEADINGS.statement}</p>
        <p className="text-sm text-gray-900">{s.statement}</p>
      </section>
      <section>
        <p className="mb-1 text-sm font-semibold text-gray-800">{DECLARATION_HEADINGS.topics}</p>
        <ul className="list-disc pr-5 text-sm text-gray-900">{s.topics.map((t) => <li key={t}>{t}</li>)}</ul>
      </section>
      <section>
        <p className="mb-1 text-sm font-semibold text-gray-800">{DECLARATION_HEADINGS.signature}</p>
        {rows([...s.signature, ['תאריך', formatDateIL(new Date())]])}
      </section>
      <div>
        <p className="mb-1 text-sm font-medium text-gray-700">חתימה</p>
        <SignaturePad onCapture={setSignature} />
      </div>
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={() => void sign()} disabled={saving || !signature} className={BTN}>
          {saving ? 'שומר...' : 'אני מצהיר — חתום ושמור'}
        </button>
        <button type="button" onClick={onCancel} className={BTN2}>ביטול</button>
      </div>
    </div>
  );
}
