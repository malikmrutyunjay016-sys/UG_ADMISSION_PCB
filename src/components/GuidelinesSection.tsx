import React, { useState } from 'react';
import { Play, Phone, Mail, MapPin, ExternalLink } from 'lucide-react';

interface GuidelinesSectionProps {
  onOpenTracker: () => void;
}

export const GuidelinesSection: React.FC<GuidelinesSectionProps> = ({ onOpenTracker }) => {
  const [showVideoModal, setShowVideoModal] = useState(false);

  return (
    <div className="space-y-8">
      {/* Editorial Headline */}
      <div className="relative rounded-2xl bg-gradient-to-b from-snow-50 to-snow-100 border border-cobalt-200 p-8 sm:p-12 overflow-hidden shadow-lg">
        <div className="relative max-w-3xl space-y-5">
          <div className="text-xs font-bold uppercase tracking-widest text-cobalt-600">
            Higher Education Excellence
          </div>
          
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-cobalt-950 font-outfit tracking-tight leading-tight text-balance">
            Step Into Your Future <br />
            <span className="bg-gradient-to-r from-cobalt-700 to-cobalt-500 bg-clip-text text-transparent">
              At Panchayat College
            </span>
          </h2>

          <p className="text-cobalt-800 text-sm sm:text-base leading-relaxed">
            Established in 1960, Panchayat College, Baragada is western Odisha's pioneering institution for undergraduate education. Follow the verified step-by-step pathway to confirm your degree allotment.
          </p>

          {/* Watch Guide CTA and Quick Actions */}
          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              onClick={() => setShowVideoModal(true)}
              className="group flex items-center gap-3 px-5 py-3 rounded-xl bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 active:from-acid-500 active:to-acid-600 transition-all text-cobalt-950 font-bold text-xs cursor-pointer shadow-sm"
            >
              <Play className="w-4 h-4 fill-current text-cobalt-950" />
              <span>Watch Admission Guide</span>
            </button>

            <button
              onClick={onOpenTracker}
              className="px-5 py-3 rounded-xl bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 active:from-cobalt-900 active:to-cobalt-800 text-xs font-semibold text-snow-50 transition-all cursor-pointer shadow-sm"
            >
              Check My Barcode Status
            </button>
          </div>
        </div>
      </div>

      {/* 3 Pillars of SAMS Odisha Admission Rules */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-gradient-to-b from-snow-50 to-snow-100 border border-cobalt-200 rounded-xl p-5 space-y-2 shadow-md">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-acid-400 to-acid-500 flex items-center justify-center text-cobalt-950 text-xs font-extrabold font-mono">
            01
          </div>
          <h3 className="text-base font-bold text-cobalt-950 font-outfit">Slide, Freeze, & Float</h3>
          <p className="text-xs text-cobalt-800 leading-relaxed">
            If you wish to retain your allotted subject at Panchayat College, select <strong>Freeze</strong>. If you hope for a higher preference in subsequent Selection Rounds (Phase I, II &amp; III), choose <strong>Slide</strong>.
          </p>
        </div>

        <div className="bg-gradient-to-b from-snow-50 to-snow-100 border border-cobalt-200 rounded-xl p-5 space-y-2 shadow-md">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-acid-400 to-acid-500 flex items-center justify-center text-cobalt-950 text-xs font-extrabold font-mono">
            02
          </div>
          <h3 className="text-base font-bold text-cobalt-950 font-outfit">Original Certificates Required</h3>
          <p className="text-xs text-cobalt-800 leading-relaxed">
            You must bring original CLC, +2 Marksheet, 10th Certificate (DOB proof), 3 Passport Photos, and Caste/Reservation proofs for on-campus verification.
          </p>
        </div>

        <div className="bg-gradient-to-b from-snow-50 to-snow-100 border border-cobalt-200 rounded-xl p-5 space-y-2 shadow-md">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-acid-400 to-acid-500 flex items-center justify-center text-cobalt-950 text-xs font-extrabold font-mono">
            03
          </div>
          <h3 className="text-base font-bold text-cobalt-950 font-outfit">Spot Round Prioritization</h3>
          <p className="text-xs text-cobalt-800 leading-relaxed">
            Vacant seats after Selection Rounds (Round I, II &amp; III across Phases I–III) are filled strictly in order of merit among physically reported Spot Reporting applicants. No fresh CAF registration is needed for already registered candidates.
          </p>
        </div>
      </div>

      {/* College Contact & Grievance Desk */}
      <div className="bg-gradient-to-b from-snow-50 to-snow-100 border border-cobalt-200 rounded-xl p-6 shadow-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <h3 className="text-base font-bold text-cobalt-950 font-outfit">
              Admission Committee & Help Desk
            </h3>
            <p className="text-xs text-cobalt-800 mt-1">
              Have questions regarding subject change, fee payment, or document mismatch?
            </p>
            <div className="flex flex-wrap gap-4 mt-3 text-xs text-cobalt-800">
              <span className="flex items-center gap-1.5 font-mono">
                <Phone className="w-3.5 h-3.5 text-cobalt-600" />
                <span>06646-232144 / +91 9437182930</span>
              </span>
              <span className="flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-cobalt-600" />
                <span>eadmission@panchayatcollege.ac.in</span>
              </span>
              <span className="flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-cobalt-600" />
                <span>Panchayat College, Canal Avenue, Baragada - 768028, Odisha</span>
              </span>
            </div>
          </div>

          <a
            href="https://samsodisha.gov.in"
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 bg-gradient-to-r from-cobalt-700 to-cobalt-600 hover:from-cobalt-800 hover:to-cobalt-700 active:from-cobalt-900 active:to-cobalt-800 text-xs font-semibold text-snow-50 rounded-lg flex items-center gap-1.5 transition-all shrink-0 shadow-sm"
          >
            <span>Official SAMS Portal</span>
            <ExternalLink className="w-3.5 h-3.5 text-acid-400" />
          </a>
        </div>
      </div>

      {/* Video Guide Modal */}
      {showVideoModal && (
        <div className="fixed inset-0 z-50 bg-cobalt-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-snow-50 border border-cobalt-200 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-cobalt-500/30 flex items-center justify-between bg-gradient-to-r from-cobalt-800 via-cobalt-700 to-cobalt-600 text-snow-50">
              <h3 className="text-sm font-bold text-snow-50 font-outfit">
                UG e-Admission Walkthrough Guide 2026-27
              </h3>
              <button onClick={() => setShowVideoModal(false)} className="px-2.5 py-1 bg-cobalt-900/70 hover:bg-acid-400 hover:text-cobalt-950 text-snow-50 rounded-md text-xs font-bold cursor-pointer transition-colors">
                ✕
              </button>
            </div>
            
            <div className="p-6 space-y-4 text-xs text-cobalt-800">
              <div className="aspect-video bg-gradient-to-br from-cobalt-800 via-cobalt-700 to-cobalt-900 rounded-xl border border-cobalt-500/40 flex flex-col items-center justify-center p-6 text-center space-y-3 relative overflow-hidden">
                <div className="w-16 h-16 rounded-full bg-gradient-to-br from-acid-400 to-acid-500 flex items-center justify-center text-cobalt-950 shadow-lg">
                  <Play className="w-7 h-7 fill-current ml-1" />
                </div>
                <div>
                  <h4 className="text-base font-bold text-snow-50 font-outfit">SAMS Odisha UG Counseling Protocol</h4>
                  <p className="text-xs text-cobalt-100 max-w-md mt-1">
                    Guidance on Online Choice Locking, Reporting at Panchayat College, Baragada, and Spot Round Upgradations.
                  </p>
                </div>
              </div>

              <div className="space-y-2 bg-snow-200 p-4 rounded-xl border border-cobalt-200 text-xs">
                <div className="font-bold text-cobalt-950">Essential Steps for Reporting at Panchayat College:</div>
                <ul className="list-disc list-inside space-y-1 text-cobalt-800">
                  <li>Download SAMS Intimation Slip with Barcode number.</li>
                  <li>Carry 3 self-attested copies of 10th & +2 Marksheets.</li>
                  <li>Original College Leaving Certificate (CLC) from previous Higher Secondary school.</li>
                  <li>Deposit admission fee receipt generated via SAMS portal.</li>
                </ul>
              </div>
            </div>

            <div className="p-4 bg-snow-200 border-t border-cobalt-200 flex justify-end">
              <button
                onClick={() => setShowVideoModal(false)}
                className="px-4 py-2 bg-gradient-to-r from-acid-400 to-acid-500 hover:from-acid-300 hover:to-acid-400 text-cobalt-950 font-bold rounded-lg text-xs cursor-pointer shadow-sm"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
