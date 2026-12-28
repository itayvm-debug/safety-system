'use client';

/**
 * דף אתר: לכל חובה (lib/compliance/site-checks.ts) — סטטוס, הרשומה האחרונה, היסטוריה והוספה.
 * הסטטוס מחושב באותה פונקציה כמו "דורש טיפול" (siteCheckStates + getDocumentStatus).
 */
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Site, SiteCheck } from '@/types';
import StatusBadge from '@/components/StatusBadge';
import FileUploadZone from '@/components/FileUploadZone';
import DownloadFileButton from '@/components/DownloadFileButton';
import { openStoredFile } from '@/lib/storage/file-viewer';
import { getDocumentStatus, getSiteStatus } from '@/lib/documents/status';
import {
  canHaveDefect, defectText, fixDelay, fixOf, fixSignedInApp, openDefects, siteCheckStates, takesCertificate, type SiteCheckState, type SiteCheckType,
} from '@/lib/compliance/site-checks';
import { formatDateIL } from '@/lib/utils/date';
import SignCheckForm, { type SignDraft } from './SignCheckForm';
import CertificateField, { type Certificate } from './CertificateField';
import CheckPhotos, { type CheckPhoto } from './CheckPhotos';
import SiteItemsSection from './SiteItemsSection';
import { send } from './site-api';
import { ManagerSelect } from './SitesClient';
import { intervalLabel } from '@/lib/compliance/interval-label';

/** GET /api/sites/[id] adds the company's name and logo, printed on checks signed in the app. */
export type SiteWithCompany = Site & { company_name?: string; company_logo?: string | null };

export function DefectBadge() {
  return <span className="inline-flex shrink-0 items-center rounded-full border border-red-300 bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800">לא תקין</span>;
}

export default function SiteDetailClient({ siteId, canManage }: { siteId: string; canManage: boolean }) {
  const router = useRouter();
  const [site, setSite] = useState<SiteWithCompany | null>(null);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let alive = true;
    send(`/api/sites/${siteId}`, 'GET').then((r) => {
      if (!alive) return;
      if (!r.ok) setLoadError(r.userMessage);
      else setSite(r.data as SiteWithCompany);
    });
    return () => { alive = false; };
  }, [siteId]);

  if (loadError) return <p role="alert" className="text-sm text-red-600">{loadError}</p>;
  if (!site) return <p className="text-sm text-gray-400">טוען...</p>;

  const states = siteCheckStates(site, getDocumentStatus);
  const overall = site.is_active ? getSiteStatus(site) : 'not_required';

  function addCheck(c: SiteCheck) {
    setSite((s) => (s ? { ...s, site_checks: [c, ...(s.site_checks ?? [])] } : s));
  }
  function removeCheck(id: string) {
    setSite((s) => (s ? { ...s, site_checks: (s.site_checks ?? []).filter((c) => c.id !== id) } : s));
  }

  return (
    <div className="space-y-4">
      <SiteHeader site={site} overall={overall} canManage={canManage} onSaved={(row) => setSite((s) => (s ? { ...s, ...row } : s))}
        onDeleted={() => { router.push('/sites'); router.refresh(); }} />
      <SiteItemsSection site={site} states={states} canManage={canManage}
        onItemsChange={(update) => setSite((s) => (s ? { ...s, site_items: update(s.site_items ?? []) } : s))}
        onAdded={addCheck} onRemoved={removeCheck} />
      <div className="space-y-3">
        <h2 className="text-lg font-bold text-gray-900">מסמכי האתר</h2>
        {states.filter((st) => !st.item).map((st) => (
          <CheckCard key={st.type.code} site={site} state={st} canManage={canManage}
            history={(site.site_checks ?? []).filter((c) => c.check_type === st.type.code)}
            onAdded={addCheck} onRemoved={removeCheck} />
        ))}
      </div>
    </div>
  );
}

