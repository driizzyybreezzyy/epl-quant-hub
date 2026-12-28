import { useMemo, useState } from "react";
import { Crosshair } from "lucide-react";
import { LiveFplPlayer } from "../api/client";

type AxisKey = "price_m_gbp" | "xgi_per_90" | "xg_per_90" | "xa_per_90" | "pick_score" | "selected_by_percent" | "total_points" | "form";

const AXIS_OPTIONS: { key: AxisKey; label: string }[] = [
  { key: "price_m_gbp", label: "Price (£M)" },
  { key: "xgi_per_90", label: "xGI / 90" },
  { key: "xg_per_90", label: "xG / 90" },
  { key: "xa_per_90", label: "xA / 90" },
  { key: "pick_score", label: "FPL Pick Score" },
  { key: "selected_by_percent", label: "Ownership (%)" },
  { key: "total_points", label: "Total Points" },
  { key: "form", label: "Form" },
];

const POS_COLORS: Record<string, string> = {
  Forward: "#10b981",
  Midfielder: "#828fff",
  Defender: "#38bdf8",
  Goalkeeper: "#fbbf24",
};

export function ScatterScout({
  players,
  onSelectPlayer,
}: {
  players: LiveFplPlayer[];
  onSelectPlayer: (playerId: number) => void;
}) {
  const [xKey, setXKey] = useState<AxisKey>("price_m_gbp");
  const [yKey, setYKey] = useState<AxisKey>("xgi_per_90");
  const [posFilter, setPosFilter] = useState<string>("All");
  const [hovered, setHovered] = useState<LiveFplPlayer | null>(null);

  const filtered = useMemo(
    () => (posFilter === "All" ? players : players.filter((p) => p.position === posFilter)),
    [players, posFilter]
  );

  const W = 760;
  const H = 400;
  const pad = { top: 28, right: 28, bottom: 46, left: 56 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const { minX, maxX, minY, maxY, medX, medY } = useMemo(() => {
    const xs = filtered.map((p) => Number(p[xKey] || 0));
    const ys = filtered.map((p) => Number(p[yKey] || 0));
    const sortedX = [...xs].sort((a, b) => a - b);
    const sortedY = [...ys].sort((a, b) => a - b);
    const mid = Math.floor(xs.length / 2);
    return {
      minX: Math.min(...xs, 0),
      maxX: Math.max(...xs, 1) * 1.06,
      minY: Math.min(...ys, 0),
      maxY: Math.max(...ys, 1) * 1.08,
      medX: sortedX[mid] || 0,
      medY: sortedY[mid] || 0,
    };
  }, [filtered, xKey, yKey]);

  const scaleX = (v: number) => pad.left + ((v - minX) / (maxX - minX || 1)) * plotW;
  const scaleY = (v: number) => pad.top + plotH - ((v - minY) / (maxY - minY || 1)) * plotH;

  const xLabel = AXIS_OPTIONS.find((o) => o.key === xKey)?.label || xKey;
  const yLabel = AXIS_OPTIONS.find((o) => o.key === yKey)?.label || yKey;

  return (
    <div className="panel anim-enter">
      <div className="panel-head-row" style={{ marginBottom: 14 }}>
        <div>
          <h3>
            <Crosshair size={18} className="inline-icon" /> ScatterScout — League-Wide Outlier Explorer
          </h3>
          <p className="muted-sm">
            Spot undervalued gems & statistical outliers across {filtered.length} EPL players. Hover to preview, click any dot to inspect!
          </p>
        </div>

        <div className="scatter-controls">
          <select className="text-input" value={posFilter} onChange={(e) => setPosFilter(e.target.value)}>
            {["All", "Forward", "Midfielder", "Defender", "Goalkeeper"].map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
          <select className="text-input" value={xKey} onChange={(e) => setXKey(e.target.value as AxisKey)}>
            {AXIS_OPTIONS.map((o) => (
              <option key={o.key} value={o.key}>X: {o.label}</option>
            ))}
          </select>
          <select className="text-input" value={yKey} onChange={(e) => setYKey(e.target.value as AxisKey)}>
            {AXIS_OPTIONS.map((o) => (
              <option key={o.key} value={o.key}>Y: {o.label}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="scatter-wrap">
        <svg viewBox={`0 0 ${W} ${H}`} className="scatter-svg">
          {/* Quadrant Value Highlight */}
          <rect
            x={pad.left}
            y={pad.top}
            width={Math.max(0, scaleX(medX) - pad.left)}
            height={Math.max(0, scaleY(medY) - pad.top)}
            fill="rgba(16, 185, 129, 0.06)"
          />
          <text
            x={pad.left + 8}
            y={pad.top + 16}
            fill="#10b981"
            fontSize="10"
            fontWeight="700"
            opacity="0.85"
          >
            {xKey === "price_m_gbp" || xKey === "selected_by_percent" ? "ELITE VALUE ZONE" : "HIGH Y / LOW X"}
          </text>

          {/* Axes & Median lines */}
          <line x1={pad.left} y1={pad.top + plotH} x2={pad.left + plotW} y2={pad.top + plotH} stroke="#34343a" />
          <line x1={pad.left} y1={pad.top} x2={pad.left} y2={pad.top + plotH} stroke="#34343a" />
          <line
            x1={scaleX(medX)}
            y1={pad.top}
            x2={scaleX(medX)}
            y2={pad.top + plotH}
            stroke="#5e6ad2"
            strokeDasharray="4 4"
            opacity="0.55"
          />
          <line
            x1={pad.left}
            y1={scaleY(medY)}
            x2={pad.left + plotW}
            y2={scaleY(medY)}
            stroke="#5e6ad2"
            strokeDasharray="4 4"
            opacity="0.55"
          />

          {/* Axis Labels */}
          <text x={pad.left + plotW / 2} y={H - 12} textAnchor="middle" fill="#8a8f98" fontSize="11.5" fontWeight="600">
            {xLabel}
          </text>
          <text
            x={16}
            y={pad.top + plotH / 2}
            textAnchor="middle"
            fill="#8a8f98"
            fontSize="11.5"
            fontWeight="600"
            transform={`rotate(-90 16 ${pad.top + plotH / 2})`}
          >
            {yLabel}
          </text>

          {/* Player Dots */}
          {filtered.map((p) => {
            const cx = scaleX(Number(p[xKey] || 0));
            const cy = scaleY(Number(p[yKey] || 0));
            const isActive = hovered?.player_id === p.player_id;
            const color = POS_COLORS[p.position] || "#94a3b8";
            return (
              <circle
                key={p.player_id}
                cx={cx}
                cy={cy}
                r={isActive ? 7.5 : 4.2}
                fill={color}
                fillOpacity={isActive ? 1 : 0.72}
                stroke={isActive ? "#f7f8f8" : "transparent"}
                strokeWidth="1.8"
                className="scatter-dot"
                onMouseEnter={() => setHovered(p)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => onSelectPlayer(p.player_id)}
              />
            );
          })}
        </svg>

        {hovered && (
          <div className="scatter-tooltip">
            <img src={hovered.image_url} alt={hovered.web_name} className="tooltip-avatar" />
            <div>
              <div className="mono-bold">{hovered.player_name}</div>
              <div className="muted-xs">{hovered.club_name} · {hovered.position} · £{hovered.price_m_gbp}M</div>
              <div className="tooltip-stats">
                <span>{xLabel}: <strong>{hovered[xKey]}</strong></span>
                <span>{yLabel}: <strong>{hovered[yKey]}</strong></span>
                <span>Score: <strong style={{ color: "#10b981" }}>{hovered.pick_score}</strong></span>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="radar-legend" style={{ marginTop: 10 }}>
        {Object.entries(POS_COLORS).map(([pos, color]) => (
          <span key={pos}>
            <i className="legend-swatch" style={{ background: color }} /> {pos}
          </span>
        ))}
      </div>
    </div>
  );
}
