import { useEffect, useState } from "react";
import { Info, Swords } from "lucide-react";
import { api, MatchPrediction, TeamRating } from "../api/client";

export function MatchFaceOff() {
  const [teams, setTeams] = useState<TeamRating[]>([]);
  const [nMatches, setNMatches] = useState<number>(0);
  const [homeTeam, setHomeTeam] = useState<string>("Liverpool");
  const [awayTeam, setAwayTeam] = useState<string>("Arsenal");
  const [prediction, setPrediction] = useState<MatchPrediction | null>(null);
  const [showGuide, setShowGuide] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    api
      .getEplTeams()
      .then((res) => {
        setTeams(res.teams);
        setNMatches(res.n_matches_trained);
        const names = res.teams.map((t) => t.club);
        if (!names.includes("Liverpool") && names.length > 0) setHomeTeam(names[0]);
        if (!names.includes("Arsenal") && names.length > 1) setAwayTeam(names[1]);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!homeTeam || !awayTeam || homeTeam === awayTeam) {
      setPrediction(null);
      return;
    }
    setError("");
    api
      .predictMatch(homeTeam, awayTeam)
      .then(setPrediction)
      .catch((e) => setError(e.message));
  }, [homeTeam, awayTeam]);

  if (loading) return <div className="panel">Loading Premier League match ratings...</div>;

  return (
    <div className="section-stack">
      <div className="section-header">
        <div>
          <h2>
            <Swords size={20} className="inline-icon" /> EPL Bayesian Match Face-Off (Dixon-Coles)
          </h2>
          <p className="muted">
            Trained on {nMatches.toLocaleString()} real Premier League matches (2021/22–2025/26) with time-decay weighting.
          </p>
        </div>
        <button className="btn-secondary" onClick={() => setShowGuide((s) => !s)}>
          <Info size={16} /> {showGuide ? "Hide Guide" : "How It Works"}
        </button>
      </div>

      {showGuide && (
        <div className="guide-box">
          <ul>
            <li><strong>Attack & Defense Ratings:</strong> Fitted from real EPL goals scored/conceded using time-decayed Poisson Maximum Likelihood (recent matches carry higher weight).</li>
            <li><strong>Fair Odds:</strong> Computed as <code>1 / Probability</code> with zero bookmaker margin (vig). Compare these against sportsbook odds to spot value.</li>
            <li><strong>Scoreline Matrix:</strong> Shows the exact probability (%) of every scoreline from 0–0 to 5–5 using the Dixon-Coles low-score correlation adjustment.</li>
          </ul>
        </div>
      )}

      <div className="selector-grid">
        <div className="field">
          <label>🏠 Home Club (EPL)</label>
          <select value={homeTeam} onChange={(e) => setHomeTeam(e.target.value)}>
            {teams.map((t) => (
              <option key={t.club} value={t.club}>
                {t.club}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>✈️ Away Club (EPL)</label>
          <select value={awayTeam} onChange={(e) => setAwayTeam(e.target.value)}>
            {teams.map((t) => (
              <option key={t.club} value={t.club}>
                {t.club}
              </option>
            ))}
          </select>
        </div>
      </div>

      {homeTeam === awayTeam && <div className="alert-warn">Select two different Premier League clubs.</div>}
      {error && <div className="alert-err">{error}</div>}

      {prediction && (
        <>
          <div className="kpi-grid">
            <div className="kpi-card">
              <span className="kpi-label">{prediction.home_team} Win</span>
              <span className="kpi-value">{(prediction.probabilities.home_win * 100).toFixed(1)}%</span>
              <span className="kpi-sub">Fair Odds: {prediction.fair_odds.home} | xG: {prediction.home_xg}</span>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">Draw</span>
              <span className="kpi-value">{(prediction.probabilities.draw * 100).toFixed(1)}%</span>
              <span className="kpi-sub">Fair Odds: {prediction.fair_odds.draw}</span>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">{prediction.away_team} Win</span>
              <span className="kpi-value">{(prediction.probabilities.away_win * 100).toFixed(1)}%</span>
              <span className="kpi-sub">Fair Odds: {prediction.fair_odds.away} | xG: {prediction.away_xg}</span>
            </div>
            <div className="kpi-card highlight">
              <span className="kpi-label">Most Likely Score</span>
              <span className="kpi-value">{prediction.most_likely_score}</span>
              <span className="kpi-sub">{(prediction.most_likely_prob * 100).toFixed(1)}% probability</span>
            </div>
          </div>

          <div className="two-col">
            <div className="panel">
              <h3>Scoreline Probability Matrix (%)</h3>
              <p className="muted-sm">Rows = {prediction.home_team} goals, Columns = {prediction.away_team} goals</p>
              <div className="matrix-wrap">
                <table className="matrix-table">
                  <thead>
                    <tr>
                      <th>H \ A</th>
                      {[0, 1, 2, 3, 4, 5].map((g) => (
                        <th key={g}>{g}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {prediction.scoreline_matrix.map((row, i) => (
                      <tr key={i}>
                        <th>{i}</th>
                        {row.map((val, j) => {
                          const alpha = Math.min(0.85, val / 14);
                          return (
                            <td
                              key={j}
                              style={{ backgroundColor: `rgba(16, 185, 129, ${alpha})` }}
                            >
                              {val.toFixed(1)}%
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="panel">
              <h3>Recent EPL Head-to-Head</h3>
              {prediction.h2h_history.length === 0 ? (
                <p className="muted">No recent EPL meetings found.</p>
              ) : (
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Home</th>
                        <th>Score</th>
                        <th>Away</th>
                      </tr>
                    </thead>
                    <tbody>
                      {prediction.h2h_history.map((m, idx) => (
                        <tr key={idx}>
                          <td>{m.Date}</td>
                          <td>{m.HomeTeam}</td>
                          <td className="mono-bold">
                            {m.FTHG} - {m.FTAG}
                          </td>
                          <td>{m.AwayTeam}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <div className="panel">
            <h3>Premier League Power Ratings (Attack minus Defense)</h3>
            <div className="bars-list">
              {teams.slice(0, 20).map((t) => {
                const widthPct = Math.max(5, Math.min(100, ((t.net_rating + 1.5) / 3.0) * 100));
                return (
                  <div key={t.club} className="bar-row">
                    <span className="bar-label">{t.club}</span>
                    <div className="bar-track">
                      <div
                        className={`bar-fill ${t.net_rating >= 0 ? "pos" : "neg"}`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                    <span className="bar-val">{t.net_rating > 0 ? `+${t.net_rating}` : t.net_rating}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
