'use client';

import { useState, useCallback } from 'react';
import { WorkerWithDocuments, LiftingMachineAppointment, HeavyEquipment, POWER_TYPE_LABELS, PowerType, AppointmentMachine } from '@/types';
import { getWorkerIdentifierValue } from '@/lib/workers/identifier';
import { format, parseISO } from 'date-fns';
import { he } from 'date-fns/locale';
import { toUserMessage } from '@/lib/http/user-messages';
import DownloadFileButton from '@/components/DownloadFileButton';
import SignaturePad from '@/components/documents/SignaturePad';
import { openStoredFile } from '@/lib/storage/file-viewer';
import { uploadGeneratedPdf } from '@/lib/uploads/client-upload';
import { logoSrc } from '@/lib/documents/logo-src';
import { todayIsrael } from '@/lib/validation/fields';
import { appointerDeclaration, operatorDeclaration, MAX_MACHINES } from '@/lib/lifting-machine-appointments/form';
import { generateAppointmentPdf } from '@/lib/lifting-machine-appointments/document';

// ─── טיפוסים ──────────────────────────────────────────────────────────────────
interface Props {
  worker: WorkerWithDocuments;
  companyLogo: string | null;
  appointments: LiftingMachineAppointment[];
  onAppointmentAdded: (appt: LiftingMachineAppointment) => void;
  onAppointmentDeleted: (id: string) => void;
}

type Step = 1 | 2 | 3 | 4 | 5;

interface MachineEntry {
  _id: string; // local key only
  equipment_id: string; // '' = not in the list, typed by hand
  machine_name: string;
  manufacturer: string;
  machine_identifier: string;
  safe_working_load: string;
  power_type: PowerType | '';
}

interface FormData {
  machines: MachineEntry[];
  // שלב 2 — עובד
  father_name: string;
  birth_year: string;
  profession: string;
  address: string;
  // שלב 3 — ממנה
  appointer_name: string;
  appointer_role: string;
  appointer_phone: string;
  appointer_address: string;
  appointer_zip: string;
  appointment_date: string;
}

let _machineIdCounter = 0;
function newMachineId() { return `m${++_machineIdCounter}`; }

function emptyMachine(): MachineEntry {
  return {
    _id: newMachineId(),
    equipment_id: '',
    machine_name: '',
    manufacturer: '',
    machine_identifier: '',
    safe_working_load: '',
    power_type: '',
  };
}

function fromEquipment(eq: HeavyEquipment): MachineEntry {
  return {
    _id: newMachineId(),
    equipment_id: eq.id,
    machine_name: eq.description,
    manufacturer: eq.manufacturer ?? '',
    machine_identifier: eq.machine_identifier || eq.license_number || '',
    safe_working_load: eq.safe_working_load ?? '',
    power_type: (eq.power_type as PowerType) ?? '',
  };
}

function initForm(worker: WorkerWithDocuments): FormData {
  return {
    machines: [],
    father_name: worker.father_name ?? '',
    birth_year: worker.birth_year ? String(worker.birth_year) : '',
    profession: worker.profession ?? '',
    address: worker.address ?? '',
    appointer_name: '',
    appointer_role: '',
    appointer_phone: '',
    appointer_address: '',
    appointer_zip: '',
    appointment_date: todayIsrael(),
  };
}

// ─── רשומת מינוי קיים ─────────────────────────────────────────────────────────
function AppointmentRow({ appt, onDelete, onViewPdf }: { appt: LiftingMachineAppointment; onDelete: () => void; onViewPdf: () => void }) {
  const dateStr = appt.appointment_date
    ? format(parseISO(appt.appointment_date), 'dd/MM/yyyy', { locale: he })
    : '—';

  const label = appt.machines?.length ? appt.machines.map((m) => m.machine_name).join(', ') : appt.machine_name;

  return (
    <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-200">
      <div className="min-w-0">
        <p className="text-sm font-medium text-gray-900 break-words">{label}</p>
        <p className="text-xs text-gray-500">ממנה: {appt.appointer_name} · {dateStr}</p>
      </div>
      <div className="flex gap-2 shrink-0 mr-2">
        {appt.pdf_url ? (
          <>
            <button type="button" onClick={onViewPdf} className="px-3 py-1.5 text-xs bg-blue-50 text-blue-700 border border-blue-200 rounded-lg hover:bg-blue-100">
              צפה ב-PDF
            </button>
            <DownloadFileButton path={appt.pdf_url} label="הורד" className="px-3 py-1.5 text-xs text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-100 disabled:opacity-50" />
          </>
        ) : (
          <span className="text-xs text-gray-400 px-2">אין קובץ</span>
        )}
        <button type="button" onClick={onDelete} className="px-3 py-1.5 text-xs text-red-600 border border-red-200 rounded-lg hover:bg-red-50">
          מחק
        </button>
      </div>
    </div>
  );
}

