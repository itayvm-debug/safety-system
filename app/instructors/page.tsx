import { getPageCompanyContext } from '@/lib/auth/company-context';
import { redirect } from 'next/navigation';
import InstructorsClient from '@/components/instructors/InstructorsClient';
import BriefingRegisterCard from '@/components/instructors/BriefingRegisterCard';
import ForeignTrainingExemptionCard from '@/components/instructors/ForeignTrainingExemptionCard';

export const dynamic = 'force-dynamic';

/** בעלי מקצוע מתאימים — תיקון 2026 לתקנות מסירת מידע והדרכת עובדים (2026-12-08). */
export default async function InstructorsPage() {
  const ctxResult = await getPageCompanyContext();
  if (ctxResult.error) {
    if (ctxResult.code === 'NEEDS_COMPANY_SELECTION') redirect('/select-company');
    redirect('/login');
  }
  const canManage = ctxResult.context.companyRole !== 'member';

  return (
    <div className="max-w-3xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">מדריכים</h1>
        <p className="text-sm text-gray-500 mt-1">
          בעלי מקצוע מתאימים להדרכת בטיחות. רק מדריך שחתם על ההצהרה (התוספת הראשונה לתקנות מסירת מידע והדרכת עובדים, תיקון 2026) יכול להעביר תדריך.
        </p>
      </div>
      <InstructorsClient canManage={canManage} />
      <div className="mt-8 space-y-4">
        {canManage && <BriefingRegisterCard />}
        <ForeignTrainingExemptionCard canManage={canManage} />
      </div>
    </div>
  );
}
