import { Outlet } from 'react-router';
import { Navigation } from './components/Navigation';
import { Footer } from './components/Footer';

export default function Root() {
  // Same compact text size as the dashboards (src/styles/index.css .dashboard-compact).
  return (
    <div className="dashboard-compact min-h-screen flex flex-col">
      <Navigation />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
