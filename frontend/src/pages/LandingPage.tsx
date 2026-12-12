import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Lightbulb,
  ShieldCheck,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import { useDataset } from '../hooks/useDataset';

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const { loadSample, loading } = useDataset();

  const handleTrySample = async (id: string) => {
    try {
      await loadSample(id);
      navigate('/workspace/overview');
    } catch {
      navigate('/workspace/overview');
    }
  };

  return (
    <div className="min-h-screen bg-[#090b10] text-slate-100 flex flex-col">
      {/* Navbar */}
      <header className="sticky top-0 z-30 border-b border-[#232a3b] bg-[#090b10]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center">
            <Logo />
          </Link>
          <nav className="hidden md:flex items-center gap-7 text-sm text-slate-400">
            <a href="#features" className="hover:text-slate-100 transition-colors">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-slate-100 transition-colors">
              How It Works
            </a>
            <a href="#preview" className="hover:text-slate-100 transition-colors">
              Workspace
            </a>
          </nav>
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/workspace/overview')}
              className="btn-primary"
            >
              Start Analyzing
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-6 pt-20 pb-16 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#161b26] border border-[#232a3b] text-xs font-medium text-blue-400 mb-6">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Master your data. • Automated CSV Cleaning &amp; EDA</span>
        </div>

        <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-slate-50 max-w-3xl mx-auto leading-tight">
          Your data has a story. Let&apos;s uncover it.
        </h1>

        <p className="mt-5 text-base md:text-lg text-slate-400 max-w-2xl mx-auto leading-relaxed">
          Upload your CSV, clean messy datasets, discover hidden patterns, visualize insights, and
          generate professional reports — all in one workspace.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
          <button
            onClick={() => navigate('/workspace/overview')}
            className="btn-primary px-6 py-3 text-base"
          >
            Start Analyzing
            <ArrowRight className="w-4 h-4" />
          </button>
          <a href="#features" className="btn-secondary px-6 py-3 text-base">
            Explore Features
          </a>
        </div>

        {/* Quick Sample Launchers */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-2.5 text-xs text-slate-400">
          <span>Or jump right in with a sample dataset:</span>
          <button
            disabled={loading}
            onClick={() => handleTrySample('sales_data')}
            className="px-3 py-1.5 rounded-lg bg-[#11151f] hover:bg-[#161b26] border border-[#232a3b] text-slate-200 transition-colors"
          >
            Retail Sales CSV
          </button>
          <button
            disabled={loading}
            onClick={() => handleTrySample('student_performance')}
            className="px-3 py-1.5 rounded-lg bg-[#11151f] hover:bg-[#161b26] border border-[#232a3b] text-slate-200 transition-colors"
          >
            Student Performance CSV
          </button>
          <button
            disabled={loading}
            onClick={() => handleTrySample('employee_data')}
            className="px-3 py-1.5 rounded-lg bg-[#11151f] hover:bg-[#161b26] border border-[#232a3b] text-slate-200 transition-colors"
          >
            Employee HR CSV
          </button>
        </div>
      </section>

      {/* Dashboard Preview Mockup */}
      <section id="preview" className="max-w-6xl mx-auto px-6 pb-20 w-full">
        <div className="panel-card p-5 shadow-2xl shadow-black/50">
          <div className="flex items-center justify-between border-b border-[#232a3b] pb-3 mb-4">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-600" />
              <span className="w-2.5 h-2.5 rounded-full bg-slate-600" />
              <span className="w-2.5 h-2.5 rounded-full bg-slate-600" />
              <span className="ml-2 text-xs font-mono text-slate-400">
                EDANinja Workspace — sales_data.csv
              </span>
            </div>
            <span className="text-xs px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              Live Pandas + SciPy Engine
            </span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-4">
            {[
              { label: 'Total Records', val: '37' },
              { label: 'Total Columns', val: '10' },
              { label: 'Missing Cells', val: '4' },
              { label: 'Duplicate Rows', val: '2' },
              { label: 'Quality Score', val: '86.4%' },
            ].map((kpi) => (
              <div key={kpi.label} className="p-3 rounded-lg bg-[#0d1017] border border-[#232a3b]">
                <p className="text-[11px] text-slate-400">{kpi.label}</p>
                <p className="text-lg font-semibold font-mono text-slate-100 mt-0.5">{kpi.val}</p>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="p-4 rounded-lg bg-[#0d1017] border border-[#232a3b]">
              <p className="text-xs font-medium text-blue-400 mb-2">1. Automated Profiling</p>
              <p className="text-xs text-slate-400 leading-relaxed">
                Detects numerical, categorical, boolean, and datetime columns with full quartile,
                skewness, kurtosis, and cardinality diagnostics.
              </p>
            </div>
            <div className="p-4 rounded-lg bg-[#0d1017] border border-[#232a3b]">
              <p className="text-xs font-medium text-violet-400 mb-2">2. Reversible Cleaning</p>
              <p className="text-xs text-slate-400 leading-relaxed">
                Preview affected rows before applying missing value imputation, duplicate removal,
                IQR/Z-score outlier capping, and text normalization.
              </p>
            </div>
            <div className="p-4 rounded-lg bg-[#0d1017] border border-[#232a3b]">
              <p className="text-xs font-medium text-emerald-400 mb-2">3. PDF &amp; CSV Exports</p>
              <p className="text-xs text-slate-400 leading-relaxed">
                Generate multi-section ReportLab PDFs with embedded Matplotlib charts, or export
                cleaned CSVs and structured JSON summaries.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Showcase */}
      <section id="features" className="border-t border-[#232a3b] bg-[#0c0f16] py-20">
        <div className="max-w-7xl mx-auto px-6">
          <div className="mb-12">
            <h2 className="text-2xl font-semibold text-slate-100">
              Everything required for end-to-end CSV analytics
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              From raw data to meaningful insights — deterministic, transparent, and fast.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                icon: FileSpreadsheet,
                title: 'Smart CSV Ingestion',
                desc: 'Automatic encoding detection (UTF-8 & fallbacks), delimiter sniffing, malformed row protection, and 100-row instant preview.',
              },
              {
                icon: Wand2,
                title: 'Real Pandas Cleaning',
                desc: 'Impute missing values, deduplicate, convert types, cap IQR/Z-score outliers, standardize headers, and undo any step.',
              },
              {
                icon: BarChart3,
                title: 'Interactive Visualization Studio',
                desc: 'Build histograms, scatter plots, bar charts, boxplots, area charts, pie charts, and Pearson/Spearman correlation heatmaps.',
              },
              {
                icon: Lightbulb,
                title: 'Deterministic Insights Engine',
                desc: 'Automatically surfaces missingness, skew, class imbalance, outliers, and strong correlations without external LLM keys.',
              },
              {
                icon: ShieldCheck,
                title: 'Transparent Quality Score',
                desc: 'Indicative 0–100 score computed from Completeness, Uniqueness, and Validity heuristics that updates live as you clean.',
              },
              {
                icon: FileText,
                title: 'Publication-Ready PDF Reports',
                desc: 'One-click ReportLab PDF export with cover page, executive summary, statistical tables, embedded charts, and insights.',
              },
            ].map((f) => (
              <div key={f.title} className="panel-card p-5 hover:border-blue-500/40 transition-colors">
                <f.icon className="w-5 h-5 text-blue-400 mb-3" />
                <h3 className="text-base font-medium text-slate-100 mb-1.5">{f.title}</h3>
                <p className="text-sm text-slate-400 leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="py-20 max-w-7xl mx-auto px-6 w-full">
        <h2 className="text-2xl font-semibold text-slate-100 mb-10">How EDANinja Works</h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
          {[
            { step: '01', title: 'Upload CSV', desc: 'Drop your raw CSV file or pick a sample dataset.' },
            { step: '02', title: 'Profile & Clean', desc: 'Inspect anomalies, preview fixes, and apply cleaning with undo.' },
            { step: '03', title: 'Explore & Visualize', desc: 'Analyze distributions, correlations, and bivariate relationships.' },
            { step: '04', title: 'Export & Report', desc: 'Download your PDF report, cleaned CSV, and JSON summary.' },
          ].map((item) => (
            <div key={item.step} className="p-5 rounded-xl bg-[#11151f] border border-[#232a3b]">
              <span className="text-xs font-mono text-blue-400">{item.step}</span>
              <h3 className="text-base font-medium text-slate-100 mt-1.5">{item.title}</h3>
              <p className="text-sm text-slate-400 mt-1">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-[#232a3b] py-8 px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-3">
            <Logo size={22} />
            <span>• Master your data.</span>
          </div>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            <span>100% Local &amp; Deterministic Analytics — No External AI Keys Required</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
