import { useEffect, useMemo, useState } from "react";
import { Radar, Search, Sparkles, Users, Zap } from "lucide-react";
import {
  api,
  LiveFplPlayer,
  LivePlayerProfileResponse,
  ScoutingPlayer,
  ScoutingProfileResponse,
} from "../api/client";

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
  const [mode, setMode] = useState<"live" | "historical">("live");

  // Live 2026/27 state
  const [livePlayers, setLivePlayers] = useState<LiveFplPlayer[]>([]);
  const [liveSelectedId, setLiveSelectedId] = useState<number>(0);
  const [liveProfile, setLiveProfile] = useState<LivePlayerProfileResponse | null>(null);

  // Historical Transfermarkt state
  const [histPlayers, setHistPlayers] = useState<ScoutingPlayer[]>([]);
  const [gems, setGems] = useState<ScoutingPlayer[]>([]);
  const [histSelectedId, setHistSelectedId] = useState<number>(0);
  const [histProfile, setHistProfile] = useState<ScoutingProfileResponse | null>(null);
  const [subTab, setSubTab] = useState<"radar" | "matches" | "twins" | "history" | "gems">("radar");

  // Shared search & filters
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [clubFilter, setClubFilter] = useState<string>("All");
  const [positionFilter, setPositionFilter] = useState<string>("All");
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>("");

  useEffect(() => {
    Promise.all([api.getLivePlayers("All"), api.getScoutingPlayers("All"), api.getMoneyballGems(30)])
      .then(([lRes, hRes, gRes]) => {
        setLivePlayers(lRes.players);
        const haaland = lRes.players.find((p) => p.player_name.includes("Haaland"));
        const defaultL = haaland || lRes.players[0];
        if (defaultL) setLiveSelectedId(defaultL.player_id);

        setHistPlayers(hRes.players);
        setGems(gRes.gems);
        const salah = hRes.players.find((p) => p.player_name.includes("Salah"));
        const defaultH = salah || hRes.players[0];
        if (defaultH) setHistSelectedId(defaultH.player_id);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (mode === "live" && liveSelectedId) {
      api.getLivePlayerProfile(liveSelectedId).then(setLiveProfile).catch((e) => setError(e.message));
    }
  }, [mode, liveSelectedId]);

  useEffect(() => {
    if (mode === "historical" && histSelectedId) {
      api.getScoutingProfile(histSelectedId).then(setHistProfile).catch((e) => setError(e.message));
    }
  }, [mode, histSelectedId]);

  const activeList = mode === "live" ? livePlayers : histPlayers;

  const clubs = useMemo(
    () => ["All", ...Array.from(new Set(activeList.map((p) => p.club_name))).sort()],
    [activeList]
  );

  const positions = useMemo(
    () => ["All", ...Array.from(new Set(activeList.map((p) => p.position))).sort()],
    [activeList]
  );

  const filteredLive = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return livePlayers.filter((pl) => {
      if (clubFilter !== "All" && pl.club_name !== clubFilter) return false;
      if (positionFilter !== "All" && pl.position !== positionFilter) return false;
      if (q && !pl.player_name.toLowerCase().includes(q) && !pl.club_name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [livePlayers, searchQuery, clubFilter, positionFilter]);

  const filteredHist = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return histPlayers.filter((pl) => {
      if (clubFilter !== "All" && pl.club_name !== clubFilter) return false;
      if (positionFilter !== "All" && pl.position !== positionFilter) return false;
      if (q && !pl.player_name.toLowerCase().includes(q) && !pl.club_name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [histPlayers, searchQuery, clubFilter, positionFilter]);

  useEffect(() => {
    if (mode === "live" && filteredLive.length > 0 && !filteredLive.some((p) => p.player_id === liveSelectedId)) {
      setLiveSelectedId(filteredLive[0].player_id);
    }
    if (mode === "historical" && filteredHist.length > 0 && !filteredHist.some((p) => p.player_id === histSelectedId)) {
      setHistSelectedId(filteredHist[0].player_id);
    }
  }, [mode, filteredLive, filteredHist, liveSelectedId, histSelectedId]);

  if (loading) return <div className="panel">Loading EPL Scouting Lab...</div>;

  const lp = liveProfile?.profile;
  const hp = histProfile?.profile;

  return (
    <div className="section-stack">
      <div className="section-header">
        <div>
          <h2>
            <Radar size={20} className="inline-icon" /> EPL Scouting Lab (ScoutingStats-Inspired)
          </h2>
          <p className="muted">
            Switch between <strong>Live 2026/27 EPL (xG/xA)</strong> for current squads & new signings, or{" "}
            <strong>Historical Transfermarkt</strong> for career match logs & Moneyball €M valuation gaps.
          </p>
        </div>
        <div className="subtab-bar" style={{ marginBottom: 0 }}>
          <button
            className={mode === "live" ? "subtab active" : "subtab"}
            onClick={() => {
              setMode("live");
              setClubFilter("All");
              setPositionFilter("All");
            }}
          >
            <Zap size={14} className="inline-icon" /> Live 2026/27 EPL ({livePlayers.length})
          </button>
          <button
            className={mode === "historical" ? "subtab active" : "subtab"}
            onClick={() => {
              setMode("historical");
              setClubFilter("All");
              setPositionFilter("All");
            }}
          >
            🏛️ Historical Career ({histPlayers.length})
          </button>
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
            placeholder="e.g. Haaland, Isak, Joao Pedro, Salah..."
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
            {positions.map((pos) => (
              <option key={pos} value={pos}>{pos}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>
            Select Player ({mode === "live" ? filteredLive.length : filteredHist.length} matches)
          </label>
          {mode === "live" ? (
            <select value={liveSelectedId} onChange={(e) => setLiveSelectedId(Number(e.target.value))}>
              {filteredLive.map((pl) => (
                <option key={pl.player_id} value={pl.player_id}>
                  {pl.player_name} ({pl.club_name} · £{pl.price_m_gbp}M · {pl.total_points} pts)
                </option>
              ))}
            </select>
          ) : (
            <select value={histSelectedId} onChange={(e) => setHistSelectedId(Number(e.target.value))}>
              {filteredHist.map((pl) => (
                <option key={pl.player_id} value={pl.player_id}>
                  {pl.player_name} ({pl.club_name} · €{pl.market_value_m_eur}M)
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* LIVE 2026/27 MODE */}
      {mode === "live" && lp && liveProfile && (
        <>
          <div className="hero-card">
            <div className="hero-left">
              {lp.image_url ? (
                <img src={lp.image_url} alt={lp.player_name} className="player-avatar" />
              ) : (
                <div className="player-avatar placeholder">{lp.player_name.slice(0, 2).toUpperCase()}</div>
              )}
              <div>
                <div className="hero-badges">
                  <span className="badge">{lp.club_name}</span>
                  <span className="badge blue">{lp.position}</span>
                  <span className="badge">2026/27 Live</span>
                </div>
                <h2 className="hero-name">{lp.player_name}</h2>
                <p className="muted">
                  {lp.total_minutes} mins · {lp.total_goals} Goals · {lp.total_assists} Assists · Form: {lp.form}
                  {lp.news ? ` · ⚠️ ${lp.news}` : ""}
                </p>
              </div>
            </div>

            <div className="hero-stats">
              <div className="hero-stat">
                <span className="kpi-label">Expected Output / 90</span>
                <span className="kpi-value">{lp.xgi_per_90} xGI</span>
                <span className="kpi-sub">{lp.xg_per_90} xG/90 · {lp.xa_per_90} xA/90</span>
              </div>
              <div className="hero-stat">
                <span className="kpi-label">Actual Output / 90</span>
                <span className="kpi-value">{(lp.goals_per_90 + lp.assists_per_90).toFixed(2)} G+A</span>
                <span className="kpi-sub">{lp.goals_per_90} G/90 · {lp.assists_per_90} A/90</span>
              </div>
              <div className="hero-stat highlight">
                <span className="kpi-label">ICT Index / Points</span>
                <span className="kpi-value">{lp.total_points} pts</span>
                <span className="kpi-sub">ICT/90: {lp.ict_per_90} · £{lp.price_m_gbp}M</span>
              </div>
            </div>
          </div>

          <div className="two-col">
            <div className="panel">
              <h3>2026/27 Positional Percentile Radar (vs. EPL {lp.position}s)</h3>
              <RadarChart data={liveProfile.percentiles} />
              <div className="bars-list" style={{ marginTop: 12 }}>
                {liveProfile.percentiles.map((m) => (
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
                <Users size={16} className="inline-icon" /> Top 5 Live 2026/27 EPL Alternatives (xG/xA Twins)
              </h3>
              <p className="muted-sm">Click any alternative to inspect their live 2026/27 scouting profile</p>
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Player</th>
                      <th>Club</th>
                      <th>xG/90</th>
                      <th>xA/90</th>
                      <th>G/90</th>
                      <th>A/90</th>
                      <th>Match</th>
                    </tr>
                  </thead>
                  <tbody>
                    {liveProfile.similar_players.map((t) => (
                      <tr key={t.player_id} style={{ cursor: "pointer" }} onClick={() => setLiveSelectedId(t.player_id)}>
                        <td className="mono-bold">{t.player_name}</td>
                        <td>{t.club_name}</td>
                        <td>{t.xg_per_90}</td>
                        <td>{t.xa_per_90}</td>
                        <td>{t.goals_per_90}</td>
                        <td>{t.assists_per_90}</td>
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

      {/* HISTORICAL TRANSFERMARKT MODE */}
      {mode === "historical" && hp && histProfile && (
        <>
          <div className="hero-card">
            <div className="hero-left">
              {hp.image_url ? (
                <img src={hp.image_url} alt={hp.player_name} className="player-avatar" />
              ) : (
                <div className="player-avatar placeholder">{hp.player_name.slice(0, 2).toUpperCase()}</div>
              )}
              <div>
                <div className="hero-badges">
                  <span className="badge">{hp.club_name}</span>
                  <span className="badge blue">{hp.sub_position || hp.position}</span>
                  {hp.foot ? <span className="badge">Foot: {hp.foot}</span> : null}
                  {hp.height_in_cm ? <span className="badge">{hp.height_in_cm} cm</span> : null}
                </div>
                <h2 className="hero-name">{hp.player_name}</h2>
                <p className="muted">
                  Age {hp.age} · {hp.nationality} · {hp.international_caps} Int'l Caps ({hp.international_goals} Goals)
                </p>
              </div>
            </div>

            <div className="hero-stats">
              <div className="hero-stat">
                <span className="kpi-label">Per-90 Output</span>
                <span className="kpi-value">{hp.ga_per_90} G+A</span>
                <span className="kpi-sub">{hp.goals_per_90} G · {hp.assists_per_90} A ({hp.appearances} apps)</span>
              </div>
              <div className="hero-stat">
                <span className="kpi-label">Market Value</span>
                <span className="kpi-value">€{hp.market_value_m_eur}M</span>
                <span className="kpi-sub">Peak: €{hp.peak_value_m_eur}M</span>
              </div>
              <div className="hero-stat highlight">
                <span className="kpi-label">Moneyball Fair Value</span>
                <span className="kpi-value">€{hp.predicted_value_m_eur}M</span>
                <span className="kpi-sub">
                  {hp.valuation_gap_m_eur >= 0
                    ? `+€${hp.valuation_gap_m_eur}M Undervalued`
                    : `-€${Math.abs(hp.valuation_gap_m_eur)}M Overpriced`}
                </span>
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="subtab-bar">
              <button className={subTab === "radar" ? "subtab active" : "subtab"} onClick={() => setSubTab("radar")}>
                🎯 360° Radar & Percentiles
              </button>
              <button className={subTab === "matches" ? "subtab active" : "subtab"} onClick={() => setSubTab("matches")}>
                ⚽ Match-by-Match ({histProfile.recent_matches.length})
              </button>
              <button className={subTab === "twins" ? "subtab active" : "subtab"} onClick={() => setSubTab("twins")}>
                <Users size={14} className="inline-icon" /> Similar Twins ({histProfile.similar_players.length})
              </button>
              <button className={subTab === "history" ? "subtab active" : "subtab"} onClick={() => setSubTab("history")}>
                📈 Value History ({histProfile.valuation_history.length})
              </button>
              <button className={subTab === "gems" ? "subtab active" : "subtab"} onClick={() => setSubTab("gems")}>
                <Sparkles size={14} className="inline-icon" /> Moneyball Gems ({gems.length})
              </button>
            </div>

            {subTab === "radar" && (
              <div className="two-col">
                <div>
                  <h3>Positional Percentile Radar (vs. EPL {hp.position}s)</h3>
                  <RadarChart data={histProfile.percentiles} />
                </div>
                <div>
                  <h3>Percentile Breakdown</h3>
                  <div className="bars-list" style={{ marginTop: 14 }}>
                    {histProfile.percentiles.map((m) => (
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
                    {histProfile.recent_matches.map((m, idx) => (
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
                      <th>Player</th>
                      <th>Club</th>
                      <th>Age</th>
                      <th>G/90</th>
                      <th>A/90</th>
                      <th>Value</th>
                      <th>Similarity</th>
                    </tr>
                  </thead>
                  <tbody>
                    {histProfile.similar_players.map((t) => (
                      <tr key={t.player_id} style={{ cursor: "pointer" }} onClick={() => setHistSelectedId(t.player_id)}>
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
                    {[...histProfile.valuation_history].reverse().map((v, idx) => (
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
                      <tr
                        key={g.player_id}
                        style={{ cursor: "pointer" }}
                        onClick={() => {
                          setHistSelectedId(g.player_id);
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
