import React, { useState } from 'react';
import { X, Shield, Lock, User, Eye, EyeOff, CheckCircle2, AlertCircle, Sparkles } from 'lucide-react';
import { signInWithGoogle } from '../firebase';
import {
  OfficerRole,
  SUPER_ADMIN_CREDENTIAL,
  getStoredOfficerCredentials,
  verifyOfficerLogin,
} from '../utils/authCredentials';

export interface AdminSession {
  adminId: string;
  name: string;
  role: OfficerRole;
  desk?: string;
  authenticatedAt: string;
}

interface AdminLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess: (session: AdminSession) => void;
}

export const DEFAULT_ADMIN_ID = SUPER_ADMIN_CREDENTIAL.loginId;
export const DEFAULT_ADMIN_PASSWORD = SUPER_ADMIN_CREDENTIAL.password;

export const AdminLoginModal: React.FC<AdminLoginModalProps> = ({
  isOpen,
  onClose,
  onLoginSuccess,
}) => {
  const [adminId, setAdminId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedQuickAccount, setSelectedQuickAccount] = useState<string>('super_admin');

  if (!isOpen) return null;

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
        onClose();
      } else {
        setIsLoading(false);
        setErrorMessage('Invalid ID or Password. Select an OIC set or check admin credentials.');
      }
    }, 300);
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
      localStorage.setItem('pcb_admin_session', JSON.stringify(session));
      onLoginSuccess(session);
      onClose();
    } else if (result.error) {
      setErrorMessage(result.error);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-cobalt-950/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
      <div className="bg-gradient-to-b from-snow-50 to-snow-100 border border-cobalt-200 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden my-auto">
        {/* Header (Cobalt Blue Gradient) */}
        <div className="p-5 border-b border-cobalt-700 flex items-center justify-between bg-gradient-to-r from-cobalt-800 via-cobalt-700 to-cobalt-600 text-snow-50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-acid-400 to-acid-500 border border-acid-300 flex items-center justify-center text-cobalt-950 shadow-sm">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-snow-50 font-outfit">
                Admission Committee & OIC Sign In
              </h2>
              <p className="text-[11px] text-cobalt-100">
                Panchayat College, Baragada · Official Staff Portal
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 bg-cobalt-900/70 hover:bg-cobalt-900 border border-cobalt-400/40 text-snow-50 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4 text-snow-50" />
          </button>
        </div>

        {/* Content Body (Snow White) */}
        <div className="p-6 space-y-5">
          {/* Quick Account Selector */}
          <div className="bg-snow-200 border border-cobalt-200 rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-bold text-cobalt-950 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-cobalt-600" />
                <span>Select Login Set (2 Verifying Officers + 6 OIC Sets)</span>
              </span>
              <span className="text-[10px] text-cobalt-950 bg-acid-400 px-2 py-0.5 rounded font-mono font-bold">
                1-Click Auto-Fill
              </span>
            </div>

            {/* Verifying Officer Section */}
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-cobalt-700 uppercase tracking-wider block">
                Verifying Officers (For Verification Console)
              </span>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => handleQuickSelect('vo_desk_1')}
                  className={`p-2 rounded-lg text-left border transition-all cursor-pointer ${
                    selectedQuickAccount === 'vo_desk_1'
                      ? 'bg-gradient-to-r from-acid-400 to-acid-500 border-acid-600 text-cobalt-950 shadow-sm'
                      : 'bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-cobalt-700 hover:to-cobalt-600 border-cobalt-800 text-snow-50'
                  }`}
                >
                  <div className={`font-bold text-[11px] ${selectedQuickAccount === 'vo_desk_1' ? 'text-cobalt-950' : 'text-snow-50'}`}>
                    VO Set 1 (Science & Comm)
                  </div>
                  <div className={`text-[10px] font-mono mt-0.5 truncate ${selectedQuickAccount === 'vo_desk_1' ? 'text-cobalt-900 font-semibold' : 'text-cobalt-100'}`}>
                    vo.desk1 (Pass: Verify@2026A)
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleQuickSelect('vo_desk_2')}
                  className={`p-2 rounded-lg text-left border transition-all cursor-pointer ${
                    selectedQuickAccount === 'vo_desk_2'
                      ? 'bg-gradient-to-r from-acid-400 to-acid-500 border-acid-600 text-cobalt-950 shadow-sm'
                      : 'bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-cobalt-700 hover:to-cobalt-600 border-cobalt-800 text-snow-50'
                  }`}
                >
                  <div className={`font-bold text-[11px] ${selectedQuickAccount === 'vo_desk_2' ? 'text-cobalt-950' : 'text-snow-50'}`}>
                    VO Set 2 (Arts & Social)
                  </div>
                  <div className={`text-[10px] font-mono mt-0.5 truncate ${selectedQuickAccount === 'vo_desk_2' ? 'text-cobalt-900 font-semibold' : 'text-cobalt-100'}`}>
                    vo.desk2 (Pass: Verify@2026B)
                  </div>
                </button>
              </div>
            </div>

            {/* OIC Roll Number Section */}
            <div className="space-y-1 pt-1">
              <span className="text-[10px] font-bold text-cobalt-700 uppercase tracking-wider block">
                OIC Roll Number Desks
              </span>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => handleQuickSelect('oic_roll_1')}
                  className={`p-2 rounded-lg text-left border transition-all cursor-pointer ${
                    selectedQuickAccount === 'oic_roll_1'
                      ? 'bg-gradient-to-r from-acid-400 to-acid-500 border-acid-600 text-cobalt-950 shadow-sm'
                      : 'bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-cobalt-700 hover:to-cobalt-600 border-cobalt-800 text-snow-50'
                  }`}
                >
                  <div className={`font-bold text-[11px] ${selectedQuickAccount === 'oic_roll_1' ? 'text-cobalt-950' : 'text-snow-50'}`}>
                    OIC Roll No 1 (Science)
                  </div>
                  <div className={`text-[10px] font-mono mt-0.5 truncate ${selectedQuickAccount === 'oic_roll_1' ? 'text-cobalt-900 font-semibold' : 'text-cobalt-100'}`}>
                    oic.rollno1 (RollNo@2026A)
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleQuickSelect('oic_roll_2')}
                  className={`p-2 rounded-lg text-left border transition-all cursor-pointer ${
                    selectedQuickAccount === 'oic_roll_2'
                      ? 'bg-gradient-to-r from-acid-400 to-acid-500 border-acid-600 text-cobalt-950 shadow-sm'
                      : 'bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-cobalt-700 hover:to-cobalt-600 border-cobalt-800 text-snow-50'
                  }`}
                >
                  <div className={`font-bold text-[11px] ${selectedQuickAccount === 'oic_roll_2' ? 'text-cobalt-950' : 'text-snow-50'}`}>
                    OIC Roll No 2 (Arts/Comm)
                  </div>
                  <div className={`text-[10px] font-mono mt-0.5 truncate ${selectedQuickAccount === 'oic_roll_2' ? 'text-cobalt-900 font-semibold' : 'text-cobalt-100'}`}>
                    oic.rollno2 (RollNo@2026B)
                  </div>
                </button>
              </div>
            </div>

            {/* OIC Reporting Section */}
            <div className="space-y-1 pt-1">
              <span className="text-[10px] font-bold text-cobalt-700 uppercase tracking-wider block">
                OIC Reporting Desks
              </span>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => handleQuickSelect('oic_rep_1')}
                  className={`p-2 rounded-lg text-left border transition-all cursor-pointer ${
                    selectedQuickAccount === 'oic_rep_1'
                      ? 'bg-gradient-to-r from-acid-400 to-acid-500 border-acid-600 text-cobalt-950 shadow-sm'
                      : 'bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-cobalt-700 hover:to-cobalt-600 border-cobalt-800 text-snow-50'
                  }`}
                >
                  <div className={`font-bold text-[11px] ${selectedQuickAccount === 'oic_rep_1' ? 'text-cobalt-950' : 'text-snow-50'}`}>
                    Set 1: OIC Reporting (Desk 1)
                  </div>
                  <div className={`text-[10px] font-mono mt-0.5 truncate ${selectedQuickAccount === 'oic_rep_1' ? 'text-cobalt-900 font-semibold' : 'text-cobalt-100'}`}>
                    oic.reporting1 (Report@2026A)
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleQuickSelect('oic_rep_2')}
                  className={`p-2 rounded-lg text-left border transition-all cursor-pointer ${
                    selectedQuickAccount === 'oic_rep_2'
                      ? 'bg-gradient-to-r from-acid-400 to-acid-500 border-acid-600 text-cobalt-950 shadow-sm'
                      : 'bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-cobalt-700 hover:to-cobalt-600 border-cobalt-800 text-snow-50'
                  }`}
                >
                  <div className={`font-bold text-[11px] ${selectedQuickAccount === 'oic_rep_2' ? 'text-cobalt-950' : 'text-snow-50'}`}>
                    Set 2: OIC Reporting (Desk 2)
                  </div>
                  <div className={`text-[10px] font-mono mt-0.5 truncate ${selectedQuickAccount === 'oic_rep_2' ? 'text-cobalt-900 font-semibold' : 'text-cobalt-100'}`}>
                    oic.reporting2 (Report@2026B)
                  </div>
                </button>
              </div>
            </div>

            {/* OIC Spot Reporting Section */}
            <div className="space-y-1 pt-1">
              <span className="text-[10px] font-bold text-cobalt-700 uppercase tracking-wider block">
                OIC Spot Reporting Desks
              </span>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => handleQuickSelect('oic_spot_1')}
                  className={`p-2 rounded-lg text-left border transition-all cursor-pointer ${
                    selectedQuickAccount === 'oic_spot_1'
                      ? 'bg-gradient-to-r from-acid-400 to-acid-500 border-acid-600 text-cobalt-950 shadow-sm'
                      : 'bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-cobalt-700 hover:to-cobalt-600 border-cobalt-800 text-snow-50'
                  }`}
                >
                  <div className={`font-bold text-[11px] ${selectedQuickAccount === 'oic_spot_1' ? 'text-cobalt-950' : 'text-snow-50'}`}>
                    OIC Spot 1 (Sci &amp; Comm)
                  </div>
                  <div className={`text-[10px] font-mono mt-0.5 truncate ${selectedQuickAccount === 'oic_spot_1' ? 'text-cobalt-900 font-semibold' : 'text-cobalt-100'}`}>
                    oic.spot1 (Pass: Spot@2026A)
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleQuickSelect('oic_spot_2')}
                  className={`p-2 rounded-lg text-left border transition-all cursor-pointer ${
                    selectedQuickAccount === 'oic_spot_2'
                      ? 'bg-gradient-to-r from-acid-400 to-acid-500 border-acid-600 text-cobalt-950 shadow-sm'
                      : 'bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-cobalt-700 hover:to-cobalt-600 border-cobalt-800 text-snow-50'
                  }`}
                >
                  <div className={`font-bold text-[11px] ${selectedQuickAccount === 'oic_spot_2' ? 'text-cobalt-950' : 'text-snow-50'}`}>
                    OIC Spot 2 (Arts &amp; SF)
                  </div>
                  <div className={`text-[10px] font-mono mt-0.5 truncate ${selectedQuickAccount === 'oic_spot_2' ? 'text-cobalt-900 font-semibold' : 'text-cobalt-100'}`}>
                    oic.spot2 (Pass: Spot@2026B)
                  </div>
                </button>
              </div>
            </div>

            {/* Super Admin option */}
            <div className="pt-2 flex items-center justify-between text-xs border-t border-cobalt-200">
              <button
                type="button"
                onClick={() => handleQuickSelect('super_admin')}
                className={`text-[11px] font-mono px-3 py-1.5 rounded-lg border transition-all cursor-pointer ${
                  selectedQuickAccount === 'super_admin'
                    ? 'bg-gradient-to-r from-acid-400 to-acid-500 border-acid-600 text-cobalt-950 font-bold shadow-sm'
                    : 'bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-cobalt-700 hover:to-cobalt-600 border-cobalt-800 text-snow-50 font-semibold'
                }`}
              >
                Super Admin Account (admin / Panchayat@2026)
              </button>
            </div>
          </div>

          {errorMessage && (
            <div className="bg-rose-50 border border-rose-300 rounded-xl p-3 flex items-center gap-2 text-xs text-rose-800 font-medium">
              <AlertCircle className="w-4 h-4 text-rose-700 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Login Form */}
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="text-xs font-bold text-cobalt-950 block mb-1.5">
                Staff / Officer ID
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-cobalt-600 absolute left-3 top-3" />
                <input
                  type="text"
                  required
                  value={adminId}
                  onChange={(e) => setAdminId(e.target.value)}
                  placeholder="e.g. oic.reporting1@panchayatcollege.ac.in"
                  className="w-full bg-snow-50 border border-cobalt-200 rounded-xl pl-9 pr-4 py-2.5 text-xs text-cobalt-950 placeholder-cobalt-400 focus:outline-none focus:border-cobalt-600 focus:ring-2 focus:ring-acid-400/50 font-mono"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-cobalt-950 block mb-1.5">
                Security Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-cobalt-600 absolute left-3 top-3" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full bg-snow-50 border border-cobalt-200 rounded-xl pl-9 pr-10 py-2.5 text-xs text-cobalt-950 placeholder-cobalt-400 focus:outline-none focus:border-cobalt-600 focus:ring-2 focus:ring-acid-400/50 font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-3 text-cobalt-600 hover:text-cobalt-950 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2.5 px-4 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 font-bold rounded-xl text-xs transition-all shadow-md disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer mt-2"
            >
              <CheckCircle2 className="w-4 h-4 text-cobalt-950" />
              <span>{isLoading ? 'Verifying Account...' : 'Sign In as Admission Officer'}</span>
            </button>
          </form>

          {/* Divider */}
          <div className="relative my-3">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-cobalt-200" />
            </div>
            <div className="relative flex justify-center text-[10px] uppercase font-mono tracking-wider">
              <span className="bg-snow-50 px-2 text-cobalt-700 font-semibold">Or use Admin Google Account</span>
            </div>
          </div>

          {/* Google Sign-in alternative */}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={isLoading}
            className="w-full py-2.5 px-4 bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-cobalt-700 hover:to-cobalt-600 text-snow-50 font-semibold rounded-xl text-xs transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
            </svg>
            <span>Sign In with Committee Google Email</span>
          </button>
        </div>

        {/* Footer info */}
        <div className="p-3 bg-snow-200 border-t border-cobalt-200 text-center text-[10px] text-cobalt-700 font-medium">
          Admin and OIC credentials can be edited in the Admin Console under &quot;Officer Credentials&quot;.
        </div>
      </div>
    </div>
  );
};
