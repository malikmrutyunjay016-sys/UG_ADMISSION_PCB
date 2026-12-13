import React, { useMemo } from 'react';
import { MeritRecord } from '../types/admission';

interface AdmissionMetricsProps {
  records: MeritRecord[];
}

export const AdmissionMetrics: React.FC<AdmissionMetricsProps> = ({ records }) => {
  const stats = useMemo(() => {
    const total = records.length;
    const reportedCount = records.filter(r => r.status === 'Reported').length;
    const pending = records.filter(r => 
      r.status === 'Selected' || 
      r.status === 'Document Verification Pending' || 
      r.status === 'Spot Eligible' ||
      r.status === 'Waiting'
    ).length;
    
    return {
      total,
      reportedCount,
      pending
    };
  }, [records]);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 animate-fadeIn">
      {/* 1. Allotted in Round (Total) */}
      <div className="bg-gradient-to-b from-snow-50 to-snow-100 border border-cobalt-200 rounded-xl p-5 shadow-md transition-colors">
        <div className="text-[11px] text-cobalt-600 uppercase font-mono tracking-wider font-bold">Total Allotted (Phase I-III)</div>
        <div className="text-2xl sm:text-3xl font-extrabold text-cobalt-950 font-outfit tabular-nums mt-1">
          {stats.total} <span className="text-xs font-semibold text-cobalt-600">Candidates</span>
        </div>
      </div>

      {/* 2. Reported */}
      <div className="bg-gradient-to-b from-snow-50 to-snow-100 border border-cobalt-200 rounded-xl p-5 shadow-md transition-colors">
        <span className="block text-[11px] text-cobalt-600 uppercase font-mono tracking-wider font-bold">
          <span>Reported</span>
        </span>
        <div className="flex items-baseline gap-2 mt-1">
          <div className="text-2xl sm:text-3xl font-extrabold text-cobalt-700 font-outfit tabular-nums">
            {stats.reportedCount}
          </div>
          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-gradient-to-r from-acid-400 to-acid-500 text-cobalt-950">
            Active Desk
          </span>
        </div>
      </div>

      {/* 3. Verification Pending */}
      <div className="bg-gradient-to-b from-snow-50 to-snow-100 border border-cobalt-200 rounded-xl p-5 shadow-md transition-colors">
        <div className="text-[11px] text-cobalt-600 uppercase font-mono tracking-wider font-bold">Verification Pending</div>
        <div className="text-2xl sm:text-3xl font-extrabold text-cobalt-950 font-outfit tabular-nums mt-1">
          {stats.pending}
        </div>
      </div>
    </div>
  );
};
