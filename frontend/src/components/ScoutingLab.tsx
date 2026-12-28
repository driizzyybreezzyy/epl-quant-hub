import { useEffect, useState } from "react";
import { Radar, Sparkles, Users } from "lucide-react";
import { api, ScoutingPlayer, ScoutingProfileResponse } from "../api/client";

function RadarChart({ data }: { data: { metric: string; value: number }[] }) {
  const size = 260;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 92;
  const n = data.length;

  const pointAt = (idx: number, pct: number) => {
    const angle = (Math.PI * 2 * idx) / n - Math.PI / 2;
    const r = (pct / 100) * maxR;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  };

  const polyPoints = data.map((d, i) => pointAt(i, d.value).join(",")).join(" ");

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ display: "block", margin: "0 auto" }}>
      {[25, 50, 75, 100].map((ring) => (
        <circle
          key={ring}
          cx={cx}
          cy={cy}
          r={(ring / 100) * maxR}
          fill="none"
          stroke="#232d45"
          strokeDasharray="3 3"
        />
      ))}
      {data.map((d, i) => {
        const [x2, y2] = pointAt(i, 100);
        const [lx, ly] = pointAt(i, 122);
        return (
          <g key={d.metric}>
            <line x1={cx} y1={cy} x2={x2} y2={y2} stroke="#232d45" />
            <text
              x={lx}
              y={ly}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="#94a3b8"
              fontSize="10"
              fontWeight="600"
            >
              {d.metric}
            </text>
          </g>
        );
      })}
      <polygon points={polyPoints} fill="rgba(16, 185, 129, 0.28)" stroke="#10b981" strokeWidth="2" />
      {data.map((d, i) => {
        const [px, py] = pointAt(i, d.value);
        return <circle key={d.metric} cx={px} cy={py} r="4" fill="#10b981" />;
      })}
    </svg>
  );
}

