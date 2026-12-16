import React, { useState, useEffect } from 'react';
import { User } from '../firebase';
import {
  ShieldCheck,
  LogOut,
  KeyRound,
  FileCheck,
  Hash,
  Menu,
  X,
  ChevronRight,
  ChevronLeft,
  Home,
  Layers,
  Sparkles,
  BookOpen,
  Search,
  Megaphone,
  Upload,
  Paperclip,
  UserCheck,
} from 'lucide-react';
import { AdminSession } from './AdminLoginModal';
import { AdmissionNotice } from '../types/admission';

export type NavTab = 'home' | 'selection' | 'spot' | 'spot_admission' | 'guide' | 'admin' | 'oic' | 'oic_spot' | 'verification' | 'rollno';

interface NavbarProps {
  currentUser: User | null;
  isAdmin: boolean;
  adminSession?: AdminSession | null;
  canAccessOicReporting: boolean;
  canAccessOicSpotReporting?: boolean;
  canAccessVerification?: boolean;
  canAccessOicRollNo?: boolean;
  reportingCount?: number;
  oicReportingCount?: number;
  spotReportingCount?: number;
  spotAdmissionCount?: number;
  verifiedCount?: number;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  onOpenTracker: () => void;
  onOpenAdmin: () => void;
  onOpenAdminLogin: () => void;
  onOpenOicReporting: () => void;
  onOpenVerification?: () => void;
  onOpenOicRollNo?: () => void;
  onAdminLogout?: () => void;
  notices?: AdmissionNotice[];
  onOpenNotices?: (noticeId?: string | null, openUpload?: boolean) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentUser,
  isAdmin,
  adminSession,
  canAccessOicReporting,
  canAccessOicSpotReporting = false,
  canAccessVerification = false,
  canAccessOicRollNo = false,
  reportingCount = 0,
  oicReportingCount = 0,
  spotReportingCount = 0,
  spotAdmissionCount = 0,
  verifiedCount = 0,
  activeTab,
  setActiveTab,
  onOpenTracker,
  onAdminLogout,
  notices = [],
  onOpenNotices,
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [noticeIndex, setNoticeIndex] = useState(0);

  const isVO = adminSession?.role === 'Verifying Officer';
  const isRollNo = adminSession?.role === 'OIC roll no';
  const isOicSpot = adminSession?.role === 'OIC spot reporting';

