import NavBar from '@/components/NavBar';

export default function ReviewsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-50">
      <NavBar />
      <main id="main-content">{children}</main>
    </div>
  );
}
