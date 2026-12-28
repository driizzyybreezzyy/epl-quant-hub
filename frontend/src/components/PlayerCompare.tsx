import { useEffect, useMemo, useState } from "react";
import { GitCompareArrows, Search } from "lucide-react";
import { api, CompareRadarPoint, CompareResponse, LiveFplPlayer } from "../api/client";
import { TiltCard } from "./TiltCard";

function OverlayRadar({
  radar,
  nameA,
  nameB,
}: {
  radar: CompareRadarPoint[];
  nameA: string;
  nameB: string;
}) {
  const size = 320;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 112;
  const n = radar.length;

  const pt = (idx: number, pct: number) => {
    const angle = (Math.PI * 2 * idx) / n - Math.PI / 2;
    const r = (Math.max(0, Math.min(100, pct)) / 100) * maxR;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  };

  const polyA = radar.map((d, i) => pt(i, d.a_pct).join(",")).join(" ");
  const polyB = radar.map((d, i) => pt(i, d.b_pct).join(",")).join(" ");

  return (
    <div className="radar-stage">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="radar-svg">
        <defs>
          <filter id="glow-green" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="glow-indigo" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {[25, 50, 75, 100].map((ring) => (
          <polygon
            key={ring}
            points={radar.map((_, i) => pt(i, ring).join(",")).join(" ")}
            fill={ring === 100 ? "rgba(255,255,255,0.015)" : "none"}
            stroke="#23252a"
            strokeWidth={ring === 100 ? 1.2 : 0.8}
            strokeDasharray={ring < 100 ? "3 3" : undefined}
          />
        ))}

        {radar.map((d, i) => {
          const [x2, y2] = pt(i, 100);
          const [lx, ly] = pt(i, 121);
          return (
            <g key={d.metric}>
              <line x1={cx} y1={cy} x2={x2} y2={y2} stroke="#23252a" />
              <text
                x={lx}
                y={ly}
                textAnchor="middle"
                dominantBaseline="middle"
                fill="#8a8f98"
                fontSize="10.5"
                fontWeight="600"
              >
                {d.metric}
              </text>
            </g>
          );
        })}

        <polygon
          points={polyA}
          fill="rgba(16, 185, 129, 0.22)"
          stroke="#10b981"
          strokeWidth="2.2"
          filter="url(#glow-green)"
          className="radar-poly"
        />
        <polygon
          points={polyB}
          fill="rgba(94, 106, 210, 0.24)"
          stroke="#5e6ad2"
          strokeWidth="2.2"
          filter="url(#glow-indigo)"
          className="radar-poly"
        />

        {radar.map((d, i) => {
          const [ax, ay] = pt(i, d.a_pct);
          const [bx, by] = pt(i, d.b_pct);
          return (
            <g key={`dots-${d.metric}`}>
              <circle cx={ax} cy={ay} r="3.8" fill="#10b981" className="radar-dot" />
              <circle cx={bx} cy={by} r="3.8" fill="#828fff" className="radar-dot" />
            </g>
          );
        })}
      </svg>

      <div className="radar-legend">
        <span>
          <i className="legend-swatch emerald" /> {nameA}
        </span>
        <span>
          <i className="legend-swatch indigo" /> {nameB}
        </span>
      </div>
    </div>
  );
}

