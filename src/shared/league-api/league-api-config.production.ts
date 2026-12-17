export const leagueApiConfig = {
  source: 'api',
  baseUrl: 'https://api.utifantasybaseball.com/api/v1',
  league: 'uti',
  rosterSeason: 2027,
  staticFallback: true,
  tradeRoster: false,
  homeCategoryLeaders: true,
  fantasyPeriodLeaders: true,
  onDemandCategoryLeaders: false,
  liveFantasyPeriodLeaders: false,
} as const;
