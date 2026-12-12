import React, { useState } from 'react';
import {
  AlertTriangle,
  Info,
  Lightbulb,
  ShieldAlert,
  Sparkles,
  RefreshCw,
  Bot,
} from 'lucide-react';
import { useDataset } from '../hooks/useDataset';
import type { AIInsightResponse } from '../types/dataset';

export const InsightsPage: React.FC = () => {
  const { insights, aiInsights, aiInsightsLoading, fetchAIInsights } = useDataset();
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [aiTab, setAITab] = useState<'deterministic' | 'ai'>('deterministic');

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
      {/* Header with tab switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-stone-900">Automated Insights</h1>
          <p className="text-sm text-stone-600">
            Deterministic statistical findings + AI-powered interpretation.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setAITab('deterministic')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              aiTab === 'deterministic'
                ? 'bg-blue-600 text-white'
                : 'bg-[#ffffff] text-stone-600 hover:text-stone-800 border border-[#e4e2dc]'
            }`}
          >
            Statistical
          </button>
          <button
            onClick={() => setAITab('ai')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 ${
              aiTab === 'ai'
                ? 'bg-blue-600 text-white'
                : 'bg-[#ffffff] text-stone-600 hover:text-stone-800 border border-[#e4e2dc]'
            }`}
          >
            <Sparkles className="w-3 h-3" /> AI (Gemini)
          </button>
        </div>
      </div>

      {/* Deterministic insights tab */}
      {aiTab === 'deterministic' && (
        <>
          <div className="flex gap-1.5">
            {['all', 'high', 'medium', 'low', 'info'].map((sev) => (
              <button
                key={sev}
                onClick={() => setSeverityFilter(sev)}
                className={`px-3 py-1.5 rounded-lg text-xs capitalize transition-colors ${
                  severityFilter === sev
                    ? 'bg-blue-600 text-white'
                    : 'bg-[#ffffff] text-stone-600 hover:text-stone-800 border border-[#e4e2dc]'
                }`}
              >
                {sev}
              </button>
            ))}
          </div>

          {filtered.length === 0 ? (
            <div className="panel-card p-10 text-center text-stone-600 text-sm">
              <Lightbulb className="w-8 h-8 mx-auto mb-2 text-stone-500" />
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
                        <h3 className="text-sm font-semibold text-stone-900">{ins.title}</h3>
                      </div>
                      <span className={`text-[11px] uppercase px-2 py-0.5 rounded border ${badgeStyle(ins.severity)}`}>
                        {ins.severity}
                      </span>
                    </div>

                    <p className="text-sm text-stone-700 leading-relaxed">{ins.explanation}</p>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="px-2 py-0.5 rounded bg-[#f2f1ec] border border-[#e4e2dc] font-mono text-blue-300">
                        {ins.supporting_value}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#f2f1ec] border border-[#e4e2dc] text-stone-600">
                        {ins.category}
                      </span>
                      {ins.columns.slice(0, 3).map((c) => (
                        <span key={c} className="px-2 py-0.5 rounded bg-[#f4f3ef] font-mono text-stone-700">
                          {c}
                        </span>
                      ))}
                    </div>

                    <div className="pt-2 border-t border-[#e4e2dc] text-xs text-stone-600">
                      <strong className="text-stone-700">Recommendation:</strong> {ins.recommendation}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* AI insights tab */}
      {aiTab === 'ai' && (
        <>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-stone-700 uppercase tracking-wider mb-1">
                AI-Powered Insights
              </h2>
              <p className="text-xs text-stone-500">
                Generated by Google Gemini. Requires GEMINI_API_KEY on the backend.
              </p>
            </div>
            <button
              onClick={fetchAIInsights}
              disabled={aiInsightsLoading}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
                aiInsightsLoading
                  ? 'bg-[#e4e2dc] text-stone-500 cursor-not-allowed'
                  : 'bg-blue-600 text-white hover:bg-blue-500'
              }`}
            >
              {aiInsightsLoading ? (
                <RefreshCw className="w-3 h-3 animate-spin" />
              ) : (
                <RefreshCw className="w-3 h-3" />
              )}
              Regenerate
            </button>
          </div>

          {!aiInsights && !aiInsightsLoading && (
            <div className="panel-card p-8 text-center text-stone-600 text-sm">
              <Bot className="w-8 h-8 mx-auto mb-2 text-stone-500" />
              <p>No AI insights yet.</p>
              <button
                onClick={fetchAIInsights}
                className="mt-3 px-4 py-1.5 rounded-lg text-xs bg-blue-600 text-white hover:bg-blue-500"
              >
                Generate AI Insights
              </button>
            </div>
          )}

          {aiInsightsLoading && (
            <div className="panel-card p-8 text-center text-stone-600 text-sm">
              <RefreshCw className="w-6 h-6 mx-auto mb-2 text-stone-500 animate-spin" />
              Asking Gemini...
            </div>
          )}

          {aiInsights && !aiInsights.available && (
            <div className="panel-card p-6 rounded-lg bg-rose-500/10 border border-rose-500/20">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-rose-300">AI insights unavailable</h3>
                  <p className="text-xs text-rose-300/70 mt-1">
                    GEMINI_API_KEY is not configured on the backend. Ask the developer to set it
                    in backend/.env and restart the server.
                  </p>
                </div>
              </div>
            </div>
          )}

          {aiInsights && aiInsights.available && (
            <div className="panel-card p-6">
              <div className="flex items-start gap-3 mb-3">
                <Bot className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-blue-300 uppercase">
                    Gemini 1.5 Flash
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-400 border border-blue-500/30">
                    AI-generated
                  </span>
                </div>
              </div>
              <div className="whitespace-pre-wrap break-words text-sm text-stone-700 leading-relaxed">
                {aiInsights.insights}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
