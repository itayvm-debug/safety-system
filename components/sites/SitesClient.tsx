'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Site } from '@/types';
import StatusBadge from '@/components/StatusBadge';
import { getSiteStatus } from '@/lib/documents/status';
import { buildSiteIssues } from '@/lib/documents/issues';
import { toUserMessage } from '@/lib/http/user-messages';
import { connectionErrorMessage } from '@/lib/http/connection-error';

type Manager = { id: string; full_name: string };

export default function SitesClient({ canManage }: { canManage: boolean }) {
  const [sites, setSites] = useState<Site[] | null>(null);
  const [error, setError] = useState('');
  const [showInactive, setShowInactive] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch('/api/sites')
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!alive) return;
        if (!res.ok) { setError(toUserMessage(data?.error, 'טעינת האתרים נכשלה — נסה שוב.')); setSites([]); return; }
        setSites(data as Site[]);
      })
      .catch(() => { if (alive) { setError(connectionErrorMessage()); setSites([]); } });
    return () => { alive = false; };
  }, []);

  const visible = (sites ?? []).filter((s) => showInactive || s.is_active);
  const inactiveCount = (sites ?? []).filter((s) => !s.is_active).length;

  return (
    <div className="space-y-4">
      {canManage && <NewSiteForm onCreated={(s) => setSites((prev) => [...(prev ?? []), s])} />}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {sites === null && <p className="text-sm text-gray-400">טוען...</p>}
      {sites !== null && visible.length === 0 && !error && (
        <p className="text-sm text-gray-500 bg-white border border-gray-200 rounded-xl p-4">
          עדיין לא הוגדרו אתרים. הוסף אתר כדי לעקוב אחרי המסמכים והבדיקות שנדרשים בו.
        </p>
      )}
      <div className="space-y-2">
        {visible.map((site) => {
          const status = site.is_active ? getSiteStatus(site) : 'not_required';
          const open = buildSiteIssues(site).length;
          return (
            <Link key={site.id} href={`/sites/${site.id}`}
              className="block bg-white border border-gray-200 rounded-xl p-4 hover:border-orange-300 transition-colors">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-gray-900">{site.name}{!site.is_active && <span className="text-xs text-gray-400 mr-2">(לא פעיל)</span>}</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {[site.address, site.manager?.full_name ? `מנהל עבודה: ${site.manager.full_name}` : null].filter(Boolean).join(' · ') || '—'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {site.is_active && open > 0 && <span className="text-xs bg-red-100 text-red-700 px-1.5 py-0.5 rounded-full">{open}</span>}
                  <StatusBadge status={status} size="sm" />
                </div>
              </div>
            </Link>
          );
        })}
      </div>
      {inactiveCount > 0 && (
        <button type="button" onClick={() => setShowInactive((v) => !v)} className="text-sm text-gray-500 hover:text-gray-700">
          {showInactive ? 'הסתר אתרים לא פעילים' : `הצג אתרים לא פעילים (${inactiveCount})`}
        </button>
      )}
    </div>
  );
}

export function ManagerSelect({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const [managers, setManagers] = useState<Manager[]>([]);
  useEffect(() => {
    fetch('/api/workers?managers=true')
      .then((r) => (r.ok ? r.json() : []))
      .then((d: Manager[]) => setManagers(Array.isArray(d) ? d : []))
      .catch(() => setManagers([]));
  }, []);
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)}
      className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-orange-400">
      <option value="">ללא</option>
      {managers.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
    </select>
  );
}

function NewSiteForm({ onCreated }: { onCreated: (s: Site) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [managerId, setManagerId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    setSaving(true); setError('');
    try {
      const res = await fetch('/api/sites', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, address: address || null, manager_id: managerId || null }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(toUserMessage(data.error, 'השמירה נכשלה — נסה שוב.')); return; }
      onCreated(data as Site);
      setOpen(false); setName(''); setAddress(''); setManagerId('');
    } catch { setError(connectionErrorMessage()); }
    finally { setSaving(false); }
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)}
        className="px-4 py-2 bg-orange-500 text-white text-sm font-medium rounded-lg hover:bg-orange-600">
        + אתר חדש
      </button>
    );
  }
  return (
    <div className="bg-white border border-orange-200 rounded-xl p-4 space-y-3">
      <label className="block">
        <span className="block text-xs text-gray-500 mb-1">שם האתר</span>
        <input id="site-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={200}
          className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm" />
      </label>
      <label className="block">
        <span className="block text-xs text-gray-500 mb-1">כתובת</span>
        <input id="site-address" value={address} onChange={(e) => setAddress(e.target.value)} maxLength={300}
          className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm" />
      </label>
      <label className="block">
        <span className="block text-xs text-gray-500 mb-1">מנהל העבודה באתר</span>
        <ManagerSelect id="site-manager" value={managerId} onChange={setManagerId} />
      </label>
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={() => setOpen(false)} className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg text-gray-600">ביטול</button>
        <button type="button" onClick={save} disabled={saving}
          className="px-5 py-1.5 bg-orange-500 text-white text-sm rounded-lg hover:bg-orange-600 disabled:opacity-50">
          {saving ? 'שומר...' : 'שמור'}
        </button>
      </div>
    </div>
  );
}
