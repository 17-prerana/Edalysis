import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Columns3,
  Copy,
  Database,
  ShieldCheck,
  Wand2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useDataset } from '../hooks/useDataset';
import { api } from '../services/api';
import type { CleaningHistoryEntry } from '../types/dataset';

const PIE_COLORS = ['#426b5d', '#668a7e', '#10b981', '#f59e0b'];

export const OverviewPage: React.FC = () => {
  const { datasetId, overview, quality, columns, preview, insights } = useDataset();
  const [history, setHistory] = useState<CleaningHistoryEntry[]>([]);

  useEffect(() => {
    if (datasetId) {
      api
        .getCleaningHistory(datasetId)
        .then((res) => setHistory(res.history || []))
        .catch(() => {});
    }
  }, [datasetId, overview?.updated_at]);

  if (!overview || !quality) {
    return <div className="text-sm text-stone-600">Loading dataset overview...</div>;
  }

  const missingData = columns
    .filter((c) => c.null_count > 0)
    .sort((a, b) => b.null_count - a.null_count)
    .slice(0, 8)
    .map((c) => ({ name: c.name, missing: c.null_count, pct: c.missing_pct }));

  const typeData = Object.entries(overview.type_counts)
    .filter(([, count]) => count > 0)
    .map(([name, value]) => ({ name, value }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-stone-900">Dataset Overview</h1>
          <p className="text-sm text-stone-600">
            {overview.filename} • Encoding: {overview.encoding} • Memory: {overview.memory_usage_readable}
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/workspace/cleaning" className="btn-secondary text-xs">
            <Wand2 className="w-3.5 h-3.5" />
            Clean Data
          </Link>
          <Link to="/workspace/reports" className="btn-primary text-xs">
            Generate Report
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="panel-card p-4">
          <div className="flex items-center justify-between text-stone-600 text-xs">
            <span>Total Records</span>
            <Database className="w-4 h-4 text-blue-400" />
          </div>
          <p className="text-2xl font-semibold font-mono text-stone-900 mt-2">
            {overview.total_rows.toLocaleString()}
          </p>
          <p className="text-[11px] text-stone-500 mt-1">{overview.total_cells.toLocaleString()} total cells</p>
        </div>

        <div className="panel-card p-4">
          <div className="flex items-center justify-between text-stone-600 text-xs">
            <span>Total Columns</span>
            <Columns3 className="w-4 h-4 text-violet-400" />
          </div>
          <p className="text-2xl font-semibold font-mono text-stone-900 mt-2">
            {overview.total_columns}
          </p>
          <p className="text-[11px] text-stone-500 mt-1">
            {overview.type_counts.numerical || 0} num / {overview.type_counts.categorical || 0} cat
          </p>
        </div>

        <div className="panel-card p-4">
          <div className="flex items-center justify-between text-stone-600 text-xs">
            <span>Missing Values</span>
            <AlertTriangle className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-semibold font-mono text-stone-900 mt-2">
            {overview.missing_cells.toLocaleString()}
          </p>
          <p className="text-[11px] text-stone-500 mt-1">{overview.completeness_pct}% complete</p>
        </div>

        <div className="panel-card p-4">
          <div className="flex items-center justify-between text-stone-600 text-xs">
            <span>Duplicate Rows</span>
            <Copy className="w-4 h-4 text-rose-400" />
          </div>
          <p className="text-2xl font-semibold font-mono text-stone-900 mt-2">
            {overview.duplicate_rows.toLocaleString()}
          </p>
          <p className="text-[11px] text-stone-500 mt-1">Exact row matches</p>
        </div>

        <div className="panel-card p-4 col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-stone-600 text-xs">
            <span>Data Quality Score</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-semibold font-mono text-emerald-400 mt-2">
            {quality.overall_score.toFixed(1)}%
          </p>
          <p className="text-[11px] text-stone-500 mt-1">Indicative composite</p>
        </div>
      </div>

      {/* Quality Breakdown + Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Missing Values Chart */}
        <div className="panel-card p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold text-stone-900 mb-1">Missing Values by Column</h2>
          <p className="text-xs text-stone-600 mb-4">Columns containing null or empty cells</p>
          {missingData.length === 0 ? (
            <div className="h-52 flex flex-col items-center justify-center text-emerald-400 gap-2">
              <CheckCircle2 className="w-8 h-8" />
              <p className="text-sm font-medium">Zero missing values in this dataset!</p>
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={missingData} margin={{ top: 5, right: 16, left: 0, bottom: 20 }}>
                  <XAxis dataKey="name" stroke="#64748b" fontSize={11} angle={-20} textAnchor="end" />
                  <YAxis stroke="#64748b" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#e4e2dc',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="missing" fill="#426b5d" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Data Type Distribution */}
        <div className="panel-card p-5">
          <h2 className="text-sm font-semibold text-stone-900 mb-1">Data Type Distribution</h2>
          <p className="text-xs text-stone-600 mb-4">Auto-detected column types</p>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={typeData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={40}
                  outerRadius={68}
                  paddingAngle={3}
                >
                  {typeData.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderColor: '#e4e2dc',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap justify-center gap-3 mt-2">
            {typeData.map((t, idx) => (
              <div key={t.name} className="flex items-center gap-1.5 text-xs text-stone-700">
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                />
                <span className="capitalize">{t.name}: {t.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Data Quality Transparent Breakdown */}
      <div className="panel-card p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-stone-900">Data Quality Breakdown</h2>
            <p className="text-xs text-stone-600">{quality.formula_note}</p>
          </div>
          <span className="text-[11px] text-stone-500 max-w-md">{quality.disclaimer}</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { label: 'Completeness (40%)', score: quality.completeness_score, color: 'bg-blue-500' },
            { label: 'Uniqueness (30%)', score: quality.uniqueness_score, color: 'bg-violet-500' },
            { label: 'Validity (30%)', score: quality.validity_score, color: 'bg-emerald-500' },
          ].map((item) => (
            <div key={item.label} className="p-3.5 rounded-lg bg-[#f2f1ec] border border-[#e4e2dc]">
              <div className="flex justify-between text-xs mb-2">
                <span className="text-stone-700">{item.label}</span>
                <span className="font-mono font-semibold text-stone-900">{item.score.toFixed(1)}%</span>
              </div>
              <div className="h-2 rounded-full bg-[#1e2536] overflow-hidden">
                <div className={`h-full ${item.color}`} style={{ width: `${item.score}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Insights & Recent Cleaning */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="panel-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-stone-900">Top Automated Insights</h2>
            <Link to="/workspace/insights" className="text-xs text-blue-400 hover:underline">
              View all ({insights.length})
            </Link>
          </div>
          <div className="space-y-2.5">
            {insights.slice(0, 4).map((ins) => (
              <div key={ins.id} className="p-3 rounded-lg bg-[#f2f1ec] border border-[#e4e2dc]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-stone-900">{ins.title}</span>
                  <span className="text-[10px] uppercase px-2 py-0.5 rounded bg-blue-500/10 text-blue-400">
                    {ins.supporting_value}
                  </span>
                </div>
                <p className="text-xs text-stone-600 mt-1">{ins.explanation}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="panel-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-stone-900">Recent Cleaning Operations</h2>
            <Link to="/workspace/cleaning" className="text-xs text-blue-400 hover:underline">
              Open Cleaner
            </Link>
          </div>
          {history.length === 0 ? (
            <p className="text-xs text-stone-600 py-6 text-center">
              No cleaning operations applied yet. Visit Data Cleaning to fix missing values, duplicates, or outliers.
            </p>
          ) : (
            <div className="space-y-2.5">
              {history.slice(0, 4).map((h) => (
                <div key={h.id} className="p-3 rounded-lg bg-[#f2f1ec] border border-[#e4e2dc]">
                  <p className="text-xs font-medium text-stone-900">{h.description}</p>
                  <p className="text-[11px] text-stone-500 mt-1 font-mono">
                    {h.records_affected} affected • {new Date(h.timestamp).toLocaleTimeString()}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Quick Preview Table */}
      {preview && (
        <div className="panel-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-stone-900">Dataset Snapshot (First 5 Rows)</h2>
            <Link to="/workspace/preview" className="text-xs text-blue-400 hover:underline">
              Full 100-Row Preview
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#f2f1ec] text-stone-600 border-b border-[#e4e2dc]">
                <tr>
                  {preview.columns.map((c) => (
                    <th key={c} className="px-3 py-2 font-medium whitespace-nowrap">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e4e2dc]">
                {preview.rows.slice(0, 5).map((row, i) => (
                  <tr key={i} className="hover:bg-[#f4f3ef]">
                    {preview.columns.map((c) => (
                      <td key={c} className="px-3 py-2 whitespace-nowrap font-mono text-stone-700">
                        {row[c] === null || row[c] === undefined ? (
                          <span className="text-amber-400/70 italic">null</span>
                        ) : (
                          String(row[c])
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