function SiteHeader({ site, overall, canManage, onSaved, onDeleted }: {
  site: Site; overall: ReturnType<typeof getSiteStatus>; canManage: boolean;
  onSaved: (s: Site) => void; onDeleted: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(site.name);
  const [address, setAddress] = useState(site.address ?? '');
  const [managerId, setManagerId] = useState(site.manager_id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function patch(body: Record<string, unknown>) {
    setBusy(true); setError('');
    const r = await send(`/api/sites/${site.id}`, 'PATCH', body);
    setBusy(false);
    if (!r.ok) { setError(r.userMessage); return false; }
    onSaved(r.data as Site);
    return true;
  }
  async function remove() {
    if (!confirm(`למחוק את האתר "${site.name}"?`)) return;
    setBusy(true); setError('');
    const r = await send(`/api/sites/${site.id}`, 'DELETE');
    setBusy(false);
    if (!r.ok) { setError(r.userMessage); return; }
    onDeleted();
  }

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-gray-900">{site.name}</h1>
          <p className="text-sm text-gray-500">
            {[site.address, site.manager?.full_name ? `מנהל עבודה: ${site.manager.full_name}` : null].filter(Boolean).join(' · ') || '—'}
          </p>
          {!site.is_active && <p className="text-xs text-gray-500 mt-1">האתר לא פעיל — לא נספר ב&quot;דורש טיפול&quot;.</p>}
        </div>
        <StatusBadge status={overall} />
      </div>
      {canManage && !editing && (
        <div className="flex items-center gap-3 flex-wrap">
          <button type="button" onClick={() => setEditing(true)} className="text-sm text-orange-600 hover:text-orange-700">עריכה</button>
          <button type="button" disabled={busy} onClick={() => patch({ is_active: !site.is_active })}
            className="text-sm text-gray-600 hover:text-gray-800 disabled:opacity-50">
            {site.is_active ? 'השבת אתר' : 'הפעל אתר'}
          </button>
          {(site.site_checks ?? []).length === 0 && (
            <button type="button" disabled={busy} onClick={remove} className="text-sm text-red-400 hover:text-red-600 disabled:opacity-50">מחיקה</button>
          )}
        </div>
      )}
      {editing && (
        <div className="space-y-2">
          <input aria-label="שם האתר" value={name} onChange={(e) => setName(e.target.value)} maxLength={200}
            className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm" />
          <input aria-label="כתובת" value={address} onChange={(e) => setAddress(e.target.value)} maxLength={300} placeholder="כתובת"
            className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm" />
          <ManagerSelect id="site-edit-manager" value={managerId} onChange={setManagerId} />
          <div className="flex gap-2">
            <button type="button" onClick={() => setEditing(false)} className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg text-gray-600">ביטול</button>
            <button type="button" disabled={busy}
              onClick={async () => { if (await patch({ name, address: address || null, manager_id: managerId || null })) setEditing(false); }}
              className="px-5 py-1.5 bg-orange-500 text-white text-sm rounded-lg hover:bg-orange-600 disabled:opacity-50">
              {busy ? 'שומר...' : 'שמור'}
            </button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    </div>
  );
}

export function CheckCard({ site, state, canManage, history, onAdded, onRemoved }: {
  site: SiteWithCompany; state: SiteCheckState; canManage: boolean; history: SiteCheck[];
  onAdded: (c: SiteCheck) => void; onRemoved: (id: string) => void;
}) {
  const { type, item, latest, status, defect } = state;
  const open = defect ? openDefects(history, type.code, item?.id ?? null) : [];
  const [adding, setAdding] = useState<null | 'sign' | 'upload'>(null);
  const [draft, setDraft] = useState<SignDraft | null>(null);
  const canSign = defect ? fixSignedInApp(type) : !!type.sign;
  const interval = type.days === 1 ? 'בכל יום עבודה' : type.days === 7 ? 'אחת לשבוע' : type.months ? intervalLabel(type.months) : '';
  const formLabel = item ? `${type.label}, ${item.name}` : type.label;
  const [showHistory, setShowHistory] = useState(false);

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="font-medium text-gray-900">{type.label}</h4>
            {!type.required && <span className="text-xs text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded">לפי הצורך</span>}
          </div>
          <p className="text-xs text-gray-400 mt-0.5">
            {type.regulation}{interval && ` · ${interval}`}
          </p>
        </div>
        {defect ? <DefectBadge /> : <StatusBadge status={status} size="sm" />}
      </div>
      <p className="text-xs text-gray-500">{type.hint}</p>
      {open.length > 0 && (
        <div role="status" className="space-y-1 rounded-lg bg-red-50 p-2 text-sm text-red-800">
          {open.map((d) => <p key={d.id}><strong>ליקוי מ-{formatDateIL(d.performed_at)}:</strong> {defectText(d.defects)}</p>)}
          <p>ממתין לתיקון{!fixSignedInApp(type) && '. אחרי התיקון נדרש דוח חדש של הבודק'}.</p>
        </div>
      )}
      {latest && (
        <div className="text-sm text-gray-700 flex items-center gap-3 flex-wrap">
          <span>אחרון: {formatDateIL(latest.performed_at)}{latest.expiry_date && !defect ? ` · ${type.days ? 'הבדיקה הבאה עד' : 'בתוקף עד'} ${formatDateIL(latest.expiry_date)}` : ''}{latest.signer_name ? ` · חתם: ${latest.signer_name}` : ''}</span>
          <DownloadFileButton path={latest.file_url} view={formLabel} className="text-sm text-orange-500 hover:text-orange-600 disabled:opacity-50" />
        </div>
      )}
      <div className="flex items-center gap-3">
        {canManage && !adding && canSign && (
          <button type="button" onClick={() => { setDraft(null); setAdding('sign'); }} className="rounded-lg bg-orange-500 px-3 py-1.5 text-sm font-medium text-white hover:bg-orange-600">
            {defect ? 'תקן וחתום באפליקציה' : 'חתום על בדיקה'}
          </button>
        )}
        {canManage && !adding && (
          <button type="button" onClick={() => setAdding('upload')} className="text-sm text-orange-600 hover:text-orange-700">
            {defect ? (canSign ? 'העלה מסמך חתום' : 'העלה דוח חדש') : type.sign ? 'העלה מסמך' : latest ? '+ עדכון / בדיקה חדשה' : '+ הוסף'}
          </button>
        )}
        {history.length > 0 && (
          <button type="button" onClick={() => setShowHistory((v) => !v)} className="text-sm text-gray-500 hover:text-gray-700">
            {showHistory ? 'הסתר היסטוריה' : `היסטוריה (${history.length})`}
          </button>
        )}
      </div>
      {adding === 'sign' && <SignCheckForm site={site} item={item} type={type} fixes={open} draft={draft}
        onCancel={() => setAdding(null)} onAdded={(c) => { onAdded(c); setAdding(null); }} />}
      {adding === 'upload' && <AddCheckForm siteId={site.id} itemId={item?.id ?? null} type={type} fixes={open} label={formLabel}
        onSign={canSign ? (d) => { setDraft(d); setAdding('sign'); } : undefined}
        onCancel={() => setAdding(null)} onAdded={(c) => { onAdded(c); setAdding(null); }} />}
      {showHistory && (
        <ul className="space-y-1 border-t border-gray-100 pt-2">
          {history.slice().sort((a, b) => b.performed_at.localeCompare(a.performed_at) || b.created_at.localeCompare(a.created_at)).map((c) => (
            <HistoryRow key={c.id} check={c} label={formLabel} fix={c.result === 'defect' ? fixOf(c, history) : null} canManage={canManage} onRemoved={onRemoved} />
          ))}
        </ul>
      )}
    </div>
  );
}

function AddCheckForm({ siteId, itemId, type, fixes, label, onSign, onCancel, onAdded }: {
  siteId: string; itemId: string | null; type: SiteCheckType; fixes: SiteCheck[]; label: string;
  /** Switch to signing in the app, keeping what was already filled; absent when only an outside report counts */
  onSign?: (draft: SignDraft) => void; onCancel: () => void; onAdded: (c: SiteCheck) => void;
}) {
  const [date, setDate] = useState('');
  const [notes, setNotes] = useState('');
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  const [detail, setDetail] = useState(''); // what was found, or what was fixed
  const [photos, setPhotos] = useState<CheckPhoto[]>([]);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [certificate, setCertificate] = useState<Certificate | null>(null);
  const isFix = fixes.length > 0 && !bad;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    setError('');
    if (!fileUrl) { setError('יש להעלות קובץ.'); return; }
    if ((bad || isFix) && !detail.trim()) { setError(bad ? 'כתוב מה לא תקין.' : 'כתוב מה תוקן.'); return; }
    setBusy(true);
    const r = await send(`/api/sites/${siteId}/checks`, 'POST', {
      check_type: type.code, item_id: itemId, performed_at: date, file_url: fileUrl, notes: notes || null, photo_urls: photos.map((p) => p.path),
      license_file_url: certificate?.path ?? null,
      result: bad ? 'defect' : 'ok',
      ...(bad ? { defect_note: detail } : isFix ? { fixes_id: fixes[0].id, fix_note: detail } : {}),
    });
    setBusy(false);
    if (!r.ok) { setError(r.userMessage); return; }
    onAdded(r.data as SiteCheck);
  }

  return (
    <div className="border border-orange-200 rounded-xl p-3 space-y-2">
      {onSign && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-orange-50 p-2">
          <p className="text-sm text-gray-700">{fixes.length > 0 ? 'אין מסמך? אפשר לרשום את התיקון ולחתום כאן.' : 'אין מסמך? אפשר למלא את הבדיקה ולחתום כאן.'}</p>
          <button type="button" disabled={busy || photoBusy}
            onClick={() => onSign({ date, note: bad ? '' : detail, notes, photos, certificate })}
            className="rounded-lg bg-orange-500 px-3 py-1.5 text-sm font-medium text-white hover:bg-orange-600 disabled:opacity-50">
            חתום באפליקציה
          </button>
        </div>
      )}
      <label className="block">
        <span className="block text-xs text-gray-500 mb-1">תאריך המסמך / הבדיקה</span>
        <input type="date" dir="ltr" aria-label={`תאריך — ${label}`} value={date} onChange={(e) => setDate(e.target.value)}
          className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm" />
      </label>
      <FileUploadZone folder="documents" ariaLabel={label} onUploaded={(p) => setFileUrl(p)}
        currentFileName={fileUrl ? 'הקובץ הועלה' : undefined} />
      {takesCertificate(type) && <CertificateField value={certificate} onChange={setCertificate} onBusy={setPhotoBusy} />}
      {canHaveDefect(type) && (
        <>
          <div className="flex items-center gap-1" role="group" aria-label={`תוצאה — ${label}`}>
            <span className="ml-2 text-sm text-gray-700">תוצאת הבדיקה:</span>
            {([[false, 'תקין', 'border-green-500 bg-green-50 text-green-800'], [true, 'לא תקין', 'border-red-500 bg-red-50 text-red-800']] as const).map(([v, text, on]) => (
              <button key={text} type="button" aria-pressed={bad === v} onClick={() => { if (bad !== v) { setBad(v); setDetail(''); } }}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${bad === v ? on : 'border-gray-200 text-gray-500'}`}>{text}</button>
            ))}
          </div>
          {(bad || isFix) && (
            <textarea aria-label={bad ? `מה לא תקין — ${label}` : `מה תוקן — ${label}`} placeholder={bad ? 'מה לא תקין?' : 'מה תוקן?'} rows={2} maxLength={1000}
              value={detail} onChange={(e) => setDetail(e.target.value)}
              className={`w-full rounded-lg border px-2 py-1.5 text-sm ${bad ? 'border-red-300' : 'border-gray-200'}`} />
          )}
          {(bad || isFix) && <CheckPhotos photos={photos} onChange={setPhotos} onBusy={setPhotoBusy} label="תמונות (רשות)" />}
        </>
      )}
      <input aria-label={`הערות — ${label}`} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} placeholder="הערות (רשות)"
        className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm" />
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg text-gray-600">ביטול</button>
        <button type="button" onClick={save} disabled={busy || photoBusy}
          className="px-5 py-1.5 bg-orange-500 text-white text-sm rounded-lg hover:bg-orange-600 disabled:opacity-50">
          {busy ? 'שומר...' : 'שמור'}
        </button>
      </div>
    </div>
  );
}

function HistoryRow({ check, label, fix, canManage, onRemoved }: { check: SiteCheck; label: string; /** the repair that closed this defect */ fix: SiteCheck | null; canManage: boolean; onRemoved: (id: string) => void }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function remove() {
    setBusy(true);
    const r = await send(`/api/site-checks/${check.id}`, 'DELETE');
    setBusy(false);
    if (!r.ok) { setError(r.userMessage); return; }
    onRemoved(check.id);
  }
  return (
    <li className="text-sm text-gray-600 flex items-center gap-3 flex-wrap">
      <span>{formatDateIL(check.performed_at)}{check.signer_name ? ` · ${check.signer_name}` : ''}{check.notes ? ` · ${check.notes}` : ''}
        {check.result === 'defect' && (
          <span className="block text-red-700">
            לא תקין: {defectText(check.defects)}
            <strong className={fix ? 'text-green-700' : ''}> · {fix ? `הוסר ב-${formatDateIL(fix.performed_at)}, ${fixDelay(check.performed_at, fix.performed_at)}` : 'עוד לא תוקן'}</strong>
          </span>
        )}
        {check.fix_note && <span className="block text-green-700">הליקוי תוקן: {check.fix_note}</span>}
      </span>
      <DownloadFileButton path={check.file_url} view={`${label}, ${formatDateIL(check.performed_at)}`} className="text-xs text-orange-500 hover:text-orange-600 disabled:opacity-50" />
      {check.license_file_url && (
        <button type="button" onClick={() => openStoredFile(check.license_file_url!, `תעודת החותם${check.signer_name ? `, ${check.signer_name}` : ''}`)}
          className="text-xs text-gray-500 hover:text-gray-700">צפה בתעודה</button>
      )}
      {(check.photo_urls ?? []).map((p, i) => (
        <button key={p} type="button" onClick={() => openStoredFile(p, `תמונה ${i + 1}, ${label}`)}
          className="text-xs text-gray-500 hover:text-gray-700">צפה בתמונה {i + 1}</button>
      ))}
      {canManage && !fix && (confirm ? (
        <span className="flex items-center gap-2">
          <span className="text-xs">למחוק?</span>
          <button type="button" onClick={() => setConfirm(false)} className="text-xs text-gray-500">ביטול</button>
          <button type="button" onClick={remove} disabled={busy} className="text-xs text-red-600 font-medium">{busy ? '...' : 'מחק'}</button>
        </span>
      ) : (
        <button type="button" onClick={() => setConfirm(true)} className="text-xs text-red-400 hover:text-red-600">מחק</button>
      ))}
      {error && <span role="alert" className="text-xs text-red-600">{error}</span>}
    </li>
  );
}
