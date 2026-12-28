import { useEffect, useMemo, useState } from "react";
import { Gem, Search } from "lucide-react";
import { api, EPLClub, SquadResponse, TransferRecord } from "../api/client";

export function PlayerIntel() {
  const [clubs, setClubs] = useState<EPLClub[]>([]);
  const [selectedClub, setSelectedClub] = useState<string>("");
  const [squad, setSquad] = useState<SquadResponse | null>(null);
  const [transfers, setTransfers] = useState<TransferRecord[]>([]);
  const [subTab, setSubTab] = useState<"squad" | "transfers">("squad");
  const [searchText, setSearchText] = useState<string>("");
  const [posFilter, setPosFilter] = useState<string>("All");
  const [error, setError] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    api
      .getTmClubs()
      .then((res) => {
        setClubs(res.clubs);
        const lfc = res.clubs.find((c) => c.club_name.includes("Liverpool"));
        setSelectedClub(lfc ? lfc.club_name : res.clubs[0]?.club_name || "");
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedClub) return;
    setError("");
    Promise.all([api.getClubSquad(selectedClub), api.getClubTransfers(selectedClub)])
      .then(([s, t]) => {
        setSquad(s);
        setTransfers(t.transfers);
      })
      .catch((e) => setError(e.message));
  }, [selectedClub]);

  const filteredSquad = useMemo(() => {
    if (!squad) return [];
    const q = searchText.trim().toLowerCase();
    return squad.players.filter((p) => {
      if (posFilter !== "All" && p.position !== posFilter) return false;
      if (q && !p.player_name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [squad, searchText, posFilter]);

  const filteredTransfers = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return transfers.filter((t) => {
      if (q && !t.player_name.toLowerCase().includes(q) && !t.from_club_name.toLowerCase().includes(q) && !t.to_club_name.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [transfers, searchText]);

  if (loading) return <div className="panel">Loading Premier League Transfermarkt data...</div>;

  const maxClubVal = Math.max(...clubs.map((c) => c.total_value_m_eur), 1);

  return (
    <div className="section-stack">
      <div className="section-header">
        <div>
          <h2>
            <Gem size={20} className="inline-icon" /> EPL Transfermarkt Squad & Player Intelligence
          </h2>
          <p className="muted">
            Strictly filtered to Premier League (<code>GB1</code>) clubs, player valuations, age profiles, and transfers.
          </p>
        </div>
      </div>

      <div className="field" style={{ maxWidth: 420 }}>
        <label>Select Premier League Club</label>
        <select value={selectedClub} onChange={(e) => setSelectedClub(e.target.value)}>
          {clubs.map((c) => (
            <option key={c.club_id} value={c.club_name}>
              {c.club_name} (€{c.total_value_m_eur}M)
            </option>
          ))}
        </select>
      </div>

      {error && <div className="alert-err">{error}</div>}

      {squad && (
        <>
          <div className="kpi-grid">
            <div className="kpi-card">
              <span className="kpi-label">Squad Players</span>
              <span className="kpi-value">{squad.summary.squad_players}</span>
            </div>
            <div className="kpi-card highlight">
              <span className="kpi-label">Total Squad Value</span>
              <span className="kpi-value">€{squad.summary.total_value_m_eur}M</span>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">Avg Player Value</span>
              <span className="kpi-value">€{squad.summary.avg_player_value_m_eur}M</span>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">Average Squad Age</span>
              <span className="kpi-value">{squad.summary.avg_age} yrs</span>
            </div>
          </div>

          <div className="panel">
            <h3>Premier League Clubs by Squad Value (€M)</h3>
            <div className="bars-list">
              {clubs.slice(0, 20).map((c) => (
                <div key={c.club_id} className="bar-row">
                  <span className="bar-label">{c.club_name}</span>
                  <div className="bar-track">
                    <div
                      className={`bar-fill ${c.club_name === selectedClub ? "accent" : "pos"}`}
                      style={{ width: `${(c.total_value_m_eur / maxClubVal) * 100}%` }}
                    />
                  </div>
                  <span className="bar-val">€{c.total_value_m_eur}M</span>
                </div>
              ))}
            </div>
          </div>

          <div className="panel">
            <div className="subtab-bar" style={{ justifyContent: "space-between", flexWrap: "wrap", alignItems: "center" }}>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  className={subTab === "squad" ? "subtab active" : "subtab"}
                  onClick={() => setSubTab("squad")}
                >
                  👥 Squad Players ({filteredSquad.length})
                </button>
                <button
                  className={subTab === "transfers" ? "subtab active" : "subtab"}
                  onClick={() => setSubTab("transfers")}
                >
                  🔄 Recent Transfers ({filteredTransfers.length})
                </button>
              </div>
              <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <div style={{ position: "relative" }}>
                  <Search size={14} style={{ position: "absolute", left: 10, top: 11, color: "#94a3b8" }} />
                  <input
                    type="text"
                    className="text-input"
                    style={{ paddingLeft: 30, width: 210 }}
                    placeholder="Filter player or club..."
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                  />
                </div>
                {subTab === "squad" && (
                  <select className="text-input" value={posFilter} onChange={(e) => setPosFilter(e.target.value)}>
                    {["All", "Attack", "Midfield", "Defender", "Goalkeeper"].map((pos) => (
                      <option key={pos} value={pos}>{pos}</option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {subTab === "squad" ? (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Player</th>
                      <th>Position</th>
                      <th>Sub-Position</th>
                      <th>Age</th>
                      <th>Nationality</th>
                      <th>Value (€M)</th>
                      <th>Peak (€M)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSquad.map((p) => (
                      <tr key={p.player_id}>
                        <td className="mono-bold">{p.player_name}</td>
                        <td>{p.position}</td>
                        <td>{p.sub_position}</td>
                        <td>{p.age}</td>
                        <td>{p.nationality}</td>
                        <td>{p.market_value_m_eur !== "" ? `€${p.market_value_m_eur}M` : "—"}</td>
                        <td>{p.peak_value_m_eur !== "" ? `€${p.peak_value_m_eur}M` : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Player</th>
                      <th>From</th>
                      <th>To</th>
                      <th>Fee (€M)</th>
                      <th>Market Value (€M)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTransfers.map((t, idx) => (
                      <tr key={idx}>
                        <td>{t.transfer_date}</td>
                        <td className="mono-bold">{t.player_name}</td>
                        <td>{t.from_club_name}</td>
                        <td>{t.to_club_name}</td>
                        <td>{t.fee_m_eur !== "" ? `€${t.fee_m_eur}M` : "Free / Undisclosed"}</td>
                        <td>{t.market_value_m_eur !== "" ? `€${t.market_value_m_eur}M` : "—"}</td>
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
