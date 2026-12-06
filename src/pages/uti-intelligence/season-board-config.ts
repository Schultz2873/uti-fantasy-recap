import type { SeasonBoardConfig } from './season-board';

export const seasonBoards: readonly SeasonBoardConfig[] = [
  {
    "year": 2026,
    "rangeId": "utiIntelligenceRange",
    "gridId": "utiIntelligenceGrid",
    "prefix": "uti",
    "note": "2026 is the first Fantrax season. Hitting: R, HR, RBI, BB, SO, NSB, AVG, TB. Pitching: W, L, QS, NS, K, ERA, WHIP, BAA. These leaderboards use the regular season; playoffs still count in all-time records, head-to-head, and trophies."
  },
  {
    "year": 2025,
    "rangeId": "utiHistoryRange",
    "gridId": "utiHistoryGrid",
    "prefix": "utiHistory",
    "note": "2025 used Yahoo scoring, including BSV and SV+H. These rankings compare 2025 teams only and are never mixed into the 2026 category leaderboard."
  },
  {
    "year": 2024,
    "rangeId": "utiHistory2024Range",
    "gridId": "utiHistory2024Grid",
    "prefix": "utiHistory2024",
    "note": "All 22 regular-season weeks plus every playoff round. These leaderboards use the regular season only, so playoff matchups don't skew season strength. Playoffs still count in all-time records, head-to-head, and trophies."
  },
  {
    "year": 2023,
    "rangeId": "utiHistory2023Range",
    "gridId": "utiHistory2023Grid",
    "prefix": "utiHistory2023",
    "note": "All 22 regular-season weeks plus every playoff round, pulled from the league's Yahoo pages. These leaderboards use the regular season only. Old team names are credited to today's teams: Rita's Favorite Team is Gunnarrhea, Me so Randy is Me So Heorny, and Vladdys Hammer is This Is Mizerable. Pat James's Swell Team and the 2023 You Don't Kno Bo stay separate."
  }
];