  const sortedNotices = [...notices].sort((a, b) => {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  useEffect(() => {
    if (noticeIndex >= sortedNotices.length && sortedNotices.length > 0) {
      setNoticeIndex(0);
    }
  }, [sortedNotices.length, noticeIndex]);

  useEffect(() => {
    if (!isMenuOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMenuOpen(false);
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMenuOpen]);

  const activeNotice = sortedNotices[noticeIndex] || sortedNotices[0] || null;

  const handleNavigate = (tab: NavTab) => {
    setActiveTab(tab);
    setIsMenuOpen(false);
  };

  const handleOpenStatusTracker = () => {
    setIsMenuOpen(false);
    onOpenTracker();
  };

  const handleOpenNoticeBoard = (noticeId?: string | null, openUpload = false) => {
    setIsMenuOpen(false);
    onOpenNotices?.(noticeId, openUpload);
  };

  const handlePrevNotice = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (sortedNotices.length <= 1) return;
    setNoticeIndex((prev) => (prev - 1 + sortedNotices.length) % sortedNotices.length);
  };

  const handleNextNotice = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (sortedNotices.length <= 1) return;
    setNoticeIndex((prev) => (prev + 1) % sortedNotices.length);
  };

  return (
    <>
      <header className="sticky top-0 z-40 bg-gradient-to-r from-cobalt-950/95 via-cobalt-900/95 to-cobalt-800/95 backdrop-blur-md border-b border-cobalt-500/40 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap md:flex-nowrap items-center justify-between gap-3 sm:gap-4">
          {/* Zone 1: Brand wordmark + Attached Admission Menu trigger below at top-left */}
          <div className="flex flex-col items-start gap-1.5 shrink-0">
            <a
              href="#home"
              onClick={(e) => {
                e.preventDefault();
                setActiveTab('home');
              }}
              className="flex items-center gap-2.5 text-base sm:text-lg font-bold tracking-tight text-snow-50 whitespace-nowrap hover:text-acid-300 transition-colors"
            >
              <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-acid-400 to-acid-500 flex items-center justify-center text-cobalt-950 font-extrabold text-sm shadow-sm">
                PC
              </span>
              <span className="flex flex-col">
                <span className="leading-none font-outfit text-snow-50">Panchayat College</span>
                <span className="text-[10px] tracking-widest text-cobalt-200 font-semibold uppercase mt-0.5">
                  Baragada · UG e-Admission
                </span>
              </span>
            </a>

            <button
              type="button"
              onClick={() => setIsMenuOpen((prev) => !prev)}
              aria-expanded={isMenuOpen}
              aria-controls="admission-slide-menu"
              className={`px-2.5 py-1 rounded-md border text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shadow-sm ${
                isMenuOpen
                  ? 'bg-gradient-to-r from-acid-400 to-acid-500 border-acid-300 text-cobalt-950'
                  : 'bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-acid-400 hover:to-acid-500 hover:text-cobalt-950 hover:border-acid-300 border-cobalt-400/50 text-snow-50'
              }`}
              title="Open Admission Slide Menu"
            >
              <Menu className="w-3.5 h-3.5" />
              <span>Admission Menu</span>
              <ChevronRight className={`w-3 h-3 transition-transform duration-200 ${isMenuOpen ? 'rotate-90' : ''}`} />
            </button>
          </div>

          {/* Zone 2: Live Admission Activity Notices Strip (Replaces old navigation bar beside attached component) */}
          <div className="order-3 md:order-2 w-full md:w-auto md:flex-1 min-w-0 flex items-center gap-2 bg-cobalt-900/80 border border-cobalt-500/40 rounded-xl px-2.5 py-1.5 shadow-inner">
            <button
              type="button"
              onClick={() => handleOpenNoticeBoard(activeNotice?.id, false)}
              className="px-2 py-1 rounded-lg bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1.5 shrink-0 cursor-pointer shadow-xs transition-all"
              title="View all admission notices"
            >
              <Megaphone className="w-3.5 h-3.5 text-cobalt-950" />
              <span>Notices</span>
              {sortedNotices.length > 0 && (
                <span className="px-1.5 py-0.2 rounded bg-cobalt-950 text-acid-400 font-mono text-[10px] tabular-nums">
                  {sortedNotices.length}
                </span>
              )}
            </button>

            {activeNotice ? (
              <button
                type="button"
                onClick={() => handleOpenNoticeBoard(activeNotice.id, false)}
                className="flex-1 min-w-0 text-left flex items-center gap-2 hover:bg-cobalt-800/70 rounded-lg px-2 py-1 transition-colors cursor-pointer"
                title={`Click to read full notice: ${activeNotice.title}`}
              >
                <span
                  className={`hidden sm:inline-block px-1.5 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                    activeNotice.category === 'Urgent'
                      ? 'bg-rose-500 text-white'
                      : 'bg-snow-50 text-cobalt-950'
                  }`}
                >
                  {activeNotice.category}
                </span>
                <span className="text-xs font-semibold text-snow-50 truncate flex-1">
                  {activeNotice.title}
                </span>
                {(activeNotice.attachmentName || activeNotice.attachmentUrl) && (
                  <Paperclip className="w-3.5 h-3.5 text-acid-400 shrink-0" />
                )}
                <span className="hidden xl:inline text-[10px] font-mono text-cobalt-200 shrink-0">
                  {activeNotice.noticeDate}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleOpenNoticeBoard(null, isAdmin)}
                className="flex-1 min-w-0 text-left px-2 py-1 text-xs text-cobalt-200 truncate hover:text-snow-50 transition-colors cursor-pointer"
              >
                No admission notices uploaded yet — schedules & circulars appear here
              </button>
            )}

            {sortedNotices.length > 1 && (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handlePrevNotice}
                  aria-label="Previous notice"
                  className="p-1 rounded-md bg-cobalt-800 hover:bg-cobalt-700 text-snow-50 border border-cobalt-500/40 cursor-pointer transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleNextNotice}
                  aria-label="Next notice"
                  className="p-1 rounded-md bg-cobalt-800 hover:bg-cobalt-700 text-snow-50 border border-cobalt-500/40 cursor-pointer transition-colors"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={() => handleOpenNoticeBoard(null, true)}
                className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer shadow-xs transition-all whitespace-nowrap"
                title="Upload new admission activity notice"
              >
                <Upload className="w-3 h-3 text-cobalt-950" />
                <span className="hidden sm:inline">Upload Notice</span>
              </button>
            )}
          </div>

