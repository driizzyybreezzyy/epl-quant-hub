import { useEffect, useMemo, useState } from "react";
import { Radar, Search, Sparkles, Users } from "lucide-react";
import { api, ScoutingPlayer, ScoutingProfileResponse } from "../api/client";

function RadarChart({ data }: { data: { metric: string; value: number }[] }) {
  const size = 270;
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
  const [gems, setGems] = useState<ScoutingPlayer[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [clubFilter, setClubFilter] = useState<string>("All");
  const [positionFilter, setPositionFilter] = useState<string>("All");
  const [selectedId, setSelectedId] = useState<number>(0);
  const [profileData, setProfileData] = useState<ScoutingProfileResponse | null>(null);
  const [subTab, setSubTab] = useState<"radar" | "matches" | "twins" | "history" | "gems">("radar");
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>("");

  useEffect(() => {
    Promise.all([api.getScoutingPlayers("All"), api.getMoneyballGems(30)])
      .then(([pRes, gRes]) => {
        setPlayers(pRes.players);
        setGems(gRes.gems);
        const salah = pRes.players.find((p) => p.player_name.includes("Salah"));
        const defaultP = salah || pRes.players[0];
        if (defaultP) setSelectedId(defaultP.player_id);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    api
      .getScoutingProfile(selectedId)
      .then(setProfileData)
      .catch((e) => setError(e.message));
  }, [selectedId]);

  const clubs = useMemo(
    () => ["All", ...Array.from(new Set(players.map((p) => p.club_name))).sort()],
    [players]
  );

  const filteredPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return players.filter((pl) => {
      if (clubFilter !== "All" && pl.club_name !== clubFilter) return false;
      if (positionFilter !== "All" && pl.position !== positionFilter) return false;
      if (q && !pl.player_name.toLowerCase().includes(q) && !pl.club_name.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [players, searchQuery, clubFilter, positionFilter]);

  // Auto-select first match when search/filters narrow the list
  useEffect(() => {
    if (filteredPlayers.length > 0 && !filteredPlayers.some((p) => p.player_id === selectedId)) {
      setSelectedId(filteredPlayers[0].player_id);
    }
  }, [filteredPlayers, selectedId]);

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
            Search & filter {players.length.toLocaleString()} qualified EPL players (≥ 270 mins) · 360° Radar, Match Ratings, Twins & Moneyball Gaps.
          </p>
        </div>
      </div>

      {error && <div className="alert-err">{error}</div>}

      {/* Search & Filter Bar */}
      <div className="filter-bar">
        <div className="field">
          <label><Search size={13} className="inline-icon" /> Search Player or Club</label>
          <input
            type="text"
            className="text-input"
            placeholder="e.g. Salah, Rashford, Palmer, Saka..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <div className="field">
          <label>Club</label>
          <select value={clubFilter} onChange={(e) => setClubFilter(e.target.value)}>
            {clubs.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>Position</label>
          <select value={positionFilter} onChange={(e) => setPositionFilter(e.target.value)}>
            {["All", "Attack", "Midfield", "Defender", "Goalkeeper"].map((pos) => (
              <option key={pos} value={pos}>{pos}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>Select Player ({filteredPlayers.length} matches)</label>
          <select value={selectedId} onChange={(e) => setSelectedId(Number(e.target.value))}>
            {filteredPlayers.map((pl) => (
              <option key={pl.player_id} value={pl.player_id}>
                {pl.player_name} ({pl.club_name} · €{pl.market_value_m_eur}M)
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 360 Player Hero Card */}
      {p && profileData && (
        <>
          <div className="hero-card">
            <div className="hero-left">
              {p.image_url ? (
                <img src={p.image_url} alt={p.player_name} className="player-avatar" />
              ) : (
                <div className="player-avatar placeholder">{p.player_name.slice(0, 2).toUpperCase()}</div>
              )}
              <div>
                <div className="hero-badges">
                  <span className="badge">{p.club_name}</span>
                  <span className="badge blue">{p.sub_position || p.position}</span>
                  {p.foot ? <span className="badge">Foot: {p.foot}</span> : null}
                  {p.height_in_cm ? <span className="badge">{p.height_in_cm} cm</span> : null}
                </div>
                <h2 className="hero-name">{p.player_name}</h2>
                <p className="muted">
                  Age {p.age} · {p.nationality} · {p.international_caps} Int'l Caps ({p.international_goals} Goals)
                  {p.contract_expiration_date ? ` · Contract until ${String(p.contract_expiration_date).slice(0, 10)}` : ""}
                </p>
              </div>
            </div>

            <div className="hero-stats">
              <div className="hero-stat">
                <span className="kpi-label">Per-90 Output</span>
                <span className="kpi-value">{p.ga_per_90} G+A</span>
                <span className="kpi-sub">{p.goals_per_90} G · {p.assists_per_90} A ({p.appearances} apps)</span>
              </div>
              <div className="hero-stat">
                <span className="kpi-label">Market Value</span>
                <span className="kpi-value">€{p.market_value_m_eur}M</span>
                <span className="kpi-sub">Peak: €{p.peak_value_m_eur}M</span>
              </div>
              <div className="hero-stat highlight">
                <span className="kpi-label">Moneyball Fair Value</span>
                <span className="kpi-value">€{p.predicted_value_m_eur}M</span>
                <span className="kpi-sub">
                  {p.valuation_gap_m_eur >= 0
                    ? `+€${p.valuation_gap_m_eur}M Undervalued`
                    : `-€${Math.abs(p.valuation_gap_m_eur)}M Overpriced`}
                </span>
              </div>
            </div>
          </div>

          {/* Focused Sub-Tabs (No cluttered wall of data) */}
          <div className="panel">
            <div className="subtab-bar">
              <button className={subTab === "radar" ? "subtab active" : "subtab"} onClick={() => setSubTab("radar")}>
                🎯 360° Radar & Percentiles
              </button>
              <button className={subTab === "matches" ? "subtab active" : "subtab"} onClick={() => setSubTab("matches")}>
                ⚽ Match-by-Match ({profileData.recent_matches.length})
              </button>
              <button className={subTab === "twins" ? "subtab active" : "subtab"} onClick={() => setSubTab("twins")}>
                <Users size={14} className="inline-icon" /> Similar Twins ({profileData.similar_players.length})
              </button>
              <button className={subTab === "history" ? "subtab active" : "subtab"} onClick={() => setSubTab("history")}>
                📈 Value History ({profileData.valuation_history.length})
              </button>
              <button className={subTab === "gems" ? "subtab active" : "subtab"} onClick={() => setSubTab("gems")}>
                <Sparkles size={14} className="inline-icon" /> Moneyball Gems ({gems.length})
              </button>
            </div>

            {subTab === "radar" && (
              <div className="two-col">
                <div>
                  <h3>Positional Percentile Radar (vs. EPL {p.position}s)</h3>
                  <RadarChart data={profileData.percentiles} />
                </div>
                <div>
                  <h3>Percentile Breakdown</h3>
                  <div className="bars-list" style={{ marginTop: 14 }}>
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
              </div>
            )}

            {subTab === "matches" && (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Club</th>
                      <th>Minutes</th>
                      <th>Goals</th>
                      <th>Assists</th>
                      <th>Cards (Y/R)</th>
                      <th>Match Rating</th>
                    </tr>
                  </thead>
                  <tbody>
                    {profileData.recent_matches.map((m, idx) => (
                      <tr key={idx}>
                        <td>{String(m.date).slice(0, 10)}</td>
                        <td>{m.club_name}</td>
                        <td>{m.minutes_played}'</td>
                        <td className="mono-bold">{m.goals}</td>
                        <td className="mono-bold">{m.assists}</td>
                        <td>{m.yellow_cards} / {m.red_cards}</td>
                        <td>
                          <span className={`rating-pill ${m.match_rating >= 7.5 ? "high" : m.match_rating >= 6.5 ? "mid" : "low"}`}>
                            {m.match_rating.toFixed(1)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {subTab === "twins" && (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Player (Click to Inspect)</th>
                      <th>Club</th>
                      <th>Age</th>
                      <th>G/90</th>
                      <th>A/90</th>
                      <th>Value</th>
                      <th>Similarity</th>
                    </tr>
                  </thead>
                  <tbody>
                    {profileData.similar_players.map((t) => (
                      <tr key={t.player_id} style={{ cursor: "pointer" }} onClick={() => setSelectedId(t.player_id)}>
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
            )}

            {subTab === "history" && (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Valuation Date</th>
                      <th>Market Value (€M)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...profileData.valuation_history].reverse().map((v, idx) => (
                      <tr key={idx}>
                        <td>{String(v.date).slice(0, 10)}</td>
                        <td className="mono-bold">€{v.market_value_m_eur}M</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {subTab === "gems" && (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Player (Click to Inspect)</th>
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
                      <tr
                        key={g.player_id}
                        style={{ cursor: "pointer" }}
                        onClick={() => {
                          setSelectedId(g.player_id);
                          setSubTab("radar");
                        }}
                      >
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
            )}
          </div>
        </>
      )}
    </div>
  );
}
