import { useEffect, useMemo, useState } from "react";
import { Calendar, Crosshair, Flame, GitCompareArrows, Radar, Search, Sparkles, Trophy, Users } from "lucide-react";
import { PlayerCompare } from "./PlayerCompare";
import { ScatterScout } from "./ScatterScout";
import { TiltCard } from "./TiltCard";
import {
  api,
  FplPicksResponse,
  LiveFplPlayer,
  LivePlayerProfileResponse,
  ScoutingPlayer,
  ScoutingProfileResponse,
  UpcomingFixture,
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

function FixturePills({ fixtures, limit = 3 }: { fixtures: UpcomingFixture[]; limit?: number }) {
  return (
    <div className="fdr-row">
      {fixtures.slice(0, limit).map((f, idx) => (
        <span key={idx} className={`fdr-pill fdr-${f.fdr}`} title={`GW${f.gw} · Difficulty ${f.fdr}/5`}>
          {f.label}
        </span>
      ))}
    </div>
  );
}

function formatDeadline(iso: string) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function ScoutingLab() {
  // Audience-first mode switcher: Fantasy Pick Hub vs Scout & Data Science Lab
  const [audience, setAudience] = useState<"fantasy" | "scout">("fantasy");
  const [fantasyTab, setFantasyTab] = useState<"picks" | "deepdive" | "watchlist" | "compare" | "scatter">("picks");
  const [watchlistTab, setWatchlistTab] = useState<"differentials" | "budget" | "buylow" | "transfers">("differentials");

  // Fantasy Pick Hub state
  const [fplPicks, setFplPicks] = useState<FplPicksResponse | null>(null);
  const [fplPosition, setFplPosition] = useState<string>("All");
  const [livePlayers, setLivePlayers] = useState<LiveFplPlayer[]>([]);
  const [liveSelectedId, setLiveSelectedId] = useState<number>(0);
  const [liveProfile, setLiveProfile] = useState<LivePlayerProfileResponse | null>(null);

  // Scout & Data Science Lab (Transfermarkt) state
  const [histPlayers, setHistPlayers] = useState<ScoutingPlayer[]>([]);
  const [gems, setGems] = useState<ScoutingPlayer[]>([]);
  const [histSelectedId, setHistSelectedId] = useState<number>(0);
  const [histProfile, setHistProfile] = useState<ScoutingProfileResponse | null>(null);
  const [scoutSubTab, setScoutSubTab] = useState<"radar" | "matches" | "twins" | "history" | "gems">("radar");

  // Shared search & filters
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [clubFilter, setClubFilter] = useState<string>("All");
  const [positionFilter, setPositionFilter] = useState<string>("All");
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>("");

  useEffect(() => {
    Promise.all([api.getLivePlayers("All"), api.getFplPicks("All"), api.getScoutingPlayers("All"), api.getMoneyballGems(30)])
      .then(([lRes, picksRes, hRes, gRes]) => {
        setLivePlayers(lRes.players);
        setFplPicks(picksRes);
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
    api.getFplPicks(fplPosition).then(setFplPicks).catch((e) => setError(e.message));
  }, [fplPosition]);

  useEffect(() => {
    if (liveSelectedId) {
      api.getLivePlayerProfile(liveSelectedId).then(setLiveProfile).catch((e) => setError(e.message));
    }
  }, [liveSelectedId]);

  useEffect(() => {
    if (audience === "scout" && histSelectedId) {
      api.getScoutingProfile(histSelectedId).then(setHistProfile).catch((e) => setError(e.message));
    }
  }, [audience, histSelectedId]);

  const activeList = audience === "fantasy" ? livePlayers : histPlayers;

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

  const openFantasyPlayer = (playerId: number) => {
    setLiveSelectedId(playerId);
    setAudience("fantasy");
    setFantasyTab("deepdive");
  };

  if (loading) return <div className="panel">Loading Fantasy Picks & Scouting Lab...</div>;

  const lp = liveProfile?.profile;
  const hp = histProfile?.profile;
  const nextGw = fplPicks?.next_gw;

  const activeWatchlistRows =
    watchlistTab === "differentials"
      ? fplPicks?.differentials || []
      : watchlistTab === "budget"
        ? fplPicks?.budget_gems || []
        : watchlistTab === "buylow"
          ? fplPicks?.buy_low_xg || []
          : fplPicks?.hot_transfers || [];

  return (
    <div className="section-stack">
      {/* Audience Mode Header */}
      <div className="audience-banner">
        <div>
          <h2>
            {audience === "fantasy" ? (
              <>
                <Trophy size={20} className="inline-icon" /> Fantasy Pick Hub
              </>
            ) : (
              <>
                <Radar size={20} className="inline-icon" /> Scout & Data Science Lab
              </>
            )}
          </h2>
          <p className="muted">
            {audience === "fantasy"
              ? "Built for FPL Managers & Fans: Upcoming Gameweek picks, Captaincy calls, Fixture Difficulty, Differentials & Budget Swaps."
              : "Built for Football Scouts & Analysts: Career match ratings, positional percentiles, valuation history & Moneyball regression gems."}
          </p>
        </div>

        <div className="audience-switch">
          <button
            className={audience === "fantasy" ? "aud-btn active" : "aud-btn"}
            onClick={() => {
              setAudience("fantasy");
              setClubFilter("All");
              setPositionFilter("All");
            }}
          >
            🎯 Fantasy Picks (FPL)
          </button>
          <button
            className={audience === "scout" ? "aud-btn active" : "aud-btn"}
            onClick={() => {
              setAudience("scout");
              setClubFilter("All");
              setPositionFilter("All");
            }}
          >
            🔬 Scout & Data Lab
          </button>
        </div>
      </div>

      {error && <div className="alert-err">{error}</div>}

      {/* =================================================================== */}
      {/* AUDIENCE 1: FANTASY PICK HUB (FPL MANAGERS & FOOTBALL FANS)         */}
      {/* =================================================================== */}
      {audience === "fantasy" && fplPicks && (
        <>
          {nextGw && (
            <div className="gw-strip">
              <div className="gw-info">
                <Calendar size={16} className="inline-icon" />
                <strong>{nextGw.name}</strong>
                {nextGw.deadline_time && (
                  <span className="muted">· Deadline: {formatDeadline(nextGw.deadline_time)}</span>
                )}
              </div>
              <div className="subtab-bar" style={{ marginBottom: 0 }}>
                <button
                  className={fantasyTab === "picks" ? "subtab active" : "subtab"}
                  onClick={() => setFantasyTab("picks")}
                >
                  🏆 Upcoming GW Picks
                </button>
                <button
                  className={fantasyTab === "deepdive" ? "subtab active" : "subtab"}
                  onClick={() => setFantasyTab("deepdive")}
                >
                  🔍 Player & Budget Swaps
                </button>
                <button
                  className={fantasyTab === "watchlist" ? "subtab active" : "subtab"}
                  onClick={() => setFantasyTab("watchlist")}
                >
                  <Flame size={14} className="inline-icon" /> Differentials & Buy-Low
                </button>
                <button
                  className={fantasyTab === "compare" ? "subtab active" : "subtab"}
                  onClick={() => setFantasyTab("compare")}
                >
                  <GitCompareArrows size={14} className="inline-icon" /> Compare Radar
                </button>
                <button
                  className={fantasyTab === "scatter" ? "subtab active" : "subtab"}
                  onClick={() => setFantasyTab("scatter")}
                >
                  <Crosshair size={14} className="inline-icon" /> ScatterScout
                </button>
              </div>
            </div>
          )}

          {/* SUB-TAB 1: UPCOMING GW PICKS & CAPTAINCY */}
          {fantasyTab === "picks" && (
            <>
              <div className="panel">
                <div className="panel-head-row">
                  <div>
                    <h3>👑 {nextGw?.name || "Next GW"} Captaincy Shortlist</h3>
                    <p className="muted-sm">Top available players ranked by Expected Points (next GW) & current Form</p>
                  </div>
                  <select
                    className="text-input"
                    value={fplPosition}
                    onChange={(e) => setFplPosition(e.target.value)}
                  >
                    {["All", "Forward", "Midfielder", "Defender", "Goalkeeper"].map((pos) => (
                      <option key={pos} value={pos}>{pos}</option>
                    ))}
                  </select>
                </div>

                <div className="captain-grid">
                  {fplPicks.captaincy_picks.map((c, idx) => (
                    <TiltCard
                      key={c.player_id}
                      className={`captain-card ${idx === 0 ? "top" : ""}`}
                      onClick={() => openFantasyPlayer(c.player_id)}
                    >
                      <div className="captain-top">
                        {c.image_url ? (
                          <img src={c.image_url} alt={c.web_name} className="captain-avatar" />
                        ) : (
                          <div className="captain-avatar placeholder">{c.web_name.slice(0, 2)}</div>
                        )}
                        <div>
                          <span className="badge blue">#{idx + 1} · {c.club_short}</span>
                          <div className="captain-name">{c.web_name}</div>
                          <div className="muted-sm" style={{ marginTop: 0 }}>£{c.price_m_gbp}M · {c.selected_by_percent}% owned</div>
                        </div>
                      </div>
                      <div className="captain-metrics">
                        <div>
                          <span className="kpi-label">Exp. Pts</span>
                          <strong>{c.ep_next.toFixed(1)}</strong>
                        </div>
                        <div>
                          <span className="kpi-label">Form</span>
                          <strong>{c.form.toFixed(1)}</strong>
                        </div>
                        <div>
                          <span className="kpi-label">Pick Score</span>
                          <strong style={{ color: "#10b981" }}>{c.pick_score}</strong>
                        </div>
                      </div>
                      <FixturePills fixtures={c.next_fixtures} limit={3} />
                    </TiltCard>
                  ))}
                </div>
              </div>

              <div className="panel">
                <h3>🏆 Best Picks for {nextGw?.name || "Upcoming GW"} (Composite Pick Score)</h3>
                <p className="muted-sm">
                  Combines Form (28%), Expected Points (27%), xGI/90 Percentile (20%), Next-3 Fixture Ease (15%), and Minutes Reliability (10%). Click any player to view swaps & radar.
                </p>
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Player</th>
                        <th>Pos</th>
                        <th>Price</th>
                        <th>Owned</th>
                        <th>Pick Score</th>
                        <th>Exp. Pts</th>
                        <th>xGI/90</th>
                        <th>Next 3 Fixtures</th>
                        <th>Insights</th>
                      </tr>
                    </thead>
                    <tbody>
                      {fplPicks.top_gw_picks.map((pl) => (
                        <tr key={pl.player_id} className="clickable-row" onClick={() => openFantasyPlayer(pl.player_id)}>
                          <td>
                            <div className="mono-bold">{pl.player_name}</div>
                            <div className="muted-xs">{pl.club_name}</div>
                          </td>
                          <td>{pl.position.slice(0, 3).toUpperCase()}</td>
                          <td>£{pl.price_m_gbp}M</td>
                          <td>{pl.selected_by_percent}%</td>
                          <td><span className="rating-pill high">{pl.pick_score}</span></td>
                          <td className="mono-bold">{pl.ep_next.toFixed(1)}</td>
                          <td>{pl.xgi_per_90}</td>
                          <td><FixturePills fixtures={pl.next_fixtures} limit={3} /></td>
                          <td>
                            <div className="tag-list">
                              {pl.scout_tags.slice(0, 2).map((tag) => (
                                <span key={tag} className="mini-tag">{tag}</span>
                              ))}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* SUB-TAB 2: PLAYER DEEP-DIVE & BUDGET ALTERNATIVES */}
          {fantasyTab === "deepdive" && (
            <>
              <div className="filter-bar">
                <div className="field">
                  <label><Search size={13} className="inline-icon" /> Search Player or Club</label>
                  <input
                    type="text"
                    className="text-input"
                    placeholder="e.g. Haaland, Isak, Salah, Palmer..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Club</label>
                  <select value={clubFilter} onChange={(e) => setClubFilter(e.target.value)}>
                    {clubs.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label>Position</label>
                  <select value={positionFilter} onChange={(e) => setPositionFilter(e.target.value)}>
                    {positions.map((pos) => <option key={pos} value={pos}>{pos}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label>Select Player ({filteredLive.length} matches)</label>
                  <select value={liveSelectedId} onChange={(e) => setLiveSelectedId(Number(e.target.value))}>
                    {filteredLive.map((pl) => (
                      <option key={pl.player_id} value={pl.player_id}>
                        {pl.player_name} ({pl.club_short} · £{pl.price_m_gbp}M · Score {pl.pick_score})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {lp && liveProfile && (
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
                          <span className="badge">£{lp.price_m_gbp}M</span>
                          <span className="badge">{lp.selected_by_percent}% owned</span>
                          {lp.scout_tags.map((t) => (
                            <span key={t} className="mini-tag">{t}</span>
                          ))}
                        </div>
                        <h2 className="hero-name">{lp.player_name}</h2>
                        <p className="takeaway-text">💡 {lp.fan_takeaway}</p>
                        {lp.news && <p className="news-warn">⚠️ {lp.news}</p>}
                      </div>
                    </div>

                    <div className="hero-stats">
                      <div className="hero-stat highlight">
                        <span className="kpi-label">FPL Pick Score</span>
                        <span className="kpi-value">{lp.pick_score}</span>
                        <span className="kpi-sub">Exp: {lp.ep_next.toFixed(1)} pts · Form {lp.form}</span>
                      </div>
                      <div className="hero-stat">
                        <span className="kpi-label">xGI / 90</span>
                        <span className="kpi-value">{lp.xgi_per_90}</span>
                        <span className="kpi-sub">{lp.xg_per_90} xG · {lp.xa_per_90} xA</span>
                      </div>
                      <div className="hero-stat">
                        <span className="kpi-label">Next 5 Fixtures</span>
                        <div style={{ marginTop: 6 }}>
                          <FixturePills fixtures={lp.next_fixtures} limit={5} />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="two-col">
                    <div className="panel">
                      <h3>Positional Percentile Radar (vs. EPL {lp.position}s)</h3>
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
                        <Users size={16} className="inline-icon" /> Alternatives & Budget Swaps for {lp.web_name}
                      </h3>
                      <p className="muted-sm">
                        Players with matching xG/xA/Threat/Creativity profiles. Click any row to compare!
                      </p>
                      <div className="table-scroll">
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Alternative</th>
                              <th>Price</th>
                              <th>Budget Diff</th>
                              <th>xG/90</th>
                              <th>xA/90</th>
                              <th>Match</th>
                              <th>Next 2</th>
                            </tr>
                          </thead>
                          <tbody>
                            {liveProfile.similar_players.map((t) => (
                              <tr key={t.player_id} className="clickable-row" onClick={() => setLiveSelectedId(t.player_id)}>
                                <td>
                                  <div className="mono-bold">{t.player_name}</div>
                                  <div className="muted-xs">{t.club_name} · {t.selected_by_percent}% owned</div>
                                </td>
                                <td>£{t.price_m_gbp}M</td>
                                <td>
                                  {t.price_diff_gbp < 0 ? (
                                    <span className="rating-pill high">Save £{Math.abs(t.price_diff_gbp).toFixed(1)}M</span>
                                  ) : t.price_diff_gbp > 0 ? (
                                    <span className="muted-xs">+£{t.price_diff_gbp.toFixed(1)}M</span>
                                  ) : (
                                    <span className="muted-xs">Same</span>
                                  )}
                                </td>
                                <td>{t.xg_per_90}</td>
                                <td>{t.xa_per_90}</td>
                                <td style={{ color: "#10b981", fontWeight: 700 }}>{t.similarity_pct}%</td>
                                <td><FixturePills fixtures={t.next_fixtures} limit={2} /></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </>
          )}

          {/* SUB-TAB 3: DIFFERENTIALS, BUDGET GEMS, BUY-LOW & HOT TRANSFERS */}
          {fantasyTab === "watchlist" && (
            <div className="panel">
              <div className="panel-head-row">
                <div className="subtab-bar" style={{ marginBottom: 0 }}>
                  <button
                    className={watchlistTab === "differentials" ? "subtab active" : "subtab"}
                    onClick={() => setWatchlistTab("differentials")}
                  >
                    🎯 Differentials (&lt;10% owned)
                  </button>
                  <button
                    className={watchlistTab === "budget" ? "subtab active" : "subtab"}
                    onClick={() => setWatchlistTab("budget")}
                  >
                    💰 Budget Gems (≤ £6.5M)
                  </button>
                  <button
                    className={watchlistTab === "buylow" ? "subtab active" : "subtab"}
                    onClick={() => setWatchlistTab("buylow")}
                  >
                    💎 Buy-Low (Due Goals)
                  </button>
                  <button
                    className={watchlistTab === "transfers" ? "subtab active" : "subtab"}
                    onClick={() => setWatchlistTab("transfers")}
                  >
                    📈 Hot Transfers In
                  </button>
                </div>
                <select
                  className="text-input"
                  value={fplPosition}
                  onChange={(e) => setFplPosition(e.target.value)}
                >
                  {["All", "Forward", "Midfielder", "Defender", "Goalkeeper"].map((pos) => (
                    <option key={pos} value={pos}>{pos}</option>
                  ))}
                </select>
              </div>

              <div className="table-scroll" style={{ marginTop: 14 }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Player</th>
                      <th>Price</th>
                      <th>Owned</th>
                      <th>Pick Score</th>
                      <th>G / xG (Δ)</th>
                      <th>Net GW Transfers</th>
                      <th>Next 3 Fixtures</th>
                      <th>Takeaway</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeWatchlistRows.map((pl) => (
                      <tr key={pl.player_id} className="clickable-row" onClick={() => openFantasyPlayer(pl.player_id)}>
                        <td>
                          <div className="mono-bold">{pl.player_name}</div>
                          <div className="muted-xs">{pl.club_name} · {pl.position}</div>
                        </td>
                        <td>£{pl.price_m_gbp}M</td>
                        <td>{pl.selected_by_percent}%</td>
                        <td><span className="rating-pill high">{pl.pick_score}</span></td>
                        <td>
                          {pl.total_goals} / {pl.expected_goals.toFixed(1)}{" "}
                          <span style={{ color: pl.xg_delta < 0 ? "#10b981" : "#94a3b8", fontWeight: 600 }}>
                            ({pl.xg_delta > 0 ? `+${pl.xg_delta}` : pl.xg_delta})
                          </span>
                        </td>
                        <td style={{ color: pl.net_transfers_gw >= 0 ? "#10b981" : "#f87171" }}>
                          {pl.net_transfers_gw >= 0 ? "+" : ""}
                          {pl.net_transfers_gw.toLocaleString()}
                        </td>
                        <td><FixturePills fixtures={pl.next_fixtures} limit={3} /></td>
                        <td className="muted-xs" style={{ maxWidth: 260 }}>{pl.fan_takeaway}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SUB-TAB 4: HEAD-TO-HEAD COMPARE RADAR */}
          {fantasyTab === "compare" && <PlayerCompare players={livePlayers} />}

          {/* SUB-TAB 5: SCATTERSCOUT OUTLIER PLOT */}
          {fantasyTab === "scatter" && (
            <ScatterScout players={livePlayers} onSelectPlayer={openFantasyPlayer} />
          )}
        </>
      )}

      {/* =================================================================== */}
      {/* AUDIENCE 2: SCOUT & DATA SCIENCE LAB (TRANSFERMARKT CAREER)         */}
      {/* =================================================================== */}
      {audience === "scout" && (
        <>
          <div className="filter-bar">
            <div className="field">
              <label><Search size={13} className="inline-icon" /> Search Player or Club</label>
              <input
                type="text"
                className="text-input"
                placeholder="e.g. Salah, Rashford, Saka..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Club</label>
              <select value={clubFilter} onChange={(e) => setClubFilter(e.target.value)}>
                {clubs.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Position</label>
              <select value={positionFilter} onChange={(e) => setPositionFilter(e.target.value)}>
                {positions.map((pos) => <option key={pos} value={pos}>{pos}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Select Player ({filteredHist.length} matches)</label>
              <select value={histSelectedId} onChange={(e) => setHistSelectedId(Number(e.target.value))}>
                {filteredHist.map((pl) => (
                  <option key={pl.player_id} value={pl.player_id}>
                    {pl.player_name} ({pl.club_name} · €{pl.market_value_m_eur}M)
                  </option>
                ))}
              </select>
            </div>
          </div>

          {hp && histProfile && (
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
                  <button className={scoutSubTab === "radar" ? "subtab active" : "subtab"} onClick={() => setScoutSubTab("radar")}>
                    🎯 360° Radar & Percentiles
                  </button>
                  <button className={scoutSubTab === "matches" ? "subtab active" : "subtab"} onClick={() => setScoutSubTab("matches")}>
                    ⚽ Match-by-Match ({histProfile.recent_matches.length})
                  </button>
                  <button className={scoutSubTab === "twins" ? "subtab active" : "subtab"} onClick={() => setScoutSubTab("twins")}>
                    <Users size={14} className="inline-icon" /> Career Twins ({histProfile.similar_players.length})
                  </button>
                  <button className={scoutSubTab === "history" ? "subtab active" : "subtab"} onClick={() => setScoutSubTab("history")}>
                    📈 Value History ({histProfile.valuation_history.length})
                  </button>
                  <button className={scoutSubTab === "gems" ? "subtab active" : "subtab"} onClick={() => setScoutSubTab("gems")}>
                    <Sparkles size={14} className="inline-icon" /> Moneyball Gems ({gems.length})
                  </button>
                </div>

                {scoutSubTab === "radar" && (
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

                {scoutSubTab === "matches" && (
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

                {scoutSubTab === "twins" && (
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
                          <tr key={t.player_id} className="clickable-row" onClick={() => setHistSelectedId(t.player_id)}>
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

                {scoutSubTab === "history" && (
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

                {scoutSubTab === "gems" && (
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
                            className="clickable-row"
                            onClick={() => {
                              setHistSelectedId(g.player_id);
                              setScoutSubTab("radar");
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
        </>
      )}
    </div>
  );
}
