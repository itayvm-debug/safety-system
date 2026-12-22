'use client';

import ViewablePhoto from '@/components/documents/ViewablePhoto';
import { useState, useMemo, useEffect } from 'react';
import { getPhotoUrl } from '@/lib/storage/photo-url-client';
import Link from 'next/link';
import { Vehicle } from '@/types';
import { getVehicleStatus } from '@/lib/documents/status';
import StatusBadge from '@/components/StatusBadge';
import StatusFilterTabs, { StatusFilter, computeStatusCounts, matchesStatusFilter } from '@/components/StatusFilterTabs';
import { saveSnapshot, loadSnapshot } from '@/lib/offline/cache';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { isInView, inactiveToggleLabel } from '@/lib/lists/active-view';
import { matchesSearch } from '@/lib/search/match';

export default function VehicleList({ canManage = true }: { canManage?: boolean }) {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const onlineStatus = useOnlineStatus();
  const isOnline = onlineStatus !== 'offline';

  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [filter, setFilter] = useState<StatusFilter>('all');

  useEffect(() => {
    let active = true;
    async function load() {
      const cached = loadSnapshot<Vehicle[]>('vehicles');
      if (cached && active) { setVehicles(cached); setLoading(false); }

      if (!navigator.onLine) { if (active) setLoading(false); return; }

      try {
        // Use API route (service client) to bypass RLS on nested tables
        const res = await fetch('/api/vehicles');
        if (!res.ok) throw new Error('fetch failed');
        const data: Vehicle[] = await res.json();
        if (active) {
          setVehicles(data); setLoading(false); saveSnapshot('vehicles', data);
        }
      } catch { if (active) setLoading(false); }
    }
    load();
    return () => { active = false; };
  }, []);

  const active = vehicles.filter((v) => v.is_active !== false);
  const inactiveCount = vehicles.length - active.length;

  const counts = useMemo(
    () => computeStatusCounts(vehicles.filter((v) => isInView(v.is_active, showInactive)), getVehicleStatus),
    [vehicles, showInactive]
  );

  const filtered = useMemo(() => {
    return vehicles.filter((v) => {
      if (!isInView(v.is_active, showInactive)) return false;
      if (!matchesStatusFilter(v, filter, getVehicleStatus)) return false;
      return (
        matchesSearch(search, [v.vehicle_number, v.vehicle_type, v.model, v.vehicle_color, v.assigned_manager?.full_name])
      );
    });
  }, [vehicles, search, showInactive, filter]);

  if (loading && vehicles.length === 0) return (
    <div className="space-y-3 animate-pulse">
      {[...Array(4)].map((_, i) => <div key={i} className="h-16 bg-gray-100 rounded-xl" />)}
    </div>
  );

  if (!isOnline && vehicles.length === 0) return (
    <div className="text-center py-16 text-gray-400 text-sm">אין נתונים שמורים להצגה במצב לא מקוון</div>
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">רכבים</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {active.length} רכבים פעילים
            {inactiveCount > 0 && ` · ${inactiveCount} לא פעילים`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {(inactiveCount > 0 || showInactive) && (
            <button
              onClick={() => setShowInactive((v) => !v)}
              className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                showInactive ? 'bg-gray-200 text-gray-700 border-gray-300' : 'bg-white text-gray-500 border-gray-200'
              }`}
            >
              {inactiveToggleLabel(showInactive, inactiveCount)}
            </button>
          )}
          {isOnline && canManage && (
            <Link
              href="/vehicles/new"
              className="bg-orange-500 text-white text-sm font-medium px-4 py-2 rounded-lg hover:bg-orange-600 transition-colors"
            >
              + רכב חדש
            </Link>
          )}
        </div>
      </div>

      <div className="relative">
        <svg className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <input aria-label="חיפוש רכב לפי מספר, סוג או דגם"
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="חיפוש לפי מספר רכב, סוג או דגם..."
          className="w-full pr-10 pl-4 py-2.5 border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-transparent shadow-sm"
        />
      </div>

      <StatusFilterTabs filter={filter} counts={counts} onChange={setFilter} />

      {filtered.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          <svg className="w-12 h-12 mx-auto mb-3 opacity-30" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10l2 2h8l2-2zm0 0l2-5 3 1v4h-5z" />
          </svg>
          <p className="text-base font-medium">
            {search || filter !== 'all' ? 'לא נמצאו רכבים התואמים את הסינון' : 'אין רכבים במערכת עדיין'}
          </p>
          {!search && (
            <Link href="/vehicles/new" className="mt-3 inline-block text-sm text-orange-500 hover:text-orange-600">
              הוסף רכב ראשון
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((vehicle) => (
            <VehicleCard key={vehicle.id} vehicle={vehicle} />
          ))}
        </div>
      )}
    </div>
  );
}

function VehicleCard({ vehicle }: { vehicle: Vehicle }) {
  // Until 2026-12-22 the list never asked for the photo, so saved photos did not show here.
  const [photo, setPhoto] = useState<{ path: string; url: string } | null>(null);
  useEffect(() => {
    const path = vehicle.image_url;
    if (!path) return;
    let cancelled = false;
    void getPhotoUrl(path, 'thumb').then((url) => { if (!cancelled && url) setPhoto({ path, url }); });
    return () => { cancelled = true; };
  }, [vehicle.image_url]);
  const imageUrl = photo && photo.path === vehicle.image_url ? photo.url : null;
  const status = getVehicleStatus(vehicle);
  const isInactive = vehicle.is_active === false;

  const borderColor: Record<string, string> = {
    valid: 'border-r-green-500',
    expiring_soon: 'border-r-yellow-500',
    expired: 'border-r-red-500',
    missing: 'border-r-red-500',
    not_required: 'border-r-gray-300',
  };

  return (
    <Link
      href={`/vehicles/${vehicle.id}`}
      className={`flex items-center justify-between bg-white rounded-xl border border-gray-100 border-r-4 ${borderColor[status]} px-4 py-3.5 hover:shadow-md transition-all ${isInactive ? 'opacity-50' : ''}`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 overflow-hidden bg-blue-50">
          {imageUrl ? (
            <ViewablePhoto src={imageUrl} path={vehicle.image_url!} title={vehicle.vehicle_number} className="w-10 h-10 object-cover rounded-lg" />
          ) : (
            <svg className="w-5 h-5 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10l2 2h8l2-2zm0 0l2-5 3 1v4h-5z" />
            </svg>
          )}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="font-semibold text-gray-900" dir="ltr">{vehicle.vehicle_number}</p>
            {isInactive && <span className="text-xs bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded shrink-0">לא פעיל</span>}
          </div>
          <p className="text-sm text-gray-400">
            {vehicle.vehicle_type}
            {vehicle.model && ` · ${vehicle.model}`}
            {vehicle.vehicle_color && ` · ${vehicle.vehicle_color}`}
            {vehicle.assigned_manager && ` · ${vehicle.assigned_manager.full_name}`}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0 mr-2">
        {!isInactive && <StatusBadge status={status} size="sm" />}
        <svg className="w-4 h-4 text-gray-300 rotate-180" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
        </svg>
      </div>
    </Link>
  );
}
