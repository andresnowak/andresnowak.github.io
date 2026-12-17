"use client";

import { useState } from "react";

const IW = 640;
const IH = 330;
const MAX_BAR_PX = 128;
const SLAB_DEPTH = 10;

const pts = (arr) =>
  arr.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

export default function IsoBarsPlot({
  Frame,
  computed,
  figureRef,
  anim,
  animKey,
  isAnimated,
  shouldPlay,
  waitAnim,
  onReplay,
}) {
  const [presetIdx, setPresetIdx] = useState(0);
  const [isoThreshold, setIsoThreshold] = useState(null);

  const {
    spec,
    rows,
    cols,
    presets,
    maxHeight,
    thresholdCfg,
    specialRegion,
  } = computed;

  const safePresetIdx = Math.min(presetIdx, presets.length - 1);
  const activePreset = presets[safePresetIdx] || presets[0];
  const bars = Array.isArray(activePreset?.bars) ? activePreset.bars : [];

  const hasThreshold = Boolean(thresholdCfg);
  const defaultT =
    hasThreshold && Number.isFinite(Number(thresholdCfg.default))
      ? Number(thresholdCfg.default)
      : 0;
  const currentT = hasThreshold
    ? isoThreshold !== null
      ? isoThreshold
      : defaultT
    : 0;
  const tMin = Number(thresholdCfg?.min ?? 0);
  const tMax = Number(thresholdCfg?.max ?? 0.25);
  const tStep = Number(thresholdCfg?.step ?? 0.01);

  const specialFromCol = specialRegion ? Number(specialRegion.fromCol) : null;
  const specialColor = specialRegion?.color || "#10b981";
  const isSpecialCell = (c) =>
    specialFromCol !== null &&
    Number.isFinite(specialFromCol) &&
    c >= specialFromCol;

  const isBarActive = (b) => {
    if (isSpecialCell(Number(b.col))) return false;
    return hasThreshold ? Number(b.value) >= currentT : true;
  };

  const activeCount = bars.filter(isBarActive).length;
  const skippedCount = bars.length - activeCount;

  const tileW = Math.min(46, Math.floor((420 / (rows + cols)) * 1.45));
  const tileH = tileW * 0.5;
  const gridCenterX = ((cols - rows) * tileW) / 4;
  const originX = IW / 2 - gridCenterX;
  const originY = 178 - ((rows + cols) * tileH) / 4 + 28;

  const iso = (c, r, z = 0) => [
    originX + (c - r) * (tileW / 2),
    originY + (c + r) * (tileH / 2) - z,
  ];

  const barLookup = new Map();
  bars.forEach((b, i) => barLookup.set(`${b.row}-${b.col}`, { ...b, idx: i }));

  const cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) cells.push([r, c]);
  }

  const threshZ = Math.max(0, Math.min(1, currentT / maxHeight)) * MAX_BAR_PX;

  const pTR = iso(cols, 0, 0);
  const pBR = iso(cols, rows, 0);
  const pBL = iso(0, rows, 0);
  const pBLd = iso(0, rows, -SLAB_DEPTH);
  const pBRd = iso(cols, rows, -SLAB_DEPTH);
  const pTRd = iso(cols, 0, -SLAB_DEPTH);

  const subtitle = (
    <div className="mt-1 flex flex-wrap items-center gap-3 text-[0.7rem] text-[var(--muted)]">
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2 w-2 rounded-sm bg-[var(--accent)]" />
        {specialRegion ? "FFN Dispatched" : "Active"} ({activeCount}/
        {bars.length})
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span
          className="h-2 w-2 rounded-sm border"
          style={
            specialRegion
              ? {
                  borderColor: specialColor,
                  backgroundColor: `${specialColor}28`,
                }
              : undefined
          }
        />
        {specialRegion?.label || "Skipped"} ({skippedCount})
      </span>
      {thresholdCfg && (
        <span className="inline-flex items-center gap-1.5 text-[#f59e0b]">
          <span className="h-0.5 w-3 bg-[#f59e0b]" />
          {thresholdCfg.label || "p"} = {currentT.toFixed(2)}
        </span>
      )}
    </div>
  );

  const controls =
    presets.length > 1 ? (
      <div className="flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg)] p-0.5 text-[0.68rem]">
        {presets.map((pr, idx) => (
          <button
            key={pr.label || idx}
            type="button"
            onClick={() => {
              setPresetIdx(idx);
              onReplay();
            }}
            className={`rounded px-2 py-0.5 transition-colors ${
              idx === safePresetIdx
                ? "bg-[var(--accent-soft)] font-medium text-[var(--accent)]"
                : "text-[var(--muted)] hover:text-[var(--fg)]"
            }`}
          >
            {pr.label}
          </button>
        ))}
      </div>
    ) : null;

  return (
    <Frame
      figureRef={figureRef}
      title={spec.title}
      subtitle={subtitle}
      controls={controls}
      onReplay={isAnimated ? onReplay : undefined}
      replayTitle="Replay 3D bar animation"
    >
      {thresholdCfg && (
        <div className="mb-3 flex flex-wrap items-center gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg)]/55 px-3 py-2 text-[0.72rem]">
          <span className="text-[var(--muted)]">
            {thresholdCfg.label || "Threshold p"}:
          </span>
          <input
            type="range"
            min={tMin}
            max={tMax}
            step={tStep}
            value={currentT}
            onChange={(e) => setIsoThreshold(Number(e.target.value))}
            className="h-1.5 min-w-[140px] flex-1 accent-[#f59e0b]"
            aria-label={thresholdCfg.label || "Threshold"}
          />
          <span className="w-14 text-right font-semibold tabular-nums text-[var(--fg)]">
            {currentT.toFixed(2)}
          </span>
        </div>
      )}

      <svg
        key={`${animKey}-${safePresetIdx}`}
        viewBox={`0 0 ${IW} ${IH}`}
        className="h-auto w-full"
        role="img"
        aria-label={spec.title || "3D isometric expert routing view"}
      >
        {/* 3D Floor Platform Sides */}
        <polygon
          points={pts([pBL, pBR, pBRd, pBLd])}
          fill="var(--bg)"
          stroke="var(--border-strong)"
          strokeWidth="1"
        />
        <polygon
          points={pts([pBR, pTR, pTRd, pBRd])}
          fill="var(--border)"
          fillOpacity="0.45"
          stroke="var(--border-strong)"
          strokeWidth="1"
        />

        {/* Floor Grid Tiles */}
        {cells.map(([r, c]) => {
          const bar = barLookup.get(`${r}-${c}`);
          const isSelected = Boolean(bar);
          const inSpecial = isSpecialCell(c);
          const isActive = isSelected && isBarActive(bar);
          const tilePts = pts([
            iso(c, r, 0),
            iso(c + 1, r, 0),
            iso(c + 1, r + 1, 0),
            iso(c, r + 1, 0),
          ]);
          return (
            <polygon
              key={`tile-${r}-${c}`}
              points={tilePts}
              fill={
                inSpecial
                  ? specialColor
                  : isActive
                    ? "var(--accent-soft)"
                    : isSelected
                      ? "var(--bg)"
                      : "var(--bg-elevated)"
              }
              fillOpacity={inSpecial ? (isSelected ? "0.22" : "0.09") : "1"}
              stroke={inSpecial ? specialColor : "var(--border)"}
              strokeOpacity={inSpecial ? "0.45" : "1"}
              strokeWidth="0.9"
            />
          );
        })}

        {/* Optional floor zone divider line (e.g. FFN experts vs Zero experts) */}
        {specialFromCol !== null &&
          specialFromCol > 0 &&
          specialFromCol < cols && (
            <g>
              <line
                x1={iso(specialFromCol, 0, 0)[0]}
                y1={iso(specialFromCol, 0, 0)[1]}
                x2={iso(specialFromCol, rows, 0)[0]}
                y2={iso(specialFromCol, rows, 0)[1]}
                stroke={specialColor}
                strokeWidth="1.6"
                strokeDasharray="4 3"
              />
              <text
                x={iso((specialFromCol + cols) / 2, rows, -SLAB_DEPTH)[0] + 10}
                y={iso((specialFromCol + cols) / 2, rows, -SLAB_DEPTH)[1] + 16}
                textAnchor="middle"
                fontSize="9.5"
                fontWeight="600"
                fill={specialColor}
              >
                {specialRegion?.shortLabel || "Zero Experts (0 FLOPs)"}
              </text>
            </g>
          )}

        {/* Subtle back edges of threshold plane */}
        {thresholdCfg && currentT > 0 && (
          <polyline
            points={pts([
              iso(0, rows, threshZ),
              iso(0, 0, threshZ),
              iso(cols, 0, threshZ),
            ])}
            fill="none"
            stroke="#f59e0b"
            strokeWidth="1"
            strokeDasharray="4 3"
            opacity="0.55"
          />
        )}

        {/* 3D Isometric Bars (painter's order: back to front) */}
        {cells.map(([r, c]) => {
          const bar = barLookup.get(`${r}-${c}`);
          if (!bar) return null;

          const val = Number(bar.value) || 0;
          const inSpecial = isSpecialCell(c);
          const isActive = isBarActive(bar);
          const barColor = inSpecial
            ? specialColor
            : isActive
              ? "var(--accent)"
              : "var(--muted)";
          const h = Math.max(
            6,
            Math.min(MAX_BAR_PX, (val / maxHeight) * MAX_BAR_PX)
          );
          const inset = 0.16;
          const c0 = c + inset;
          const c1 = c + 1 - inset;
          const r0 = r + inset;
          const r1 = r + 1 - inset;

          const bBL = iso(c0, r1, 0);
          const bBR = iso(c1, r1, 0);
          const bTR = iso(c1, r0, 0);
          const tTL = iso(c0, r0, h);
          const tTR = iso(c1, r0, h);
          const tBR = iso(c1, r1, h);
          const tBL = iso(c0, r1, h);
          const topCenter = iso(c + 0.5, r + 0.5, h);

          const perBarDur =
            anim.type === "stagger"
              ? Math.max(250, Math.round(anim.duration * 0.45))
              : anim.duration;
          const barStep =
            anim.type === "stagger"
              ? Math.round(
                  (anim.duration * 0.55) / Math.max(1, bars.length - 1)
                )
              : anim.type === "rise" || anim.type === "draw"
                ? Math.round(
                    (anim.duration * 0.3) / Math.max(1, bars.length - 1)
                  )
                : 0;
          const barDelay = bar.idx * barStep;

          const sideStrokeOpacity = isActive ? 0.9 : inSpecial ? 0.85 : 0.45;
          const faces = [
            ["left", [bBL, bBR, tBR, tBL], isActive ? 0.78 : inSpecial ? 0.26 : 0.18, barColor, sideStrokeOpacity, 0.9],
            ["right", [bBR, bTR, tTR, tBR], isActive ? 0.55 : inSpecial ? 0.18 : 0.12, barColor, sideStrokeOpacity, 0.9],
            ["top", [tTL, tTR, tBR, tBL], isActive ? 0.96 : inSpecial ? 0.34 : 0.24, isActive ? "var(--fg)" : barColor, isActive ? 0.2 : inSpecial ? 0.9 : 0.5, 0.8],
          ];

          return (
            <g
              key={`bar-${r}-${c}`}
              className={shouldPlay ? "plot-anim-rise" : undefined}
              style={
                waitAnim
                  ? { opacity: 0 }
                  : shouldPlay
                    ? { animationDuration: `${perBarDur}ms`, animationDelay: `${barDelay}ms` }
                    : undefined
              }
            >
              {faces.map(([id, corners, fillOpacity, stroke, strokeOpacity, strokeWidth]) => (
                <polygon
                  key={id}
                  points={pts(corners)}
                  fill={barColor}
                  fillOpacity={fillOpacity}
                  stroke={stroke}
                  strokeOpacity={strokeOpacity}
                  strokeDasharray={isActive ? undefined : "3 2"}
                  strokeWidth={strokeWidth}
                />
              ))}
              <text
                x={topCenter[0]}
                y={topCenter[1] - 6}
                textAnchor="middle"
                fontSize="9.5"
                fontWeight={isActive || inSpecial ? "600" : "400"}
                fill={
                  inSpecial
                    ? specialColor
                    : isActive
                      ? "var(--fg)"
                      : "var(--muted)"
                }
                opacity={isActive || inSpecial ? "1" : "0.65"}
              >
                {inSpecial ? "0 FLOPs" : val.toFixed(2)}
              </text>
            </g>
          );
        })}

        {/* Translucent threshold plane across front */}
        {thresholdCfg && currentT > 0 && (
          <g className="pointer-events-none">
            <polygon
              points={pts([
                iso(0, 0, threshZ),
                iso(cols, 0, threshZ),
                iso(cols, rows, threshZ),
                iso(0, rows, threshZ),
              ])}
              fill="#f59e0b"
              fillOpacity="0.08"
              stroke="#f59e0b"
              strokeWidth="1.25"
              strokeDasharray="5 3"
            />
            <text
              x={iso(cols, 0, threshZ)[0] + 8}
              y={iso(cols, 0, threshZ)[1] + 3}
              fontSize="10"
              fontWeight="600"
              fill="#f59e0b"
            >
              p = {currentT.toFixed(2)}
            </text>
          </g>
        )}

        {/* Floor axis caption */}
        <text
          x={IW / 2}
          y={IH - 10}
          textAnchor="middle"
          fontSize="10"
          fill="var(--muted)"
        >
          {spec.xLabel ||
            `${rows * cols} routed experts on floor · bar height = router score g_i`}
        </text>
      </svg>
    </Frame>
  );
}
