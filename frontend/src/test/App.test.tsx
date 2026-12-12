import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import { api } from '../services/api';

vi.mock('../services/api', () => ({
  getSessionId: () => 'test-session',
  api: {
    listSamples: vi.fn().mockResolvedValue([
      {
        id: 'sales_data',
        name: 'Retail Sales Dataset',
        filename: 'sales_data.csv',
        description: 'Sample sales dataset',
      },
    ]),
    loadSample: vi.fn().mockResolvedValue({
      dataset_id: 'ds123',
      session_id: 'test-session',
      filename: 'sales_data.csv',
      rows: 37,
      columns: 10,
      encoding: 'utf-8',
      delimiter: ',',
      message: 'Loaded',
    }),
    uploadDataset: vi.fn(),
    getOverview: vi.fn().mockResolvedValue({
      dataset_id: 'ds123',
      filename: 'sales_data.csv',
      total_rows: 37,
      total_columns: 10,
      total_cells: 370,
      memory_usage_bytes: 4096,
      memory_usage_readable: '4.0 KB',
      duplicate_rows: 2,
      missing_cells: 4,
      completeness_pct: 98.9,
      data_quality_score: 88.5,
      type_counts: { numerical: 4, categorical: 5, boolean: 0, datetime: 1 },
      encoding: 'utf-8',
      delimiter: ',',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }),
    getQuality: vi.fn().mockResolvedValue({
      overall_score: 88.5,
      completeness_score: 98.9,
      uniqueness_score: 94.6,
      validity_score: 70.0,
      formula_note: 'Overall = 40% Completeness + 30% Uniqueness + 30% Validity',
      disclaimer: 'Indicative measure.',
      issues_summary: {},
    }),
    getColumns: vi.fn().mockResolvedValue([
      {
        name: 'revenue',
        detected_type: 'numerical',
        pandas_dtype: 'float64',
        non_null_count: 36,
        null_count: 1,
        missing_pct: 2.7,
        unique_count: 30,
        duplicate_frequency: 6,
        sample_values: [359.88, 597.5],
        mean: 1000,
        median: 600,
        std: 200,
        iqr: 300,
        flags: [],
      },
    ]),
    getPreview: vi.fn().mockResolvedValue({
      total_rows: 37,
      total_columns: 1,
      columns: ['revenue'],
      rows: [{ revenue: 359.88 }, { revenue: 597.5 }],
      offset: 0,
      limit: 100,
    }),
    getInsights: vi.fn().mockResolvedValue([
      {
        id: 'ins1',
        title: 'Duplicate Rows Detected',
        explanation: 'Found 2 duplicate rows.',
        columns: ['order_id'],
        supporting_value: '2 duplicate rows',
        severity: 'high',
        category: 'Data Quality',
        recommendation: 'Remove duplicates.',
      },
    ]),
    getCleaningHistory: vi.fn().mockResolvedValue({
      can_undo: false,
      history: [],
      comparison: {
        original_rows: 37,
        current_rows: 37,
        original_columns: 10,
        current_columns: 10,
        original_missing: 4,
        current_missing: 4,
        original_duplicates: 2,
        current_duplicates: 2,
        original_quality_score: 88.5,
        current_quality_score: 88.5,
        quality_improvement: 0,
      },
    }),
    getDuplicates: vi.fn().mockResolvedValue({ duplicate_count: 2, preview_rows: [] }),
    cleanDataset: vi.fn().mockResolvedValue({
      preview_only: false,
      affected_records: 2,
      message: 'Removed 2 duplicate rows',
      comparison: {},
    }),
    downloadReportPdf: vi.fn().mockResolvedValue(new Blob(['%PDF-1.4'], { type: 'application/pdf' })),
    downloadCleanedCsv: vi.fn().mockResolvedValue(new Blob(['a,b\n1,2'], { type: 'text/csv' })),
    downloadOriginalCsv: vi.fn().mockResolvedValue(new Blob(['a,b\n1,2'], { type: 'text/csv' })),
    exportJson: vi.fn().mockResolvedValue(new Blob(['{}'], { type: 'application/json' })),
    deleteDataset: vi.fn().mockResolvedValue(undefined),
  },
}));

describe('EDANinja Application', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.pushState({}, '', '/');
  });

  it('renders the landing page with hero heading and CTA', () => {
    render(<App />);
    expect(screen.getByText(/Your data has a story\. Let's uncover it\./i)).toBeInTheDocument();
    expect(screen.getAllByText(/Start Analyzing/i).length).toBeGreaterThan(0);
  });

  it('navigates to workspace and loads a sample dataset', async () => {
    render(<App />);
    const startButtons = screen.getAllByRole('button', { name: /Start Analyzing/i });
    fireEvent.click(startButtons[0]);

    await waitFor(() => {
      expect(screen.getByText(/Upload CSV Dataset/i)).toBeInTheDocument();
    });

    const sampleBtn = await screen.findByText(/Retail Sales Dataset/i);
    fireEvent.click(sampleBtn);

    await waitFor(() => {
      expect(api.loadSample).toHaveBeenCalledWith('sales_data');
      expect(screen.getByText(/Dataset Overview/i)).toBeInTheDocument();
    });
  });

  it('displays error message when non-CSV file is selected', async () => {
    window.history.pushState({}, '', '/workspace/overview');
    render(<App />);

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const badFile = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    Object.defineProperty(input, 'files', { value: [badFile], configurable: true });
    fireEvent.change(input);

    await waitFor(() => {
      expect(screen.getAllByText(/Only \.csv files are supported/i).length).toBeGreaterThan(0);
    });
  });
});
