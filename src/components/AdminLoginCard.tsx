import React, { useState } from 'react';
import { Shield, Lock, User, Eye, EyeOff, Sparkles, KeyRound, ArrowRight } from 'lucide-react';
import { signInWithGoogle } from '../firebase';
import {
  SUPER_ADMIN_CREDENTIAL,
  getStoredOfficerCredentials,
  verifyOfficerLogin,
} from '../utils/authCredentials';
import { AdminSession } from './AdminLoginModal';

interface AdminLoginCardProps {
  onLoginSuccess: (session: AdminSession) => void;
  onBackHome?: () => void;
}

export const AdminLoginCard: React.FC<AdminLoginCardProps> = ({
  onLoginSuccess,
  onBackHome,
}) => {
  const [adminId, setAdminId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedQuickAccount, setSelectedQuickAccount] = useState<string>('super_admin');

  const officerCreds = getStoredOfficerCredentials();

  const handleQuickSelect = (key: string) => {
    setSelectedQuickAccount(key);
    setErrorMessage(null);

    if (key === 'super_admin') {
      setAdminId(SUPER_ADMIN_CREDENTIAL.loginId);
      setPassword(SUPER_ADMIN_CREDENTIAL.password);
    } else {
      const match = officerCreds.find((c) => c.id === key);
      if (match) {
        setAdminId(match.loginId);
        setPassword(match.password);
      }
    }
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setIsLoading(true);

    setTimeout(() => {
      const matched = verifyOfficerLogin(adminId, password);
      if (matched) {
        const session: AdminSession = {
          adminId: matched.loginId,
          name: matched.officerName,
          role: matched.role,
          desk: matched.desk,
          authenticatedAt: new Date().toISOString(),
        };
        try {
          localStorage.setItem('pcb_admin_session', JSON.stringify(session));
        } catch {
          // ignore
        }
        setIsLoading(false);
        onLoginSuccess(session);
      } else {
        setIsLoading(false);
        setErrorMessage('Invalid ID or Password. Select an OIC set or check admin credentials.');
      }
    }, 200);
  };

  const handleGoogleSignIn = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    const result = await signInWithGoogle();
    setIsLoading(false);
    if (result.user) {
      const session: AdminSession = {
        adminId: result.user.email || 'google_admin',
        name: result.user.displayName || 'Authorized Officer',
        role: 'Super Admin',
        desk: 'Central Committee',
        authenticatedAt: new Date().toISOString(),
      };
      try {
        localStorage.setItem('pcb_admin_session', JSON.stringify(session));
      } catch {
        // ignore
      }
      onLoginSuccess(session);
    } else if (result.error) {
      setErrorMessage(result.error);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {onBackHome && (
        <div className="flex items-center justify-between border-b border-cobalt-500/40 pb-3">
          <button
            onClick={onBackHome}
            className="px-3.5 py-2 rounded-lg bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-cobalt-700 hover:to-cobalt-600 text-snow-50 border border-cobalt-400/40 text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm cursor-pointer"
          >
            Back to Home
          </button>
          <span className="text-xs text-snow-100 font-mono font-semibold">Official Admission Committee Access</span>
        </div>
      )}

      <div className="bg-gradient-to-b from-snow-50 to-snow-100 border border-cobalt-200 rounded-2xl shadow-xl overflow-hidden">
        {/* Header banner (Cobalt Blue Gradient) */}
        <div className="p-6 border-b border-cobalt-700 flex items-center justify-between bg-gradient-to-r from-cobalt-800 via-cobalt-700 to-cobalt-600 text-snow-50">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-acid-400 to-acid-500 border border-acid-300 flex items-center justify-center text-cobalt-950 shadow-sm">
              <Shield className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-snow-50 font-outfit">
                Admission Committee & OIC Sign In
              </h2>
              <p className="text-xs text-cobalt-100">
                Panchayat College, Baragada · SAMS Central Administration & Officer Desk
              </p>
            </div>
          </div>
        </div>

        {/* Body (Snow White) */}
        <div className="p-6 sm:p-8 space-y-6">
          {/* Quick Select sets */}
          <div className="bg-snow-200 border border-cobalt-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-bold text-cobalt-950 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-cobalt-600" />
                <span>Select Login Set (2 Verifying Officers + 4 OIC Sets)</span>
              </span>
              <span className="text-[10px] text-cobalt-950 bg-acid-400 px-2 py-0.5 rounded font-mono font-bold">
                1-Click Auto-Fill
              </span>
            </div>

            {/* Verifying Officer Section */}
            <div className="space-y-1.5">
              <span className="text-[10px] font-bold text-cobalt-700 uppercase tracking-wider block">
                Verifying Officers (Verification Officer Console)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => handleQuickSelect('vo_desk_1')}
                  className={`p-2.5 rounded-lg text-left border transition-all cursor-pointer ${
                    selectedQuickAccount === 'vo_desk_1'
                      ? 'bg-gradient-to-r from-acid-400 to-acid-500 border-acid-600 text-cobalt-950 shadow-sm'
                      : 'bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-cobalt-700 hover:to-cobalt-600 border-cobalt-800 text-snow-50'
                  }`}
                >
                  <div className={`font-bold text-xs ${selectedQuickAccount === 'vo_desk_1' ? 'text-cobalt-950' : 'text-snow-50'}`}>
                    VO Set 1 (Science & Comm)
                  </div>
                  <div className={`text-[11px] font-mono mt-0.5 ${selectedQuickAccount === 'vo_desk_1' ? 'text-cobalt-900 font-semibold' : 'text-cobalt-100'}`}>
                    vo.desk1 (Pass: Verify@2026A)
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleQuickSelect('vo_desk_2')}
                  className={`p-2.5 rounded-lg text-left border transition-all cursor-pointer ${
                    selectedQuickAccount === 'vo_desk_2'
                      ? 'bg-gradient-to-r from-acid-400 to-acid-500 border-acid-600 text-cobalt-950 shadow-sm'
                      : 'bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-cobalt-700 hover:to-cobalt-600 border-cobalt-800 text-snow-50'
                  }`}
                >
                  <div className={`font-bold text-xs ${selectedQuickAccount === 'vo_desk_2' ? 'text-cobalt-950' : 'text-snow-50'}`}>
                    VO Set 2 (Arts & Social)
                  </div>
                  <div className={`text-[11px] font-mono mt-0.5 ${selectedQuickAccount === 'vo_desk_2' ? 'text-cobalt-900 font-semibold' : 'text-cobalt-100'}`}>
                    vo.desk2 (Pass: Verify@2026B)
                  </div>
                </button>
              </div>
            </div>

            {/* OIC Roll Number Section */}
            <div className="space-y-1.5 pt-2 border-t border-cobalt-200">
              <span className="text-[10px] font-bold text-cobalt-700 uppercase tracking-wider block">
                OIC Roll Number Desks (Roll Number Allotment & Confirmation)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => handleQuickSelect('oic_roll_1')}
                  className={`p-2.5 rounded-lg text-left border transition-all cursor-pointer ${
                    selectedQuickAccount === 'oic_roll_1'
                      ? 'bg-gradient-to-r from-acid-400 to-acid-500 border-acid-600 text-cobalt-950 shadow-sm'
                      : 'bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-cobalt-700 hover:to-cobalt-600 border-cobalt-800 text-snow-50'
                  }`}
                >
                  <div className={`font-bold text-xs ${selectedQuickAccount === 'oic_roll_1' ? 'text-cobalt-950' : 'text-snow-50'}`}>
                    OIC Roll No 1 (Science)
                  </div>
                  <div className={`text-[11px] font-mono mt-0.5 ${selectedQuickAccount === 'oic_roll_1' ? 'text-cobalt-900 font-semibold' : 'text-cobalt-100'}`}>
                    oic.rollno1 (RollNo@2026A)
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleQuickSelect('oic_roll_2')}
                  className={`p-2.5 rounded-lg text-left border transition-all cursor-pointer ${
                    selectedQuickAccount === 'oic_roll_2'
                      ? 'bg-gradient-to-r from-acid-400 to-acid-500 border-acid-600 text-cobalt-950 shadow-sm'
                      : 'bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-cobalt-700 hover:to-cobalt-600 border-cobalt-800 text-snow-50'
                  }`}
                >
                  <div className={`font-bold text-xs ${selectedQuickAccount === 'oic_roll_2' ? 'text-cobalt-950' : 'text-snow-50'}`}>
                    OIC Roll No 2 (Arts/Comm)
                  </div>
                  <div className={`text-[11px] font-mono mt-0.5 ${selectedQuickAccount === 'oic_roll_2' ? 'text-cobalt-900 font-semibold' : 'text-cobalt-100'}`}>
                    oic.rollno2 (RollNo@2026B)
                  </div>
                </button>
              </div>
            </div>

            {/* OIC Reporting & Admin Section */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs pt-2 border-t border-cobalt-200">
              <button
                type="button"
                onClick={() => handleQuickSelect('super_admin')}
                className={`p-2.5 rounded-lg text-left border transition-all cursor-pointer ${
                  selectedQuickAccount === 'super_admin'
                    ? 'bg-gradient-to-r from-acid-400 to-acid-500 border-acid-600 text-cobalt-950 shadow-sm'
                    : 'bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-cobalt-700 hover:to-cobalt-600 border-cobalt-800 text-snow-50'
                }`}
              >
                <div className={`font-bold text-[11px] ${selectedQuickAccount === 'super_admin' ? 'text-cobalt-950' : 'text-snow-50'}`}>
                  Central Super Admin
                </div>
                <div className={`text-[10px] font-mono mt-0.5 ${selectedQuickAccount === 'super_admin' ? 'text-cobalt-900 font-semibold' : 'text-cobalt-100'}`}>
                  admin (Panchayat@2026)
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleQuickSelect('oic_rep_1')}
                className={`p-2.5 rounded-lg text-left border transition-all cursor-pointer ${
                  selectedQuickAccount === 'oic_rep_1'
                    ? 'bg-gradient-to-r from-acid-400 to-acid-500 border-acid-600 text-cobalt-950 shadow-sm'
                    : 'bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-cobalt-700 hover:to-cobalt-600 border-cobalt-800 text-snow-50'
                }`}
              >
                <div className={`font-bold text-[11px] ${selectedQuickAccount === 'oic_rep_1' ? 'text-cobalt-950' : 'text-snow-50'}`}>
                  OIC Reporting 1
                </div>
                <div className={`text-[10px] font-mono mt-0.5 ${selectedQuickAccount === 'oic_rep_1' ? 'text-cobalt-900 font-semibold' : 'text-cobalt-100'}`}>
                  oic.reporting1
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleQuickSelect('oic_rep_2')}
                className={`p-2.5 rounded-lg text-left border transition-all cursor-pointer ${
                  selectedQuickAccount === 'oic_rep_2'
                    ? 'bg-gradient-to-r from-acid-400 to-acid-500 border-acid-600 text-cobalt-950 shadow-sm'
                    : 'bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-cobalt-700 hover:to-cobalt-600 border-cobalt-800 text-snow-50'
                }`}
              >
                <div className={`font-bold text-[11px] ${selectedQuickAccount === 'oic_rep_2' ? 'text-cobalt-950' : 'text-snow-50'}`}>
                  OIC Reporting 2
                </div>
                <div className={`text-[10px] font-mono mt-0.5 ${selectedQuickAccount === 'oic_rep_2' ? 'text-cobalt-900 font-semibold' : 'text-cobalt-100'}`}>
                  oic.reporting2
                </div>
              </button>
            </div>
          </div>

          {/* Form */}
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="text-xs font-bold text-cobalt-950 block mb-1.5">
                Staff Login ID / Email
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-cobalt-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  required
                  value={adminId}
                  onChange={(e) => setAdminId(e.target.value)}
                  placeholder="e.g. admin or oic.reporting1"
                  className="w-full bg-snow-50 border border-cobalt-200 rounded-xl pl-10 pr-4 py-2.5 text-sm text-cobalt-950 placeholder-cobalt-400 focus:outline-none focus:border-cobalt-600 focus:ring-2 focus:ring-acid-400/50 font-mono"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-cobalt-950 block mb-1.5">
                Security Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-cobalt-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your security password"
                  className="w-full bg-snow-50 border border-cobalt-200 rounded-xl pl-10 pr-10 py-2.5 text-sm text-cobalt-950 placeholder-cobalt-400 focus:outline-none focus:border-cobalt-600 focus:ring-2 focus:ring-acid-400/50 font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-cobalt-600 hover:text-cobalt-950 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {errorMessage && (
              <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl text-xs text-rose-800 font-medium">
                {errorMessage}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 font-bold rounded-xl text-sm transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <KeyRound className="w-4 h-4 text-cobalt-950" />
              <span>{isLoading ? 'Verifying Credentials...' : 'Sign In to Official Console'}</span>
              <ArrowRight className="w-4 h-4 text-cobalt-950" />
            </button>
          </form>

          {/* Google Sign in */}
          <div className="pt-4 border-t border-cobalt-200 text-center">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isLoading}
              className="w-full py-2.5 px-4 bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-cobalt-700 hover:to-cobalt-600 text-snow-50 rounded-xl text-xs font-semibold transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Sign in with College Google Account (@panchayatcollege.ac.in)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
