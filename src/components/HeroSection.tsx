import React, { useState } from 'react';
import { Search, ArrowRight } from 'lucide-react';

interface HeroSectionProps {
  onSearchBarcode: (query: string) => void;
  onSelectTab: (tab: 'home' | 'selection' | 'spot' | 'guide') => void;
  onOpenTracker: () => void;
  onOpenAdmin: () => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  onSearchBarcode,
}) => {
  const [searchInput, setSearchInput] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchInput.trim()) {
      onSearchBarcode(searchInput.trim());
    }
  };

  return (
    <div className="relative overflow-hidden bg-gradient-to-br from-cobalt-800 via-cobalt-600 to-cobalt-900 border-b border-cobalt-400/30">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 w-96 h-96 rounded-full bg-acid-400/10 blur-3xl"
      />
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 lg:pt-16 lg:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          
          {/* Main Hero Column */}
          <div className="lg:col-span-8 space-y-6">
            <div className="flex items-center gap-2 text-xs font-semibold tracking-wider uppercase text-acid-300">
              <span>Academic Session 2026–2027</span>
              <span aria-hidden="true" className="text-cobalt-300">·</span>
              <span className="text-snow-50">SAMS Odisha Affiliated</span>
            </div>

            <div className="space-y-2">
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-snow-50 font-outfit text-balance">
                UG e-Admission <br />
                <span className="bg-gradient-to-r from-snow-50 via-cobalt-100 to-acid-300 bg-clip-text text-transparent">
                  Panchayat College
                </span>
              </h1>
              <p className="text-cobalt-100 text-sm sm:text-base max-w-2xl font-normal leading-relaxed pt-1">
                Official centralized digital admission portal for Panchayat College, Baragada. 
                Verify merit standing, track Selection & Spot rounds, inspect live seat vacancies, and securely upload verification documents.
              </p>
            </div>

            {/* Fast Barcode / Name Search Bar (Snow White Input + Acid Lime Gradient CTA) */}
            <form onSubmit={handleSubmit} className="pt-2 max-w-xl">
              <div className="relative flex items-center bg-gradient-to-r from-snow-50 to-snow-100 rounded-xl border border-cobalt-200 p-1.5 shadow-lg focus-within:ring-2 focus-within:ring-acid-400 transition-all">
                <Search className="w-5 h-5 text-cobalt-600 ml-3 shrink-0" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Enter SAMS Barcode (e.g. 26D109482), Name, or Mobile..."
                  className="w-full bg-transparent px-3 py-2 text-sm text-cobalt-950 placeholder-cobalt-500/70 focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 text-xs font-bold text-cobalt-950 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 active:from-acid-500 active:to-acid-600 rounded-lg transition-all flex items-center gap-1.5 shrink-0 cursor-pointer shadow-sm"
                >
                  <span>Track Status</span>
                  <ArrowRight className="w-3.5 h-3.5 text-cobalt-950" />
                </button>
              </div>
            </form>
          </div>

          {/* Right Side Step Numbers Tracker (Snow White Cards) */}
          <div className="lg:col-span-4 lg:pl-6 border-l border-cobalt-400/30 hidden lg:block">
            <div className="text-xs font-semibold uppercase tracking-widest text-cobalt-100 mb-4">
              e-Admission Milestones
            </div>
            <div className="space-y-3">
              {[
                { num: '01', title: 'Phase-I Selection Merit List', status: 'Completed', active: false },
                { num: '02', title: 'Phase-II Merit & Upgrade', status: 'Completed', active: false },
                { num: '03', title: 'Physical Document Verification', status: 'Ongoing Window', active: true },
                { num: '04', title: 'Spot Admission & Registration', status: 'Open for Vacancy', active: false },
                { num: '05', title: 'Final Roll Allocation & Commencement', status: 'Upcoming', active: false },
              ].map((step) => (
                <div 
                  key={step.num}
                  className={`flex items-start gap-4 p-3 rounded-xl transition-all border ${
                    step.active 
                      ? 'bg-gradient-to-r from-snow-50 to-snow-100 border-acid-400 text-cobalt-950 shadow-md ring-1 ring-acid-400/60' 
                      : 'bg-snow-50/95 border-cobalt-200/80 text-cobalt-900 hover:bg-snow-50 shadow-sm'
                  }`}
                >
                  <span className={`text-sm font-extrabold font-mono tabular-nums px-2 py-0.5 rounded-md ${
                    step.active
                      ? 'bg-gradient-to-br from-acid-400 to-acid-500 text-cobalt-950'
                      : 'bg-cobalt-100 text-cobalt-700'
                  }`}>
                    {step.num}
                  </span>
                  <div className="flex-1">
                    <div className="text-xs font-bold text-cobalt-950">{step.title}</div>
                    <div className={`text-[11px] mt-0.5 font-medium ${step.active ? 'text-cobalt-700' : 'text-cobalt-600'}`}>{step.status}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};
