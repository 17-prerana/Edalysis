import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { DatasetProvider } from './hooks/useDataset';
import { WorkspaceLayout } from './layouts/WorkspaceLayout';
import { LandingPage } from './pages/LandingPage';
import { OverviewPage } from './pages/OverviewPage';
import { DataPreviewPage } from './pages/DataPreviewPage';
import { DataCleaningPage } from './pages/DataCleaningPage';
import { ExploratoryAnalysisPage } from './pages/ExploratoryAnalysisPage';
import { VisualizationsPage } from './pages/VisualizationsPage';
import { InsightsPage } from './pages/InsightsPage';
import { ReportsPage } from './pages/ReportsPage';

export function App() {
  return (
    <DatasetProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/workspace" element={<WorkspaceLayout />}>
            <Route index element={<Navigate to="/workspace/overview" replace />} />
            <Route path="overview" element={<OverviewPage />} />
            <Route path="preview" element={<DataPreviewPage />} />
            <Route path="cleaning" element={<DataCleaningPage />} />
            <Route path="eda" element={<ExploratoryAnalysisPage />} />
            <Route path="visualizations" element={<VisualizationsPage />} />
            <Route path="insights" element={<InsightsPage />} />
            <Route path="reports" element={<ReportsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </DatasetProvider>
  );
}

export default App;
