// One graded window of an agent's record: what it forecast, and what happened.
export interface Window {
  agent: string;
  forecastMessageId: string; // HCS ids, so every row can be traced to the public log
  scoreMessageId: string;
  forecastConsensusTs: string;
  windowEndTs: number; // unix s
  actualPct: number; // the 15-minute % move
  volPct24h: number; // stdev of 15-minute moves over the previous 24 h (logged in the forecast)
  beatHold: boolean; // did the agent's candidate trade beat holding
  p10: number; p50: number; p90: number; pBeatHold: number; // the agent's forecast
  pinballMean: number; brier: number; insideP10P90: boolean; // its logged scores
}
export interface Dataset { source: string; exportedAt: string; promptVersion: string; windows: Record<string, Window[]> }