// ─── שדה קלט ──────────────────────────────────────────────────────────────────
function Field({ label, value, onChange, placeholder, ltr = false }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; ltr?: boolean }) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
      <input type="text" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} dir={ltr ? 'ltr' : 'rtl'}
        aria-label={label} className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400 text-sm" />
    </div>
  );
}

// ─── בחירת כלים ───────────────────────────────────────────────────────────────
function EquipmentPicker({ equipment, state, chosen, onToggle, onRetry }: {
  equipment: HeavyEquipment[];
  state: 'loading' | 'ready' | 'failed';
  chosen: ReadonlySet<string>;
  onToggle: (eq: HeavyEquipment) => void;
  onRetry: () => void;
}) {
  return (
    <fieldset>
      <legend className="block text-sm font-medium text-gray-700 mb-1">סמן את כל הכלים שהעובד מפעיל</legend>
      {state === 'loading' && <p className="text-sm text-gray-400">טוען כלים...</p>}
      {state === 'failed' && (
        <p role="alert" className="text-sm text-red-700">
          רשימת הכלים לא נטענה.{' '}
          <button type="button" onClick={onRetry} className="underline">נסה שוב</button>
        </p>
      )}
      {state === 'ready' && equipment.length === 0 && <p className="text-sm text-gray-400">אין כלים פעילים</p>}
      {state === 'ready' && equipment.length > 0 && (
        <div className="max-h-60 overflow-y-auto border border-gray-200 rounded-lg divide-y divide-gray-100">
          {equipment.map((eq) => (
            <label key={eq.id} className={`flex items-center gap-3 px-3 py-2.5 text-sm cursor-pointer ${chosen.has(eq.id) ? 'bg-orange-50' : 'hover:bg-gray-50'}`}>
              <input type="checkbox" checked={chosen.has(eq.id)} onChange={() => onToggle(eq)} className="h-4 w-4 shrink-0 accent-orange-500" />
              <span className="min-w-0">
                <span className="text-gray-900">{eq.description}</span>
                <span className="text-gray-500">{[eq.manufacturer, eq.machine_identifier || eq.license_number].filter(Boolean).map((t) => ` · ${t}`).join('')}</span>
              </span>
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}

// ─── פרטי כלי שנבחר ───────────────────────────────────────────────────────────
function MachineForm({ entry, index, onUpdate, onRemove }: {
  entry: MachineEntry;
  index: number;
  onUpdate: (updates: Partial<MachineEntry>) => void;
  onRemove: () => void;
}) {
  return (
    <div role="group" aria-label={`כלי ${index + 1}`} className="border border-gray-200 rounded-xl p-4 space-y-3 bg-gray-50">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-gray-700">{index + 1}. {entry.machine_name || 'כלי חדש'}</span>
        <button type="button" onClick={onRemove} className="shrink-0 text-xs text-red-500 hover:text-red-700 border border-red-200 rounded px-2 py-1">
          הסר
        </button>
      </div>
      <Field label="שם המכונה *" value={entry.machine_name} onChange={(v) => onUpdate({ machine_name: v })} placeholder="למשל: מנוף טאדאנו" />
      <div className="grid grid-cols-2 gap-3">
        <Field label="יצרן" value={entry.manufacturer} onChange={(v) => onUpdate({ manufacturer: v })} />
        <Field label="מספר מזהה" value={entry.machine_identifier} onChange={(v) => onUpdate({ machine_identifier: v })} ltr />
        <Field label="עומס עבודה בטוח" value={entry.safe_working_load} onChange={(v) => onUpdate({ safe_working_load: v })} placeholder="למשל: 5 טון" />
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">סוג הפעלה</label>
          <select aria-label="סוג הפעלה" value={entry.power_type} onChange={(e) => onUpdate({ power_type: e.target.value as PowerType | '' })}
            className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400 bg-white text-sm">
            <option value="">— בחר —</option>
            {(Object.entries(POWER_TYPE_LABELS) as [PowerType, string][]).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}

// ─── מרכיב ראשי ───────────────────────────────────────────────────────────────
export default function LiftingMachineAppointmentCard({
  worker, companyLogo, appointments, onAppointmentAdded, onAppointmentDeleted,
}: Props) {
  const [localAppts, setLocalAppts] = useState<LiftingMachineAppointment[]>(appointments);
  const [showForm, setShowForm] = useState(false);
  const [step, setStep] = useState<Step>(1);
  const [form, setForm] = useState<FormData>(() => initForm(worker));
  const [equipment, setEquipment] = useState<HeavyEquipment[]>([]);
  const [equipmentState, setEquipmentState] = useState<'idle' | 'loading' | 'ready' | 'failed'>('idle');
  const [operatorSig, setOperatorSig] = useState<string | null>(null);
  const [appointerSig, setAppointerSig] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [saveStatus, setSaveStatus] = useState('');

  const fetchEquipment = useCallback(async () => {
    setEquipmentState('loading');
    try {
      const res = await fetch('/api/heavy-equipment');
      const data = await res.json();
      if (!res.ok || !Array.isArray(data)) throw new Error(`equipment list: ${res.status}`);
      setEquipment(data.filter((e: HeavyEquipment) => e.is_active));
      setEquipmentState('ready');
    } catch (e) {
      console.error('[appointment] equipment list failed:', e);
      setEquipmentState('failed');
    }
  }, []);

  // ── helpers ──────────────────────────────────────────────────────────────────
  function setField<K extends keyof FormData>(key: K, value: FormData[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function updateMachine(index: number, updates: Partial<MachineEntry>) {
    setForm((prev) => {
      const machines = [...prev.machines];
      machines[index] = { ...machines[index], ...updates };
      return { ...prev, machines };
    });
  }

  function toggleEquipment(eq: HeavyEquipment) {
    setForm((prev) => ({
      ...prev,
      machines: prev.machines.some((m) => m.equipment_id === eq.id)
        ? prev.machines.filter((m) => m.equipment_id !== eq.id)
        : [...prev.machines, fromEquipment(eq)],
    }));
  }

  function addMachine() {
    setForm((prev) => ({ ...prev, machines: [...prev.machines, emptyMachine()] }));
  }

  function removeMachine(index: number) {
    setForm((prev) => ({
      ...prev,
      machines: prev.machines.filter((_, i) => i !== index),
    }));
  }

  function openForm() {
    setForm(initForm(worker));
    setOperatorSig(null);
    setAppointerSig(null);
    setStep(1);
    setError('');
    setSaveStatus('');
    setShowForm(true);
    fetchEquipment();
  }

  function closeForm() { setShowForm(false); }

  function next() {
    setError('');
    if (step === 1) {
      if (form.machines.length === 0) { setError('סמן לפחות כלי אחד'); return; }
      if (form.machines.length > MAX_MACHINES) { setError(`אפשר לרשום עד ${MAX_MACHINES} כלים במינוי אחד`); return; }
      const nameMissing = form.machines.some((m) => !m.machine_name.trim());
      if (nameMissing) { setError('יש להזין שם לכל כלי'); return; }
    }
    if (step === 3 && !form.appointer_name.trim()) { setError('שם הממנה נדרש'); return; }
    if (step === 4 && !appointerSig) { setError('יש לחתום את חתימת הממנה לפני המשך'); return; }
    setStep((s) => (s < 5 ? (s + 1) as Step : s));
  }

  /** Going back can change what was signed, so both signatures are given again. */
  function back() {
    setError('');
    setAppointerSig(null);
    setOperatorSig(null);
    setStep((s) => (s - 1) as Step);
  }

  async function handleSubmit() {
    if (!appointerSig || !operatorSig) {
      setError('יש להשלים חתימת ממנה וחתימת מפעיל לפני הפקת PDF');
      return;
    }
    setError('');
    setSubmitting(true);

    try {
      setSaveStatus('מייצר מסמך...');
      const machines: AppointmentMachine[] = form.machines.map((m) => ({
        equipment_id: m.equipment_id || null,
        machine_name: m.machine_name,
        manufacturer: m.manufacturer || undefined,
        machine_identifier: m.machine_identifier || undefined,
        safe_working_load: m.safe_working_load || undefined,
        power_type: m.power_type || undefined,
      }));

      const pdf = await generateAppointmentPdf({
        logoUrl: logoSrc(companyLogo),
        date: form.appointment_date,
        appointer: { name: form.appointer_name.trim(), role: form.appointer_role, phone: form.appointer_phone, address: form.appointer_address, zip: form.appointer_zip },
        machines,
        operator: {
          name: worker.full_name, idLabel: worker.is_foreign_worker ? 'דרכון' : 'ת"ז', id: getWorkerIdentifierValue(worker),
          fatherName: form.father_name, birthYear: form.birth_year, profession: form.profession, address: form.address,
        },
        appointerSignature: appointerSig,
        operatorSignature: operatorSig,
      });
      setSaveStatus('שומר...');
      const pdfUrl = await uploadGeneratedPdf(pdf, 'documents', 'appointment.pdf');

      const firstMachine = form.machines[0];

      const res = await fetch('/api/lifting-machine-appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          worker_id: worker.id,
          // שדות מכונה ראשונה — backward compat לתצוגת הרשימה
          equipment_id: firstMachine.equipment_id || null,
          machine_name: firstMachine.machine_name,
          manufacturer: firstMachine.manufacturer,
          machine_identifier: firstMachine.machine_identifier,
          safe_working_load: firstMachine.safe_working_load,
          power_type: firstMachine.power_type || null,
          // מערך מלא של מכונות
          machines,
          // ממנה
          appointer_name: form.appointer_name,
          appointer_role: form.appointer_role,
          appointer_phone: form.appointer_phone,
          appointer_address: form.appointer_address,
          appointer_zip: form.appointer_zip,
          appointment_date: form.appointment_date,
          pdf_url: pdfUrl,
          // שדות עובד
          worker_father_name: form.father_name,
          worker_birth_year: form.birth_year,
          worker_profession: form.profession,
          worker_address: form.address,
          // חתימות
          operator_signature_b64: operatorSig,
          appointer_signature_b64: appointerSig,
        }),
      });

      const data = await res.json();
      if (!res.ok) { setError(toUserMessage(data.error, 'השמירה לא בוצעה — נסה שוב בעוד רגע.')); return; }

      setLocalAppts((prev) => [data, ...prev]);
      onAppointmentAdded(data);
      closeForm();
    } catch (e) {
      console.error('[appointment] save failed:', e);
      setError(toUserMessage(e, 'שמירת המינוי נכשלה — נסה שוב.'));
    } finally {
      setSubmitting(false);
      setSaveStatus('');
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('למחוק מינוי זה? הפעולה בלתי הפיכה.')) return;
    const res = await fetch(`/api/lifting-machine-appointments/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setLocalAppts((prev) => prev.filter((a) => a.id !== id));
      onAppointmentDeleted(id);
    }
  }

  function handleViewPdf(appt: LiftingMachineAppointment) {
    if (appt.pdf_url) openStoredFile(appt.pdf_url);
  }

  // ── STEP labels ───────────────────────────────────────────────────────────────
  const STEP_LABELS: Record<Step, string> = { 1: 'כלים', 2: 'מפעיל', 3: 'ממנה', 4: 'הצהרת ממנה', 5: 'הצהרת מפעיל' };
  // ── render ────────────────────────────────────────────────────────────────────
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-base font-semibold text-gray-900">מינוי מפעיל מכונת הרמה</h3>
        <button type="button" onClick={openForm}
          className="px-3 py-1.5 text-sm bg-orange-500 text-white rounded-lg hover:bg-orange-600 transition-colors">
          + מינוי חדש
        </button>
      </div>

      {localAppts.length === 0 ? (
        <p className="text-sm text-gray-400 text-center py-4">אין מינויים עדיין</p>
      ) : (
        <div className="space-y-2">
          {localAppts.map((a) => (
            <AppointmentRow key={a.id} appt={a} onDelete={() => handleDelete(a.id)} onViewPdf={() => handleViewPdf(a)} />
          ))}
        </div>
      )}

      {/* Modal טופס */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="absolute inset-0 bg-black/40" onClick={closeForm} />
          <div className="relative bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col max-h-[92vh]">
            {/* כותרת */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 shrink-0">
              <h2 className="text-lg font-bold text-gray-900">מינוי מפעיל מכונת הרמה</h2>
              <button type="button" onClick={closeForm} className="text-gray-400 hover:text-gray-600 text-2xl leading-none">×</button>
            </div>

            {/* אינדיקטור שלבים */}
            <div className="flex px-5 py-3 gap-1 shrink-0">
              {([1, 2, 3, 4, 5] as Step[]).map((s) => (
                <div key={s} className="flex-1 flex flex-col items-center gap-1">
                  <div className={`h-1.5 w-full rounded-full transition-colors ${step >= s ? 'bg-orange-500' : 'bg-gray-200'}`} />
                  <span className={`text-xs leading-tight text-center ${step === s ? 'text-orange-600 font-medium' : 'text-gray-400'}`}>
                    {STEP_LABELS[s]}
                  </span>
                </div>
              ))}
            </div>

            {/* תוכן */}
            <div className="overflow-y-auto flex-1 px-5 py-4 space-y-4">

              {/* ── שלב 1: מכונות ── */}
              {step === 1 && (
                <>
                  <EquipmentPicker
                    equipment={equipment}
                    state={equipmentState === 'idle' ? 'loading' : equipmentState}
                    chosen={new Set(form.machines.map((m) => m.equipment_id).filter(Boolean))}
                    onToggle={toggleEquipment}
                    onRetry={fetchEquipment}
                  />
                  {form.machines.length > 0 && (
                    <p className="text-sm text-gray-600">
                      {form.machines.length === 1 ? 'נבחר כלי אחד.' : `נבחרו ${form.machines.length} כלים. כולם יופיעו במסמך אחד, בחתימה אחת.`} בדוק והשלם את הפרטים:
                    </p>
                  )}
                  {form.machines.map((entry, i) => (
                    <MachineForm key={entry._id} entry={entry} index={i} onUpdate={(u) => updateMachine(i, u)} onRemove={() => removeMachine(i)} />
                  ))}
                  <button type="button" onClick={addMachine}
                    className="w-full py-2.5 border-2 border-dashed border-orange-300 text-orange-600 text-sm rounded-xl hover:bg-orange-50 transition-colors">
                    + הוסף כלי שלא ברשימה
                  </button>
                </>
              )}

              {/* ── שלב 2: מפעיל ── */}
              {step === 2 && (
                <>
                  <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-3 text-sm text-blue-800">
                    הפרטים הבאים יופיעו במסמך המינוי. שינויים ישמרו בפרופיל העובד.
                  </div>
                  <p className="text-sm font-medium text-gray-500">שם מלא: <span className="text-gray-900">{worker.full_name}</span></p>
                  <p className="text-sm font-medium text-gray-500">{worker.is_foreign_worker ? 'דרכון' : 'ת.ז.'}: <span className="text-gray-900">{getWorkerIdentifierValue(worker)}</span></p>
                  <Field label="שם האב" value={form.father_name} onChange={(v) => setField('father_name', v)} />
                  <Field label="שנת לידה" value={form.birth_year} onChange={(v) => setField('birth_year', v)} ltr placeholder="1985" />
                  <Field label="מקצוע" value={form.profession} onChange={(v) => setField('profession', v)} placeholder="מפעיל מנוף" />
                  <Field label="כתובת" value={form.address} onChange={(v) => setField('address', v)} />
                </>
              )}

              {/* ── שלב 3: ממנה ── */}
              {step === 3 && (
                <>
                  <Field label="שם הממנה *" value={form.appointer_name} onChange={(v) => setField('appointer_name', v)} placeholder="תופש המפעל / מבצע הבניה" />
                  <Field label="תפקיד" value={form.appointer_role} onChange={(v) => setField('appointer_role', v)} />
                  <Field label="כתובת" value={form.appointer_address} onChange={(v) => setField('appointer_address', v)} />
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="מיקוד" value={form.appointer_zip} onChange={(v) => setField('appointer_zip', v)} ltr />
                    <Field label="טלפון" value={form.appointer_phone} onChange={(v) => setField('appointer_phone', v)} ltr />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">תאריך מינוי</label>
                    <input type="date" aria-label="תאריך מינוי" value={form.appointment_date} onChange={(e) => setField('appointment_date', e.target.value)}
                      className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400 text-sm" dir="ltr" />
                  </div>
                </>
              )}

              {/* ── שלב 4: הצהרת הממנה + חתימה ── */}
              {step === 4 && (
                <>
                  <div className="bg-orange-50 border border-orange-200 rounded-xl p-4">
                    <h3 className="text-sm font-bold text-orange-800 mb-2">הצהרת הממנה</h3>
                    <p className="text-sm text-gray-700 leading-relaxed">{appointerDeclaration(form.machines.length)}</p>
                  </div>
                  <p className="text-sm text-gray-700"><span className="text-gray-500">כלים: </span>{form.machines.map((m) => m.machine_name).join(', ')}</p>
                  <div className="pt-1 space-y-2">
                    <div className="flex gap-4 text-sm text-gray-600">
                      <span>שם הממנה: <strong>{form.appointer_name}</strong></span>
                      <span>תאריך: <strong dir="ltr">{form.appointment_date.split('-').reverse().join('/')}</strong></span>
                    </div>
                    <SignaturePad key="appointerSig" label="חתימת הממנה" onCapture={(url) => setAppointerSig(url || null)} />
                    {!appointerSig && (
                      <p className="text-xs text-orange-600">יש לחתום לפני המשך</p>
                    )}
                  </div>
                </>
              )}

              {/* ── שלב 5: הצהרת המפעיל + חתימה ── */}
              {step === 5 && (
                <>
                  <div className="bg-orange-50 border border-orange-200 rounded-xl p-4">
                    <h3 className="text-sm font-bold text-orange-800 mb-2">הצהרת המפעיל</h3>
                    <p className="text-sm text-gray-700 leading-relaxed">{operatorDeclaration(form.machines.length)}</p>
                  </div>
                  <p className="text-sm text-gray-700"><span className="text-gray-500">כלים: </span>{form.machines.map((m) => m.machine_name).join(', ')}</p>
                  <div className="pt-1 space-y-2">
                    <div className="flex gap-4 text-sm text-gray-600">
                      <span>שם המפעיל: <strong>{worker.full_name}</strong></span>
                      <span>תאריך: <strong dir="ltr">{form.appointment_date.split('-').reverse().join('/')}</strong></span>
                    </div>
                    <SignaturePad key="operatorSig" label="חתימת המפעיל" onCapture={(url) => setOperatorSig(url || null)} />
                    {!operatorSig && (
                      <p className="text-xs text-orange-600">יש לחתום לפני שמירה</p>
                    )}
                  </div>
                </>
              )}

              {error && (
                <div role="alert" className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">
                  {error}
                </div>
              )}
            </div>

            {/* כפתורים */}
            <div className="flex gap-3 px-5 py-4 border-t border-gray-200 shrink-0">
              {step > 1 && (
                <button type="button" onClick={back}
                  className="px-4 py-2.5 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50">
                  ← חזרה
                </button>
              )}
              <div className="flex-1" />
              {step < 5 ? (
                <button type="button" onClick={next}
                  className="px-6 py-2.5 bg-orange-500 text-white text-sm font-medium rounded-lg hover:bg-orange-600">
                  המשך →
                </button>
              ) : (
                <button type="button" onClick={handleSubmit}
                  disabled={submitting || !appointerSig || !operatorSig}
                  title={!appointerSig || !operatorSig ? 'יש להשלים חתימת ממנה וחתימת מפעיל לפני הפקת PDF' : undefined}
                  className="px-6 py-2.5 bg-green-600 text-white text-sm font-medium rounded-lg hover:bg-green-700 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity">
                  {submitting ? (saveStatus || 'שומר...') : 'שמור והפק PDF'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
