import { useState, useEffect } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router';
import { motion } from 'motion/react';
import { Mail, Lock, Eye, EyeOff, Sparkles, Shield, Zap, KeyRound, RefreshCcw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { MaintenanceCard, useMaintenance } from '../components/MaintenanceBanner';
import { trackAuthSucceeded, trackFormFailed, trackFormSucceeded, trackGoogleSignInFailed } from 'src/lib/posthog-client';

export default function Login() {
  // ?email= prefills (team invite links).
  const [email, setEmail] = useState(() => (typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('email') || ''));
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [loginMode, setLoginMode] = useState<'password' | 'otp'>('password');

  const [otp, setOtp] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpSuccess, setOtpSuccess] = useState('');

  const navigate = useNavigate();
  // Agency owners land on their team dashboard; everyone else on their own dashboard.
  const goHome = async () => {
    // ?next=/path from a page that sent the visitor to log in (e.g. Agency sign up). Same-site paths only.
    const next = searchParams.get('next') || '';
    if (next.startsWith('/') && !next.startsWith('//')) {
      navigate(next);
      return;
    }
    // The login response says whether this is an agency owner (saved as the signed-in user).
    try {
      const stored = JSON.parse(window.localStorage.getItem('user') || 'null');
      if (stored?.ownsTeam) {
        navigate('/team');
        return;
      }
    } catch {
      // fall back to asking the server
    }
    try {
      const res = await fetch('/api/team/me', { credentials: 'include' });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.data?.hasTeam) {
        navigate('/team');
        return;
      }
    } catch {
      // fall through to the normal dashboard
    }
    navigate('/dashboard');
  };
  const [searchParams] = useSearchParams();
  const { login, refreshUser } = useAuth();
  const maintenance = useMaintenance();

  // Sent here by the home-page resume upload when the resume's email already has an account.
  const existingAccount = searchParams.get('existing') === '1';
  useEffect(() => {
    const prefill = searchParams.get('email');
    if (prefill) setEmail(prefill);
  }, [searchParams]);

  useEffect(() => {
    const err = searchParams.get('error');
    if (err) trackGoogleSignInFailed(err);
    if (err === 'oauth_cancelled') {
      setErrorMessage('Google sign-in was cancelled.');
    } else if (err === 'state_mismatch') {
      setErrorMessage('Session expired. Please try signing in with Google again.');
    } else if (err) {
      setErrorMessage('Unable to sign in with Google. Please try again or use email.');
    }
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMessage('');

    try {
      await login(email, password, 'user');
      trackAuthSucceeded('password', false);
      await goHome();
    } catch (error) {
      trackFormFailed('login', error);
      setErrorMessage(error instanceof Error ? error.message : 'Login failed');
    } finally {
      setIsLoading(false);
    }
  };

  const sendOtp = async () => {
    if (!email.trim()) {
      setErrorMessage('Enter your email first.');
      return;
    }
    try {
      setSendingOtp(true);
      setErrorMessage('');
      setOtpSuccess('');
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, purpose: 'login' }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.message || 'Failed to send OTP');
      setOtpSent(true);
      setOtpSuccess('OTP sent to your email. Enter it below to sign in.');
      trackFormSucceeded('login_otp_request');
    } catch (error) {
      trackFormFailed('login_otp_request', error);
      setErrorMessage(error instanceof Error ? error.message : 'Failed to send OTP');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleOtpLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setOtpSuccess('');

    if (!otpSent) {
      setErrorMessage('Send OTP first.');
      return;
    }
    if (!/^\d{6}$/.test(otp.trim())) {
      setErrorMessage('Enter a valid 6-digit OTP.');
      return;
    }

    try {
      setIsLoading(true);
      const res = await fetch('/api/auth/login-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otp: otp.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.message || 'OTP login failed');
      await refreshUser();
      trackAuthSucceeded('otp', false);
      await goHome();
    } catch (error) {
      trackFormFailed('login_otp', error);
      setErrorMessage(error instanceof Error ? error.message : 'OTP login failed');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="dashboard-compact min-h-screen bg-gradient-to-br from-purple-50 via-white to-blue-50 flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="absolute inset-0 bg-grid-pattern opacity-40"></div>

      <div className="max-w-6xl w-full relative">
        <div className="grid lg:grid-cols-2 gap-12 items-center">
          <motion.div
            className="hidden lg:block"
            initial={{ opacity: 0, x: -30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6 }}
          >
            <Link to="/" className="flex items-center gap-3 mb-8">
              <img
                src="/logos/android-chrome-192x192.png"
                alt="AutoApply CV"
                className="w-12 h-12 rounded-xl"
                loading="eager"
                decoding="async"
              />
              <span className="text-2xl font-bold text-gradient">AutoApply CV</span>
            </Link>

            <h1 className="text-4xl font-bold text-gray-900 mb-4">
              Welcome back to your <span className="text-gradient">career journey</span>
            </h1>

            <p className="text-lg text-gray-600 mb-6">
              Log in to pick up where you left off: your filters, saved answers and applications are waiting.
            </p>

            <div className="space-y-4">
              {[
                { icon: Zap, text: 'Auto apply on LinkedIn Easy Apply, Naukri and Indeed' },
                { icon: Sparkles, text: 'Screening questions answered from your saved answers' },
                { icon: Shield, text: 'Runs in your own browser, at a human pace' },
                { icon: Mail, text: 'Message recruiters on WhatsApp and email' },
                { icon: KeyRound, text: 'Track every application: applied, skipped, failed' },
              ].map((feature, index) => (
                <motion.div
                  key={index}
                  className="flex items-center gap-3"
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.5, delay: 0.3 + index * 0.1 }}
                >
                  <div className="w-10 h-10 rounded-lg gradient-primary flex items-center justify-center shadow-md">
                    <feature.icon className="w-5 h-5 text-white" />
                  </div>
                  <span className="text-gray-700">{feature.text}</span>
                </motion.div>
              ))}
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <div className="glass rounded-3xl shadow-premium-lg p-6 lg:p-7 border-2 border-white">
              {maintenance.active ? (
                <MaintenanceCard />
              ) : (
              <>
              <div className="text-center mb-4">
                <h2 className="text-2xl font-bold text-gray-900">Sign In</h2>
                <p className="mt-1 text-sm text-gray-500">Welcome back. Continue your job search where you left off.</p>
              </div>

              {existingAccount && (
                <div className="mb-6 rounded-xl border border-purple-200 bg-purple-50 px-4 py-3 text-sm text-purple-900">
                  <b>You already have an account.</b> Please log in. Forgot your password? Use the <b>OTP Code</b> tab to log in with a code sent to your email.
                </div>
              )}

              {/* One joined bar: Google | Password | OTP Code */}
              <div className="mb-4 grid grid-cols-3 overflow-hidden rounded-xl border-2 border-gray-200 bg-white text-sm font-semibold">
                <a
                  href="/api/auth/google"
                  className="flex items-center justify-center gap-1.5 py-2 text-gray-700 transition-all hover:bg-gray-50"
                >
                  <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.34 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.98 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                  />
                </svg>
                  <span>Google</span>
                </a>
                <button
                  type="button"
                  onClick={() => { setLoginMode('password'); setErrorMessage(''); setOtpSuccess(''); }}
                  className={`flex items-center justify-center gap-1 border-l-2 border-gray-200 py-2 transition-all ${
                    loginMode === 'password' ? 'bg-purple-600 text-white' : 'text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5" />
                  Password
                </button>
                <button
                  type="button"
                  onClick={() => { setLoginMode('otp'); setErrorMessage(''); setOtpSuccess(''); }}
                  className={`flex items-center justify-center gap-1 border-l-2 border-gray-200 py-2 transition-all ${
                    loginMode === 'otp' ? 'bg-purple-600 text-white' : 'text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  OTP Code
                </button>
              </div>

              {loginMode === 'password' ? (
                <form onSubmit={handleSubmit} className="space-y-3.5">
                  {errorMessage && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                      {errorMessage}
                    </div>
                  )}

                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1">
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full pl-11 pr-4 py-2.5 rounded-xl border-2 border-gray-200 bg-white text-gray-900 placeholder:text-gray-400 focus:border-purple-400 focus:ring-4 focus:ring-purple-100 transition-all outline-none"
                        placeholder="you@example.com"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1">
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full pl-11 pr-11 py-2.5 rounded-xl border-2 border-gray-200 bg-white text-gray-900 placeholder:text-gray-400 focus:border-purple-400 focus:ring-4 focus:ring-purple-100 transition-all outline-none"
                        placeholder="Enter your password"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                      >
                        {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                      </button>
                    </div>
                    <div className="mt-1 text-right">
                      <Link to="/forgot-password" className="text-sm text-purple-600 hover:text-purple-700 font-semibold">
                        Forgot password?
                      </Link>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full btn-premium gradient-primary text-white py-3 rounded-xl font-bold shadow-premium hover:shadow-premium-lg transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isLoading ? 'Signing in...' : 'Sign In'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleOtpLogin} className="space-y-3.5">
                  {errorMessage && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                      {errorMessage}
                    </div>
                  )}
                  {otpSuccess && (
                    <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
                      {otpSuccess}
                    </div>
                  )}

                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1">
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full pl-11 pr-4 py-2.5 rounded-xl border-2 border-gray-200 bg-white text-gray-900 placeholder:text-gray-400 focus:border-purple-400 focus:ring-4 focus:ring-purple-100 transition-all outline-none"
                        placeholder="you@example.com"
                        required
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void sendOtp()}
                    disabled={sendingOtp}
                    className="w-full px-4 py-3 rounded-xl border-2 border-purple-200 bg-purple-50 text-purple-700 font-semibold hover:bg-purple-100 transition-all disabled:opacity-60 inline-flex items-center justify-center gap-2"
                  >
                    <RefreshCcw className="w-4 h-4" />
                    {sendingOtp ? 'Sending OTP...' : otpSent ? 'Resend OTP' : 'Send OTP'}
                  </button>

                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1">
                      OTP Code
                    </label>
                    <div className="relative">
                      <KeyRound className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                      <input
                        type="text"
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
                        placeholder="6-digit code"
                        required
                        className="w-full pl-11 pr-4 py-2.5 rounded-xl border-2 border-gray-200 bg-white text-gray-900 placeholder:text-gray-400 focus:border-purple-400 focus:ring-4 focus:ring-purple-100 transition-all outline-none tracking-[0.3em]"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full btn-premium gradient-primary text-white py-3 rounded-xl font-bold shadow-premium hover:shadow-premium-lg transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isLoading ? 'Signing in...' : 'Sign In with OTP'}
                  </button>
                </form>
              )}

              <p className="text-center text-sm text-gray-600 mt-4">
                Don't have an account?{' '}
                <Link to="/signup" className="text-purple-600 hover:text-purple-700 font-semibold">
                  Sign up for free
                </Link>
              </p>
              </>
              )}


              <div className="text-center mt-2">
                <Link to="/" className="text-sm text-gray-500 hover:text-gray-700">
                  Back to home
                </Link>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
