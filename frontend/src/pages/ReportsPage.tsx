import React, { useState } from 'react';
import { CheckCircle2, Download, FileJson, FileSpreadsheet, FileText, Loader2 } from 'lucide-react';
import { useDataset } from '../hooks/useDataset';
import { api } from '../services/api';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const ReportsPage: React.FC = () => {
  const { datasetId, overview } = useDataset();
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!datasetId || !overview) {
    return <div className="text-sm text-stone-600">Load a dataset to generate reports.</div>;
  }

  const baseName = overview.filename.replace(/\.csv$/i, '');

  const handleDownload = async (action: 'pdf' | 'cleaned' | 'original' | 'json') => {
    setBusyAction(action);
    setError(null);
    try {
      if (action === 'pdf') {
        const blob = await api.downloadReportPdf(datasetId);
        triggerDownload(blob, `${baseName}_edalysis_report.pdf`);
      } else if (action === 'cleaned') {
        const blob = await api.downloadCleanedCsv(datasetId);
        triggerDownload(blob, `${baseName}_cleaned.csv`);
      } else if (action === 'original') {
        const blob = await api.downloadOriginalCsv(datasetId);
        triggerDownload(blob, `${baseName}_original.csv`);
      } else {
        const blob = await api.exportJson(datasetId);
        triggerDownload(blob, `${baseName}_analysis.json`);
      }
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Export failed. Please try again.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-stone-900">Reports &amp; Exports</h1>
        <p className="text-sm text-stone-600">
          Generate a comprehensive ReportLab PDF report or export your cleaned dataset and JSON summary.
        </p>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* PDF Report Card */}
        <div className="panel-card p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <div className="w-10 h-10 rounded-lg bg-blue-500/15 border border-blue-500/30 flex items-center justify-center">
              <FileText className="w-5 h-5 text-blue-400" />
            </div>
            <h2 className="text-base font-semibold text-stone-900">Executive PDF Report</h2>
            <p className="text-sm text-stone-600">
              Multi-page formatted PDF with cover page, executive summary, dataset profile, cleaning
              comparison, descriptive statistics, embedded Matplotlib charts, and automated insights.
            </p>
            <ul className="space-y-1.5 text-xs text-stone-700 pt-1">
              {[
                'Cover page with dataset dimensions & quality score',
                'Column-level profile & missingness breakdown',
                'Embedded distribution, correlation & outlier charts',
                'Actionable insights & next-step recommendations',
              ].map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <button
            onClick={() => handleDownload('pdf')}
            disabled={busyAction !== null}
            className="btn-primary w-full py-2.5"
          >
            {busyAction === 'pdf' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            Download PDF Report
          </button>
        </div>

        {/* Data Exports Card */}
        <div className="panel-card p-6 space-y-4">
          <div className="w-10 h-10 rounded-lg bg-violet-500/15 border border-violet-500/30 flex items-center justify-center">
            <FileSpreadsheet className="w-5 h-5 text-violet-400" />
          </div>
          <h2 className="text-base font-semibold text-stone-900">Dataset &amp; Analysis Exports</h2>
          <p className="text-sm text-stone-600">
            Download your cleaned CSV after applying transformations, retrieve the original raw CSV, or
            export the full statistical profile as JSON.
          </p>

          <div className="space-y-3 pt-2">
            <button
              onClick={() => handleDownload('cleaned')}
              disabled={busyAction !== null}
              className="btn-primary w-full justify-between"
            >
              <span className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4" />
                Download Cleaned CSV
              </span>
              {busyAction === 'cleaned' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            </button>

            <button
              onClick={() => handleDownload('original')}
              disabled={busyAction !== null}
              className="btn-secondary w-full justify-between"
            >
              <span className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-stone-600" />
                Download Original CSV
              </span>
              {busyAction === 'original' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            </button>

            <button
              onClick={() => handleDownload('json')}
              disabled={busyAction !== null}
              className="btn-secondary w-full justify-between"
            >
              <span className="flex items-center gap-2">
                <FileJson className="w-4 h-4 text-emerald-400" />
                Download Analysis Summary (JSON)
              </span>
              {busyAction === 'json' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
