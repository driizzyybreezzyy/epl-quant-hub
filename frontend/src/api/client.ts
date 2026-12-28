const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

export interface TeamRating {
  club: string;
  attack: number;
  defense: number;
  net_rating: number;
}

export interface TeamsResponse {
  n_matches_trained: number;
  home_advantage: number;
  teams: TeamRating[];
}

export interface H2HMatch {
  Season: string;
  Date: string;
  HomeTeam: string;
  AwayTeam: string;
  FTHG: number;
  FTAG: number;
  FTR: string;
}

export interface MatchPrediction {
  home_team: string;
  away_team: string;
  home_xg: number;
  away_xg: number;
  probabilities: {
    home_win: number;
    draw: number;
    away_win: number;
  };
  fair_odds: {
    home: number;
    draw: number;
    away: number;
  };
  most_likely_score: string;
  most_likely_prob: number;
  scoreline_matrix: number[][];
  h2h_history: H2HMatch[];
}

export interface EPLClub {
  club_id: number;
  club_name: string;
  squad_players: number;
  total_value_m_eur: number;
  avg_player_value_m_eur: number;
}

export interface PlayerRecord {
  player_id: number;
  player_name: string;
  position: string;
  sub_position: string;
  nationality: string;
  age: number | string;
  market_value_m_eur: number | string;
  peak_value_m_eur: number | string;
}

export interface SquadResponse {
  club_name: string;
  summary: {
    squad_players: number;
    total_value_m_eur: number;
    avg_player_value_m_eur: number;
    avg_age: number;
  };
  players: PlayerRecord[];
}

export interface TransferRecord {
  transfer_date: string;
  player_name: string;
  from_club_name: string;
  to_club_name: string;
  fee_m_eur: number | string;
  market_value_m_eur: number | string;
}

export interface ScoutingPlayer {
  player_id: number;
  player_name: string;
  club_name: string;
  position: string;
  sub_position: string;
  nationality: string;
  foot: string;
  height_in_cm: number;
  contract_expiration_date: string;
  image_url: string;
  international_caps: number;
  international_goals: number;
  age: number;
  market_value_m_eur: number;
  peak_value_m_eur: number;
  predicted_value_m_eur: number;
  valuation_gap_m_eur: number;
  appearances: number;
  total_minutes: number;
  total_goals: number;
  total_assists: number;
  goals_per_90: number;
  assists_per_90: number;
  ga_per_90: number;
  mins_per_app: number;
  cards_per_90: number;
  pct_goals: number;
  pct_assists: number;
  pct_ga: number;
  pct_minutes: number;
  pct_discipline: number;
  pct_value: number;
}

export interface ScoutingPercentile {
  metric: string;
  value: number;
  raw: number;
}

export interface SimilarPlayer {
  player_id: number;
  player_name: string;
  club_name: string;
  age: number;
  goals_per_90: number;
  assists_per_90: number;
  market_value_m_eur: number;
  similarity_pct: number;
}

export interface RecentMatch {
  date: string;
  club_name: string;
  minutes_played: number;
  goals: number;
  assists: number;
  yellow_cards: number;
  red_cards: number;
  match_rating: number;
}

export interface ScoutingProfileResponse {
  profile: ScoutingPlayer;
  percentiles: ScoutingPercentile[];
  similar_players: SimilarPlayer[];
  valuation_history: { date: string; market_value_m_eur: number }[];
  recent_matches: RecentMatch[];
}

export interface UpcomingFixture {
  gw: number;
  opponent: string;
  is_home: boolean;
  fdr: number;
  label: string;
}

export interface NextGameweekInfo {
  id: number | null;
  name: string;
  deadline_time: string;
}

