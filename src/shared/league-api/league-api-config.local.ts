export const leagueApiConfig = {
  source: 'api',
  baseUrl: '/api/v1',
  league: 'uti',
  rosterSeason: 2027,
  staticFallback: true,
  tradeRoster: true,
  rosterImpactPreview: true,
  tradeHistory: true,
  homeCategoryLeaders: true,
  fantasyPeriodLeaders: true,
  onDemandCategoryLeaders: true,
  liveFantasyPeriodLeaders: true,
} as const;