export function PlayerCompare({ players }: { players: LiveFplPlayer[] }) {
  const [searchA, setSearchA] = useState("");
  const [searchB, setSearchB] = useState("");
  const [idA, setIdA] = useState<number>(0);
  const [idB, setIdB] = useState<number>(0);
  const [data, setData] = useState<CompareResponse | null>(null);

  useEffect(() => {
    if (!players.length) return;
    if (!idA) {
      const haaland = players.find((p) => p.player_name.includes("Haaland"));
      setIdA(haaland ? haaland.player_id : players[0].player_id);
    }
    if (!idB) {
      const isak = players.find((p) => p.player_name.includes("Isak"));
      const fallback = players.find((p) => p.player_id !== idA) || players[1];
      setIdB(isak ? isak.player_id : fallback?.player_id || players[0].player_id);
    }
  }, [players, idA, idB]);

  useEffect(() => {
    if (idA && idB && idA !== idB) {
      api.compareLivePlayers(idA, idB).then(setData).catch(() => {});
    }
  }, [idA, idB]);

  const listA = useMemo(() => {
    const q = searchA.trim().toLowerCase();
    return q ? players.filter((p) => p.player_name.toLowerCase().includes(q) || p.club_name.toLowerCase().includes(q)) : players;
  }, [players, searchA]);

  const listB = useMemo(() => {
    const q = searchB.trim().toLowerCase();
    return q ? players.filter((p) => p.player_name.toLowerCase().includes(q) || p.club_name.toLowerCase().includes(q)) : players;
  }, [players, searchB]);

  const a = data?.player_a;
  const b = data?.player_b;

  const statRows = a && b
    ? [
        { label: "Pick Score", va: a.pick_score, vb: b.pick_score, fmt: (v: number) => `${v}` },
        { label: "Price (£M)", va: a.price_m_gbp, vb: b.price_m_gbp, fmt: (v: number) => `£${v}M`, lowerBetter: true },
        { label: "Expected Pts (Next GW)", va: a.ep_next, vb: b.ep_next, fmt: (v: number) => v.toFixed(1) },
        { label: "Form", va: a.form, vb: b.form, fmt: (v: number) => v.toFixed(1) },
        { label: "xGI / 90", va: a.xgi_per_90, vb: b.xgi_per_90, fmt: (v: number) => v.toFixed(2) },
        { label: "xG / 90", va: a.xg_per_90, vb: b.xg_per_90, fmt: (v: number) => v.toFixed(2) },
        { label: "xA / 90", va: a.xa_per_90, vb: b.xa_per_90, fmt: (v: number) => v.toFixed(2) },
        { label: "Goals / 90", va: a.goals_per_90, vb: b.goals_per_90, fmt: (v: number) => v.toFixed(2) },
        { label: "Assists / 90", va: a.assists_per_90, vb: b.assists_per_90, fmt: (v: number) => v.toFixed(2) },
        { label: "Ownership %", va: a.selected_by_percent, vb: b.selected_by_percent, fmt: (v: number) => `${v}%` },
        { label: "Avg Next-3 FDR", va: a.next_3_fdr, vb: b.next_3_fdr, fmt: (v: number) => v.toFixed(2), lowerBetter: true },
      ]
    : [];

  return (
    <div className="section-stack anim-enter">
      <div className="panel">
        <div className="panel-head-row" style={{ marginBottom: 14 }}>
          <div>
            <h3>
              <GitCompareArrows size={18} className="inline-icon" /> Head-to-Head Player Comparison Radar
            </h3>
            <p className="muted-sm">Pick any two live 2026/27 EPL players to overlay their positional percentile radars.</p>
          </div>
        </div>

        <div className="compare-selectors">
          <div className="compare-picker emerald-ring">
            <div className="field">
              <label><Search size={12} className="inline-icon" /> Player A (Emerald)</label>
              <input
                type="text"
                className="text-input"
                placeholder="Search player A..."
                value={searchA}
                onChange={(e) => setSearchA(e.target.value)}
              />
              <select value={idA} onChange={(e) => setIdA(Number(e.target.value))}>
                {listA.map((p) => (
                  <option key={p.player_id} value={p.player_id}>
                    {p.player_name} ({p.club_short} · £{p.price_m_gbp}M)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="vs-badge">VS</div>

          <div className="compare-picker indigo-ring">
            <div className="field">
              <label><Search size={12} className="inline-icon" /> Player B (Indigo)</label>
              <input
                type="text"
                className="text-input"
                placeholder="Search player B..."
                value={searchB}
                onChange={(e) => setSearchB(e.target.value)}
              />
              <select value={idB} onChange={(e) => setIdB(Number(e.target.value))}>
                {listB.map((p) => (
                  <option key={p.player_id} value={p.player_id}>
                    {p.player_name} ({p.club_short} · £{p.price_m_gbp}M)
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      {idA === idB && <div className="alert-warn">Select two different players to compare.</div>}

      {data && a && b && (
        <>
          <div className="compare-cards">
            <TiltCard className="compare-hero emerald-border">
              <div className="hero-left">
                <img src={a.image_url} alt={a.player_name} className="player-avatar small" />
                <div>
                  <span className="badge emerald">{a.club_name} · {a.position}</span>
                  <div className="compare-name">{a.player_name}</div>
                  <div className="muted-xs">£{a.price_m_gbp}M · Score {a.pick_score} · {a.selected_by_percent}% owned</div>
                </div>
              </div>
            </TiltCard>

            <TiltCard className="compare-hero indigo-border">
              <div className="hero-left">
                <img src={b.image_url} alt={b.player_name} className="player-avatar small indigo-avatar" />
                <div>
                  <span className="badge indigo">{b.club_name} · {b.position}</span>
                  <div className="compare-name">{b.player_name}</div>
                  <div className="muted-xs">£{b.price_m_gbp}M · Score {b.pick_score} · {b.selected_by_percent}% owned</div>
                </div>
              </div>
            </TiltCard>
          </div>

          <div className="two-col">
            <div className="panel">
              <h3>Overlaid Positional Percentiles</h3>
              <OverlayRadar radar={data.radar} nameA={a.web_name} nameB={b.web_name} />
            </div>

            <div className="panel">
              <h3>Stat-by-Stat Head-to-Head Edge</h3>
              <div className="table-scroll" style={{ maxHeight: 360 }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Metric</th>
                      <th style={{ color: "#10b981" }}>{a.web_name}</th>
                      <th style={{ color: "#828fff" }}>{b.web_name}</th>
                      <th>Edge</th>
                    </tr>
                  </thead>
                  <tbody>
                    {statRows.map((r) => {
                      const aWins = r.lowerBetter ? r.va < r.vb : r.va > r.vb;
                      const bWins = r.lowerBetter ? r.vb < r.va : r.vb > r.va;
                      return (
                        <tr key={r.label}>
                          <td className="muted">{r.label}</td>
                          <td style={{ fontWeight: aWins ? 700 : 400, color: aWins ? "#10b981" : undefined }}>
                            {r.fmt(r.va)}
                          </td>
                          <td style={{ fontWeight: bWins ? 700 : 400, color: bWins ? "#828fff" : undefined }}>
                            {r.fmt(r.vb)}
                          </td>
                          <td>
                            {aWins ? (
                              <span className="edge-pill emerald">{a.web_name}</span>
                            ) : bWins ? (
                              <span className="edge-pill indigo">{b.web_name}</span>
                            ) : (
                              <span className="muted-xs">Tie</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
