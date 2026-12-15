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
import { getDocumentStatus, getSiteStatus } from '@/lib/documents/status';
import { siteCheckStates, type SiteCheckState } from '@/lib/compliance/site-checks';
import { formatDateIL } from '@/lib/utils/date';
import { toUserMessage } from '@/lib/http/user-messages';
import { connectionErrorMessage } from '@/lib/http/connection-error';
import { ManagerSelect } from './SitesClient';
import { intervalLabel } from '@/lib/compliance/interval-label';

async function send(url: string, method: string, body?: unknown): Promise<{ ok: true; data: unknown } | { ok: false; userMessage: string }> {
  try {
    const res = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) return { ok: false, userMessage: toUserMessage(data.error, 'הפעולה נכשלה — נסה שוב.') };
    return { ok: true, data };
  } catch {
    return { ok: false, userMessage: connectionErrorMessage() };
  }
}

export default function SiteDetailClient({ siteId, canManage }: { siteId: string; canManage: boolean }) {
  const router = useRouter();
  const [site, setSite] = useState<Site | null>(null);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let alive = true;
    send(`/api/sites/${siteId}`, 'GET').then((r) => {
      if (!alive) return;
      if (!r.ok) setLoadError(r.userMessage);
      else setSite(r.data as Site);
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
      <SiteHeader site={site} overall={overall} canManage={canManage} onSaved={setSite}
        onDeleted={() => { router.push('/sites'); router.refresh(); }} />
      <div className="space-y-3">
        {states.map((st) => (
          <CheckCard key={st.type.code} siteId={site.id} state={st} canManage={canManage}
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

function CheckCard({ siteId, state, canManage, history, onAdded, onRemoved }: {
  siteId: string; state: SiteCheckState; canManage: boolean; history: SiteCheck[];
  onAdded: (c: SiteCheck) => void; onRemoved: (id: string) => void;
}) {
  const { type, latest, status } = state;
  const [adding, setAdding] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="font-medium text-gray-900">{type.label}</h2>
            {!type.required && <span className="text-xs text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded">לפי הצורך</span>}
          </div>
          <p className="text-xs text-gray-400 mt-0.5">
            {type.regulation}{type.months ? ` · ${intervalLabel(type.months)}` : ''}
          </p>
        </div>
        <StatusBadge status={status} size="sm" />
      </div>
      <p className="text-xs text-gray-500">{type.hint}</p>
      {latest && (
        <div className="text-sm text-gray-700 flex items-center gap-3 flex-wrap">
          <span>אחרון: {formatDateIL(latest.performed_at)}{latest.expiry_date ? ` · בתוקף עד ${formatDateIL(latest.expiry_date)}` : ''}</span>
          <DownloadFileButton path={latest.file_url} className="text-sm text-orange-500 hover:text-orange-600 disabled:opacity-50" />
        </div>
      )}
      <div className="flex items-center gap-3">
        {canManage && !adding && (
          <button type="button" onClick={() => setAdding(true)} className="text-sm text-orange-600 hover:text-orange-700">
            {latest ? '+ עדכון / בדיקה חדשה' : '+ הוסף'}
          </button>
        )}
        {history.length > 0 && (
          <button type="button" onClick={() => setShowHistory((v) => !v)} className="text-sm text-gray-500 hover:text-gray-700">
            {showHistory ? 'הסתר היסטוריה' : `היסטוריה (${history.length})`}
          </button>
        )}
      </div>
      {adding && <AddCheckForm siteId={siteId} typeCode={type.code} label={type.label}
        onCancel={() => setAdding(false)} onAdded={(c) => { onAdded(c); setAdding(false); }} />}
      {showHistory && (
        <ul className="space-y-1 border-t border-gray-100 pt-2">
          {history.slice().sort((a, b) => b.performed_at.localeCompare(a.performed_at)).map((c) => (
            <HistoryRow key={c.id} check={c} canManage={canManage} onRemoved={onRemoved} />
          ))}
        </ul>
      )}
    </div>
  );
}

function AddCheckForm({ siteId, typeCode, label, onCancel, onAdded }: {
  siteId: string; typeCode: string; label: string; onCancel: () => void; onAdded: (c: SiteCheck) => void;
}) {
  const [date, setDate] = useState('');
  const [notes, setNotes] = useState('');
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    setError('');
    if (!fileUrl) { setError('יש להעלות קובץ.'); return; }
    setBusy(true);
    const r = await send(`/api/sites/${siteId}/checks`, 'POST', { check_type: typeCode, performed_at: date, file_url: fileUrl, notes: notes || null });
    setBusy(false);
    if (!r.ok) { setError(r.userMessage); return; }
    onAdded(r.data as SiteCheck);
  }

  return (
    <div className="border border-orange-200 rounded-xl p-3 space-y-2">
      <label className="block">
        <span className="block text-xs text-gray-500 mb-1">תאריך המסמך / הבדיקה</span>
        <input type="date" dir="ltr" aria-label={`תאריך — ${label}`} value={date} onChange={(e) => setDate(e.target.value)}
          className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm" />
      </label>
      <FileUploadZone folder="documents" ariaLabel={label} onUploaded={(p) => setFileUrl(p)}
        currentFileName={fileUrl ? 'הקובץ הועלה' : undefined} />
      <input aria-label={`הערות — ${label}`} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} placeholder="הערות (רשות)"
        className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm" />
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg text-gray-600">ביטול</button>
        <button type="button" onClick={save} disabled={busy}
          className="px-5 py-1.5 bg-orange-500 text-white text-sm rounded-lg hover:bg-orange-600 disabled:opacity-50">
          {busy ? 'שומר...' : 'שמור'}
        </button>
      </div>
    </div>
  );
}

function HistoryRow({ check, canManage, onRemoved }: { check: SiteCheck; canManage: boolean; onRemoved: (id: string) => void }) {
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
      <span>{formatDateIL(check.performed_at)}{check.notes ? ` · ${check.notes}` : ''}</span>
      <DownloadFileButton path={check.file_url} className="text-xs text-orange-500 hover:text-orange-600 disabled:opacity-50" />
      {canManage && (confirm ? (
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
