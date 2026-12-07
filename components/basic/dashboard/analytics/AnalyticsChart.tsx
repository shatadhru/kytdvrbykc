'use client'

import React, { useState } from 'react'
import { formatBDT } from './AnalyticsShared'

export interface ChartPoint {
  label: string
  revenue: number
  orders: number
}

interface AnalyticsChartProps {
  data: ChartPoint[]
  height?: number
  emptyLabel?: string
}

export function AnalyticsChart({
  data,
  height = 240,
  emptyLabel = 'No verified revenue data for this period.',
}: AnalyticsChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null)

  if (!data || data.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-lg border border-dashed border-border/70 bg-muted/20 text-xs text-muted-foreground"
        style={{ height }}
      >
        {emptyLabel}
      </div>
    )
  }

  const width = 760
  const padLeft = 56
  const padRight = 16
  const padTop = 18
  const padBottom = 28
  const plotW = width - padLeft - padRight
  const plotH = height - padTop - padBottom

  const maxRev = Math.max(1, ...data.map((d) => d.revenue))
  const stepX = data.length > 1 ? plotW / (data.length - 1) : plotW / 2

  const points = data.map((d, idx) => {
    const x = data.length > 1 ? padLeft + idx * stepX : padLeft + plotW / 2
    const y = padTop + plotH - (d.revenue / maxRev) * plotH
    return { x, y, ...d }
  })

  const linePath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ')

  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : ''

  const yTicks = [0, 0.5, 1].map((ratio) => ({
    y: padTop + plotH - ratio * plotH,
    value: Math.round(maxRev * ratio),
  }))

  const activePoint = hoveredIdx !== null ? points[hoveredIdx] : null
  const labelStep = Math.max(1, Math.ceil(data.length / 7))

  return (
    <div className="relative w-full select-none">
      {activePoint && (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/40 px-3 py-1.5 text-xs">
          <span className="font-semibold text-foreground">{activePoint.label}</span>
          <div className="flex items-center gap-3">
            <span className="font-bold text-emerald-600 dark:text-emerald-400">
              {formatBDT(activePoint.revenue)}
            </span>
            <span className="text-muted-foreground">
              {activePoint.orders} {activePoint.orders === 1 ? 'order' : 'orders'}
            </span>
          </div>
        </div>
      )}

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label="Revenue over time chart"
      >
        <defs>
          <linearGradient id="analyticsAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.22" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Horizontal gridlines */}
        {yTicks.map((tick, i) => (
          <g key={i}>
            <line
              x1={padLeft}
              y1={tick.y}
              x2={width - padRight}
              y2={tick.y}
              stroke="currentColor"
              strokeOpacity={0.1}
              strokeDasharray="3 3"
            />
            <text
              x={padLeft - 8}
              y={tick.y + 3}
              textAnchor="end"
              className="fill-muted-foreground text-[10px]"
            >
              {tick.value >= 1000 ? `${Math.round(tick.value / 1000)}k` : tick.value}
            </text>
          </g>
        ))}

        {/* Area & Line */}
        {areaPath && (
          <path
            d={areaPath}
            fill="url(#analyticsAreaGrad)"
            className="text-emerald-500"
          />
        )}
        {points.length > 1 && (
          <path
            d={linePath}
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            className="text-emerald-600 dark:text-emerald-400"
          />
        )}

        {/* Interactive points & X labels */}
        {points.map((p, idx) => {
          const isHovered = hoveredIdx === idx
          const showLabel = idx % labelStep === 0 || idx === points.length - 1
          return (
            <g key={p.label}>
              {showLabel && (
                <text
                  x={p.x}
                  y={height - 6}
                  textAnchor="middle"
                  className="fill-muted-foreground text-[10px]"
                >
                  {p.label.length === 10 ? p.label.slice(5) : p.label}
                </text>
              )}
              <circle
                cx={p.x}
                cy={p.y}
                r={isHovered ? 5 : points.length <= 15 ? 3.5 : 2.5}
                className={
                  isHovered
                    ? 'fill-emerald-600 stroke-background stroke-2'
                    : 'fill-emerald-500/80'
                }
              />
              <rect
                x={p.x - Math.max(8, stepX / 2)}
                y={padTop}
                width={Math.max(16, stepX)}
                height={plotH}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              />
            </g>
          )
        })}
      </svg>
    </div>
  )
}

export default AnalyticsChart
