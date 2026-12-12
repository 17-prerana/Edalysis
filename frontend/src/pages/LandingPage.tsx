import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Logo } from '../components/Logo';
import { useDataset } from '../hooks/useDataset';

const SAMPLE_DATASETS = [
  { id: 'sales_data', label: 'Retail sales' },
  { id: 'student_performance', label: 'Student performance' },
  { id: 'employee_data', label: 'Employee data' },
];

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const { loadSample, loading } = useDataset();

  const handleTrySample = async (id: string) => {
    try {
      await loadSample(id);
    } catch {
      // The workspace displays the load error.
    } finally {
      navigate('/workspace/overview');
    }
  };

  return (
    <div className="min-h-screen bg-[#f7f6f2] text-stone-900">
      <header className="border-b border-[#e4e2dc]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Link to="/" aria-label="Edalysis home"><Logo /></Link>
          <button onClick={() => navigate('/workspace/overview')} className="btn-primary">
            Open workspace <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-6 py-20 md:py-28">
        <p className="text-sm font-medium text-[#426b5d]">CSV analysis</p>
        <h1 className="mt-4 max-w-2xl text-4xl font-semibold tracking-tight text-stone-900 md:text-5xl">
          A clear place to work with your data.
        </h1>
        <p className="mt-5 max-w-xl text-base leading-relaxed text-stone-600">
          Upload a CSV to inspect, clean, and explore it.
        </p>

        <div className="mt-8 flex flex-wrap gap-3">
          <button onClick={() => navigate('/workspace/overview')} className="btn-primary px-5 py-2.5">
            Upload a CSV <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <section className="mt-16 border-t border-[#e4e2dc] pt-6" aria-labelledby="samples-heading">
          <h2 id="samples-heading" className="text-sm font-medium text-stone-800">Or open a sample dataset</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {SAMPLE_DATASETS.map(({ id, label }) => (
              <button
                key={id}
                disabled={loading}
                onClick={() => handleTrySample(id)}
                className="btn-secondary text-sm"
              >
                {label}
              </button>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
};
