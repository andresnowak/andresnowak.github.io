"use client";

import { useId, useMemo, useState } from "react";

/**
 * Safe recursive-descent math expression evaluator for function plots.
 * Supports: + - * / ^, parentheses, x, pi, e, and common math functions.
 */
function compileMathExpr(expr) {
  const input = String(expr || "").trim();
  const tokens = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let num = "";
      while (i < input.length && /[0-9.]/.test(input[i])) num += input[i++];
      tokens.push({ type: "num", value: Number(num) });
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let id = "";
      while (i < input.length && /[a-zA-Z0-9_]/.test(input[i]))
        id += input[i++];
      tokens.push({ type: "id", value: id.toLowerCase() });
      continue;
    }
    if ("+-*/^(),".includes(ch)) {
      tokens.push({ type: "op", value: ch });
      i++;
      continue;
    }
    throw new Error(`Unexpected character "${ch}" in expression`);
  }

  const FUNCS = {
    sin: Math.sin,
    cos: Math.cos,
    tan: Math.tan,
    asin: Math.asin,
    acos: Math.acos,
    atan: Math.atan,
    sinh: Math.sinh,
    cosh: Math.cosh,
    tanh: Math.tanh,
    exp: Math.exp,
    log: Math.log,
    ln: Math.log,
    log10: Math.log10,
    log2: Math.log2,
    sqrt: Math.sqrt,
    abs: Math.abs,
    floor: Math.floor,
    ceil: Math.ceil,
    max: Math.max,
    min: Math.min,
    pow: Math.pow,
    sigmoid: (v) => 1 / (1 + Math.exp(-v)),
    relu: (v) => Math.max(0, v),
    softplus: (v) => Math.log(1 + Math.exp(v)),
    gelu: (v) =>
      0.5 * v * (1 + Math.tanh(Math.sqrt(2 / Math.PI) * (v + 0.044715 * v ** 3))),
  };

  return function evaluate(xVal) {
    let pos = 0;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    function parseExpr() {
      let left = parseTerm();
      while (peek()?.type === "op" && (peek().value === "+" || peek().value === "-")) {
        const op = consume().value;
        const right = parseTerm();
        left = op === "+" ? left + right : left - right;
      }
      return left;
    }

    function parseTerm() {
      let left = parsePower();
      while (peek()?.type === "op" && (peek().value === "*" || peek().value === "/")) {
        const op = consume().value;
        const right = parsePower();
        left = op === "*" ? left * right : left / right;
      }
      return left;
    }

    function parsePower() {
      const base = parseUnary();
      if (peek()?.type === "op" && peek().value === "^") {
        consume();
        const exp = parsePower();
        return Math.pow(base, exp);
      }
      return base;
    }

    function parseUnary() {
      if (peek()?.type === "op" && peek().value === "-") {
        consume();
        return -parseUnary();
      }
      if (peek()?.type === "op" && peek().value === "+") {
        consume();
        return parseUnary();
      }
      return parsePrimary();
    }

    function parsePrimary() {
      const tok = peek();
      if (!tok) return NaN;
      if (tok.type === "num") {
        consume();
        return tok.value;
      }
      if (tok.type === "id") {
        consume();
        if (tok.value === "x") return xVal;
        if (tok.value === "pi") return Math.PI;
        if (tok.value === "e") return Math.E;
        const fn = FUNCS[tok.value];
        if (!fn) throw new Error(`Unknown function "${tok.value}"`);
        if (peek()?.type === "op" && peek().value === "(") {
          consume();
          const args = [];
          if (!(peek()?.type === "op" && peek().value === ")")) {
            args.push(parseExpr());
            while (peek()?.type === "op" && peek().value === ",") {
              consume();
              args.push(parseExpr());
            }
          }
          if (peek()?.type === "op" && peek().value === ")") consume();
          return fn(...args);
        }
        return fn(xVal);
      }
      if (tok.type === "op" && tok.value === "(") {
        consume();
        const val = parseExpr();
        if (peek()?.type === "op" && peek().value === ")") consume();
        return val;
      }
      return NaN;
    }

    return parseExpr();
  };
}

