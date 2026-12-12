import React, { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Eye,
  FileText,
  LayoutDashboard,
  Lightbulb,
  Menu,
  Microscope,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import { UploadPanel } from '../components/UploadPanel';
import { useDataset } from '../hooks/useDataset';

const NAV_ITEMS = [
  { to: '/workspace/overview', label: 'Overview', icon: LayoutDashboard },
  { to: '/workspace/preview', label: 'Data Preview', icon: Eye },
  { to: '/workspace/cleaning', label: 'Data Cleaning', icon: Wand2 },
  { to: '/workspace/eda', label: 'Exploratory Analysis', icon: Microscope },
  { to: '/workspace/visualizations', label: 'Visualizations', icon: BarChart3 },
  { to: '/workspace/insights', label: 'Insights', icon: Lightbulb },
  { to: '/workspace/reports', label: 'Reports', icon: FileText },
];

export const WorkspaceLayout: React.FC = () => {
  const { datasetId, overview, clearDataset, loading, error } = useDataset();
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();

  const handleClear = async () => {
    await clearDataset();
    navigate('/workspace/overview');
  };

  return (
    <div className="min-h-screen bg-[#090b10] text-slate-100 flex">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-[#0d1017] border-r border-[#232a3b] flex flex-col transition-transform lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-[#232a3b]">
          <Link to="/">
            <Logo size={26} />
          </Link>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1 text-slate-400 hover:text-slate-200"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Active Dataset Status */}
        <div className="p-4 border-b border-[#232a3b]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
            Active Dataset
          </p>
          {overview ? (
            <div className="p-3 rounded-lg bg-[#11151f] border border-[#232a3b] space-y-1.5">
              <p className="text-sm font-medium text-slate-100 truncate" title={overview.filename}>
                {overview.filename}
              </p>
              <div className="flex items-center justify-between text-xs text-slate-400 font-mono">
                <span>{overview.total_rows.toLocaleString()} rows</span>
                <span>{overview.total_columns} cols</span>
              </div>
              <div className="flex items-center gap-1.5 pt-1">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span className="text-[11px] text-emerald-400">
                  Quality: {overview.data_quality_score.toFixed(1)}%
                </span>
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-lg bg-[#11151f] border border-dashed border-[#232a3b] text-xs text-slate-400">
              No dataset loaded
            </div>
          )}

          <div className="mt-3 flex gap-2">
            <button
              onClick={() => setShowUploadModal(true)}
              className="btn-primary flex-1 text-xs py-1.5 px-2.5"
            >
              <Upload className="w-3.5 h-3.5" />
              {datasetId ? 'New CSV' : 'Upload CSV'}
            </button>
            {datasetId && (
              <button
                onClick={handleClear}
                disabled={loading}
                title="Clear dataset"
                className="btn-secondary text-xs py-1.5 px-2.5 text-red-400 hover:text-red-300"
                aria-label="Clear dataset"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-blue-600/15 text-blue-400 border border-blue-500/30'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-[#161b26] border border-transparent'
                }`
              }
            >
              <item.icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-[#232a3b] text-[11px] text-slate-500">
          EDANinja • Master your data.
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar for mobile */}
        <header className="lg:hidden h-14 px-4 border-b border-[#232a3b] bg-[#0d1017] flex items-center justify-between">
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="p-1.5 rounded-lg text-slate-300 hover:bg-[#161b26]"
            aria-label="Open navigation"
          >
            <Menu className="w-5 h-5" />
          </button>
          <Logo size={24} />
          <button onClick={() => setShowUploadModal(true)} className="btn-primary text-xs py-1.5 px-2.5">
            Upload
          </button>
        </header>

        <main className="flex-1 p-5 md:p-7 max-w-7xl w-full mx-auto">
          {error && !showUploadModal && (
            <div className="mb-5 p-3.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
              {error}
            </div>
          )}

          {!datasetId ? (
            <div className="max-w-3xl mx-auto mt-6 panel-card p-6 md:p-8">
              <UploadPanel />
            </div>
          ) : (
            <Outlet />
          )}
        </main>
      </div>

      {/* Upload Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="panel-card max-w-2xl w-full p-6 shadow-2xl">
            <UploadPanel
              onSuccess={() => setShowUploadModal(false)}
              onClose={() => setShowUploadModal(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
};
