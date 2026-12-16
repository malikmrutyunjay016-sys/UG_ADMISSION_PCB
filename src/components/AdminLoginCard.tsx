import React, { useState } from 'react';
import {
  Shield,
  ShieldCheck,
  FileCheck,
  Hash,
  Lock,
  User,
  Eye,
  EyeOff,
  KeyRound,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { OfficerCredential, OfficerRole, verifyOfficerLogin } from '../utils/authCredentials';
import { AdminSession } from './AdminLoginModal';

interface AdminLoginCardProps {
  onLoginSuccess: (session: AdminSession) => void;
  onBackHome?: () => void;
  defaultRole?: OfficerRole;
  officerCredentials?: OfficerCredential[];
}

const ADMISSION_ROLES: {
  role: OfficerRole;
  label: string;
  description: string;
  placeholder: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    role: 'Super Admin',
    label: 'Admin',
    description: 'Central Control, Merit Upload & Notices',
    placeholder: 'e.g. admin or admin@panchayatcollege.ac.in',
    icon: Shield,
  },
  {
    role: 'Verifying Officer',
    label: 'Verifying Officer',
    description: 'Physical Document Scrutiny Desk',
    placeholder: 'e.g. vo.desk1 or vo.desk1@panchayatcollege.ac.in',
    icon: FileCheck,
  },
  {
    role: 'OIC reporting',
    label: 'OIC Reporting',
    description: 'Daily Token & Reporting Verification',
    placeholder: 'e.g. oic.reporting1 or oic.reporting1@panchayatcollege.ac.in',
    icon: ShieldCheck,
  },
  {
    role: 'OIC spot reporting',
    label: 'OIC Spot Reporting',
    description: 'Spot Merit & Waiting Rank Desk',
    placeholder: 'e.g. oic.spot1 or oic.spot1@panchayatcollege.ac.in',
    icon: Sparkles,
  },
  {
    role: 'OIC roll no',
    label: 'OIC Roll No',
    description: 'Class Roll Number Allotment',
    placeholder: 'e.g. oic.rollno1 or oic.rollno1@panchayatcollege.ac.in',
    icon: Hash,
  },
];

export const AdminLoginCard: React.FC<AdminLoginCardProps> = ({
  onLoginSuccess,
  onBackHome,
  defaultRole = 'Super Admin',
  officerCredentials,
}) => {
  const [selectedRole, setSelectedRole] = useState<OfficerRole>(defaultRole);
  const [adminId, setAdminId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const activeRoleMeta =
    ADMISSION_ROLES.find((r) => r.role === selectedRole) || ADMISSION_ROLES[0];

  const handleSelectRole = (role: OfficerRole) => {
    setSelectedRole(role);
    setErrorMessage(null);
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setIsLoading(true);

    setTimeout(() => {
      const matched = verifyOfficerLogin(adminId, password, officerCredentials);
      if (matched) {
        if (matched.role !== selectedRole) {
          const matchedMeta = ADMISSION_ROLES.find((r) => r.role === matched.role);
          setIsLoading(false);
          setErrorMessage(
            `These credentials belong to "${matchedMeta?.label || matched.role}". Please select the matching admission role above.`
          );
          return;
        }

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
        setErrorMessage(`Invalid Login ID or Security Password for ${activeRoleMeta.label}.`);
      }
    }, 200);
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
          {/* Admission Role Selector */}
          <div className="bg-snow-200 border border-cobalt-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-bold text-cobalt-950 uppercase tracking-wider">
                Choose Admission Role
              </span>
              <span className="text-[10px] text-cobalt-950 bg-acid-400 px-2 py-0.5 rounded font-mono font-bold">
                Selected: {activeRoleMeta.label}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {ADMISSION_ROLES.map((item) => {
                const IconComponent = item.icon;
                const isSelected = selectedRole === item.role;
                return (
                  <button
                    key={item.role}
                    type="button"
                    onClick={() => handleSelectRole(item.role)}
                    aria-pressed={isSelected}
                    className={`p-3 rounded-xl text-left border transition-all cursor-pointer flex items-start gap-2.5 ${
                      isSelected
                        ? 'bg-gradient-to-r from-acid-400 to-acid-500 border-acid-600 text-cobalt-950 shadow-sm'
                        : 'bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-cobalt-700 hover:to-cobalt-600 border-cobalt-800 text-snow-50'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-cobalt-950 text-acid-400'
                          : 'bg-cobalt-900/70 text-acid-400 border border-cobalt-500/40'
                      }`}
                    >
                      <IconComponent className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className={`font-bold text-xs ${isSelected ? 'text-cobalt-950' : 'text-snow-50'}`}>
                        {item.label}
                      </div>
                      <div className={`text-[11px] mt-0.5 ${isSelected ? 'text-cobalt-900 font-medium' : 'text-cobalt-100'}`}>
                        {item.description}
                      </div>
                    </div>
                  </button>
                );
              })}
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
                  placeholder={activeRoleMeta.placeholder}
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
              <span>{isLoading ? 'Verifying Credentials...' : `Sign In as ${activeRoleMeta.label}`}</span>
              <ArrowRight className="w-4 h-4 text-cobalt-950" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
