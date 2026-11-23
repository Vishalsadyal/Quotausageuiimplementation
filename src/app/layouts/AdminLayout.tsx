import { Suspense, useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import {
  Contact,
  Lightbulb,
  LayoutDashboard,
  Users,
  BarChart3,
  Settings,
  Bell,
  Search,
  Menu,
  X,
  LogOut,
  Shield,
  Briefcase,
  FileText,
  DollarSign,
  MessageSquare,
  Activity,
  BookOpen,
  TrendingUp,
  ListChecks,
  CreditCard,
  Handshake,
  Star,
  MessageCircle,
  ShoppingCart,
  FlaskConical,
  UsersRound
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AppLoader } from '../components/AppLoader';

export default function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  // Hide the public "Ask me" chat widget inside the admin panel (it covers content on phones).
  useEffect(() => {
    document.body.classList.add('cp-in-dashboard');
    return () => document.body.classList.remove('cp-in-dashboard');
  }, []);

  const navigation = [
    { name: 'Overview', href: '/admin', icon: LayoutDashboard },
    { name: 'Users', href: '/admin/users', icon: Users },
    { name: 'Agency', href: '/admin/agency', icon: Handshake },
    { name: 'Teams', href: '/admin/teams', icon: UsersRound },
    { name: 'WhatsApp Follow-ups', href: '/admin/follow-ups', icon: MessageCircle },
    { name: 'Suggestions', href: '/admin/suggestions', icon: Lightbulb },
    { name: 'HR Contacts', href: '/admin/hr-contacts', icon: Contact },
    { name: 'Analytics', href: '/admin/analytics', icon: BarChart3 },
    { name: 'Jobs', href: '/admin/jobs', icon: Briefcase },
    { name: 'Applications', href: '/admin/applications', icon: FileText },
    { name: 'Revenue', href: '/admin/revenue', icon: DollarSign },
    { name: 'Checkouts', href: '/admin/checkouts', icon: ShoppingCart },
    { name: 'Growth', href: '/admin/growth', icon: TrendingUp },
    { name: 'Support', href: '/admin/support', icon: MessageSquare },
    { name: 'Ratings', href: '/admin/ratings', icon: Star },
    { name: 'Global Screening Questions Mapping', href: '/admin/screening-questions', icon: ListChecks },
    { name: 'Blogs', href: '/admin/blogs', icon: BookOpen },
    { name: 'Test reports', href: '/admin/test-reports', icon: FlaskConical },
    { name: 'System Status', href: '/admin/health', icon: Activity },
    { name: 'Payments', href: '/admin/payments', icon: CreditCard },
    { name: 'Settings', href: '/admin/settings', icon: Settings },
  ];

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <div className="admin-compact min-h-screen bg-[#FAFBFC] relative overflow-hidden">
      {/* Ambient background (shared across all admin pages) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(80rem_60rem_at_10%_0%,rgba(99,102,241,0.18)_0,transparent_55%),radial-gradient(70rem_50rem_at_90%_10%,rgba(139,92,246,0.14)_0,transparent_55%),radial-gradient(60rem_50rem_at_50%_100%,rgba(6,182,212,0.10)_0,transparent_60%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.08] [background-image:linear-gradient(to_right,rgba(15,23,42,0.15)_1px,transparent_1px),linear-gradient(to_bottom,rgba(15,23,42,0.15)_1px,transparent_1px)] [background-size:48px_48px]"
      />
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-gray-900/50 backdrop-blur-sm z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed top-0 left-0 h-full w-64 bg-gradient-to-br from-gray-900 to-gray-800 border-r border-gray-700 z-50 transform transition-transform duration-300 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        } lg:translate-x-0`}
      >
        <div className="flex flex-col h-full">
          <div className="flex items-center justify-between px-6 py-5 border-b border-gray-700">
            <Link to="/" className="flex items-center gap-2">
              <img
                src="/logos/android-chrome-192x192.png"
                alt="AutoApply CV"
                className="w-8 h-8 rounded-lg "
                loading="eager"
                decoding="async"
              />
              <div>
                <div className="font-bold text-white">Admin Panel</div>
                <div className="text-xs text-gray-400">AutoApply CV</div>
              </div>
            </Link>
            <button
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden p-2 hover:bg-gray-700 rounded-lg text-gray-400"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="flex-1 px-4 py-6 space-y-1 overflow-y-auto">
            {navigation.map((item) => {
              const isActive =
                item.href === '/admin'
                  ? location.pathname === item.href
                  : location.pathname === item.href || location.pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.name}
                  to={item.href}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl font-medium transition-all duration-200 ${
                    isActive
                      ? 'bg-gradient-to-r from-purple-500 to-pink-500 text-white shadow-lg'
                      : 'text-gray-300 hover:bg-gray-700'
                  }`}
                >
                  <item.icon className="w-5 h-5" />
                  {item.name}
                </Link>
              );
            })}
          </nav>

          <div className="p-4 border-t border-gray-700">
            <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-gray-700/50">
              <img
                src={user?.avatar || 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=400'}
                alt={user?.name}
                className="w-10 h-10 rounded-full border-2 border-purple-400"
              />
              <div className="flex-1">
                <div className="text-sm font-semibold text-white">{user?.name}</div>
                <div className="text-xs text-gray-400">Administrator</div>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="w-full mt-2 flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-red-500/20 text-red-400 hover:text-red-300 transition-colors"
            >
              <LogOut className="w-5 h-5" />
              <span className="font-medium">Logout</span>
            </button>
          </div>
        </div>
      </aside>

      <div className="lg:pl-64 relative z-10">
        <header className="sticky top-0 z-30 bg-white/70 backdrop-blur-xl border-b border-white/60 px-3 py-3 sm:px-6 sm:py-4">
          <div className="flex items-center justify-between gap-1 sm:gap-0">
            <button
              onClick={() => setSidebarOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden p-2 hover:bg-gray-100 rounded-lg shrink-0"
            >
              <Menu className="w-6 h-6" />
            </button>

            <div className="flex-1 min-w-0 max-w-2xl mx-auto px-1 sm:px-4">
              <div className="relative">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search users, jobs, or analytics..."
                  className="w-full pl-12 pr-4 py-2.5 rounded-xl border border-white/60 bg-white/70 backdrop-blur focus:bg-white focus:border-purple-300 focus:ring-4 focus:ring-purple-100 transition-all outline-none shadow-sm"
                />
              </div>
            </div>

            <div className="flex items-center gap-4">
              <button className="relative p-2 hover:bg-gray-100 rounded-lg transition-colors">
                <Bell className="w-6 h-6 text-gray-600" />
                <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full"></span>
              </button>
            </div>
          </div>
        </header>

        <main className="p-3 sm:p-6">
          <div className="mx-auto w-full max-w-7xl">
            <Suspense fallback={<AppLoader />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  );
}
