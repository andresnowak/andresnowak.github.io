"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import IsoBarsPlot from "@/components/IsoBarsPlot";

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

export const PLOT_ANIMATIONS = [
  { id: "none", label: "None (static)" },
  { id: "draw", label: "Draw (stroke left → right)" },
  { id: "stagger", label: "Stagger (series cascade)" },
  { id: "sweep", label: "Sweep (curtain reveal)" },
  { id: "rise", label: "Rise (lift from axis)" },
];

export function parseAnimationSpec(anim) {
  if (!anim || anim === "none" || anim === false) {
    return { type: "none", duration: 900 };
  }
  if (typeof anim === "string") {
    return { type: anim, duration: 900 };
  }
  if (typeof anim === "object") {
    const type = anim.type || "none";
    const duration = Math.max(200, Math.min(3000, Number(anim.duration) || 900));
    return { type, duration };
  }
  return { type: "none", duration: 900 };
}

export function PlotFrame({
  figureRef,
  title,
  subtitle,
  controls,
  controlsClassName = "flex flex-wrap items-center gap-2",
  onReplay,
  replayTitle = "Replay chart animation",
  children,
}) {
  const heading = title && (
    <figcaption className="font-display text-sm text-[var(--fg)]">
      {title}
    </figcaption>
  );
  return (
    <figure ref={figureRef} className="surface-card my-6 p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        {subtitle ? <div>{heading}{subtitle}</div> : heading}
        {(controls || onReplay) && (
          <div className={controlsClassName}>
            {controls}
            {onReplay && (
              <button
                type="button"
                onClick={onReplay}
                className="rounded-md border border-[var(--border)] px-2 py-0.5 text-[0.68rem] text-[var(--muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                title={replayTitle}
              >
                ↻ replay
              </button>
            )}
          </div>
        )}
      </div>
      {children}
    </figure>
  );
}

function buildPathD(points, mapX, mapY) {
  return points
    .map(
      (pt, i) =>
        `${i === 0 ? "M" : "L"}${mapX(pt.x).toFixed(2)},${mapY(pt.y).toFixed(2)}`
    )
    .join(" ");
}

function AxisGrid({
  xTicks = [],
  yTicks = [],
  mapX,
  mapY,
  x0,
  x1,
  y0,
  y1,
  xSpan = 1,
  ySpan = 1,
  fontSize = 10,
  dash = "3 4",
  solidZeroY = false,
  showXLines = true,
  yLabelOffset = 8,
  xLabelOffset = 16,
}) {
  return (
    <>
      {yTicks.map((val, idx) => {
        const y = mapY(val);
        return (
          <g key={`y-${idx}`}>
            <line
              x1={x0}
              x2={x1}
              y1={y}
              y2={y}
              stroke="var(--border)"
              strokeDasharray={solidZeroY && idx === 0 ? undefined : dash}
            />
            <text
              x={x0 - yLabelOffset}
              y={y + fontSize * 0.35}
              textAnchor="end"
              fontSize={fontSize}
              fill="var(--muted)"
            >
              {formatTick(val, ySpan)}
            </text>
          </g>
        );
      })}
      {xTicks.map((val, idx) => {
        const x = mapX(val);
        return (
          <g key={`x-${idx}`}>
            {showXLines && (
              <line
                x1={x}
                x2={x}
                y1={y0}
                y2={y1}
                stroke="var(--border)"
                strokeDasharray={dash}
              />
            )}
            <text
              x={x}
              y={y1 + xLabelOffset}
              textAnchor="middle"
              fontSize={fontSize}
              fill="var(--muted)"
            >
              {formatTick(val, xSpan)}
            </text>
          </g>
        );
      })}
    </>
  );
}

function SeriesDots({
  series,
  bounds,
  mapX,
  mapY,
  radius,
  opacity,
  animate,
  seriesDelay,
  perSeriesDur,
  delayScale,
  onHover,
}) {
  return series.points
    .filter(
      (pt) =>
        pt.y >= bounds.minY &&
        pt.y <= bounds.maxY &&
        pt.x >= bounds.minX &&
        pt.x <= bounds.maxX
    )
    .map((pt, i) => (
      <circle
        key={i}
        cx={mapX(pt.x)}
        cy={mapY(pt.y)}
        r={radius}
        fill={series.color}
        opacity={opacity}
        className={animate ? "plot-anim-dot" : undefined}
        style={
          animate
            ? {
                animationDelay: `${
                  seriesDelay +
                  Math.round(
                    (i / Math.max(1, series.points.length - 1)) *
                      perSeriesDur *
                      delayScale
                  )
                }ms`,
              }
            : undefined
        }
        onMouseEnter={() =>
          onHover({
            x: mapX(pt.x),
            y: mapY(pt.y),
            text: `${series.label}: (${formatTick(pt.x)}, ${formatTick(pt.y)})`,
          })
        }
      />
    ));
}

