'use client';

import { useMemo, useState } from 'react';
import type { BodyScan } from '@/types/workout';

type MetricKey = 'weight_kg' | 'smm_kg' | 'fat_mass_kg' | 'body_fat_pct';

interface SeriesConfig {
  key: MetricKey;
  label: string;
  unit: string;
  color: string;
}

const SERIES_OPTIONS: SeriesConfig[] = [
  { key: 'weight_kg', label: 'Weight', unit: 'kg', color: '#98D3B1' },
  { key: 'smm_kg', label: 'Muscle Mass', unit: 'kg', color: '#78FFBD' },
  { key: 'fat_mass_kg', label: 'Fat Mass', unit: 'kg', color: '#FFBE61' },
  { key: 'body_fat_pct', label: 'Body Fat %', unit: '%', color: '#FFB4AB' },
];

interface BodyCompProgressChartProps {
  scans: BodyScan[];
  onDeleteScan?: (scanId: string) => Promise<void>;
  embedded?: boolean;
}

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export default function BodyCompProgressChart({
  scans,
  onDeleteScan,
  embedded = false,
}: BodyCompProgressChartProps) {
  const [activeMetrics, setActiveMetrics] = useState<MetricKey[]>(['weight_kg', 'smm_kg', 'fat_mass_kg']);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showAllHistory, setShowAllHistory] = useState(false);

  const orderedAsc = useMemo(() => {
    return [...scans].sort(
      (a, b) => new Date(a.measured_at).getTime() - new Date(b.measured_at).getTime()
    );
  }, [scans]);

  const activeConfigs = useMemo(
    () => SERIES_OPTIONS.filter((s) => activeMetrics.includes(s.key)),
    [activeMetrics]
  );

  const toggleMetric = (key: MetricKey) => {
    setActiveMetrics((prev) => {
      if (prev.includes(key)) {
        return prev.length > 1 ? prev.filter((k) => k !== key) : prev;
      }
      return [...prev, key];
    });
  };

  // Compute global numeric range across selected series for clean visual scaling
  const { minVal, maxVal } = useMemo(() => {
    const values: number[] = [];
    for (const row of orderedAsc) {
      for (const cfg of activeConfigs) {
        const v = row[cfg.key];
        if (typeof v === 'number' && !Number.isNaN(v)) {
          values.push(v);
        }
      }
    }
    if (values.length === 0) return { minVal: 0, maxVal: 100 };
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const pad = Math.max(2, (hi - lo) * 0.14);
    return { minVal: Math.max(0, Math.floor(lo - pad)), maxVal: Math.ceil(hi + pad) };
  }, [orderedAsc, activeConfigs]);

  const width = 420;
  const height = 165;
  const padX = 28;
  const padY = 16;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const getX = (idx: number, total: number) => {
    if (total <= 1) return padX + innerW / 2;
    return padX + (idx / (total - 1)) * innerW;
  };

  const getY = (val: number) => {
    const span = Math.max(1, maxVal - minVal);
    return padY + innerH - ((val - minVal) / span) * innerH;
  };

  const activeScan =
    orderedAsc.length > 0
      ? orderedAsc[Math.min(selectedIdx ?? orderedAsc.length - 1, orderedAsc.length - 1)]
      : null;

  const recentDesc = useMemo(() => [...orderedAsc].reverse(), [orderedAsc]);
  const visibleHistory = showAllHistory ? recentDesc : recentDesc.slice(0, 4);

  const handleDelete = async (scanId: string) => {
    if (!onDeleteScan) return;
    setDeletingId(scanId);
    try {
      await onDeleteScan(scanId);
    } finally {
      setDeletingId(null);
    }
  };

  const bodyContent = (
    <div className="space-y-3">
      {!embedded && (
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-[19px]">show_chart</span>
            <div>
              <h2 className="font-headline text-[16px] font-semibold text-on-surface">
                Body Composition Progress
              </h2>
              <p className="font-metric text-[10px] text-on-surface-variant uppercase">
                {scans.length} logged check-in{scans.length === 1 ? '' : 's'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Metric Series Toggles */}
      <div className="flex flex-wrap gap-1.5">
        {SERIES_OPTIONS.map((cfg) => {
          const on = activeMetrics.includes(cfg.key);
          return (
            <button
              key={cfg.key}
              type="button"
              onClick={() => toggleMetric(cfg.key)}
              className={`px-gutter-md py-1 rounded-full text-label-sm font-label flex items-center gap-1.5 border transition-all ${
                on
                  ? 'bg-surface-container-high text-on-surface border-outline'
                  : 'bg-surface-container-low text-outline border-outline-variant'
              }`}
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: on ? cfg.color : '#859589' }}
              />
              <span>{cfg.label}</span>
            </button>
          );
        })}
      </div>

      {orderedAsc.length === 0 ? (
        <div className="py-6 px-4 rounded-md bg-surface-container-low border border-dashed border-outline-variant text-center space-y-1">
          <span className="material-symbols-outlined text-primary/60 text-[28px]">query_stats</span>
          <p className="font-body text-body-sm text-on-surface">
            No body check-ins logged yet.
          </p>
          <p className="font-body text-body-sm text-on-surface-variant">
            Tap Log check-in to record metrics or upload a body scan printout.
          </p>
        </div>
      ) : (
        <>
          <div className="bg-surface-container-lowest rounded-md border border-outline-variant p-2">
            <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-44 overflow-visible">
              {/* Grid lines */}
              {[0, 0.5, 1].map((t) => {
                const y = padY + innerH * t;
                const labelVal = Math.round(maxVal - (maxVal - minVal) * t);
                return (
                  <g key={t}>
                    <line
                      x1={padX}
                      y1={y}
                      x2={width - padX}
                      y2={y}
                      stroke="#3C4A41"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={4}
                      y={y + 3}
                      fill="#859589"
                      fontSize="9"
                      fontFamily="Source Code Pro, monospace"
                    >
                      {labelVal}
                    </text>
                  </g>
                );
              })}

              {/* Series polylines + points */}
              {activeConfigs.map((cfg) => {
                const pts = orderedAsc
                  .map((scan, idx) => {
                    const val = scan[cfg.key];
                    if (typeof val !== 'number' || Number.isNaN(val)) return null;
                    return {
                      idx,
                      x: getX(idx, orderedAsc.length),
                      y: getY(val),
                      val,
                    };
                  })
                  .filter((p): p is { idx: number; x: number; y: number; val: number } => p !== null);

                const polylinePoints = pts.map((p) => `${p.x},${p.y}`).join(' ');

                return (
                  <g key={cfg.key}>
                    {pts.length >= 2 && (
                      <polyline
                        fill="none"
                        stroke={cfg.color}
                        strokeWidth="2.2"
                        strokeLinejoin="round"
                        strokeLinecap="round"
                        points={polylinePoints}
                      />
                    )}
                    {pts.map((p) => {
                      const isSel = activeScan && orderedAsc[p.idx]?.id === activeScan.id;
                      return (
                        <circle
                          key={`${cfg.key}-${p.idx}`}
                          cx={p.x}
                          cy={p.y}
                          r={isSel ? 5 : 3.5}
                          fill={cfg.color}
                          stroke="#0a0e17"
                          strokeWidth="1.5"
                          className="cursor-pointer"
                          onClick={() => setSelectedIdx(p.idx)}
                        />
                      );
                    })}
                  </g>
                );
              })}

              {/* X-axis edge labels */}
              <text
                x={padX}
                y={height - 1}
                fill="#86948a"
                fontSize="9"
                fontFamily="JetBrains Mono, monospace"
              >
                {formatShortDate(orderedAsc[0].measured_at)}
              </text>
              {orderedAsc.length > 1 && (
                <text
                  x={width - padX}
                  y={height - 1}
                  textAnchor="end"
                  fill="#86948a"
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {formatShortDate(orderedAsc[orderedAsc.length - 1].measured_at)}
                </text>
              )}
            </svg>
          </div>

          {/* Selected point telemetry bar */}
          {activeScan && (
            <div className="px-gutter-md py-gutter-sm rounded-md bg-surface-container-low border border-outline-variant flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-body-sm font-bold text-primary">
                  {formatShortDate(activeScan.measured_at)}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-surface-container-high font-label text-label-sm text-on-surface-variant">
                  {activeScan.source}
                </span>
              </div>
              <div className="flex flex-wrap gap-3 font-mono text-body-sm tabular-nums">
                {activeScan.weight_kg != null && (
                  <span className="text-secondary">Wt {activeScan.weight_kg}kg</span>
                )}
                {activeScan.smm_kg != null && (
                  <span className="text-primary">Muscle {activeScan.smm_kg}kg</span>
                )}
                {activeScan.fat_mass_kg != null && (
                  <span className="text-tertiary">Fat {activeScan.fat_mass_kg}kg</span>
                )}
                {activeScan.body_fat_pct != null && (
                  <span className="text-error">BF {activeScan.body_fat_pct}%</span>
                )}
              </div>
            </div>
          )}

          {/* Recent check-ins list */}
          <div className="space-y-1.5 pt-1">
            {visibleHistory.map((scan) => (
              <div
                key={scan.id}
                className="flex items-center justify-between px-gutter-md py-gutter-sm rounded-md bg-surface-container-low border border-outline-variant text-body-sm"
              >
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-on-surface">
                      {formatShortDate(scan.measured_at)}
                    </span>
                    <span className="font-label text-label-sm text-primary">
                      {scan.source}
                    </span>
                  </div>
                  <span className="font-mono text-body-sm text-on-surface-variant truncate">
                    {[
                      scan.weight_kg != null ? `${scan.weight_kg}kg` : null,
                      scan.smm_kg != null ? `Muscle ${scan.smm_kg}kg` : null,
                      scan.fat_mass_kg != null ? `Fat ${scan.fat_mass_kg}kg` : null,
                      scan.body_fat_pct != null ? `${scan.body_fat_pct}% BF` : null,
                    ]
                      .filter(Boolean)
                      .join(' • ') || 'Recorded entry'}
                  </span>
                </div>

                {onDeleteScan && (
                  <button
                    type="button"
                    disabled={deletingId === scan.id}
                    onClick={() => handleDelete(scan.id)}
                    className="p-1.5 rounded-md text-on-surface-variant hover:text-error hover:bg-error-container/30 transition-colors disabled:opacity-50"
                    title="Delete check-in"
                  >
                    <span className="material-symbols-outlined text-title-md">delete_outline</span>
                  </button>
                )}
              </div>
            ))}

            {recentDesc.length > 4 && (
              <button
                type="button"
                onClick={() => setShowAllHistory((v) => !v)}
                className="w-full py-1.5 font-label text-label-sm text-primary hover:underline"
              >
                {showAllHistory ? 'Show fewer' : `Show all ${recentDesc.length} check-ins`}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );

  if (embedded) {
    return bodyContent;
  }

  return (
    <section className="bg-surface-container rounded-lg p-4 border border-outline-variant">
      {bodyContent}
    </section>
  );
}
