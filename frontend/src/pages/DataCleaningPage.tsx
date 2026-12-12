import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  History,
  RotateCcw,
  Trash2,
  Wand2,
} from 'lucide-react';
import { useDataset } from '../hooks/useDataset';
import { api } from '../services/api';
import type { CleaningComparison, CleaningHistoryEntry, CleaningResponse } from '../types/dataset';

type CleaningTab = 'missing' | 'duplicates' | 'types' | 'outliers' | 'columns' | 'history';

export const DataCleaningPage: React.FC = () => {
  const { datasetId, columns, refreshDataset } = useDataset();
  const [tab, setTab] = useState<CleaningTab>('missing');
  const [selectedCol, setSelectedCol] = useState<string>('');
  const [missingOp, setMissingOp] = useState<string>('fill_missing_median');
  const [customVal, setCustomVal] = useState<string>('');
  const [missingThresh, setMissingThresh] = useState<string>('50');
  const [targetType, setTargetType] = useState<string>('float');
  const [outlierOp, setOutlierOp] = useState<string>('cap_outliers_iqr');
  const [colOp, setColOp] = useState<string>('trim_whitespace');
  const [newName, setNewName] = useState<string>('');
  const [textCase, setTextCase] = useState<string>('title');
  const [oldValue, setOldValue] = useState<string>('');

  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [previewRes, setPreviewRes] = useState<CleaningResponse | null>(null);
  const [dupInfo, setDupInfo] = useState<{ duplicate_count: number; preview_rows: Record<string, unknown>[] } | null>(null);
  const [history, setHistory] = useState<CleaningHistoryEntry[]>([]);
  const [comparison, setComparison] = useState<CleaningComparison | null>(null);
  const [canUndo, setCanUndo] = useState(false);

  useEffect(() => {
    if (columns.length > 0 && !selectedCol) {
      setSelectedCol(columns[0].name);
    }
  }, [columns, selectedCol]);

  const loadMeta = async () => {
    if (!datasetId) return;
    try {
      const [histRes, dupRes] = await Promise.all([
        api.getCleaningHistory(datasetId),
        api.getDuplicates(datasetId),
      ]);
      setHistory(histRes.history || []);
      setComparison(histRes.comparison || null);
      setCanUndo(Boolean(histRes.can_undo));
      setDupInfo(dupRes);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadMeta();
  }, [datasetId]);

  const runOperation = async (payload: Record<string, unknown>, previewOnly: boolean) => {
    if (!datasetId) return;
    setBusy(true);
    setErrMsg(null);
    setStatusMsg(null);
    try {
      const res = await api.cleanDataset(datasetId, { ...payload, preview_only: previewOnly });
      if (previewOnly) {
        setPreviewRes(res);
      } else {
        setPreviewRes(null);
        setStatusMsg(res.message);
        await refreshDataset(datasetId);
        await loadMeta();
      }
    } catch (err: any) {
      setErrMsg(err?.response?.data?.detail || err?.message || 'Cleaning operation failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleUndo = async () => {
    if (!datasetId) return;
    setBusy(true);
    setErrMsg(null);
    try {
      const res = await api.undoCleaning(datasetId);
      setStatusMsg(res.message);
      await refreshDataset(datasetId);
      await loadMeta();
    } catch (err: any) {
      setErrMsg(err?.response?.data?.detail || 'Undo failed.');
    } finally {
      setBusy(false);
    }
  };

  const numCols = columns.filter((c) => c.detected_type === 'numerical');

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">Data Cleaning Engine</h1>
          <p className="text-sm text-slate-400">
            Inspect affected records, apply Pandas transformations, and undo at any time.
          </p>
        </div>
        <button
          onClick={handleUndo}
          disabled={!canUndo || busy}
          className="btn-secondary text-xs"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Undo Last Operation
        </button>
      </div>

      {/* Before / After Comparison Bar */}
      {comparison && (
        <div className="panel-card p-4 grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
          <div>
            <span className="text-slate-500 block">Rows (Orig → Curr)</span>
            <span className="font-mono text-slate-100 font-semibold">
              {comparison.original_rows} → {comparison.current_rows}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Columns (Orig → Curr)</span>
            <span className="font-mono text-slate-100 font-semibold">
              {comparison.original_columns} → {comparison.current_columns}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Missing Cells</span>
            <span className="font-mono text-slate-100 font-semibold">
              {comparison.original_missing} → {comparison.current_missing}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Duplicates</span>
            <span className="font-mono text-slate-100 font-semibold">
              {comparison.original_duplicates} → {comparison.current_duplicates}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Quality Delta</span>
            <span
              className={`font-mono font-semibold ${
                comparison.quality_improvement >= 0 ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {comparison.quality_improvement >= 0 ? '+' : ''}
              {comparison.quality_improvement.toFixed(1)}% ({comparison.current_quality_score.toFixed(1)}%)
            </span>
          </div>
        </div>
      )}

      {statusMsg && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errMsg && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errMsg}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[#232a3b] pb-2">
        {[
          { id: 'missing', label: 'Missing Values' },
          { id: 'duplicates', label: `Duplicates (${dupInfo?.duplicate_count ?? 0})` },
          { id: 'types', label: 'Data Types' },
          { id: 'outliers', label: 'Outliers' },
          { id: 'columns', label: 'Column Cleaning' },
          { id: 'history', label: `History (${history.length})` },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => {
              setTab(t.id as CleaningTab);
              setPreviewRes(null);
            }}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors ${
              tab === t.id
                ? 'bg-blue-600 text-white'
                : 'bg-[#11151f] text-slate-400 hover:text-slate-200 border border-[#232a3b]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="panel-card p-5 space-y-4">
        {tab === 'missing' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Strategy</label>
                <select
                  value={missingOp}
                  onChange={(e) => setMissingOp(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0d1017] border border-[#232a3b] text-sm text-slate-100"
                >
                  <option value="fill_missing_mean">Fill Numerical with Mean</option>
                  <option value="fill_missing_median">Fill Numerical with Median</option>
                  <option value="fill_missing_mode">Fill with Mode (Most Frequent)</option>
                  <option value="fill_missing_custom">Fill with Custom Value</option>
                  <option value="drop_missing_rows">Remove Rows with Missing Values</option>
                  <option value="drop_missing_columns">Drop Columns &gt;= Threshold % Missing</option>
                </select>
              </div>

              {missingOp !== 'drop_missing_columns' && (
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Target Column</label>
                  <select
                    value={selectedCol}
                    onChange={(e) => setSelectedCol(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#0d1017] border border-[#232a3b] text-sm text-slate-100"
                  >
                    {columns.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name} ({c.null_count} missing)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {missingOp === 'fill_missing_custom' && (
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Custom Value</label>
                  <input
                    type="text"
                    value={customVal}
                    onChange={(e) => setCustomVal(e.target.value)}
                    placeholder="Enter fill value..."
                    className="w-full px-3 py-2 rounded-lg bg-[#0d1017] border border-[#232a3b] text-sm text-slate-100"
                  />
                </div>
              )}

              {missingOp === 'drop_missing_columns' && (
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Missing Threshold (%)</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={missingThresh}
                    onChange={(e) => setMissingThresh(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#0d1017] border border-[#232a3b] text-sm text-slate-100"
                  />
                </div>
              )}
            </div>

            <div className="flex gap-3">
              <button
                disabled={busy}
                onClick={() =>
                  runOperation(
                    {
                      operation: missingOp,
                      column: missingOp === 'drop_missing_columns' ? undefined : selectedCol,
                      custom_value: missingOp === 'fill_missing_custom' ? customVal : undefined,
                      threshold: missingOp === 'drop_missing_columns' ? Number(missingThresh) : undefined,
                    },
                    true
                  )
                }
                className="btn-secondary text-xs"
              >
                <Eye className="w-3.5 h-3.5" />
                Preview Affected Records
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  runOperation(
                    {
                      operation: missingOp,
                      column: missingOp === 'drop_missing_columns' ? undefined : selectedCol,
                      custom_value: missingOp === 'fill_missing_custom' ? customVal : undefined,
                      threshold: missingOp === 'drop_missing_columns' ? Number(missingThresh) : undefined,
                    },
                    false
                  )
                }
                className="btn-primary text-xs"
              >
                <Wand2 className="w-3.5 h-3.5" />
                Apply Cleaning
              </button>
            </div>
          </div>
        )}

        {tab === 'duplicates' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-medium text-slate-100">
                  Detected Duplicate Rows: {dupInfo?.duplicate_count ?? 0}
                </h3>
                <p className="text-xs text-slate-400">
                  Exact row duplicates are preserved until you choose to remove them.
                </p>
              </div>
              <button
                disabled={busy || (dupInfo?.duplicate_count ?? 0) === 0}
                onClick={() => runOperation({ operation: 'remove_duplicates' }, false)}
                className="btn-primary text-xs"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove Duplicate Rows
              </button>
            </div>

            {dupInfo && dupInfo.preview_rows.length > 0 && (
              <div className="overflow-x-auto border border-[#232a3b] rounded-lg">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#0d1017] text-slate-400">
                    <tr>
                      {Object.keys(dupInfo.preview_rows[0]).map((k) => (
                        <th key={k} className="px-3 py-2 font-medium whitespace-nowrap">
                          {k}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#232a3b]">
                    {dupInfo.preview_rows.slice(0, 15).map((r, i) => (
                      <tr key={i} className="hover:bg-[#161b26]">
                        {Object.keys(r).map((k) => (
                          <td key={k} className="px-3 py-2 font-mono text-slate-300 whitespace-nowrap">
                            {r[k] === null ? 'null' : String(r[k])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === 'types' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Column</label>
                <select
                  value={selectedCol}
                  onChange={(e) => setSelectedCol(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0d1017] border border-[#232a3b] text-sm text-slate-100"
                >
                  {columns.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name} ({c.pandas_dtype})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Target Type</label>
                <select
                  value={targetType}
                  onChange={(e) => setTargetType(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0d1017] border border-[#232a3b] text-sm text-slate-100"
                >
                  <option value="int">Integer</option>
                  <option value="float">Float</option>
                  <option value="string">String</option>
                  <option value="boolean">Boolean</option>
                  <option value="datetime">Date / Time</option>
                </select>
              </div>
            </div>
            <button
              disabled={busy}
              onClick={() =>
                runOperation({ operation: 'convert_type', column: selectedCol, target_type: targetType }, false)
              }
              className="btn-primary text-xs"
            >
              <Wand2 className="w-3.5 h-3.5" />
              Convert Data Type
            </button>
          </div>
        )}

        {tab === 'outliers' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Numerical Column</label>
                <select
                  value={numCols.some((c) => c.name === selectedCol) ? selectedCol : numCols[0]?.name || ''}
                  onChange={(e) => setSelectedCol(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0d1017] border border-[#232a3b] text-sm text-slate-100"
                >
                  {numCols.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Outlier Action</label>
                <select
                  value={outlierOp}
                  onChange={(e) => setOutlierOp(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0d1017] border border-[#232a3b] text-sm text-slate-100"
                >
                  <option value="cap_outliers_iqr">Cap Outliers (IQR Winsorization)</option>
                  <option value="remove_outliers_iqr">Remove Outlier Rows (IQR 1.5x)</option>
                  <option value="remove_outliers_zscore">Remove Outlier Rows (Z-Score &gt; 3)</option>
                </select>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                disabled={busy || numCols.length === 0}
                onClick={() =>
                  runOperation(
                    {
                      operation: outlierOp,
                      column: numCols.some((c) => c.name === selectedCol) ? selectedCol : numCols[0]?.name,
                    },
                    true
                  )
                }
                className="btn-secondary text-xs"
              >
                <Eye className="w-3.5 h-3.5" />
                Preview Outliers
              </button>
              <button
                disabled={busy || numCols.length === 0}
                onClick={() =>
                  runOperation(
                    {
                      operation: outlierOp,
                      column: numCols.some((c) => c.name === selectedCol) ? selectedCol : numCols[0]?.name,
                    },
                    false
                  )
                }
                className="btn-primary text-xs"
              >
                <Wand2 className="w-3.5 h-3.5" />
                Apply Outlier Handling
              </button>
            </div>
          </div>
        )}

        {tab === 'columns' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Operation</label>
                <select
                  value={colOp}
                  onChange={(e) => setColOp(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0d1017] border border-[#232a3b] text-sm text-slate-100"
                >
                  <option value="trim_whitespace">Trim Leading/Trailing Whitespace</option>
                  <option value="normalize_text_case">Normalize Text Case</option>
                  <option value="standardize_column_names">Standardize All Headers (snake_case)</option>
                  <option value="rename_column">Rename Column</option>
                  <option value="drop_columns">Drop Column</option>
                  <option value="replace_value">Replace Value</option>
                </select>
              </div>

              {colOp !== 'standardize_column_names' && (
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Column</label>
                  <select
                    value={selectedCol}
                    onChange={(e) => setSelectedCol(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#0d1017] border border-[#232a3b] text-sm text-slate-100"
                  >
                    {columns.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {colOp === 'normalize_text_case' && (
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Target Case</label>
                  <select
                    value={textCase}
                    onChange={(e) => setTextCase(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#0d1017] border border-[#232a3b] text-sm text-slate-100"
                  >
                    <option value="title">Title Case</option>
                    <option value="lower">lowercase</option>
                    <option value="upper">UPPERCASE</option>
                  </select>
                </div>
              )}

              {colOp === 'rename_column' && (
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">New Column Name</label>
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="new_column_name"
                    className="w-full px-3 py-2 rounded-lg bg-[#0d1017] border border-[#232a3b] text-sm text-slate-100"
                  />
                </div>
              )}

              {colOp === 'replace_value' && (
                <>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Find Value</label>
                    <input
                      type="text"
                      value={oldValue}
                      onChange={(e) => setOldValue(e.target.value)}
                      placeholder="Old value..."
                      className="w-full px-3 py-2 rounded-lg bg-[#0d1017] border border-[#232a3b] text-sm text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Replace With</label>
                    <input
                      type="text"
                      value={customVal}
                      onChange={(e) => setCustomVal(e.target.value)}
                      placeholder="New value..."
                      className="w-full px-3 py-2 rounded-lg bg-[#0d1017] border border-[#232a3b] text-sm text-slate-100"
                    />
                  </div>
                </>
              )}
            </div>

            <button
              disabled={busy}
              onClick={() =>
                runOperation(
                  {
                    operation: colOp,
                    column: colOp === 'standardize_column_names' ? undefined : selectedCol,
                    new_name: colOp === 'rename_column' ? newName : undefined,
                    text_case: colOp === 'normalize_text_case' ? textCase : undefined,
                    old_value: colOp === 'replace_value' ? oldValue : undefined,
                    custom_value: colOp === 'replace_value' ? customVal : undefined,
                  },
                  false
                )
              }
              className="btn-primary text-xs"
            >
              <Wand2 className="w-3.5 h-3.5" />
              Apply Column Cleaning
            </button>
          </div>
        )}

        {tab === 'history' && (
          <div className="space-y-3">
            {history.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-400">
                <History className="w-6 h-6 mx-auto mb-2 text-slate-500" />
                No cleaning operations recorded yet.
              </div>
            ) : (
              history.map((h) => (
                <div
                  key={h.id}
                  className="p-3.5 rounded-lg bg-[#0d1017] border border-[#232a3b] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-100">{h.description}</p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Operation: <span className="font-mono text-blue-400">{h.operation}</span> •{' '}
                      {h.records_affected} records affected
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-slate-500">
                    {new Date(h.timestamp).toLocaleString()}
                  </span>
                </div>
              ))
            )}
          </div>
        )}

        {/* Preview Affected Records Box */}
        {previewRes && (
          <div className="mt-4 p-4 rounded-lg bg-[#0d1017] border border-blue-500/30 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-blue-300">
                {previewRes.message} ({previewRes.affected_records} records affected)
              </p>
              <button
                onClick={() => setPreviewRes(null)}
                className="text-xs text-slate-400 hover:text-slate-200"
              >
                Dismiss
              </button>
            </div>
            {previewRes.preview_rows && previewRes.preview_rows.length > 0 && (
              <div className="overflow-x-auto max-h-60">
                <table className="w-full text-xs text-left">
                  <thead className="text-slate-400 border-b border-[#232a3b]">
                    <tr>
                      {Object.keys(previewRes.preview_rows[0]).map((k) => (
                        <th key={k} className="px-2.5 py-1.5 font-medium whitespace-nowrap">
                          {k}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#232a3b]">
                    {previewRes.preview_rows.map((r, i) => (
                      <tr key={i}>
                        {Object.keys(r).map((k) => (
                          <td key={k} className="px-2.5 py-1.5 font-mono text-slate-300 whitespace-nowrap">
                            {r[k] === null ? 'null' : String(r[k])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
