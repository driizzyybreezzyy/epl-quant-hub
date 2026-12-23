import { useState } from "react";
import { MatchFaceOff } from "./components/MatchFaceOff";
import { PlayerIntel } from "./components/PlayerIntel";

export function App() {
  const [activeTab, setActiveTab] = useState<"match" | "player">("match");

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <h1>⚽ EPL Quant Hub</h1>
          <p>Built by Aryan Bhavsar · Premier League Analytics Platform (E0 & GB1)</p>
        </div>
        <nav className="nav-tabs">
          <button
            className={activeTab === "match" ? "nav-tab active" : "nav-tab"}
            onClick={() => setActiveTab("match")}
          >
            ⚔️ 1. Match Face-Off (Bayesian)
          </button>
          <button
            className={activeTab === "player" ? "nav-tab active" : "nav-tab"}
            onClick={() => setActiveTab("player")}
          >
            💎 2. Transfermarkt Squad & Player Intel
          </button>
        </nav>
      </header>

      <main>{activeTab === "match" ? <MatchFaceOff /> : <PlayerIntel />}</main>
    </div>
  );
}

export default App;