export interface LiveFplPlayer {
  player_id: number;
  player_name: string;
  web_name: string;
  club_name: string;
  club_short: string;
  position: string;
  price_m_gbp: number;
  total_minutes: number;
  total_goals: number;
  total_assists: number;
  clean_sheets: number;
  expected_goals: number;
  expected_assists: number;
  expected_goal_involvements: number;
  ict_index: number;
  form: number;
  total_points: number;
  points_per_game: number;
  ep_next: number;
  selected_by_percent: number;
  transfers_in_event: number;
  transfers_out_event: number;
  net_transfers_gw: number;
  chance_of_playing_next_round: number;
  pts_per_m: number;
  xg_delta: number;
  pick_score: number;
  next_3_fdr: number;
  next_fixtures: UpcomingFixture[];
  scout_tags: string[];
  fan_takeaway: string;
  goals_per_90: number;
  assists_per_90: number;
  xg_per_90: number;
  xa_per_90: number;
  xgi_per_90: number;
  threat_per_90: number;
  creativity_per_90: number;
  ict_per_90: number;
  image_url: string;
  news: string;
}

export interface LiveSimilarPlayer {
  player_id: number;
  player_name: string;
  club_name: string;
  price_m_gbp: number;
  price_diff_gbp: number;
  is_budget_pick: boolean;
  selected_by_percent: number;
  pick_score: number;
  xg_per_90: number;
  xa_per_90: number;
  goals_per_90: number;
  assists_per_90: number;
  similarity_pct: number;
  next_fixtures: UpcomingFixture[];
}

export interface LivePlayerProfileResponse {
  next_gw: NextGameweekInfo;
  profile: LiveFplPlayer;
  percentiles: ScoutingPercentile[];
  similar_players: LiveSimilarPlayer[];
}

export interface FplPicksResponse {
  next_gw: NextGameweekInfo;
  captaincy_picks: LiveFplPlayer[];
  top_gw_picks: LiveFplPlayer[];
  differentials: LiveFplPlayer[];
  budget_gems: LiveFplPlayer[];
  buy_low_xg: LiveFplPlayer[];
  hot_transfers: LiveFplPlayer[];
}

export interface CompareRadarPoint {
  metric: string;
  a_pct: number;
  b_pct: number;
  a_raw: number;
  b_raw: number;
}

export interface CompareResponse {
  player_a: LiveFplPlayer;
  player_b: LiveFplPlayer;
  radar: CompareRadarPoint[];
}

async function fetchJson<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || "API request failed");
  }
  return res.json();
}

export const api = {
  getEplTeams: () => fetchJson<TeamsResponse>("/api/v1/matches/teams"),
  predictMatch: (home: string, away: string) =>
    fetchJson<MatchPrediction>(
      `/api/v1/matches/predict?home_team=${encodeURIComponent(home)}&away_team=${encodeURIComponent(away)}`
    ),
  getTmClubs: () => fetchJson<{ clubs: EPLClub[] }>("/api/v1/players/clubs"),
  getClubSquad: (clubName: string) =>
    fetchJson<SquadResponse>(`/api/v1/players/squad?club_name=${encodeURIComponent(clubName)}`),
  getClubTransfers: (clubName: string) =>
    fetchJson<{ club_name: string; transfers: TransferRecord[] }>(
      `/api/v1/players/transfers?club_name=${encodeURIComponent(clubName)}`
    ),
  getScoutingPlayers: (position = "All") =>
    fetchJson<{ count: number; players: ScoutingPlayer[] }>(
      `/api/v1/scouting/players?position=${encodeURIComponent(position)}`
    ),
  getScoutingProfile: (playerId: number) =>
    fetchJson<ScoutingProfileResponse>(`/api/v1/scouting/player/${playerId}`),
  getMoneyballGems: (limit = 15) =>
    fetchJson<{ gems: ScoutingPlayer[] }>(`/api/v1/scouting/gems?limit=${limit}`),
  getLivePlayers: (position = "All") =>
    fetchJson<{ count: number; next_gw: NextGameweekInfo; players: LiveFplPlayer[] }>(
      `/api/v1/scouting/live/players?position=${encodeURIComponent(position)}`
    ),
  getFplPicks: (position = "All") =>
    fetchJson<FplPicksResponse>(`/api/v1/scouting/fpl/picks?position=${encodeURIComponent(position)}`),
  getLivePlayerProfile: (playerId: number) =>
    fetchJson<LivePlayerProfileResponse>(`/api/v1/scouting/live/player/${playerId}`),
  compareLivePlayers: (playerA: number, playerB: number) =>
    fetchJson<CompareResponse>(`/api/v1/scouting/live/compare?player_a=${playerA}&player_b=${playerB}`),
};