export default function PlotBlock({ raw }) {
  const uid = useId().replace(/:/g, "");
  const clipId = `plot-clip-${uid}`;
  const insetClipId = `plot-inset-${uid}`;
  const figureRef = useRef(null);
  const [hoverInfo, setHoverInfo] = useState(null);
  const [zoomed, setZoomed] = useState(false);
  const [inView, setInView] = useState(false);
  const [playCount, setPlayCount] = useState(0);

  useEffect(() => {
    const node = figureRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      return;
    }
    const h = node.offsetHeight || 360;
    const minRatio = Math.max(
      0.25,
      Math.min(0.65, (window.innerHeight * 0.65) / h)
    );
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting && e.intersectionRatio >= minRatio)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold: [minRatio, 0.75], rootMargin: "0px 0px -36px 0px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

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

    if (type === "iso-bars") {
      const rows = Math.max(1, Math.min(8, Number(spec.rows) || 4));
      const cols = Math.max(1, Math.min(12, Number(spec.cols) || 8));
      const presets =
        Array.isArray(spec.presets) && spec.presets.length > 0
          ? spec.presets
          : [{ label: "Default", bars: Array.isArray(spec.bars) ? spec.bars : [] }];
      return {
        type: "iso-bars",
        spec,
        rows,
        cols,
        presets,
        maxHeight: Number(spec.maxHeight) || 0.5,
        thresholdCfg: spec.threshold || null,
        specialRegion: spec.specialRegion || null,
      };
    }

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
      <div className="my-6 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-400">
        Plot JSON error: {parsed.error}
      </div>
    );
  }

  if (parsed.spec?.__missing) {
    return (
      <div className="my-6 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-400">
        Plot file not found: content/plots/{parsed.spec.__missing}
      </div>
    );
  }

  if (!computed || computed.empty) {
    return (
      <div className="surface-card my-6 p-5 text-xs text-[var(--muted)]">
        Empty plot specification.
      </div>
    );
  }

  const W = 620;
  const H = 290;
  const pad = { top: 22, right: 24, bottom: 42, left: 52 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const anim = parseAnimationSpec(computed.spec?.animation);
  const isAnimated = anim.type !== "none";
  const shouldPlay = isAnimated && inView;
  const waitAnim = isAnimated && !inView;
  const animKey = `${anim.type}-${anim.duration}-${playCount}-${zoomed ? "z" : "f"}`;
  const replay = () => {
    setInView(true);
    setPlayCount((c) => c + 1);
  };

  if (computed.type === "iso-bars") {
    return (
      <IsoBarsPlot
        Frame={PlotFrame}
        computed={computed}
        figureRef={figureRef}
        anim={anim}
        animKey={animKey}
        isAnimated={isAnimated}
        shouldPlay={shouldPlay}
        waitAnim={waitAnim}
        onReplay={replay}
      />
    );
  }

  if (computed.type === "bar") {
    const { spec, items, maxVal } = computed;
    const step = plotW / Math.max(1, items.length);
    const barW = Math.min(48, step * 0.58);

    return (
      <PlotFrame
        figureRef={figureRef}
        title={spec.title}
        onReplay={isAnimated ? replay : undefined}
      >
        <svg
          key={animKey}
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full overflow-visible"
          role="img"
          aria-label={spec.title || "Bar chart"}
        >
          <AxisGrid
            yTicks={[0, 0.25, 0.5, 0.75, 1].map((t) => maxVal * t)}
            mapY={(val) => pad.top + plotH * (1 - val / maxVal)}
            x0={pad.left}
            x1={W - pad.right}
            solidZeroY
          />

          {items.map((d, idx) => {
            const val = Number(d.y ?? d.value ?? 0);
            const barH = (val / maxVal) * plotH;
            const x = pad.left + idx * step + (step - barW) / 2;
            const y = pad.top + plotH - barH;
            const barStep =
              anim.type === "stagger" || anim.type === "rise"
                ? Math.round((anim.duration * 0.45) / Math.max(1, items.length - 1))
                : 0;
            const barDur =
              anim.type === "stagger"
                ? Math.max(250, Math.round(anim.duration * 0.55))
                : anim.duration;
            const delayMs = idx * barStep;
            return (
              <g key={idx}>
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={Math.max(0, barH)}
                  rx="4"
                  fill={d.color || SERIES_COLORS[idx % SERIES_COLORS.length]}
                  opacity={waitAnim ? "0" : "0.9"}
                  className={shouldPlay ? "plot-anim-bar" : undefined}
                  style={
                    shouldPlay
                      ? {
                          animationDuration: `${barDur}ms`,
                          animationDelay: `${delayMs}ms`,
                        }
                      : undefined
                  }
                />
                <text
                  x={x + barW / 2}
                  y={y - 6}
                  textAnchor="middle"
                  fontSize="10"
                  fill="var(--fg)"
                >
                  {formatTick(val)}
                </text>
                <text
                  x={x + barW / 2}
                  y={H - pad.bottom + 18}
                  textAnchor="middle"
                  fontSize="10"
                  fill="var(--muted)"
                >
                  {d.label ?? d.x ?? idx}
                </text>
              </g>
            );
          })}
        </svg>
      </PlotFrame>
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
  const bounds = { minX, maxX, minY, maxY };

  const vlines = Array.isArray(spec.vlines) ? spec.vlines : [];
  const sx = (x) => pad.left + ((x - minX) / (maxX - minX)) * plotW;
  const sy = (y) => pad.top + (1 - (y - minY) / (maxY - minY)) * plotH;

  const xSpan = maxX - minX;
  const ySpan = maxY - minY;
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minX + xSpan * t);
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minY + ySpan * t);

  const showInset = Boolean(zoomSpec && zoomSpec.inset && !zoomed);
  const insetW = 302;
  const insetH = 134;
  const insetPos = zoomSpec?.insetPosition || "top-right";
  const insetBox = {
    x: insetPos.includes("left") ? pad.left + 12 : W - pad.right - insetW - 12,
    y: insetPos.includes("bottom") ? H - pad.bottom - insetH - 12 : pad.top + 8,
    w: insetW,
    h: insetH,
  };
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

  const lineControls = (
    <>
      {series.map((s) => (
        <span
          key={s.label}
          className="inline-flex items-center gap-1.5 text-[0.72rem] text-[var(--muted)]"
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
          className={`rounded-md border px-2 py-0.5 text-[0.68rem] transition-colors ${
            zoomed
              ? "border-[var(--accent)]/50 bg-[var(--accent-soft)] text-[var(--accent)]"
              : "border-[var(--border)] text-[var(--fg-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
          }`}
        >
          {zoomed ? "Reset zoom" : zoomSpec.label || "Zoom in"}
        </button>
      )}
    </>
  );

  return (
    <PlotFrame
      figureRef={figureRef}
      title={spec.title}
      controls={lineControls}
      controlsClassName="flex flex-wrap items-center gap-3"
      onReplay={isAnimated ? replay : undefined}
    >
      <svg
        key={animKey}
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

        <AxisGrid
          xTicks={xTicks}
          yTicks={yTicks}
          mapX={sx}
          mapY={sy}
          x0={pad.left}
          x1={W - pad.right}
          y0={pad.top}
          y1={H - pad.bottom}
          xSpan={xSpan}
          ySpan={ySpan}
        />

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
        <g
          className={
            shouldPlay && anim.type === "sweep" ? "plot-anim-sweep" : undefined
          }
          style={
            waitAnim
              ? { opacity: 0 }
              : shouldPlay && anim.type === "sweep"
                ? { animationDuration: `${anim.duration}ms` }
                : undefined
          }
        >
          {series.map((s, sIdx) => {
            const staggerSpan = Math.round(anim.duration * 0.5);
            const perSeriesDur =
              anim.type === "stagger" && series.length > 1
                ? Math.max(250, anim.duration - staggerSpan)
                : anim.duration;
            const seriesDelay =
              anim.type === "stagger" && series.length > 1
                ? Math.round((sIdx / (series.length - 1)) * staggerSpan)
                : anim.type === "rise" && series.length > 1
                  ? Math.round((sIdx / (series.length - 1)) * anim.duration * 0.35)
                  : 0;

            if (type === "scatter") {
              return (
                <g key={s.label}>
                  <SeriesDots
                    series={s}
                    bounds={bounds}
                    mapX={sx}
                    mapY={sy}
                    radius="4"
                    opacity="0.88"
                    animate={shouldPlay && anim.type !== "sweep"}
                    seriesDelay={seriesDelay}
                    perSeriesDur={perSeriesDur}
                    delayScale={0.8}
                    onHover={setHoverInfo}
                  />
                </g>
              );
            }

            const useDraw =
              shouldPlay && (anim.type === "draw" || anim.type === "stagger");
            const useRise = shouldPlay && anim.type === "rise";

            return (
              <g
                key={s.label}
                className={useRise ? "plot-anim-rise" : undefined}
                style={
                  useRise
                    ? {
                        animationDuration: `${perSeriesDur}ms`,
                        animationDelay: `${seriesDelay}ms`,
                      }
                    : undefined
                }
              >
                <path
                  d={buildPathD(s.points, sx, sy)}
                  pathLength={useDraw ? 1 : undefined}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  clipPath={`url(#${clipId})`}
                  className={useDraw ? "plot-anim-draw" : undefined}
                  style={
                    useDraw
                      ? {
                          animationDuration: `${perSeriesDur}ms`,
                          animationDelay: `${seriesDelay}ms`,
                        }
                      : undefined
                  }
                />
                {s.points.length <= 24 && (
                  <SeriesDots
                    series={s}
                    bounds={bounds}
                    mapX={sx}
                    mapY={sy}
                    radius="3.8"
                    animate={useDraw}
                    seriesDelay={seriesDelay}
                    perSeriesDur={perSeriesDur}
                    delayScale={0.88}
                    onHover={setHoverInfo}
                  />
                )}
              </g>
            );
          })}
        </g>

        {/* Optional zoomed inset box (click to expand full chart) */}
        {showInset &&
          (() => {
            const rx1 = Math.max(pad.left, sx(zMinX));
            const rx2 = Math.min(W - pad.right, sx(zMaxX));
            const ry1 = Math.max(pad.top, sy(zMaxY));
            const ry2 = Math.min(H - pad.bottom, sy(zMinY));
            const insetYTicks = [zMinY, (zMinY + zMaxY) / 2, zMaxY];
            const insetXTicks = [zMinX, (zMinX + zMaxX) / 2, zMaxX];

            return (
              <g>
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

                <g className="cursor-pointer" onClick={() => setZoomed(true)}>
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
                    fontSize="8.5"
                    fill="var(--muted)"
                  >
                    {zoomSpec.label || "Zoom"} (click to expand)
                  </text>

                  <AxisGrid
                    xTicks={insetXTicks}
                    yTicks={insetYTicks}
                    mapX={isx}
                    mapY={isy}
                    x0={insetBox.x + insetPad.left}
                    x1={insetBox.x + insetBox.w - insetPad.right}
                    y0={insetBox.y + insetPad.top}
                    y1={insetBox.y + insetBox.h - insetPad.bottom}
                    xSpan={zMaxX - zMinX}
                    ySpan={zMaxY - zMinY}
                    fontSize={8.5}
                    dash="2 3"
                    showXLines={false}
                    yLabelOffset={5}
                    xLabelOffset={14}
                  />

                  {series.map((s) => (
                    <path
                      key={`inset-${s.label}`}
                      d={buildPathD(s.points, isx, isy)}
                      fill="none"
                      stroke={s.color}
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      clipPath={`url(#${insetClipId})`}
                    />
                  ))}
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
            fontSize="10.5"
            fill="var(--muted)"
          >
            {spec.yLabel}
          </text>
        )}

        {/* Tooltip */}
        {hoverInfo && (
          <g
            transform={`translate(${Math.min(W - 160, Math.max(pad.left, hoverInfo.x - 65))}, ${Math.max(8, hoverInfo.y - 28)})`}
          >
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
              fontSize="9.5"
              fill="var(--fg)"
            >
              {hoverInfo.text}
            </text>
          </g>
        )}
      </svg>
    </PlotFrame>
  );
}
