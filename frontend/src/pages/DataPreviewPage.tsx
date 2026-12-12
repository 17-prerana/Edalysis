import React, { useState } from 'react';
import { Search, AlertCircle } from 'lucide-react';
import { useDataset } from '../hooks/useDataset';

export const DataPreviewPage: React.FC = () => {
  const { preview, columns, overview } = useDataset();
  const [tab, setTab] = useState<'rows' | 'profile'>('rows');
  const [search, setSearch] = useState('');

  if (!preview || !overview) {
    return <div className="text-sm text-slate-400">Loading preview...</div>;
  }

  const filteredCols = columns.filter((c) =>
    c.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">Data Preview &amp; Column Profile</h1>
          <p className="text-sm text-slate-400">
            Showing first {Math.min(100, preview.rows.length)} of {preview.total_rows.toLocaleString()} rows across {preview.total_columns} columns
          </p>
        </div>
        <div className="flex bg-[#11151f] border border-[#232a3b] rounded-lg p-1">
          <button
            onClick={() => setTab('rows')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              tab === 'rows' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Table Preview (100 Rows)
          </button>
          <button
            onClick={() => setTab('profile')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              tab === 'profile' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Column Profiles ({columns.length})
          </button>
        </div>
      </div>

      {tab === 'rows' ? (
        <div className="panel-card overflow-hidden">
          <div className="overflow-x-auto max-h-[640px]">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#0d1017] text-slate-300 sticky top-0 border-b border-[#232a3b]">
                <tr>
                  <th className="px-3 py-2.5 font-mono text-slate-500">#</th>
                  {preview.columns.map((c) => (
                    <th key={c} className="px-3 py-2.5 font-medium whitespace-nowrap">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#232a3b]">
                {preview.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-[#161b26]">
                    <td className="px-3 py-2 font-mono text-slate-500">{idx + 1}</td>
                    {preview.columns.map((c) => (
                      <td key={c} className="px-3 py-2 whitespace-nowrap font-mono text-slate-200">
                        {row[c] === null || row[c] === undefined ? (
                          <span className="text-amber-400/80 italic">null</span>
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
      ) : (
        <div className="space-y-4">
          <div className="relative max-w-sm">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter columns..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#11151f] border border-[#232a3b] text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredCols.map((col) => (
              <div key={col.name} className="panel-card p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100 font-mono">{col.name}</h3>
                    <p className="text-xs text-slate-400">
                      Detected: <span className="text-blue-400 capitalize">{col.detected_type}</span> ({col.pandas_dtype})
                    </p>
                  </div>
                  <span className="text-xs font-mono px-2 py-0.5 rounded bg-[#161b26] border border-[#232a3b] text-slate-300">
                    {col.unique_count} unique
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="p-2 rounded bg-[#0d1017] border border-[#232a3b]">
                    <span className="text-slate-500 block">Non-Null</span>
                    <span className="font-mono text-slate-200">{col.non_null_count}</span>
                  </div>
                  <div className="p-2 rounded bg-[#0d1017] border border-[#232a3b]">
                    <span className="text-slate-500 block">Missing</span>
                    <span className={`font-mono ${col.null_count > 0 ? 'text-amber-400' : 'text-slate-200'}`}>
                      {col.null_count} ({col.missing_pct}%)
                    </span>
                  </div>
                  <div className="p-2 rounded bg-[#0d1017] border border-[#232a3b]">
                    <span className="text-slate-500 block">Duplicates</span>
                    <span className="font-mono text-slate-200">{col.duplicate_frequency}</span>
                  </div>
                </div>

                {col.detected_type === 'numerical' && col.mean !== null && (
                  <div className="grid grid-cols-4 gap-2 text-[11px] font-mono text-slate-300 pt-1">
                    <div>Mean: {col.mean?.toFixed(2)}</div>
                    <div>Med: {col.median?.toFixed(2)}</div>
                    <div>Std: {col.std?.toFixed(2)}</div>
                    <div>IQR: {col.iqr?.toFixed(2)}</div>
                  </div>
                )}

                {col.detected_type !== 'numerical' && col.most_frequent !== null && (
                  <div className="text-xs text-slate-400">
                    Top value: <span className="font-mono text-slate-200">{String(col.most_frequent)}</span> ({col.most_frequent_count})
                  </div>
                )}

                {col.flags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {col.flags.map((f) => (
                      <span
                        key={f}
                        className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20"
                      >
                        <AlertCircle className="w-3 h-3" />
                        {f.replace(/_/g, ' ')}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
