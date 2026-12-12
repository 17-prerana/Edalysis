import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Sparkles, AlertTriangle } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useDataset } from '../hooks/useDataset';
import { api } from '../services/api';

type ChartType =
  | 'histogram'
  | 'bar'
  | 'line'
  | 'scatter'
  | 'boxplot'
  | 'pie'
  | 'heatmap'
  | 'countplot'
  | 'area';

const COLORS = ['#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#ec4899', '#06b6d4', '#f97316'];

export const VisualizationsPage: React.FC = () => {
  const { datasetId, columns, preview, overview } = useDataset();
  const [chartType, setChartType] = useState<ChartType>('histogram');
  const [xCol, setXCol] = useState<string>('');
  const [yCol, setYCol] = useState<string>('');
  const [dists, setDists] = useState<any>(null);
  const [corrs, setCorrs] = useState<any>(null);
  const chartContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (columns.length > 0) {
      const numCols = columns.filter((c) => c.detected_type === 'numerical');
      const catCols = columns.filter((c) => c.detected_type !== 'numerical');
      if (!xCol) setXCol(numCols[0]?.name || columns[0].name);
      if (!yCol) setYCol(numCols[1]?.name || catCols[0]?.name || columns[0].name);
    }
  }, [columns, xCol, yCol]);

  useEffect(() => {
    if (!datasetId) return;
    Promise.all([api.getDistributions(datasetId), api.getCorrelations(datasetId)])
      .then(([d, c]) => {
        setDists(d);
        setCorrs(c);
      })
      .catch(() => {});
  }, [datasetId, overview?.updated_at]);

  const xProfile = columns.find((c) => c.name === xCol);
  const yProfile = columns.find((c) => c.name === yCol);

  const recommended = useMemo(() => {
    if (!xProfile) return [];
    if (xProfile.detected_type === 'numerical' && yProfile?.detected_type === 'numerical') {
      return ['scatter', 'histogram', 'line', 'area', 'boxplot', 'heatmap'];
    }
    if (xProfile.detected_type === 'numerical') {
      return ['histogram', 'boxplot', 'line', 'area'];
    }
    return ['bar', 'countplot', 'pie'];
  }, [xProfile, yProfile]);

  const compatibilityError = useMemo(() => {
    if (!xProfile) return null;
    if ((chartType === 'histogram' || chartType === 'boxplot') && xProfile.detected_type !== 'numerical') {
      return `${chartType === 'histogram' ? 'Histogram' : 'Boxplot'} requires a numerical X-axis column.`;
    }
    if (chartType === 'scatter' && (xProfile.detected_type !== 'numerical' || yProfile?.detected_type !== 'numerical')) {
      return 'Scatter plot requires two numerical columns (X and Y).';
    }
    if ((chartType === 'countplot' || chartType === 'pie') && xProfile.detected_type === 'numerical' && xProfile.unique_count > 25) {
      return 'Selected column has too many unique numerical values for a clear category chart. Try Histogram instead.';
    }
    return null;
  }, [chartType, xProfile, yProfile]);

  const handleDownloadPng = () => {
    const svg = chartContainerRef.current?.querySelector('svg');
    if (!svg) return;
    const serializer = new XMLSerializer();
    const svgStr = serializer.serializeToString(svg);
    const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = svg.clientWidth || 800;
      canvas.height = svg.clientHeight || 420;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#11151f';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
        const pngUrl = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = pngUrl;
        a.download = `edaninja_${chartType}.png`;
        a.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const rawRows = preview?.rows || [];

  const renderChart = () => {
    if (compatibilityError) {
      return (
        <div className="h-80 flex flex-col items-center justify-center text-amber-300 gap-2 text-sm">
          <AlertTriangle className="w-7 h-7" />
          <p>{compatibilityError}</p>
        </div>
      );
    }

    if (chartType === 'histogram' && dists) {
      const target = dists.numerical.find((d: any) => d.column === xCol);
      if (!target) return <p className="text-xs text-slate-400 p-8">No histogram data available.</p>;
      return (
        <ResponsiveContainer width="100%" height={360}>
          <BarChart data={target.histogram}>
            <CartesianGrid strokeDasharray="3 3" stroke="#232a3b" />
            <XAxis dataKey="label" stroke="#64748b" fontSize={10} />
            <YAxis stroke="#64748b" fontSize={11} />
            <Tooltip contentStyle={{ backgroundColor: '#11151f', borderColor: '#232a3b', fontSize: '12px' }} />
            <Legend />
            <Bar dataKey="count" name={`${xCol} Frequency`} fill="#3b82f6" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      );
    }

    if ((chartType === 'countplot' || chartType === 'pie' || chartType === 'bar') && dists) {
      if (chartType === 'bar' && yProfile?.detected_type === 'numerical') {
        const grouped: Record<string, { sum: number; count: number }> = {};
        rawRows.forEach((r) => {
          const k = String(r[xCol] ?? 'Missing');
          const v = Number(r[yCol]);
          if (!isNaN(v)) {
            grouped[k] = grouped[k] || { sum: 0, count: 0 };
            grouped[k].sum += v;
            grouped[k].count += 1;
          }
        });
        const data = Object.entries(grouped)
          .slice(0, 15)
          .map(([k, v]) => ({ category: k, value: Number((v.sum / v.count).toFixed(2)) }));

        return (
          <ResponsiveContainer width="100%" height={360}>
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="#232a3b" />
              <XAxis dataKey="category" stroke="#64748b" fontSize={11} />
              <YAxis stroke="#64748b" fontSize={11} />
              <Tooltip contentStyle={{ backgroundColor: '#11151f', borderColor: '#232a3b', fontSize: '12px' }} />
              <Legend />
              <Bar dataKey="value" name={`Mean ${yCol}`} fill="#3b82f6" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        );
      }

      const catDist = dists.categorical.find((c: any) => c.column === xCol);
      const data = catDist ? catDist.categories.slice(0, 12) : [];

      if (chartType === 'pie') {
        return (
          <ResponsiveContainer width="100%" height={360}>
            <PieChart>
              <Pie data={data} dataKey="count" nameKey="category" cx="50%" cy="50%" outerRadius={120} label>
                {data.map((_: any, i: number) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip contentStyle={{ backgroundColor: '#11151f', borderColor: '#232a3b', fontSize: '12px' }} />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        );
      }

      return (
        <ResponsiveContainer width="100%" height={360}>
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke="#232a3b" />
            <XAxis dataKey="category" stroke="#64748b" fontSize={11} />
            <YAxis stroke="#64748b" fontSize={11} />
            <Tooltip contentStyle={{ backgroundColor: '#11151f', borderColor: '#232a3b', fontSize: '12px' }} />
            <Legend />
            <Bar dataKey="count" name={`${xCol} Count`} fill="#8b5cf6" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      );
    }

    if (chartType === 'scatter') {
      const pts = rawRows
        .map((r) => ({ x: Number(r[xCol]), y: Number(r[yCol]) }))
        .filter((p) => !isNaN(p.x) && !isNaN(p.y));
      return (
        <ResponsiveContainer width="100%" height={360}>
          <ScatterChart>
            <CartesianGrid strokeDasharray="3 3" stroke="#232a3b" />
            <XAxis type="number" dataKey="x" name={xCol} stroke="#64748b" fontSize={11} />
            <YAxis type="number" dataKey="y" name={yCol} stroke="#64748b" fontSize={11} />
            <Tooltip contentStyle={{ backgroundColor: '#11151f', borderColor: '#232a3b', fontSize: '12px' }} />
            <Legend />
            <Scatter name={`${xCol} vs ${yCol}`} data={pts} fill="#3b82f6" />
          </ScatterChart>
        </ResponsiveContainer>
      );
    }

    if (chartType === 'line' || chartType === 'area') {
      const seriesData = rawRows.slice(0, 60).map((r, idx) => ({
        idx: idx + 1,
        x: r[xCol],
        y: Number(r[yCol]),
      })).filter((d) => !isNaN(d.y));

      if (chartType === 'line') {
        return (
          <ResponsiveContainer width="100%" height={360}>
            <LineChart data={seriesData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#232a3b" />
              <XAxis dataKey="x" stroke="#64748b" fontSize={10} />
              <YAxis stroke="#64748b" fontSize={11} />
              <Tooltip contentStyle={{ backgroundColor: '#11151f', borderColor: '#232a3b', fontSize: '12px' }} />
              <Legend />
              <Line type="monotone" dataKey="y" name={yCol} stroke="#3b82f6" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        );
      }

      return (
        <ResponsiveContainer width="100%" height={360}>
          <AreaChart data={seriesData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#232a3b" />
            <XAxis dataKey="x" stroke="#64748b" fontSize={10} />
            <YAxis stroke="#64748b" fontSize={11} />
            <Tooltip contentStyle={{ backgroundColor: '#11151f', borderColor: '#232a3b', fontSize: '12px' }} />
            <Legend />
            <Area type="monotone" dataKey="y" name={yCol} stroke="#8b5cf6" fill="#8b5cf6" fillOpacity={0.25} />
          </AreaChart>
        </ResponsiveContainer>
      );
    }

    if (chartType === 'boxplot' && dists) {
      const target = dists.numerical.find((d: any) => d.column === xCol);
      if (!target) return <p className="text-xs text-slate-400 p-8">No boxplot data available.</p>;
      const b = target.boxplot;
      const boxData = [
        { stat: 'Min', value: b.min },
        { stat: 'Q25', value: b.q25 },
        { stat: 'Median', value: b.median },
        { stat: 'Q75', value: b.q75 },
        { stat: 'Max', value: b.max },
      ];
      return (
        <ResponsiveContainer width="100%" height={360}>
          <BarChart data={boxData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#232a3b" />
            <XAxis dataKey="stat" stroke="#64748b" fontSize={11} />
            <YAxis stroke="#64748b" fontSize={11} />
            <Tooltip contentStyle={{ backgroundColor: '#11151f', borderColor: '#232a3b', fontSize: '12px' }} />
            <Bar dataKey="value" name={`${xCol} Quartiles`} fill="#10b981" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      );
    }

    if (chartType === 'heatmap' && corrs) {
      if (!corrs.columns || corrs.columns.length < 2) {
        return <p className="text-xs text-slate-400 p-8">Need at least 2 numerical columns for a correlation heatmap.</p>;
      }
      return (
        <div className="overflow-x-auto py-4">
          <table className="text-xs border-collapse mx-auto">
            <thead>
              <tr>
                <th className="p-2 text-slate-400" />
                {corrs.columns.map((c: string) => (
                  <th key={c} className="p-2 font-mono text-slate-300">{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {corrs.pearson.map((row: any) => (
                <tr key={row.column}>
                  <td className="p-2 font-mono text-slate-300">{row.column}</td>
                  {corrs.columns.map((c: string) => {
                    const val = row[c];
                    const bg =
                      val >= 0.7
                        ? 'bg-blue-600/60 text-white'
                        : val >= 0.3
                        ? 'bg-blue-500/25 text-blue-200'
                        : val <= -0.7
                        ? 'bg-rose-600/60 text-white'
                        : val <= -0.3
                        ? 'bg-rose-500/25 text-rose-200'
                        : 'bg-[#161b26] text-slate-300';
                    return (
                      <td key={c} className={`p-3 text-center font-mono border border-[#090b10] ${bg}`}>
                        {val !== null && val !== undefined ? Number(val).toFixed(2) : '-'}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    return null;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">Visualization Studio</h1>
          <p className="text-sm text-slate-400">
            Interactive charts with smart type recommendations and PNG export.
          </p>
        </div>
        {chartType !== 'heatmap' && (
          <button onClick={handleDownloadPng} className="btn-secondary text-xs">
            <Download className="w-3.5 h-3.5" />
            Download PNG
          </button>
        )}
      </div>

      {/* Controls */}
      <div className="panel-card p-4 grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs text-slate-400 mb-1.5">Chart Type</label>
          <select
            value={chartType}
            onChange={(e) => setChartType(e.target.value as ChartType)}
            className="w-full px-3 py-2 rounded-lg bg-[#0d1017] border border-[#232a3b] text-sm text-slate-100"
          >
            <option value="histogram">Histogram</option>
            <option value="bar">Bar Chart</option>
            <option value="line">Line Chart</option>
            <option value="scatter">Scatter Plot</option>
            <option value="boxplot">Boxplot (Quartiles)</option>
            <option value="pie">Pie Chart</option>
            <option value="heatmap">Correlation Heatmap</option>
            <option value="countplot">Count Plot</option>
            <option value="area">Area Chart</option>
          </select>
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1.5">X-Axis / Primary Column</label>
          <select
            value={xCol}
            onChange={(e) => setXCol(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-[#0d1017] border border-[#232a3b] text-sm text-slate-100"
          >
            {columns.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name} ({c.detected_type})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1.5">Y-Axis Column (when applicable)</label>
          <select
            value={yCol}
            onChange={(e) => setYCol(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-[#0d1017] border border-[#232a3b] text-sm text-slate-100"
          >
            {columns.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name} ({c.detected_type})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Recommended Chart Pills */}
      {recommended.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 text-slate-400">
            <Sparkles className="w-3.5 h-3.5 text-violet-400" />
            Recommended for selection:
          </span>
          {recommended.map((rec) => (
            <button
              key={rec}
              onClick={() => setChartType(rec as ChartType)}
              className={`px-2.5 py-1 rounded-md capitalize transition-colors ${
                chartType === rec
                  ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40'
                  : 'bg-[#11151f] text-slate-400 hover:text-slate-200 border border-[#232a3b]'
              }`}
            >
              {rec}
            </button>
          ))}
        </div>
      )}

      {/* Chart Canvas */}
      <div ref={chartContainerRef} className="panel-card p-5">
        {renderChart()}
      </div>
    </div>
  );
};
