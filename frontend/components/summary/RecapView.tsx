'use client';

import type { SummaryData } from '@/types/workout';

interface RecapViewProps {
  summary: SummaryData;
  onEditCurrent?: () => void;
}

export default function RecapView({ summary, onEditCurrent }: RecapViewProps) {
  return (
    <>
      {/* Header Card */}
      <div className="rounded-xl bg-[#1c1f29] p-4 shadow-lg flex flex-col gap-3 border border-[#1F2937]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-full bg-[#4edea3]/15 flex items-center justify-center text-[#4edea3]">
              <span className="material-symbols-outlined text-[24px]">verified</span>
            </div>
            <div>
              <span className="font-metric text-[10px] text-[#4edea3] uppercase font-bold tracking-widest">
                SESSION LOGGED • HYPERTROPHY AUDIT
              </span>
              <h1 className="font-headline text-[19px] font-bold text-[#dfe2ef]">{summary.split_name}</h1>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 bg-[#0f131c] rounded-xl p-3 border border-[#262a34]">
          <div className="flex flex-col items-center justify-center p-2 rounded-lg bg-[#181b25]/60">
            <span className="font-metric text-[11px] text-[#86948a] uppercase tracking-wider font-semibold">
              Session Duration
            </span>
            <span className="font-metric text-2xl font-bold text-[#dfe2ef] mt-0.5">
              {summary.duration_minutes} <span className="text-sm font-normal text-[#86948a]">MINS</span>
            </span>
          </div>
          <div className="flex flex-col items-center justify-center p-2 rounded-lg bg-[#181b25]/60">
            <span className="font-metric text-[11px] text-[#86948a] uppercase tracking-wider font-semibold">
              Hard Working Sets
            </span>
            <span className="font-metric text-2xl font-bold text-[#4edea3] mt-0.5">
              {summary.completed_sets} <span className="text-sm font-normal text-[#86948a]">SETS</span>
            </span>
            <span className="font-metric text-[10px] text-[#86948a]">0–2 RIR Ceiling</span>
          </div>
        </div>

        {summary.session_id && onEditCurrent && (
          <button
            type="button"
            onClick={onEditCurrent}
            className="w-full py-2 bg-[#262f3e] hover:bg-[#344054] text-[#dfe2ef] rounded-lg text-xs font-headline font-bold uppercase flex items-center justify-center gap-1.5 transition-all"
          >
            <span className="material-symbols-outlined text-[16px]">edit_note</span>
            <span>Edit Logged Exercises / Sets</span>
          </button>
        )}
      </div>

      {/* Actionable Next-Session Targets */}
      <section className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-[#4edea3]">bolt</span>
            <h2 className="font-headline text-[16px] text-[#dfe2ef] font-semibold">
              Actionable Next-Session Targets
            </h2>
          </div>
          <span className="font-metric text-[10px] text-[#86948a] uppercase tracking-wider">
            Double Progression
          </span>
        </div>

        <div className="flex flex-col gap-2.5">
          {summary.progression_verdicts.map((verdict, idx) => {
            const isApproved =
              verdict.status.toLowerCase().includes('approved') || verdict.verdict_badge.includes('+');
            const isPlateau = verdict.status.toLowerCase().includes('plateau');

            return (
              <div
                key={idx}
                className={`flex flex-col p-3.5 rounded-xl border transition-all ${
                  isPlateau
                    ? 'bg-[#ef4444]/10 border-[#ef4444]/30'
                    : isApproved
                    ? 'bg-[#181b25] border-[#4edea3]/30 shadow-sm'
                    : 'bg-[#181b25] border-[#353943]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-col">
                    <span className="font-headline text-[15px] text-[#dfe2ef] font-semibold">
                      {verdict.exercise_name}
                    </span>
                    <span
                      className={`font-metric text-[11px] font-bold mt-0.5 ${
                        isPlateau ? 'text-[#ef4444]' : isApproved ? 'text-[#4edea3]' : 'text-[#ffb95f]'
                      }`}
                    >
                      {verdict.status.toUpperCase()}
                    </span>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded font-metric text-xs font-bold shrink-0 border ${
                      isPlateau
                        ? 'bg-[#ef4444]/20 text-[#ef4444] border-[#ef4444]/40'
                        : isApproved
                        ? 'bg-[#4edea3]/15 text-[#4edea3] border-[#4edea3]/30'
                        : 'bg-[#ffb95f]/15 text-[#ffb95f] border-[#ffb95f]/30'
                    }`}
                  >
                    {verdict.verdict_badge}
                  </span>
                </div>

                <p className="font-body text-[12px] text-[#bbcabf] mt-2 leading-relaxed">
                  {verdict.recommendation}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Muscle Recovery Decay Bars */}
      <section className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-[#ffb95f]">hourglass_top</span>
            <h2 className="font-headline text-[16px] text-[#dfe2ef] font-semibold">
              Muscle Recovery Decay Windows
            </h2>
          </div>
          <span className="font-metric text-[10px] text-[#86948a] uppercase tracking-wider">
            Supercompensation
          </span>
        </div>

        <div className="bg-[#181b25] rounded-xl p-4 border border-[#1F2937] flex flex-col gap-3.5 shadow-sm">
          {summary.recovery_statuses.map((rec, idx) => (
            <div key={idx} className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-headline font-semibold text-[#dfe2ef]">{rec.muscle_group}</span>
                <span className="font-metric text-[11px] text-[#bbcabf]">{rec.readiness}</span>
              </div>
              <div className="w-full h-2 bg-[#262a34] rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    rec.recovery_percent >= 80
                      ? 'bg-[#4edea3]'
                      : rec.recovery_percent >= 50
                      ? 'bg-[#93c5fd]'
                      : 'bg-[#ffb95f]'
                  }`}
                  style={{ width: `${rec.recovery_percent}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
