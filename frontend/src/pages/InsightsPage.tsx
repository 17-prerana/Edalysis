import React, { useState } from 'react';
import { AlertTriangle, Info, Lightbulb, ShieldAlert } from 'lucide-react';
import { useDataset } from '../hooks/useDataset';

export const InsightsPage: React.FC = () => {
  const { insights } = useDataset();
  const [severityFilter, setSeverityFilter] = useState<string>('all');

  const filtered =
    severityFilter === 'all'
      ? insights
      : insights.filter((i) => i.severity === severityFilter);

  const badgeStyle = (sev: string) => {
    switch (sev) {
      case 'high':
        return 'bg-rose-500/15 text-rose-300 border-rose-500/30';
      case 'medium':
        return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
      case 'low':
        return 'bg-blue-500/15 text-blue-300 border-blue-500/30';
      default:
        return 'bg-violet-500/15 text-violet-300 border-violet-500/30';
    }
  };

  const IconFor = (sev: string) => {
    if (sev === 'high') return ShieldAlert;
    if (sev === 'medium') return AlertTriangle;
    return Info;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">Automated Insights</h1>
          <p className="text-sm text-slate-400">
            Deterministic statistical findings grounded in your active dataset (no external LLM required).
          </p>
        </div>
        <div className="flex gap-1.5">
          {['all', 'high', 'medium', 'low', 'info'].map((sev) => (
            <button
              key={sev}
              onClick={() => setSeverityFilter(sev)}
              className={`px-3 py-1.5 rounded-lg text-xs capitalize transition-colors ${
                severityFilter === sev
                  ? 'bg-blue-600 text-white'
                  : 'bg-[#11151f] text-slate-400 hover:text-slate-200 border border-[#232a3b]'
              }`}
            >
              {sev}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="panel-card p-10 text-center text-slate-400 text-sm">
          <Lightbulb className="w-8 h-8 mx-auto mb-2 text-slate-500" />
          No insights matching the selected filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((ins) => {
            const Icon = IconFor(ins.severity);
            return (
              <div key={ins.id} className="panel-card p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Icon className="w-4 h-4 text-blue-400 shrink-0" />
                    <h3 className="text-sm font-semibold text-slate-100">{ins.title}</h3>
                  </div>
                  <span className={`text-[11px] uppercase px-2 py-0.5 rounded border ${badgeStyle(ins.severity)}`}>
                    {ins.severity}
                  </span>
                </div>

                <p className="text-sm text-slate-300 leading-relaxed">{ins.explanation}</p>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2 py-0.5 rounded bg-[#0d1017] border border-[#232a3b] font-mono text-blue-300">
                    {ins.supporting_value}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#0d1017] border border-[#232a3b] text-slate-400">
                    {ins.category}
                  </span>
                  {ins.columns.slice(0, 3).map((c) => (
                    <span key={c} className="px-2 py-0.5 rounded bg-[#161b26] font-mono text-slate-300">
                      {c}
                    </span>
                  ))}
                </div>

                <div className="pt-2 border-t border-[#232a3b] text-xs text-slate-400">
                  <strong className="text-slate-300">Recommendation:</strong> {ins.recommendation}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
