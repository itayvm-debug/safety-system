import { getPageCompanyContext } from '@/lib/auth/company-context';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import SiteDetailClient from '@/components/sites/SiteDetailClient';

export const dynamic = 'force-dynamic';

export default async function SitePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctxResult = await getPageCompanyContext();
  if (ctxResult.error) {
    if (ctxResult.code === 'NEEDS_COMPANY_SELECTION') redirect('/select-company');
    redirect('/login');
  }
  const canManage = ctxResult.context.companyRole !== 'member';
  return (
    <div className="max-w-3xl mx-auto">
      <div className="mb-4">
        <Link href="/sites" className="text-gray-400 hover:text-gray-600 text-sm">← רשימת אתרים</Link>
      </div>
      <SiteDetailClient siteId={id} canManage={canManage} />
    </div>
  );
}
