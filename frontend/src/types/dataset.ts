export type DetectedType = 'numerical' | 'categorical' | 'boolean' | 'datetime';

export interface SampleDatasetInfo {
  id: string;
  name: string;
  filename: string;
  description: string;
}

export interface DatasetUploadResponse {
  dataset_id: string;
  session_id: string;
  filename: string;
  rows: number;
  columns: number;
  encoding: string;
  delimiter: string;
  message: string;
}

export interface DatasetOverview {
  dataset_id: string;
  filename: string;
  total_rows: number;
  total_columns: number;
  total_cells: number;
  memory_usage_bytes: number;
  memory_usage_readable: string;
  duplicate_rows: number;
  missing_cells: number;
  completeness_pct: number;
  data_quality_score: number;
  type_counts: Record<string, number>;
  encoding: string;
  delimiter: string;
  created_at: string;
  updated_at: string;
}

export interface ColumnProfile {
  name: string;
  detected_type: DetectedType;
  pandas_dtype: string;
  non_null_count: number;
  null_count: number;
  missing_pct: number;
  unique_count: number;
  duplicate_frequency: number;
  sample_values: unknown[];
  mean?: number | null;
  median?: number | null;
  mode?: unknown;
  min_val?: unknown;
  max_val?: unknown;
  std?: number | null;
  variance?: number | null;
  q25?: number | null;
  q50?: number | null;
  q75?: number | null;
  iqr?: number | null;
  skewness?: number | null;
  kurtosis?: number | null;
  most_frequent?: unknown;
  most_frequent_count?: number | null;
  least_frequent?: unknown;
  least_frequent_count?: number | null;
  cardinality?: number | null;
  top_categories?: { value: string; count: number; percentage: number }[] | null;
  flags: string[];
}

export interface DataQualityScore {
  overall_score: number;
  completeness_score: number;
  uniqueness_score: number;
  validity_score: number;
  formula_note: string;
  disclaimer: string;
  issues_summary: Record<string, number>;
}

export interface CleaningComparison {
  original_rows: number;
  current_rows: number;
  original_columns: number;
  current_columns: number;
  original_missing: number;
  current_missing: number;
  original_duplicates: number;
  current_duplicates: number;
  original_quality_score: number;
  current_quality_score: number;
  quality_improvement: number;
}

export interface CleaningHistoryEntry {
  id: string;
  operation: string;
  description: string;
  columns_affected: string[];
  records_affected: number;
  timestamp: string;
  before_summary: Record<string, number>;
  after_summary: Record<string, number>;
}

export interface CleaningResponse {
  preview_only: boolean;
  affected_records: number;
  message: string;
  preview_rows?: Record<string, unknown>[] | null;
  comparison: CleaningComparison;
  history_entry?: CleaningHistoryEntry | null;
}

export interface InsightItem {
  id: string;
  title: string;
  explanation: string;
  columns: string[];
  supporting_value: string;
  severity: 'high' | 'medium' | 'low' | 'info';
  category: string;
  recommendation: string;
}

export interface AIInsightResponse {
  dataset_id: string;
  insights: string;
  model: string;
  available: boolean;
}

export interface PreviewResponse {
  total_rows: number;
  total_columns: number;
  columns: string[];
  rows: Record<string, unknown>[];
  offset: number;
  limit: number;
}
