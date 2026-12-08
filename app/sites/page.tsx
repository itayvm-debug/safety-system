import { getPageCompanyContext } from '@/lib/auth/company-context';
import { redirect } from 'next/navigation';
import SitesClient from '@/components/sites/SitesClient';

export const dynamic = 'force-dynamic';

/** אתרי עבודה — חובות ברמת האתר (תקנות עבודות בנייה כנוסחן מ-16.10.2026). */
export default async function SitesPage() {
  const ctxResult = await getPageCompanyContext();
  if (ctxResult.error) {
    if (ctxResult.code === 'NEEDS_COMPANY_SELECTION') redirect('/select-company');
    redirect('/login');
  }
  const canManage = ctxResult.context.companyRole !== 'member';
  return (
    <div className="max-w-3xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">אתרים</h1>
        <p className="text-sm text-gray-500 mt-1">
          מסמכים ובדיקות שנדרשים ברמת האתר: תכנית ארגון בטיחות, הודעה על פעולת בנייה, בקר בטיחות, שלט אתר,
          בדיקות חשמל ארעי, עזרה ראשונה ועוד. חוסר או תוקף שפג מופיעים ב&quot;דורש טיפול&quot;.
        </p>
      </div>
      <SitesClient canManage={canManage} />
    </div>
  );
}