          {/* Zone 3: session status or quick sign in */}
          <div className="order-2 md:order-3 flex items-center gap-2.5 shrink-0">
            {adminSession || isAdmin ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    if (isAdmin) {
                      setActiveTab('admin');
                    } else if (isRollNo) {
                      setActiveTab('rollno');
                    } else if (isVO) {
                      setActiveTab('verification');
                    } else if (isOicSpot) {
                      setActiveTab('oic_spot');
                    } else if (canAccessOicReporting) {
                      setActiveTab('oic');
                    }
                  }}
                  className={`hidden sm:flex items-center gap-1.5 text-xs font-mono px-3 py-1.5 rounded-lg border transition-all cursor-pointer whitespace-nowrap font-bold ${
                    (isAdmin && activeTab === 'admin') ||
                    (isRollNo && activeTab === 'rollno') ||
                    (isVO && activeTab === 'verification') ||
                    (isOicSpot && activeTab === 'oic_spot') ||
                    (!isAdmin && !isRollNo && !isVO && !isOicSpot && activeTab === 'oic')
                      ? 'bg-gradient-to-r from-acid-400 to-acid-500 border-acid-300 text-cobalt-950'
                      : 'bg-snow-50 text-cobalt-950 border-snow-300 hover:bg-acid-300 hover:border-acid-400'
                  }`}
                  title={
                    isAdmin
                      ? 'View Admin Central Console'
                      : isRollNo
                      ? 'View OIC Roll Number Console'
                      : isVO
                      ? 'View Verification Officer Console'
                      : isOicSpot
                      ? 'View OIC Spot Reporting Console'
                      : 'View OIC Reporting Console'
                  }
                >
                  <span className="truncate max-w-[130px]">
                    {adminSession?.name || adminSession?.adminId || currentUser?.email || 'Officer'}
                  </span>
                </button>

                {onAdminLogout && (
                  <button
                    onClick={onAdminLogout}
                    title="Log out of session"
                    className="p-2 bg-cobalt-700 hover:bg-cobalt-600 active:bg-acid-400 text-snow-50 active:text-cobalt-950 border border-cobalt-400/50 rounded-lg transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                )}
              </div>
            ) : (
              <button
                onClick={() => setActiveTab('admin')}
                className="px-3.5 py-2 text-xs font-bold rounded-lg bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 active:from-acid-500 active:to-acid-600 text-cobalt-950 transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-sm"
              >
                <KeyRound className="w-3.5 h-3.5 text-cobalt-950" />
                <span>Officer Sign In</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Slide-Over Side Menu Backdrop */}
      <div
        aria-hidden={!isMenuOpen}
        onClick={() => setIsMenuOpen(false)}
        className={`fixed inset-0 z-50 bg-cobalt-950/65 backdrop-blur-sm transition-opacity duration-300 ${
          isMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Slide-Over Side Menu Drawer */}
      <aside
        id="admission-slide-menu"
        aria-hidden={!isMenuOpen}
        aria-label="Admission Navigation Menu"
        className={`fixed inset-y-0 left-0 z-50 w-80 max-w-[85vw] flex flex-col bg-gradient-to-b from-snow-50 to-snow-100 border-r border-cobalt-200 shadow-2xl transform transition-transform duration-300 ease-out ${
          isMenuOpen ? 'translate-x-0 pointer-events-auto' : '-translate-x-full pointer-events-none'
        }`}
      >
        {/* Drawer Header (Cobalt Blue Gradient) */}
        <div className="p-5 bg-gradient-to-r from-cobalt-900 via-cobalt-800 to-cobalt-700 border-b border-cobalt-600/40 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-lg bg-gradient-to-br from-acid-400 to-acid-500 flex items-center justify-center text-cobalt-950 font-extrabold text-sm shadow-sm shrink-0">
              PC
            </span>
            <div className="min-w-0">
              <div className="text-sm font-bold text-snow-50 font-outfit truncate">Admission Menu</div>
              <div className="text-[11px] text-cobalt-200 truncate">Panchayat College, Baragada</div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsMenuOpen(false)}
            aria-label="Close Admission Menu"
            className="p-1.5 rounded-lg bg-cobalt-950/50 hover:bg-acid-400 text-snow-50 hover:text-cobalt-950 border border-cobalt-400/40 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Drawer Body (Snow White Navigation List) */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* Group 1: Portal Navigation */}
          <div className="space-y-1.5">
            <div className="px-2 text-[10px] font-mono font-bold uppercase tracking-widest text-cobalt-600">
              Portal Navigation
            </div>

            <button
              type="button"
              onClick={() => handleNavigate('home')}
              className={`w-full text-left px-3 py-2.5 rounded-xl text-xs flex items-center justify-between transition-all cursor-pointer ${
                activeTab === 'home'
                  ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-sm'
                  : 'text-cobalt-900 font-semibold hover:bg-cobalt-50'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Home className={`w-4 h-4 ${activeTab === 'home' ? 'text-cobalt-950' : 'text-cobalt-600'}`} />
                <span>Home Portal</span>
              </span>
              <ChevronRight className={`w-3.5 h-3.5 ${activeTab === 'home' ? 'text-cobalt-950' : 'text-cobalt-400'}`} />
            </button>

            <button
              type="button"
              onClick={() => handleNavigate('selection')}
              className={`w-full text-left px-3 py-2.5 rounded-xl text-xs flex items-center justify-between transition-all cursor-pointer ${
                activeTab === 'selection'
                  ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-sm'
                  : 'text-cobalt-900 font-semibold hover:bg-cobalt-50'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Layers className={`w-4 h-4 ${activeTab === 'selection' ? 'text-cobalt-950' : 'text-cobalt-600'}`} />
                <span>Selection Rounds & Status</span>
              </span>
              <ChevronRight className={`w-3.5 h-3.5 ${activeTab === 'selection' ? 'text-cobalt-950' : 'text-cobalt-400'}`} />
            </button>

            <button
              type="button"
              onClick={() => handleNavigate('spot')}
              className={`w-full text-left px-3 py-2.5 rounded-xl text-xs flex items-center justify-between transition-all cursor-pointer ${
                activeTab === 'spot'
                  ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-sm'
                  : 'text-cobalt-900 font-semibold hover:bg-cobalt-50'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Sparkles className={`w-4 h-4 ${activeTab === 'spot' ? 'text-cobalt-950' : 'text-cobalt-600'}`} />
                <span>Spot & Waiting Lists</span>
              </span>
              <ChevronRight className={`w-3.5 h-3.5 ${activeTab === 'spot' ? 'text-cobalt-950' : 'text-cobalt-400'}`} />
            </button>

            <button
              type="button"
              onClick={() => handleNavigate('spot_admission')}
              className={`w-full text-left px-3 py-2.5 rounded-xl text-xs flex items-center justify-between transition-all cursor-pointer ${
                activeTab === 'spot_admission'
                  ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-sm'
                  : 'text-cobalt-900 font-semibold hover:bg-cobalt-50'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <UserCheck className={`w-4 h-4 ${activeTab === 'spot_admission' ? 'text-cobalt-950' : 'text-cobalt-600'}`} />
                <span>Spot Admission</span>
              </span>
              {spotAdmissionCount > 0 ? (
                <span
                  className={`text-[10px] font-mono font-bold tabular-nums px-2 py-0.5 rounded-md ${
                    activeTab === 'spot_admission'
                      ? 'bg-cobalt-950 text-acid-400'
                      : 'bg-emerald-100 text-emerald-900'
                  }`}
                >
                  {spotAdmissionCount}
                </span>
              ) : (
                <ChevronRight className={`w-3.5 h-3.5 ${activeTab === 'spot_admission' ? 'text-cobalt-950' : 'text-cobalt-400'}`} />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleNavigate('guide')}
              className={`w-full text-left px-3 py-2.5 rounded-xl text-xs flex items-center justify-between transition-all cursor-pointer ${
                activeTab === 'guide'
                  ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-sm'
                  : 'text-cobalt-900 font-semibold hover:bg-cobalt-50'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <BookOpen className={`w-4 h-4 ${activeTab === 'guide' ? 'text-cobalt-950' : 'text-cobalt-600'}`} />
                <span>Admission Guide</span>
              </span>
              <ChevronRight className={`w-3.5 h-3.5 ${activeTab === 'guide' ? 'text-cobalt-950' : 'text-cobalt-400'}`} />
            </button>
          </div>

          {/* Group 2: Student Quick Actions & Notices */}
          <div className="space-y-1.5 pt-3 border-t border-cobalt-200">
            <div className="px-2 text-[10px] font-mono font-bold uppercase tracking-widest text-cobalt-600">
              Applicant Tools & Notices
            </div>

            <button
              type="button"
              onClick={() => handleOpenNoticeBoard(activeNotice?.id, false)}
              className="w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold text-cobalt-950 bg-snow-200 hover:bg-cobalt-50 border border-cobalt-200 flex items-center justify-between transition-all cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Megaphone className="w-4 h-4 text-cobalt-700" />
                <span>Admission Notices Board</span>
              </span>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-acid-400 text-cobalt-950 tabular-nums">
                {sortedNotices.length}
              </span>
            </button>

            <button
              type="button"
              onClick={handleOpenStatusTracker}
              className="w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold text-snow-50 bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-cobalt-700 hover:to-cobalt-600 flex items-center justify-between transition-all shadow-sm cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Search className="w-4 h-4 text-acid-400" />
                <span>Track Barcode & Dossier</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-acid-400" />
            </button>
          </div>

          {/* Group 3: Official Consoles (Only visible to signed-in authorized officers/admins) */}
          {(canAccessVerification || canAccessOicRollNo || canAccessOicReporting || canAccessOicSpotReporting || isAdmin) && (
            <div className="space-y-1.5 pt-3 border-t border-cobalt-200">
              <div className="px-2 text-[10px] font-mono font-bold uppercase tracking-widest text-cobalt-600">
                Official Consoles
              </div>

              {canAccessVerification && (
                <button
                  type="button"
                  onClick={() => handleNavigate('verification')}
                  className={`w-full text-left px-3 py-2.5 rounded-xl text-xs flex items-center justify-between transition-all cursor-pointer ${
                    activeTab === 'verification'
                      ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-sm'
                      : 'text-cobalt-900 font-semibold hover:bg-cobalt-50'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <FileCheck className={`w-4 h-4 ${activeTab === 'verification' ? 'text-cobalt-950' : 'text-cobalt-600'}`} />
                    <span>Verification Console</span>
                  </span>
                  {reportingCount > 0 ? (
                    <span
                      className={`text-[10px] font-mono font-bold tabular-nums px-2 py-0.5 rounded-md ${
                        activeTab === 'verification'
                          ? 'bg-cobalt-950 text-acid-400'
                          : 'bg-cobalt-100 text-cobalt-800'
                      }`}
                    >
                      {reportingCount}
                    </span>
                  ) : (
                    <ChevronRight className={`w-3.5 h-3.5 ${activeTab === 'verification' ? 'text-cobalt-950' : 'text-cobalt-400'}`} />
                  )}
                </button>
              )}

              {canAccessOicRollNo && (
                <button
                  type="button"
                  onClick={() => handleNavigate('rollno')}
                  className={`w-full text-left px-3 py-2.5 rounded-xl text-xs flex items-center justify-between transition-all cursor-pointer ${
                    activeTab === 'rollno'
                      ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-sm'
                      : 'text-cobalt-900 font-semibold hover:bg-cobalt-50'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Hash className={`w-4 h-4 ${activeTab === 'rollno' ? 'text-cobalt-950' : 'text-cobalt-600'}`} />
                    <span>OIC Roll Number Console</span>
                  </span>
                  {verifiedCount > 0 ? (
                    <span
                      className={`text-[10px] font-mono font-bold tabular-nums px-2 py-0.5 rounded-md ${
                        activeTab === 'rollno'
                          ? 'bg-cobalt-950 text-acid-400'
                          : 'bg-cobalt-100 text-cobalt-800'
                      }`}
                    >
                      {verifiedCount}
                    </span>
                  ) : (
                    <ChevronRight className={`w-3.5 h-3.5 ${activeTab === 'rollno' ? 'text-cobalt-950' : 'text-cobalt-400'}`} />
                  )}
                </button>
              )}

              {canAccessOicReporting && (
                <button
                  type="button"
                  onClick={() => handleNavigate('oic')}
                  className={`w-full text-left px-3 py-2.5 rounded-xl text-xs flex items-center justify-between transition-all cursor-pointer ${
                    activeTab === 'oic'
                      ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-sm'
                      : 'text-cobalt-900 font-semibold hover:bg-cobalt-50'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <ShieldCheck className={`w-4 h-4 ${activeTab === 'oic' ? 'text-cobalt-950' : 'text-cobalt-600'}`} />
                    <span>OIC Reporting Console</span>
                  </span>
                  {oicReportingCount > 0 ? (
                    <span
                      className={`text-[10px] font-mono font-bold tabular-nums px-2 py-0.5 rounded-md ${
                        activeTab === 'oic'
                          ? 'bg-cobalt-950 text-acid-400'
                          : 'bg-cobalt-100 text-cobalt-800'
                      }`}
                    >
                      {oicReportingCount}
                    </span>
                  ) : (
                    <ChevronRight className={`w-3.5 h-3.5 ${activeTab === 'oic' ? 'text-cobalt-950' : 'text-cobalt-400'}`} />
                  )}
                </button>
              )}

              {canAccessOicSpotReporting && (
                <button
                  type="button"
                  onClick={() => handleNavigate('oic_spot')}
                  className={`w-full text-left px-3 py-2.5 rounded-xl text-xs flex items-center justify-between transition-all cursor-pointer ${
                    activeTab === 'oic_spot'
                      ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-sm'
                      : 'text-cobalt-900 font-semibold hover:bg-cobalt-50'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Sparkles className={`w-4 h-4 ${activeTab === 'oic_spot' ? 'text-cobalt-950' : 'text-cobalt-600'}`} />
                    <span>OIC Spot Reporting Console</span>
                  </span>
                  {spotReportingCount > 0 ? (
                    <span
                      className={`text-[10px] font-mono font-bold tabular-nums px-2 py-0.5 rounded-md ${
                        activeTab === 'oic_spot'
                          ? 'bg-cobalt-950 text-acid-400'
                          : 'bg-cobalt-100 text-cobalt-800'
                      }`}
                    >
                      {spotReportingCount}
                    </span>
                  ) : (
                    <ChevronRight className={`w-3.5 h-3.5 ${activeTab === 'oic_spot' ? 'text-cobalt-950' : 'text-cobalt-400'}`} />
                  )}
                </button>
              )}

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => handleNavigate('admin')}
                  className={`w-full text-left px-3 py-2.5 rounded-xl text-xs flex items-center justify-between transition-all cursor-pointer ${
                    activeTab === 'admin'
                      ? 'bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950 font-bold shadow-sm'
                      : 'text-cobalt-900 font-semibold hover:bg-cobalt-50'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <ShieldCheck className={`w-4 h-4 ${activeTab === 'admin' ? 'text-cobalt-950' : 'text-cobalt-600'}`} />
                    <span>Admin Control Portal</span>
                  </span>
                  <ChevronRight className={`w-3.5 h-3.5 ${activeTab === 'admin' ? 'text-cobalt-950' : 'text-cobalt-400'}`} />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Drawer Footer */}
        <div className="p-4 bg-snow-200 border-t border-cobalt-200">
          {adminSession || isAdmin ? (
            <div className="space-y-2.5">
              <div className="bg-snow-50 border border-cobalt-200 rounded-xl p-3">
                <div className="text-xs font-bold text-cobalt-950 truncate">
                  {adminSession?.name || adminSession?.adminId || currentUser?.email || 'Officer'}
                </div>
                <div className="text-[11px] font-mono text-cobalt-600 truncate mt-0.5">
                  {adminSession?.role || 'Authorized Staff'} · {adminSession?.desk || 'Admission Desk'}
                </div>
              </div>
              {onAdminLogout && (
                <button
                  type="button"
                  onClick={() => {
                    setIsMenuOpen(false);
                    onAdminLogout();
                  }}
                  className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-cobalt-800 to-cobalt-700 hover:from-cobalt-700 hover:to-cobalt-600 text-snow-50 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-all shadow-sm"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => handleNavigate('admin')}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all shadow-sm"
            >
              <KeyRound className="w-3.5 h-3.5 text-cobalt-950" />
              <span>Officer Sign In</span>
            </button>
          )}
        </div>
      </aside>
    </>
  );
};
