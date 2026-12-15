import Link from 'next/link';

/**
 * 404 in Hebrew (2026-12-06). Without this file Next.js showed its English default
 * ("This page could not be found").
 */
export default function NotFound() {
  return (
    <div role="main" id="main-content" dir="rtl" className="mx-auto max-w-md px-4 py-16 text-center">
      <h1 className="mb-2 text-xl font-bold text-gray-900">הדף לא נמצא</h1>
      <p className="mb-6 text-gray-600">ייתכן שהקישור שגוי או שהפריט נמחק.</p>
      <Link
        href="/dashboard"
        className="inline-block rounded-lg bg-orange-600 px-6 py-3 font-semibold text-white hover:bg-orange-700"
      >
        חזרה לדף הראשי
      </Link>
    </div>
  );
}
