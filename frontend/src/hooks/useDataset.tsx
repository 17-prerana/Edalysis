import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../services/api';
import type {
  AIInsightResponse,
  ColumnProfile,
  DataQualityScore,
  DatasetOverview,
  InsightItem,
  PreviewResponse,
} from '../types/dataset';

interface DatasetContextValue {
  datasetId: string | null;
  overview: DatasetOverview | null;
  quality: DataQualityScore | null;
  columns: ColumnProfile[];
  preview: PreviewResponse | null;
  insights: InsightItem[];
  aiInsights: AIInsightResponse | null;
  aiInsightsLoading: boolean;
  loading: boolean;
  error: string | null;
  uploadProgress: number;
  setError: (err: string | null) => void;
  uploadFile: (file: File) => Promise<void>;
  loadSample: (sampleId: string) => Promise<void>;
  refreshDataset: (idOverride?: string) => Promise<void>;
  fetchAIInsights: () => Promise<void>;
  clearDataset: () => Promise<void>;
}

const DatasetContext = createContext<DatasetContextValue | undefined>(undefined);
const DATASET_STORAGE_KEY = 'edalysis_dataset_id';

function getStoredDatasetId(): string | null {
  const id = localStorage.getItem(DATASET_STORAGE_KEY);
  if (id === 'undefined' || id === 'null') {
    localStorage.removeItem(DATASET_STORAGE_KEY);
    return null;
  }
  return id;
}

export const DatasetProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [datasetId, setDatasetId] = useState<string | null>(() =>
    getStoredDatasetId()
  );
  const [overview, setOverview] = useState<DatasetOverview | null>(null);
  const [quality, setQuality] = useState<DataQualityScore | null>(null);
  const [columns, setColumns] = useState<ColumnProfile[]>([]);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [insights, setInsights] = useState<InsightItem[]>([]);
  const [aiInsights, setAIInsights] = useState<AIInsightResponse | null>(null);
  const [aiInsightsLoading, setAIInsightsLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);

  const refreshDataset = useCallback(
    async (idOverride?: string) => {
      const targetId = idOverride || datasetId;
      if (!targetId) return;
      setLoading(true);
      setError(null);
      try {
        const [ov, qual, cols, prev, ins] = await Promise.all([
          api.getOverview(targetId),
          api.getQuality(targetId),
          api.getColumns(targetId),
          api.getPreview(targetId, 100, 0),
          api.getInsights(targetId),
        ]);
        setOverview(ov);
        setQuality(qual);
        setColumns(cols);
        setPreview(prev);
        setInsights(ins);
        // AI insights are best-effort (requires GEMINI_API_KEY on backend)
        try {
          const ai = await api.getAIInsights(targetId);
          setAIInsights(ai);
        } catch {
          setAIInsights(null);
        }
      } catch (err: any) {
        const msg = err?.response?.data?.detail || err?.message || 'Failed to load dataset.';
        setError(msg);
        if (err?.response?.status === 400 || err?.response?.status === 403 || err?.response?.status === 404) {
          localStorage.removeItem(DATASET_STORAGE_KEY);
          setDatasetId(null);
          setOverview(null);
          setQuality(null);
          setColumns([]);
          setPreview(null);
          setInsights([]);
        }
      } finally {
        setLoading(false);
      }
    },
    [datasetId]
  );

  useEffect(() => {
    if (datasetId && !overview) {
      refreshDataset(datasetId);
    }
  }, [datasetId, overview, refreshDataset]);

  const uploadFile = async (file: File) => {
    setLoading(true);
    setError(null);
    setUploadProgress(0);
    try {
      const res = await api.uploadDataset(file, (pct) => setUploadProgress(pct));
      localStorage.setItem(DATASET_STORAGE_KEY, res.dataset_id);
      setDatasetId(res.dataset_id);
      await refreshDataset(res.dataset_id);
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || 'Upload failed.';
      setError(msg);
      throw new Error(msg);
    } finally {
      setLoading(false);
      setUploadProgress(0);
    }
  };

  const loadSample = async (sampleId: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.loadSample(sampleId);
      localStorage.setItem(DATASET_STORAGE_KEY, res.dataset_id);
      setDatasetId(res.dataset_id);
      await refreshDataset(res.dataset_id);
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || 'Failed to load sample dataset.';
      setError(msg);
      throw new Error(msg);
    } finally {
      setLoading(false);
    }
  };

  const fetchAIInsights = useCallback(async () => {
    const targetId = datasetId;
    if (!targetId) return;
    setAIInsightsLoading(true);
    try {
      const ai = await api.getAIInsights(targetId);
      setAIInsights(ai);
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || 'Failed to fetch AI insights.';
      setError(msg);
      setAIInsights(null);
    } finally {
      setAIInsightsLoading(false);
    }
  }, [datasetId]);

  const clearDataset = async () => {
    if (datasetId) {
      try {
        await api.deleteDataset(datasetId);
      } catch {
        // Ignore if already expired
      }
    }
    localStorage.removeItem(DATASET_STORAGE_KEY);
    setDatasetId(null);
    setOverview(null);
    setQuality(null);
    setColumns([]);
    setPreview(null);
    setInsights([]);
    setAIInsights(null);
    setError(null);
  };

  return (
    <DatasetContext.Provider
      value={{
        datasetId,
        overview,
        quality,
        columns,
        preview,
        insights,
        aiInsights,
        aiInsightsLoading,
        loading,
        error,
        uploadProgress,
        setError,
        uploadFile,
        loadSample,
        refreshDataset,
        fetchAIInsights,
        clearDataset,
      }}
    >
      {children}
    </DatasetContext.Provider>
  );
};

export function useDataset() {
  const ctx = useContext(DatasetContext);
  if (!ctx) {
    throw new Error('useDataset must be used within a DatasetProvider');
  }
  return ctx;
}
