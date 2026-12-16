import React from 'react';
import { ExternalLink } from 'lucide-react';
import type { NavTab } from './Navbar';

interface FooterProps {
  activeTab: NavTab;
  onNavigate: (tab: NavTab) => void;
  isAdmin?: boolean;
  canAccessVerification?: boolean;
  canAccessOicRollNo?: boolean;
  canAccessOicReporting?: boolean;
  canAccessOicSpotReporting?: boolean;
}

export const Footer: React.FC<FooterProps> = ({
  activeTab,
  onNavigate,
  isAdmin = false,
  canAccessVerification = false,
  canAccessOicRollNo = false,
  canAccessOicReporting = false,
  canAccessOicSpotReporting = false,
}) => {
  const hasOfficialConsoleAccess =
    canAccessVerification ||
    canAccessOicRollNo ||
    canAccessOicReporting ||
    canAccessOicSpotReporting ||
    isAdmin;

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, tab: NavTab) => {
    e.preventDefault();
    onNavigate(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const linkClass = (tab: NavTab) =>
    `inline-flex items-center text-xs transition-colors py-1 w-fit whitespace-nowrap ${
      activeTab === tab
        ? 'font-bold text-cobalt-950 underline decoration-acid-500 decoration-2 underline-offset-4'
        : 'font-medium text-cobalt-800 hover:text-cobalt-950 hover:underline decoration-cobalt-400 underline-offset-4'
    }`;

  return (
    <footer className="relative mt-16 border-t border-cobalt-900/20 bg-gradient-to-b from-snow-50 via-snow-100 to-cobalt-50 text-cobalt-950 overflow-hidden">
      {/* Subtle watercolor wash layers */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-75 bg-[radial-gradient(ellipse_55%_80%_at_12%_15%,rgba(189,212,255,0.38),transparent_70%),radial-gradient(ellipse_45%_75%_at_88%_85%,rgba(232,255,148,0.28),transparent_72%)]"
      />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-8">
        {/* Top Multi-Column Ink & Wash Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 pb-10 border-b border-cobalt-900/15">
          {/* Column 1: Institution Identity */}
          <div
            className={`space-y-3 ${
              hasOfficialConsoleAccess ? 'sm:col-span-2 lg:col-span-4' : 'sm:col-span-2 lg:col-span-6'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg border border-cobalt-900/25 bg-cobalt-50/80 flex items-center justify-center font-outfit font-extrabold text-sm text-cobalt-950 shrink-0">
                PC
              </div>
              <div>
                <h2 className="text-base font-bold font-outfit tracking-tight text-cobalt-950">
                  Panchayat College, Baragada
                </h2>
                <div className="text-[11px] font-medium text-cobalt-700">
                  Odisha · Undergraduate e-Admission Portal
                </div>
              </div>
            </div>

            <p className="text-xs text-cobalt-800 leading-relaxed max-w-md pt-1">
              Affiliated to Sambalpur University · Accredited by NAAC · Department of Higher Education (DHE), Government of Odisha.
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-cobalt-700 font-medium">
              <span>Academic Session 2026–27</span>
              <span aria-hidden="true" className="text-cobalt-400">·</span>
              <span>SAMS Odisha UG Admission</span>
            </div>
          </div>

          {/* Column 2: Portal Navigation */}
          <div className="lg:col-span-3">
            <h3 className="text-xs font-bold font-outfit tracking-wide text-cobalt-950 pb-2.5 mb-3 border-b border-cobalt-900/15">
              Portal Navigation
            </h3>
            <nav aria-label="Footer Portal Navigation" className="flex flex-col space-y-1.5">
              <a href="#home" onClick={(e) => handleNavClick(e, 'home')} className={linkClass('home')}>
                Home Portal
              </a>
              <a href="#selection" onClick={(e) => handleNavClick(e, 'selection')} className={linkClass('selection')}>
                Selection Rounds &amp; Status
              </a>
              <a href="#spot" onClick={(e) => handleNavClick(e, 'spot')} className={linkClass('spot')}>
                Spot &amp; Waiting Lists
              </a>
              <a
                href="#spot_admission"
                onClick={(e) => handleNavClick(e, 'spot_admission')}
                className={linkClass('spot_admission')}
              >
                Spot Admission
              </a>
              <a href="#guide" onClick={(e) => handleNavClick(e, 'guide')} className={linkClass('guide')}>
                Admission Guide
              </a>
            </nav>
          </div>

          {/* Column 3: Official Consoles (Admin & Respective OIC only) */}
          {hasOfficialConsoleAccess && (
            <div className="lg:col-span-3">
              <h3 className="text-xs font-bold font-outfit tracking-wide text-cobalt-950 pb-2.5 mb-3 border-b border-cobalt-900/15">
                Official Consoles
              </h3>
              <nav aria-label="Footer Official Consoles" className="flex flex-col space-y-1.5">
                {canAccessVerification && (
                  <a
                    href="#verification"
                    onClick={(e) => handleNavClick(e, 'verification')}
                    className={linkClass('verification')}
                  >
                    Verification Console
                  </a>
                )}
                {canAccessOicRollNo && (
                  <a
                    href="#rollno"
                    onClick={(e) => handleNavClick(e, 'rollno')}
                    className={linkClass('rollno')}
                  >
                    OIC Roll Number Console
                  </a>
                )}
                {canAccessOicReporting && (
                  <a
                    href="#oic"
                    onClick={(e) => handleNavClick(e, 'oic')}
                    className={linkClass('oic')}
                  >
                    OIC Reporting Console
                  </a>
                )}
                {canAccessOicSpotReporting && (
                  <a
                    href="#oic_spot"
                    onClick={(e) => handleNavClick(e, 'oic_spot')}
                    className={linkClass('oic_spot')}
                  >
                    OIC Spot Reporting Console
                  </a>
                )}
                {isAdmin && (
                  <a
                    href="#admin"
                    onClick={(e) => handleNavClick(e, 'admin')}
                    className={linkClass('admin')}
                  >
                    Admin Control Portal
                  </a>
                )}
              </nav>
            </div>
          )}

          {/* Column 4 (or 3 for public): Official Reference */}
          <div className={hasOfficialConsoleAccess ? 'lg:col-span-2' : 'lg:col-span-3'}>
            <h3 className="text-xs font-bold font-outfit tracking-wide text-cobalt-950 pb-2.5 mb-3 border-b border-cobalt-900/15">
              Official Resources
            </h3>
            <div className="flex flex-col space-y-2 text-xs">
              <a
                href="https://samsodisha.gov.in"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-cobalt-800 hover:text-cobalt-950 hover:underline decoration-cobalt-400 underline-offset-4 py-1 w-fit whitespace-nowrap transition-colors"
              >
                <span>SAMS Odisha Portal</span>
                <ExternalLink className="w-3 h-3 text-cobalt-600 shrink-0" />
              </a>
              <span className="text-cobalt-700 py-0.5">
                Baragada - 768028, Odisha
              </span>
            </div>
          </div>
        </div>

        {/* Bottom Hairline Attribution Row */}
        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-cobalt-700">
          <span>
            Panchayat College, Baragada · Student Academic Management System (SAMS) Admission Desk
          </span>
          <span className="font-medium text-cobalt-900">
            Academic Session 2026–27
          </span>
        </div>
      </div>
    </footer>
  );
};


