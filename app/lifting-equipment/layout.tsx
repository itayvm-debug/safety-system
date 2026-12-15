import NavBar from '@/components/NavBar';

export default function LiftingEquipmentLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-50">
      <NavBar />
      <main id="main-content" className="max-w-5xl mx-auto px-4 py-6">{children}</main>
    </div>
  );
}
