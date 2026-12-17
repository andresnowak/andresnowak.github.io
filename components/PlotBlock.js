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

function formatTick(n) {
  if (Math.abs(n) < 1e-10) return "0";
  if (Math.abs(n) >= 1000 || (Math.abs(n) < 0.01 && n !== 0)) {
    return n.toExponential(1);
  }
  return Number(n.toFixed(2)).toString();
}

export default function PlotBlock({ raw }) {
  const clipId = `plot-clip-${useId().replace(/:/g, "")}`;
  const [hoverInfo, setHoverInfo] = useState(null);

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

  const { spec, series, minX, maxX, minY, maxY, type } = computed;
  const sx = (x) => pad.left + ((x - minX) / (maxX - minX)) * plotW;
  const sy = (y) => pad.top + (1 - (y - minY) / (maxY - minY)) * plotH;

  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minX + (maxX - minX) * t);
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minY + (maxY - minY) * t);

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
                {formatTick(val)}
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
                {formatTick(val)}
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

        {/* Series clipped cleanly to plot bounds */}
        <g clipPath={`url(#${clipId})`}>
          {series.map((s) => {
            if (type === "scatter") {
              return (
                <g key={s.label}>
                  {s.points.map((pt, i) => (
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
                />
                {s.points.length <= 24 &&
                  s.points.map((pt, i) => (
                    <circle
                      key={i}
                      cx={sx(pt.x)}
                      cy={sy(pt.y)}
                      r="3.5"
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
        </g>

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
