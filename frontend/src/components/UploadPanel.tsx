import React, { useEffect, useRef, useState } from 'react';
import { FileSpreadsheet, Loader2, Sparkles, Upload, X, AlertCircle } from 'lucide-react';
import { api } from '../services/api';
import type { SampleDatasetInfo } from '../types/dataset';
import { useDataset } from '../hooks/useDataset';

interface UploadPanelProps {
  onSuccess?: () => void;
  onClose?: () => void;
  compact?: boolean;
}

export const UploadPanel: React.FC<UploadPanelProps> = ({ onSuccess, onClose, compact = false }) => {
  const { uploadFile, loadSample, loading, uploadProgress, error, setError } = useDataset();
  const [dragActive, setDragActive] = useState(false);
  const [samples, setSamples] = useState<SampleDatasetInfo[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.listSamples().then(setSamples).catch(() => {});
  }, []);

  const handleFile = async (file: File) => {
    setError(null);
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setError('Only .csv files are supported. Please select a valid CSV file.');
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      setError('File exceeds the 50 MB upload limit.');
      return;
    }
    try {
      await uploadFile(file);
      onSuccess?.();
    } catch {
      // Error is handled in context
    }
  };

  const handleSample = async (sampleId: string) => {
    setError(null);
    try {
      await loadSample(sampleId);
      onSuccess?.();
    } catch {
      // Error is handled in context
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Upload CSV Dataset</h2>
          <p className="text-sm text-slate-400">
            Supports UTF-8 & alternative encodings, auto-detected delimiters, up to 50 MB.
          </p>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-[#1e2536]"
            aria-label="Close upload dialog"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          const f = e.dataTransfer.files?.[0];
          if (f) handleFile(f);
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`cursor-pointer border-2 border-dashed rounded-xl p-8 text-center transition-colors ${
          dragActive
            ? 'border-blue-500 bg-blue-500/10'
            : 'border-[#232a3b] hover:border-blue-500/60 bg-[#0d1017]'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
          }}
        />
        {loading ? (
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="w-9 h-9 text-blue-400 animate-spin" />
            <p className="text-sm font-medium text-slate-200">
              {uploadProgress > 0 && uploadProgress < 100
                ? `Uploading... ${uploadProgress}%`
                : 'Profiling dataset...'}
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center">
              <Upload className="w-6 h-6 text-blue-400" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-200">
                Drag and drop your CSV file here, or <span className="text-blue-400">browse</span>
              </p>
              <p className="text-xs text-slate-500 mt-1">CSV files only • Max 50 MB</p>
            </div>
          </div>
        )}
      </div>

      {!compact && samples.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <Sparkles className="w-3.5 h-3.5 text-violet-400" />
            <span>Try Sample Dataset</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {samples.map((s) => (
              <button
                key={s.id}
                disabled={loading}
                onClick={() => handleSample(s.id)}
                className="text-left p-3.5 rounded-xl bg-[#161b26] hover:bg-[#1c2333] border border-[#232a3b] hover:border-blue-500/40 transition-all group"
              >
                <div className="flex items-center gap-2 mb-1.5">
                  <FileSpreadsheet className="w-4 h-4 text-blue-400 shrink-0" />
                  <span className="text-sm font-medium text-slate-100 group-hover:text-blue-300 truncate">
                    {s.name}
                  </span>
                </div>
                <p className="text-xs text-slate-400 line-clamp-2">{s.description}</p>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