export function ScoutingLab() {
  const [players, setPlayers] = useState<ScoutingPlayer[]>([]);
  const [position, setPosition] = useState<string>("All");
  const [selectedId, setSelectedId] = useState<number>(0);
  const [profileData, setProfileData] = useState<ScoutingProfileResponse | null>(null);
  const [gems, setGems] = useState<ScoutingPlayer[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>("");

  useEffect(() => {
    Promise.all([api.getScoutingPlayers(position), api.getMoneyballGems(15)])
      .then(([pRes, gRes]) => {
        setPlayers(pRes.players);
        setGems(gRes.gems);
        const salah = pRes.players.find((p) => p.player_name.includes("Salah"));
        const rashford = pRes.players.find((p) => p.player_name.includes("Rashford"));
        const defaultP = salah || rashford || pRes.players[0];
        if (defaultP) setSelectedId(defaultP.player_id);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [position]);

  useEffect(() => {
    if (!selectedId) return;
    api
      .getScoutingProfile(selectedId)
      .then(setProfileData)
      .catch((e) => setError(e.message));
  }, [selectedId]);

  if (loading) return <div className="panel">Loading EPL Scouting Lab (per-90 & Moneyball models)...</div>;

  const p = profileData?.profile;

  return (
    <div className="section-stack">
      <div className="section-header">
        <div>
          <h2>
            <Radar size={20} className="inline-icon" /> EPL Scouting Lab (ScoutingStats-Inspired)
          </h2>
          <p className="muted">
            Per-90 positional percentiles, Cosine-Similarity twin finder, and Ridge Regression Moneyball valuation gaps (EPL ≥ 270 mins).
          </p>
        </div>
      </div>

      {error && <div className="alert-err">{error}</div>}

      <div className="selector-grid">
        <div className="field">
          <label>Filter by Position</label>
          <select value={position} onChange={(e) => setPosition(e.target.value)}>
            {["All", "Attack", "Midfield", "Defender", "Goalkeeper"].map((pos) => (
              <option key={pos} value={pos}>
                {pos}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>Select EPL Player ({players.length} qualified)</label>
          <select value={selectedId} onChange={(e) => setSelectedId(Number(e.target.value))}>
            {players.map((pl) => (
              <option key={pl.player_id} value={pl.player_id}>
                {pl.player_name} ({pl.club_name} · €{pl.market_value_m_eur}M)
              </option>
            ))}
          </select>
        </div>
      </div>

      {p && profileData && (
        <>
          <div className="kpi-grid">
            <div className="kpi-card">
              <span className="kpi-label">{p.club_name} · {p.sub_position || p.position}</span>
              <span className="kpi-value">{p.player_name}</span>
              <span className="kpi-sub">Age {p.age} · {p.nationality} · {p.appearances} apps</span>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">Per-90 Output</span>
              <span className="kpi-value">{p.ga_per_90} G+A/90</span>
              <span className="kpi-sub">{p.goals_per_90} G/90 · {p.assists_per_90} A/90</span>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">Transfermarkt Value</span>
              <span className="kpi-value">€{p.market_value_m_eur}M</span>
              <span className="kpi-sub">Peak: €{p.peak_value_m_eur}M</span>
            </div>
            <div className="kpi-card highlight">
              <span className="kpi-label">Moneyball Fair Value</span>
              <span className="kpi-value">€{p.predicted_value_m_eur}M</span>
              <span className="kpi-sub">
                Gap: {p.valuation_gap_m_eur >= 0 ? `+€${p.valuation_gap_m_eur}M (Undervalued)` : `-€${Math.abs(p.valuation_gap_m_eur)}M`}
              </span>
            </div>
          </div>

          <div className="two-col">
            <div className="panel">
              <h3>Positional Percentile Radar (vs. EPL {p.position}s)</h3>
              <RadarChart data={profileData.percentiles} />
              <div className="bars-list" style={{ marginTop: 12 }}>
                {profileData.percentiles.map((m) => (
                  <div key={m.metric} className="bar-row">
                    <span className="bar-label">{m.metric} ({m.raw})</span>
                    <div className="bar-track">
                      <div className="bar-fill pos" style={{ width: `${m.value}%` }} />
                    </div>
                    <span className="bar-val">{m.value}th</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="panel">
              <h3>
                <Users size={16} className="inline-icon" /> Top 5 Similar EPL Players (Cosine Similarity)
              </h3>
              <p className="muted-sm">Click any twin to inspect their 360° scouting profile</p>
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Player</th>
                      <th>Club</th>
                      <th>Age</th>
                      <th>G/90</th>
                      <th>A/90</th>
                      <th>Value</th>
                      <th>Match</th>
                    </tr>
                  </thead>
                  <tbody>
                    {profileData.similar_players.map((t) => (
                      <tr
                        key={t.player_id}
                        style={{ cursor: "pointer" }}
                        onClick={() => setSelectedId(t.player_id)}
                      >
                        <td className="mono-bold">{t.player_name}</td>
                        <td>{t.club_name}</td>
                        <td>{t.age}</td>
                        <td>{t.goals_per_90}</td>
                        <td>{t.assists_per_90}</td>
                        <td>€{t.market_value_m_eur}M</td>
                        <td style={{ color: "#10b981", fontWeight: 700 }}>{t.similarity_pct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}

      <div className="panel">
        <h3>
          <Sparkles size={16} className="inline-icon" /> Moneyball Undervalued EPL Gems (Predicted Value &gt; Market Value)
        </h3>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Player</th>
                <th>Club</th>
                <th>Pos</th>
                <th>Age</th>
                <th>G+A / 90</th>
                <th>Actual (€M)</th>
                <th>Fair Value (€M)</th>
                <th>Undervalued Gap</th>
              </tr>
            </thead>
            <tbody>
              {gems.map((g) => (
                <tr key={g.player_id} style={{ cursor: "pointer" }} onClick={() => setSelectedId(g.player_id)}>
                  <td className="mono-bold">{g.player_name}</td>
                  <td>{g.club_name}</td>
                  <td>{g.position}</td>
                  <td>{g.age}</td>
                  <td>{g.ga_per_90}</td>
                  <td>€{g.market_value_m_eur}M</td>
                  <td>€{g.predicted_value_m_eur}M</td>
                  <td style={{ color: "#10b981", fontWeight: 700 }}>+€{g.valuation_gap_m_eur}M</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