const SERIES_COLORS = [
  "var(--accent)",
  "#38bdf8",
  "#f59e0b",
  "#c084fc",
  "#f472b6",
];

function formatTick(n, span = 1) {
  if (Math.abs(n) < 1e-10) return "0";
  if (Math.abs(n) >= 1000) {
    return `${Number((n / 1000).toFixed(1))}k`;
  }
  if (Math.abs(n) < 0.01 && n !== 0) {
    return n.toExponential(1);
  }
  const decimals = span > 0 && span < 0.25 ? 3 : 2;
  return Number(n.toFixed(decimals)).toString();
}

export default function PlotBlock({ raw }) {
  const uid = useId().replace(/:/g, "");
  const clipId = `plot-clip-${uid}`;
  const insetClipId = `plot-inset-${uid}`;
  const [hoverInfo, setHoverInfo] = useState(null);
  const [zoomed, setZoomed] = useState(false);

  const parsed = useMemo(() => {
    try {
      const spec = JSON.parse(raw);
      return { spec, error: null };
    } catch (err) {
      return { spec: null, error: err.message };
    }
  }, [raw]);

  const computed = useMemo(() => {
    if (!parsed.spec) return null;
    const spec = parsed.spec;
    const type = spec.type || "line";

    if (type === "bar") {
      const items = Array.isArray(spec.data) ? spec.data : [];
      const maxVal = Math.max(
        1,
        ...items.map((d) => Number(d.y ?? d.value ?? 0))
      );
      return { type: "bar", spec, items, maxVal };
    }

    const domain = Array.isArray(spec.domain) ? spec.domain : [-6, 6];
    const samples = Number(spec.samples) || 140;
    const rawSeries = Array.isArray(spec.series)
      ? spec.series
      : spec.fn
        ? [{ label: spec.label || spec.fn, fn: spec.fn }]
        : spec.data
          ? [{ label: spec.label || "Series 1", data: spec.data }]
          : [];

    const series = rawSeries.map((s, idx) => {
      let points = [];
      if (s.fn) {
        const evaluator = compileMathExpr(s.fn);
        const [x0, x1] = domain;
        for (let k = 0; k <= samples; k++) {
          const x = x0 + ((x1 - x0) * k) / samples;
          const y = evaluator(x);
          if (Number.isFinite(y)) {
            points.push({ x, y });
          }
        }
      } else if (Array.isArray(s.data)) {
        points = s.data
          .map((pt, i) =>
            typeof pt === "number"
              ? { x: i, y: pt }
              : { x: Number(pt.x), y: Number(pt.y) }
          )
          .filter((pt) => Number.isFinite(pt.x) && Number.isFinite(pt.y));
      }
      return {
        label: s.label || `Series ${idx + 1}`,
        color: s.color || SERIES_COLORS[idx % SERIES_COLORS.length],
        points,
      };
    });

    const allPoints = series.flatMap((s) => s.points);
    if (allPoints.length === 0) {
      return { type, spec, series: [], empty: true };
    }

    let minX = Math.min(...allPoints.map((p) => p.x));
    let maxX = Math.max(...allPoints.map((p) => p.x));
    let minY = Math.min(...allPoints.map((p) => p.y));
    let maxY = Math.max(...allPoints.map((p) => p.y));

    if (Array.isArray(spec.yDomain)) {
      [minY, maxY] = spec.yDomain;
    } else {
      const padY = (maxY - minY) * 0.1 || 1;
      minY -= padY;
      maxY += padY;
    }
    if (minX === maxX) {
      minX -= 1;
      maxX += 1;
    }

    return { type, spec, series, minX, maxX, minY, maxY };
  }, [parsed]);

  if (parsed.error) {
    return (
      <div className="my-6 rounded-xl border border-red-500/40 bg-red-500/10 p-4 font-mono-tech text-xs text-red-400">
        Plot JSON error: {parsed.error}
      </div>
    );
  }

  if (parsed.spec?.__missing) {
    return (
      <div className="my-6 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 font-mono-tech text-xs text-amber-400">
        Plot file not found: content/plots/{parsed.spec.__missing}
      </div>
    );
  }

  if (!computed || computed.empty) {
    return (
      <div className="surface-card my-6 p-5 font-mono-tech text-xs text-[var(--muted)]">
        Empty plot specification.
      </div>
    );
  }

  const W = 620;
  const H = 290;
  const pad = { top: 22, right: 24, bottom: 42, left: 52 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  if (computed.type === "bar") {
    const { spec, items, maxVal } = computed;
    const step = plotW / Math.max(1, items.length);
    const barW = Math.min(48, step * 0.58);

    return (
      <figure className="surface-card my-6 p-5">
        {spec.title && (
          <figcaption className="mb-3 font-display text-sm text-[var(--fg)]">
            {spec.title}
          </figcaption>
        )}
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full overflow-visible"
          role="img"
          aria-label={spec.title || "Bar chart"}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = pad.top + plotH * (1 - t);
            return (
              <g key={t}>
                <line
                  x1={pad.left}
                  x2={W - pad.right}
                  y1={y}
                  y2={y}
                  stroke="var(--border)"
                  strokeDasharray={t === 0 ? undefined : "3 4"}
                />
                <text
                  x={pad.left - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="font-mono-tech"
                  fontSize="10"
                  fill="var(--muted)"
                >
                  {formatTick(maxVal * t)}
                </text>
              </g>
            );
          })}

          {items.map((d, idx) => {
            const val = Number(d.y ?? d.value ?? 0);
            const barH = (val / maxVal) * plotH;
            const x = pad.left + idx * step + (step - barW) / 2;
            const y = pad.top + plotH - barH;
            return (
              <g key={idx}>
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={Math.max(0, barH)}
                  rx="4"
                  fill={d.color || SERIES_COLORS[idx % SERIES_COLORS.length]}
                  opacity="0.9"
                />
                <text
                  x={x + barW / 2}
                  y={y - 6}
                  textAnchor="middle"
                  className="font-mono-tech"
                  fontSize="10"
                  fill="var(--fg)"
                >
                  {formatTick(val)}
                </text>
                <text
                  x={x + barW / 2}
                  y={H - pad.bottom + 18}
                  textAnchor="middle"
                  className="font-mono-tech"
                  fontSize="10"
                  fill="var(--muted)"
                >
                  {d.label ?? d.x ?? idx}
                </text>
              </g>
            );
          })}
        </svg>
      </figure>
    );
  }

  const { spec, series, type } = computed;
  const zoomSpec =
    spec.zoom &&
    Array.isArray(spec.zoom.xDomain) &&
    Array.isArray(spec.zoom.yDomain)
      ? spec.zoom
      : null;

  const minX = zoomed && zoomSpec ? Number(zoomSpec.xDomain[0]) : computed.minX;
  const maxX = zoomed && zoomSpec ? Number(zoomSpec.xDomain[1]) : computed.maxX;
  const minY = zoomed && zoomSpec ? Number(zoomSpec.yDomain[0]) : computed.minY;
  const maxY = zoomed && zoomSpec ? Number(zoomSpec.yDomain[1]) : computed.maxY;

  const vlines = Array.isArray(spec.vlines) ? spec.vlines : [];
  const sx = (x) => pad.left + ((x - minX) / (maxX - minX)) * plotW;
  const sy = (y) => pad.top + (1 - (y - minY) / (maxY - minY)) * plotH;

  const xSpan = maxX - minX;
  const ySpan = maxY - minY;
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minX + xSpan * t);
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minY + ySpan * t);

  // Inset geometry (configurable corner via zoom.insetPosition)
  const showInset = Boolean(zoomSpec && zoomSpec.inset && !zoomed);
  const insetW = 302;
  const insetH = 134;
  const insetPos = zoomSpec?.insetPosition || "top-right";
  const insetX = insetPos.includes("left")
    ? pad.left + 12
    : W - pad.right - insetW - 12;
  const insetY = insetPos.includes("bottom")
    ? H - pad.bottom - insetH - 12
    : pad.top + 8;
  const insetBox = { x: insetX, y: insetY, w: insetW, h: insetH };
  const insetPad = { top: 20, right: 12, bottom: 20, left: 42 };
  const insetPlotW = insetBox.w - insetPad.left - insetPad.right;
  const insetPlotH = insetBox.h - insetPad.top - insetPad.bottom;
  const zMinX = zoomSpec ? Number(zoomSpec.xDomain[0]) : 0;
  const zMaxX = zoomSpec ? Number(zoomSpec.xDomain[1]) : 1;
  const zMinY = zoomSpec ? Number(zoomSpec.yDomain[0]) : 0;
  const zMaxY = zoomSpec ? Number(zoomSpec.yDomain[1]) : 1;
  const isx = (x) =>
    insetBox.x + insetPad.left + ((x - zMinX) / (zMaxX - zMinX)) * insetPlotW;
  const isy = (y) =>
    insetBox.y +
    insetPad.top +
    (1 - (y - zMinY) / (zMaxY - zMinY)) * insetPlotH;

  return (
    <figure className="surface-card my-6 p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        {spec.title && (
          <figcaption className="font-display text-sm text-[var(--fg)]">
            {spec.title}
          </figcaption>
        )}
        <div className="flex flex-wrap items-center gap-3">
          {series.map((s) => (
            <span
              key={s.label}
              className="inline-flex items-center gap-1.5 font-mono-tech text-[0.72rem] text-[var(--muted)]"
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: s.color }}
              />
              {s.label}
            </span>
          ))}
          {zoomSpec && (
            <button
              type="button"
              onClick={() => setZoomed((z) => !z)}
              className={`rounded-md border px-2 py-0.5 font-mono-tech text-[0.68rem] transition-colors ${
                zoomed
                  ? "border-[var(--accent)]/50 bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "border-[var(--border)] text-[var(--fg-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
              }`}
            >
              {zoomed ? "Reset zoom" : zoomSpec.label || "Zoom in"}
            </button>
          )}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-label={spec.title || "Plot"}
        onMouseLeave={() => setHoverInfo(null)}
      >
        <defs>
          <clipPath id={clipId}>
            <rect x={pad.left} y={pad.top} width={plotW} height={plotH} />
          </clipPath>
          {showInset && (
            <clipPath id={insetClipId}>
              <rect
                x={insetBox.x + insetPad.left}
                y={insetBox.y + insetPad.top}
                width={insetPlotW}
                height={insetPlotH}
              />
            </clipPath>
          )}
        </defs>
        {/* Grid lines & Y ticks */}
        {yTicks.map((val, idx) => {
          const y = sy(val);
          return (
            <g key={`y-${idx}`}>
              <line
                x1={pad.left}
                x2={W - pad.right}
                y1={y}
                y2={y}
                stroke="var(--border)"
                strokeDasharray="3 4"
              />
              <text
                x={pad.left - 8}
                y={y + 3.5}
                textAnchor="end"
                className="font-mono-tech"
                fontSize="10"
                fill="var(--muted)"
              >
                {formatTick(val, ySpan)}
              </text>
            </g>
          );
        })}

        {/* X ticks */}
        {xTicks.map((val, idx) => {
          const x = sx(val);
          return (
            <g key={`x-${idx}`}>
              <line
                x1={x}
                x2={x}
                y1={pad.top}
                y2={H - pad.bottom}
                stroke="var(--border)"
                strokeDasharray="3 4"
              />
              <text
                x={x}
                y={H - pad.bottom + 16}
                textAnchor="middle"
                className="font-mono-tech"
                fontSize="10"
                fill="var(--muted)"
              >
                {formatTick(val, xSpan)}
              </text>
            </g>
          );
        })}

        {/* Zero axes if inside domain */}
        {minY < 0 && maxY > 0 && (
          <line
            x1={pad.left}
            x2={W - pad.right}
            y1={sy(0)}
            y2={sy(0)}
            stroke="var(--border-strong)"
            strokeWidth="1"
          />
        )}
        {minX < 0 && maxX > 0 && (
          <line
            x1={sx(0)}
            x2={sx(0)}
            y1={pad.top}
            y2={H - pad.bottom}
            stroke="var(--border-strong)"
            strokeWidth="1"
          />
        )}

        {/* Optional vertical callout lines (e.g. effective top-k / threshold markers) */}
        {vlines.map((vl, idx) => {
          const vx = sx(Number(vl.x));
          const color = vl.color || "var(--teal)";
          const alignRight = vx > pad.left + plotW * 0.65;
          return (
            <g key={`vl-${idx}`}>
              <line
                x1={vx}
                x2={vx}
                y1={pad.top}
                y2={H - pad.bottom}
                stroke={color}
                strokeWidth="1.25"
                strokeDasharray="4 3"
                opacity="0.85"
              />
              {vl.label && (
                <text
                  x={alignRight ? vx - 6 : vx + 6}
                  y={pad.top + 12 + idx * 14}
                  textAnchor={alignRight ? "end" : "start"}
                  className="font-mono-tech"
                  fontSize="9.5"
                  fill={color}
                >
                  {vl.label}
                </text>
              )}
            </g>
          );
        })}

        {/* Lines clipped strictly to plot bounds; data-point markers kept full circles */}
        {series.map((s) => {
          if (type === "scatter") {
            return (
              <g key={s.label}>
                {s.points
                  .filter((pt) => pt.y >= minY && pt.y <= maxY && pt.x >= minX && pt.x <= maxX)
                  .map((pt, i) => (
                    <circle
                      key={i}
                      cx={sx(pt.x)}
                      cy={sy(pt.y)}
                      r="4"
                      fill={s.color}
                      opacity="0.88"
                      onMouseEnter={() =>
                        setHoverInfo({
                          x: sx(pt.x),
                          y: sy(pt.y),
                          text: `${s.label}: (${formatTick(pt.x)}, ${formatTick(pt.y)})`,
                        })
                      }
                    />
                  ))}
              </g>
            );
          }

          const pathD = s.points
            .map(
              (pt, i) =>
                `${i === 0 ? "M" : "L"}${sx(pt.x).toFixed(2)},${sy(pt.y).toFixed(2)}`
            )
            .join(" ");

          return (
            <g key={s.label}>
              <path
                d={pathD}
                fill="none"
                stroke={s.color}
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                clipPath={`url(#${clipId})`}
              />
              {s.points.length <= 24 &&
                s.points
                  .filter((pt) => pt.y >= minY && pt.y <= maxY && pt.x >= minX && pt.x <= maxX)
                  .map((pt, i) => (
                    <circle
                      key={i}
                      cx={sx(pt.x)}
                      cy={sy(pt.y)}
                      r="3.8"
                      fill={s.color}
                      onMouseEnter={() =>
                        setHoverInfo({
                          x: sx(pt.x),
                          y: sy(pt.y),
                          text: `${s.label}: (${formatTick(pt.x)}, ${formatTick(pt.y)})`,
                        })
                      }
                    />
                  ))}
            </g>
          );
        })}

        {/* Optional zoomed inset box (click to expand full chart) */}
        {showInset && (() => {
          const rx1 = Math.max(pad.left, sx(zMinX));
          const rx2 = Math.min(W - pad.right, sx(zMaxX));
          const ry1 = Math.max(pad.top, sy(zMaxY));
          const ry2 = Math.min(H - pad.bottom, sy(zMinY));
          const insetYTicks = [zMinY, (zMinY + zMaxY) / 2, zMaxY];
          const insetXTicks = [zMinX, (zMinX + zMaxX) / 2, zMaxX];

          return (
            <g>
              {/* Dashed region highlight on main plot */}
              <rect
                x={rx1}
                y={ry1}
                width={Math.max(0, rx2 - rx1)}
                height={Math.max(0, ry2 - ry1)}
                fill="var(--accent-soft)"
                fillOpacity="0.35"
                stroke="var(--accent)"
                strokeWidth="1"
                strokeDasharray="3 2"
                className="cursor-pointer"
                onClick={() => setZoomed(true)}
              />
              {/* Subtle connector line from zoomed region to inset */}
              <line
                x1={rx1}
                y1={ry1}
                x2={insetBox.x + 12}
                y2={insetBox.y + insetBox.h}
                stroke="var(--border-strong)"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              <line
                x1={rx2}
                y1={ry1}
                x2={insetBox.x + insetBox.w - 8}
                y2={insetBox.y + insetBox.h}
                stroke="var(--border-strong)"
                strokeWidth="1"
                strokeDasharray="3 3"
              />

              {/* Inset card */}
              <g
                className="cursor-pointer"
                onClick={() => setZoomed(true)}
              >
                <rect
                  x={insetBox.x}
                  y={insetBox.y}
                  width={insetBox.w}
                  height={insetBox.h}
                  rx="7"
                  fill="var(--bg-elevated)"
                  stroke="var(--border-strong)"
                  strokeWidth="1"
                />
                <text
                  x={insetBox.x + insetPad.left}
                  y={insetBox.y + 13}
                  className="font-mono-tech"
                  fontSize="8.5"
                  fill="var(--muted)"
                >
                  {zoomSpec.label || "Zoom"} (click to expand)
                </text>

                {insetYTicks.map((val, idx) => {
                  const y = isy(val);
                  return (
                    <g key={`iy-${idx}`}>
                      <line
                        x1={insetBox.x + insetPad.left}
                        x2={insetBox.x + insetBox.w - insetPad.right}
                        y1={y}
                        y2={y}
                        stroke="var(--border)"
                        strokeDasharray="2 3"
                      />
                      <text
                        x={insetBox.x + insetPad.left - 5}
                        y={y + 3}
                        textAnchor="end"
                        className="font-mono-tech"
                        fontSize="8.5"
                        fill="var(--muted)"
                      >
                        {formatTick(val, zMaxY - zMinY)}
                      </text>
                    </g>
                  );
                })}

                {insetXTicks.map((val, idx) => {
                  const x = isx(val);
                  return (
                    <text
                      key={`ix-${idx}`}
                      x={x}
                      y={insetBox.y + insetBox.h - 6}
                      textAnchor="middle"
                      className="font-mono-tech"
                      fontSize="8.5"
                      fill="var(--muted)"
                    >
                      {formatTick(val, zMaxX - zMinX)}
                    </text>
                  );
                })}

                {series.map((s) => {
                  const d = s.points
                    .map(
                      (pt, i) =>
                        `${i === 0 ? "M" : "L"}${isx(pt.x).toFixed(2)},${isy(pt.y).toFixed(2)}`
                    )
                    .join(" ");
                  return (
                    <path
                      key={`inset-${s.label}`}
                      d={d}
                      fill="none"
                      stroke={s.color}
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      clipPath={`url(#${insetClipId})`}
                    />
                  );
                })}
              </g>
            </g>
          );
        })()}

        {/* Axis labels */}
        {spec.xLabel && (
          <text
            x={pad.left + plotW / 2}
            y={H - 4}
            textAnchor="middle"
            className="font-mono-tech"
            fontSize="10.5"
            fill="var(--muted)"
          >
            {spec.xLabel}
          </text>
        )}
        {spec.yLabel && (
          <text
            x={14}
            y={pad.top + plotH / 2}
            textAnchor="middle"
            transform={`rotate(-90 14 ${pad.top + plotH / 2})`}
            className="font-mono-tech"
            fontSize="10.5"
            fill="var(--muted)"
          >
            {spec.yLabel}
          </text>
        )}

        {/* Tooltip */}
        {hoverInfo && (
          <g transform={`translate(${Math.min(W - 160, Math.max(pad.left, hoverInfo.x - 65))}, ${Math.max(8, hoverInfo.y - 28)})`}>
            <rect
              width="148"
              height="22"
              rx="6"
              fill="var(--bg)"
              stroke="var(--border-strong)"
            />
            <text
              x="74"
              y="14.5"
              textAnchor="middle"
              className="font-mono-tech"
              fontSize="9.5"
              fill="var(--fg)"
            >
              {hoverInfo.text}
            </text>
          </g>
        )}
      </svg>
    </figure>
  );
}
