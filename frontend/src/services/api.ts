import axios from 'axios';
import type {
  AIInsightResponse,
  CleaningResponse,
  ColumnProfile,
  DataQualityScore,
  DatasetOverview,
  DatasetUploadResponse,
  InsightItem,
  PreviewResponse,
  SampleDatasetInfo,
} from '../types/dataset';

const configuredApiBase = import.meta.env.VITE_API_URL || import.meta.env.BACKEND_URL;
const API_BASE = (configuredApiBase || (import.meta.env.PROD ? 'https://edalysis.onrender.com' : ''))
  .replace(/\/+$/, '')
  .replace(/\/api$/i, '');

const client = axios.create({
  baseURL: `${API_BASE}/api`,
  timeout: 60000,
});

client.interceptors.response.use((response) => {
  const contentType = String(response.headers['content-type'] || '');
  if (contentType.includes('text/html')) {
    throw new Error(
      'The API returned the frontend page instead of data. Check VITE_API_URL and redeploy the frontend.'
    );
  }
  return response;
});

const SESSION_KEY = 'edalysis_session_id';

export function getSessionId(): string {
  let sid = localStorage.getItem(SESSION_KEY);
  if (!sid) {
    sid = crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '') : `${Date.now()}${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(SESSION_KEY, sid);
  }
  return sid;
}

client.interceptors.request.use((config) => {
  config.headers['X-Session-Id'] = getSessionId();
  return config;
});

export const api = {
  async listSamples(): Promise<SampleDatasetInfo[]> {
    const res = await client.get('/samples');
    return res.data.samples;
  },

  async loadSample(sampleId: string): Promise<DatasetUploadResponse> {
    const res = await client.post('/samples/' + encodeURIComponent(sampleId) + '/load');
    if (!res.data || typeof res.data.dataset_id !== 'string') {
      throw new Error('The API did not return a dataset ID. Check the backend URL and try again.');
    }
    if (res.data.session_id) {
      localStorage.setItem(SESSION_KEY, res.data.session_id);
    }
    return res.data;
  },

  async uploadDataset(
    file: File,
    onProgress?: (pct: number) => void
  ): Promise<DatasetUploadResponse> {
    const form = new FormData();
    form.append('file', file);
    const res = await client.post('/dataset/upload', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (evt) => {
        if (onProgress && evt.total) {
          onProgress(Math.round((evt.loaded / evt.total) * 100));
        }
      },
    });
    if (!res.data || typeof res.data.dataset_id !== 'string') {
      throw new Error('The API did not return a dataset ID. Check the backend URL and try again.');
    }
    if (res.data.session_id) {
      localStorage.setItem(SESSION_KEY, res.data.session_id);
    }
    return res.data;
  },

  async getOverview(datasetId: string): Promise<DatasetOverview> {
    const res = await client.get(`/dataset/${datasetId}/overview`);
    return res.data;
  },

  async getPreview(datasetId: string, limit = 100, offset = 0): Promise<PreviewResponse> {
    const res = await client.get(`/dataset/${datasetId}/preview`, { params: { limit, offset } });
    return res.data;
  },

  async getColumns(datasetId: string): Promise<ColumnProfile[]> {
    const res = await client.get(`/dataset/${datasetId}/columns`);
    return res.data.columns;
  },

  async getQuality(datasetId: string): Promise<DataQualityScore> {
    const res = await client.get(`/dataset/${datasetId}/quality`);
    return res.data;
  },

  async getDuplicates(datasetId: string): Promise<{ duplicate_count: number; preview_rows: Record<string, unknown>[] }> {
    const res = await client.get(`/dataset/${datasetId}/duplicates`);
    return res.data;
  },

  async cleanDataset(datasetId: string, payload: Record<string, unknown>): Promise<CleaningResponse> {
    const res = await client.post(`/dataset/${datasetId}/clean`, payload);
    return res.data;
  },

  async getCleaningHistory(datasetId: string) {
    const res = await client.get(`/dataset/${datasetId}/cleaning-history`);
    return res.data;
  },

  async undoCleaning(datasetId: string) {
    const res = await client.post(`/dataset/${datasetId}/undo`);
    return res.data;
  },

  async getStatistics(datasetId: string) {
    const res = await client.get(`/dataset/${datasetId}/statistics`);
    return res.data;
  },

  async getDistributions(datasetId: string, column?: string) {
    const res = await client.get(`/dataset/${datasetId}/distributions`, {
      params: column ? { column } : undefined,
    });
    return res.data;
  },

  async getCorrelations(datasetId: string, columns?: string[]) {
    const res = await client.get(`/dataset/${datasetId}/correlations`, {
      params: columns && columns.length ? { columns: columns.join(',') } : undefined,
    });
    return res.data;
  },

  async getOutliers(datasetId: string) {
    const res = await client.get(`/dataset/${datasetId}/outliers`);
    return res.data;
  },

  async getBivariate(datasetId: string, colX: string, colY: string) {
    const res = await client.get(`/dataset/${datasetId}/bivariate`, {
      params: { col_x: colX, col_y: colY },
    });
    return res.data;
  },

  async getInsights(datasetId: string): Promise<InsightItem[]> {
    const res = await client.get(`/dataset/${datasetId}/insights`);
    return res.data.insights;
  },

  async getAIInsights(datasetId: string): Promise<AIInsightResponse> {
    const res = await client.get(`/dataset/${datasetId}/ai-insights`);
    return res.data;
  },

  async downloadReportPdf(datasetId: string): Promise<Blob> {
    const res = await client.post(`/dataset/${datasetId}/report`, {}, { responseType: 'blob' });
    return res.data;
  },

  async downloadCleanedCsv(datasetId: string): Promise<Blob> {
    const res = await client.get(`/dataset/${datasetId}/download/cleaned`, { responseType: 'blob' });
    return res.data;
  },

  async downloadOriginalCsv(datasetId: string): Promise<Blob> {
    const res = await client.get(`/dataset/${datasetId}/download/original`, { responseType: 'blob' });
    return res.data;
  },

  async exportJson(datasetId: string): Promise<Blob> {
    const res = await client.get(`/dataset/${datasetId}/export/json`, { responseType: 'blob' });
    return res.data;
  },

  async deleteDataset(datasetId: string): Promise<void> {
    await client.delete(`/dataset/${datasetId}`);
  },
};
