import NavBar from '@/components/NavBar';

// The page renders its own centred container (EntryCheckScreen / GroupBriefingFlow).
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-50">
      <NavBar />
      <main id="main-content">{children}</main>
    </div>
  );
}
