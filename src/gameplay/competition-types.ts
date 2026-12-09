/** Session championships and round facts. Names stay in this report; records contain numeric facts only. */
export interface PlayerRef {
  id: string;
  name: string;
}
export interface TeamDefinition {
  team: number;
  name: string;
  constructor: string;
}
export interface CompetitionCounters {
  shots: number;
  hits: number;
  topSpeedKmh: number;
  distanceM: number;
  survivalS: number;
  longestBurnS: number;
}
export interface ResultStats extends CompetitionCounters {
  points: number;
  accuracy: number | null;
}
export interface TeamResult extends TeamDefinition, ResultStats {}
export interface PlayerResult extends PlayerRef, ResultStats {
  team: number;
}
export interface ConstructorStanding {
  name: string;
  points: number;
  wins: number;
  rounds: number;
}
export interface RoundSummary {
  round: number;
  duration: number;
  teams: TeamResult[];
  players: PlayerResult[];
  constructors: ConstructorStanding[];
}
export interface CompetitionSample {
  team: number;
  alive: boolean;
  speedMps: number;
  burnS: number;
  driver: PlayerRef | null;
  occupants: readonly PlayerRef[];
}
