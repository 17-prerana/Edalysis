import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useDataset } from '../hooks/useDataset';
import { api } from '../services/api';

type EdaTab = 'descriptive' | 'univariate' | 'bivariate' | 'correlation' | 'outliers';

export const ExploratoryAnalysisPage: React.FC = () => {
  const { datasetId, columns, overview } = useDataset();
  const [tab, setTab] = useState<EdaTab>('descriptive');
  const [stats, setStats] = useState<any>(null);
  const [dists, setDists] = useState<any>(null);
  const [corrs, setCorrs] = useState<any>(null);
  const [outliers, setOutliers] = useState<any>(null);
  const [colX, setColX] = useState<string>('');
  const [colY, setColY] = useState<string>('');
  const [bivariate, setBivariate] = useState<any>(null);

  useEffect(() => {
    if (!datasetId) return;
    Promise.all([
      api.getStatistics(datasetId),
      api.getDistributions(datasetId),
      api.getCorrelations(datasetId),
      api.getOutliers(datasetId),
    ])
      .then(([s, d, c, o]) => {
        setStats(s);
        setDists(d);
        setCorrs(c);
        setOutliers(o);
      })
      .catch(() => {});
  }, [datasetId, overview?.updated_at]);

  useEffect(() => {
    if (columns.length >= 2 && !colX && !colY) {
      setColX(columns[0].name);
      setColY(columns[1].name);
    }
  }, [columns, colX, colY]);

  useEffect(() => {
    if (datasetId && colX && colY) {
      api.getBivariate(datasetId, colX, colY).then(setBivariate).catch(() => {});
    }
  }, [datasetId, colX, colY, overview?.updated_at]);

  const corrColor = (val: number | null) => {
    if (val === null) return 'bg-[#f2f1ec] text-stone-500';
    if (val >= 0.7) return 'bg-blue-600/50 text-white';
    if (val >= 0.3) return 'bg-blue-500/25 text-blue-200';
    if (val <= -0.7) return 'bg-rose-600/50 text-white';
    if (val <= -0.3) return 'bg-rose-500/25 text-rose-200';
    return 'bg-[#f4f3ef] text-stone-700';
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-stone-900">Exploratory Data Analysis</h1>
        <p className="text-sm text-stone-600">
          Descriptive statistics, univariate distributions, bivariate analysis, correlations, and outliers.
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-[#e4e2dc] pb-2">
        {[
          { id: 'descriptive', label: 'Descriptive Stats' },
          { id: 'univariate', label: 'Univariate Analysis' },
          { id: 'bivariate', label: 'Bivariate Analysis' },
          { id: 'correlation', label: 'Correlation Matrix' },
          { id: 'outliers', label: 'Outlier Analysis' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as EdaTab)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors ${
              tab === t.id
                ? 'bg-blue-600 text-white'
                : 'bg-[#ffffff] text-stone-600 hover:text-stone-800 border border-[#e4e2dc]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'descriptive' && stats && (
        <div className="space-y-5">
          <div className="panel-card p-5">
            <h2 className="text-sm font-semibold text-stone-900 mb-3">Numerical Summary</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#f2f1ec] text-stone-600 border-b border-[#e4e2dc]">
                  <tr>
                    {['Column', 'Count', 'Mean', 'Median', 'Std Dev', 'Min', 'Q25', 'Q75', 'Max', 'Skew', 'Shape'].map((h) => (
                      <th key={h} className="px-3 py-2 font-medium whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e4e2dc]">
                  {stats.numerical.map((n: any) => (
                    <tr key={n.column} className="hover:bg-[#f4f3ef]">
                      <td className="px-3 py-2 font-mono text-blue-400">{n.column}</td>
                      <td className="px-3 py-2 font-mono">{n.count}</td>
                      <td className="px-3 py-2 font-mono">{n.mean?.toFixed(2)}</td>
                      <td className="px-3 py-2 font-mono">{n.median?.toFixed(2)}</td>
                      <td className="px-3 py-2 font-mono">{n.std?.toFixed(2)}</td>
                      <td className="px-3 py-2 font-mono">{n.min?.toFixed(2)}</td>
                      <td className="px-3 py-2 font-mono">{n.q25?.toFixed(2)}</td>
                      <td className="px-3 py-2 font-mono">{n.q75?.toFixed(2)}</td>
                      <td className="px-3 py-2 font-mono">{n.max?.toFixed(2)}</td>
                      <td className="px-3 py-2 font-mono">{n.skewness?.toFixed(2)}</td>
                      <td className="px-3 py-2 text-stone-700">{n.distribution_shape}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {stats.categorical.length > 0 && (
            <div className="panel-card p-5">
              <h2 className="text-sm font-semibold text-stone-900 mb-3">Categorical Summary</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#f2f1ec] text-stone-600 border-b border-[#e4e2dc]">
                    <tr>
                      {['Column', 'Type', 'Count', 'Missing', 'Unique', 'Top Category', 'Top Share'].map((h) => (
                        <th key={h} className="px-3 py-2 font-medium whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e4e2dc]">
                    {stats.categorical.map((c: any) => (
                      <tr key={c.column} className="hover:bg-[#f4f3ef]">
                        <td className="px-3 py-2 font-mono text-violet-400">{c.column}</td>
                        <td className="px-3 py-2 capitalize">{c.detected_type}</td>
                        <td className="px-3 py-2 font-mono">{c.count}</td>
                        <td className="px-3 py-2 font-mono">{c.missing}</td>
                        <td className="px-3 py-2 font-mono">{c.unique}</td>
                        <td className="px-3 py-2 font-mono">{c.top}</td>
                        <td className="px-3 py-2 font-mono">{c.top_pct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'univariate' && dists && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {dists.numerical.map((d: any) => (
            <div key={d.column} className="panel-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-stone-900 font-mono">{d.column}</h3>
                <span className="text-xs text-stone-600 font-mono">
                  Skew: {d.skewness?.toFixed(2)} | Kurt: {d.kurtosis?.toFixed(2)}
                </span>
              </div>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={d.histogram}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e4e2dc" />
                    <XAxis dataKey="label" hide />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e4e2dc', fontSize: '12px' }}
                    />
                    <Bar dataKey="count" fill="#426b5d" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              {d.density && d.density.length > 0 && (
                <div className="h-28">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={d.density}>
                      <XAxis dataKey="x" hide />
                      <YAxis hide />
                      <Area type="monotone" dataKey="density" stroke="#668a7e" fill="#668a7e" fillOpacity={0.25} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
              <div className="grid grid-cols-5 gap-2 text-[11px] font-mono text-stone-700 bg-[#f2f1ec] p-2.5 rounded-lg border border-[#e4e2dc]">
                <div>Min: {d.boxplot.min?.toFixed(1)}</div>
                <div>Q1: {d.boxplot.q25?.toFixed(1)}</div>
                <div>Med: {d.boxplot.median?.toFixed(1)}</div>
                <div>Q3: {d.boxplot.q75?.toFixed(1)}</div>
                <div>Max: {d.boxplot.max?.toFixed(1)}</div>
              </div>
            </div>
          ))}

          {dists.categorical.map((c: any) => (
            <div key={c.column} className="panel-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-stone-900 font-mono">{c.column}</h3>
                <span className="text-xs text-stone-600">{c.unique_count} categories</span>
              </div>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={c.categories.slice(0, 10)}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e4e2dc" />
                    <XAxis dataKey="category" stroke="#64748b" fontSize={10} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e4e2dc', fontSize: '12px' }}
                    />
                    <Bar dataKey="count" fill="#668a7e" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'bivariate' && (
        <div className="panel-card p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-xl">
            <div>
              <label className="block text-xs text-stone-600 mb-1">X Column</label>
              <select
                value={colX}
                onChange={(e) => setColX(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#f2f1ec] border border-[#e4e2dc] text-sm text-stone-900"
              >
                {columns.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name} ({c.detected_type})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-stone-600 mb-1">Y Column</label>
              <select
                value={colY}
                onChange={(e) => setColY(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#f2f1ec] border border-[#e4e2dc] text-sm text-stone-900"
              >
                {columns.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name} ({c.detected_type})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {bivariate && bivariate.mode === 'num_num' && (
            <div className="space-y-3">
              <div className="flex gap-4 text-xs font-mono text-stone-700">
                <span>Pearson r: <strong className="text-blue-400">{bivariate.pearson?.toFixed(3)}</strong></span>
                <span>Spearman ρ: <strong className="text-violet-400">{bivariate.spearman?.toFixed(3)}</strong></span>
                <span>Pairs: {bivariate.count}</span>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e4e2dc" />
                    <XAxis type="number" dataKey="x" name={colX} stroke="#64748b" fontSize={11} />
                    <YAxis type="number" dataKey="y" name={colY} stroke="#64748b" fontSize={11} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e4e2dc', fontSize: '12px' }}
                    />
                    <Scatter data={bivariate.points} fill="#426b5d" />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {bivariate && bivariate.mode === 'num_cat' && (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={bivariate.groups}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e4e2dc" />
                  <XAxis dataKey="category" stroke="#64748b" fontSize={11} />
                  <YAxis stroke="#64748b" fontSize={11} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e4e2dc', fontSize: '12px' }}
                  />
                  <Bar dataKey="mean" name={`Mean ${bivariate.num_col}`} fill="#426b5d" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {bivariate && bivariate.mode === 'cat_cat' && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#f2f1ec] text-stone-600">
                  <tr>
                    <th className="px-3 py-2">{colX} \ {colY}</th>
                    {bivariate.y_categories.map((yc: string) => (
                      <th key={yc} className="px-3 py-2 font-mono">{yc}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e4e2dc]">
                  {bivariate.contingency.map((row: any) => (
                    <tr key={row.category}>
                      <td className="px-3 py-2 font-medium text-stone-800">{row.category}</td>
                      {bivariate.y_categories.map((yc: string) => (
                        <td key={yc} className="px-3 py-2 font-mono text-stone-700">{row[yc]}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'correlation' && corrs && (
        <div className="panel-card p-5 space-y-4">
          <h2 className="text-sm font-semibold text-stone-900">Pearson Correlation Matrix</h2>
          {corrs.columns.length < 2 ? (
            <p className="text-xs text-stone-600">{corrs.message}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="text-xs border-collapse">
                <thead>
                  <tr>
                    <th className="p-2 text-left text-stone-600">Column</th>
                    {corrs.columns.map((c: string) => (
                      <th key={c} className="p-2 font-mono text-stone-700 whitespace-nowrap">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {corrs.pearson.map((row: any) => (
                    <tr key={row.column}>
                      <td className="p-2 font-mono text-stone-700 font-medium whitespace-nowrap">{row.column}</td>
                      {corrs.columns.map((c: string) => {
                        const v = row[c];
                        return (
                          <td
                            key={c}
                            className={`p-2 text-center font-mono border border-[#f7f6f2] ${corrColor(v)}`}
                          >
                            {v !== null && v !== undefined ? Number(v).toFixed(2) : '-'}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'outliers' && outliers && (
        <div className="panel-card p-5">
          <h2 className="text-sm font-semibold text-stone-900 mb-3">Outlier Detection Summary</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#f2f1ec] text-stone-600 border-b border-[#e4e2dc]">
                <tr>
                  {['Column', 'IQR Outliers', 'IQR %', 'Z-Score (>3) Outliers', 'Lower Bound', 'Upper Bound', 'Sample Outliers'].map((h) => (
                    <th key={h} className="px-3 py-2 font-medium whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e4e2dc]">
                {outliers.columns.map((o: any) => (
                  <tr key={o.column} className="hover:bg-[#f4f3ef]">
                    <td className="px-3 py-2 font-mono text-blue-400">{o.column}</td>
                    <td className="px-3 py-2 font-mono">{o.iqr_outlier_count}</td>
                    <td className="px-3 py-2 font-mono">{o.iqr_outlier_pct}%</td>
                    <td className="px-3 py-2 font-mono">{o.zscore_outlier_count}</td>
                    <td className="px-3 py-2 font-mono">{o.iqr_lower_bound?.toFixed(2)}</td>
                    <td className="px-3 py-2 font-mono">{o.iqr_upper_bound?.toFixed(2)}</td>
                    <td className="px-3 py-2 font-mono text-stone-600">
                      {o.sample_outliers.length ? o.sample_outliers.slice(0, 4).join(', ') : 'None'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
