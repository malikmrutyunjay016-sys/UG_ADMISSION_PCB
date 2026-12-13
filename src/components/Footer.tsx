import React from 'react';

export const Footer: React.FC = () => {
  return (
    <footer className="bg-gradient-to-r from-cobalt-950 via-cobalt-900 to-cobalt-800 border-t border-cobalt-500/40 text-xs text-cobalt-100 py-10 mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="space-y-1 text-center md:text-left">
          <div className="text-snow-50 font-semibold font-outfit text-sm">
            Panchayat College, Baragada, Odisha
          </div>
          <p className="text-cobalt-200">
            Affiliated to Sambalpur University · Accredited by NAAC · Department of Higher Education (DHE) Odisha
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-cobalt-100 font-medium">
          <a href="#home" className="hover:text-acid-400 transition-colors">Home</a>
          <a href="#selection" className="hover:text-acid-400 transition-colors">Selection Merit</a>
          <a href="#spot" className="hover:text-acid-400 transition-colors">Spot Admissions</a>
          <a href="https://samsodisha.gov.in" target="_blank" rel="noopener noreferrer" className="hover:text-acid-400 transition-colors">SAMS Odisha Portal</a>
          <span className="text-cobalt-400">·</span>
          <span className="text-acid-300 font-semibold">Academic Session 2026–27</span>
        </div>
      </div>
    </footer>
  );
};
