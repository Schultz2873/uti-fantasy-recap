import type { MlbSplit, StatGroup } from '../../../domain/mlb/season-stats';

type Stats = Readonly<Record<string, string | number | null | undefined>>;

interface Category {
  label: string;
  group: StatGroup;
  stat?: string;
  value?: (stats: Stats) => number;
  lowest?: boolean;
  decimals?: number;
  minimum?: { stat: string; value: number };
}

function numberOrMissing(value: Stats[string]): number {
  return value == null || value === '' ? NaN : Number(value);
}

const categories: readonly Category[] = [
  { label: 'R', group: 'hitting', stat: 'runs' },
  { label: 'HR', group: 'hitting', stat: 'homeRuns' },
  { label: 'RBI', group: 'hitting', stat: 'rbi' },
  { label: 'K', group: 'pitching', stat: 'strikeOuts' },
  { label: 'ERA', group: 'pitching', stat: 'era', lowest: true, decimals: 2, minimum: { stat: 'inningsPitched', value: 40 } },
  { label: 'SV+H', group: 'pitching', value: stat => numberOrMissing(stat.saves) + numberOrMissing(stat.holds) - numberOrMissing(stat.blownSaves) },
  { label: 'NSB', group: 'hitting', value: stat => numberOrMissing(stat.stolenBases) - numberOrMissing(stat.caughtStealing) },
  { label: 'AVG', group: 'hitting', stat: 'avg', decimals: 3, minimum: { stat: 'atBats', value: 100 } },
  { label: 'TB', group: 'hitting', stat: 'totalBases' },
  { label: 'BB', group: 'hitting', stat: 'baseOnBalls' },
  { label: 'WHIP', group: 'pitching', stat: 'whip', lowest: true, decimals: 3, minimum: { stat: 'inningsPitched', value: 40 } },
  { label: 'BAA', group: 'pitching', stat: 'avg', lowest: true, decimals: 3, minimum: { stat: 'inningsPitched', value: 40 } },
];

export const categoryOrder = categories.map(({ label, group }) => ({ label, group }));

export const teamAbbreviations: Readonly<Record<number, string>> = {
  108: 'LAA', 109: 'AZ', 110: 'BAL', 111: 'BOS', 112: 'CHC', 113: 'CIN', 114: 'CLE', 115: 'COL',
  116: 'DET', 117: 'HOU', 118: 'KC', 119: 'LAD', 120: 'WSH', 121: 'NYM', 133: 'ATH', 134: 'PIT',
  135: 'SD', 136: 'SEA', 137: 'SF', 138: 'STL', 139: 'TB', 140: 'TEX', 141: 'TOR', 142: 'MIN',
  143: 'PHI', 144: 'ATL', 145: 'CWS', 146: 'MIA', 147: 'NYY', 158: 'MIL',
};

export interface LeaderPlayer {
  name: string;
  team: string;
  id?: number;
}

export interface CategoryLeader {
  label: string;
  group: StatGroup;
  value: string | number;
  players: LeaderPlayer[];
}

function qualifies(stats: Stats, minimum: Category['minimum']) {
  if (!minimum) return true;
  const value = stats[minimum.stat] || 0;
  if (minimum.stat !== 'inningsPitched') return Number(value) >= minimum.value;
  // Baseball's fractional inning is a count of outs.
  const [whole, outs] = String(value).split('.');
  return Number(whole) * 3 + Number(outs || 0) >= minimum.value * 3;
}

export function rankCategoryLeaders(stats: Readonly<Record<StatGroup, readonly MlbSplit[]>>): CategoryLeader[] {
  return categories.map(category => {
    const ranked = stats[category.group].flatMap(split => {
      const stat = split.stat ?? {};
      if (!qualifies(stat, category.minimum)) return [];
      const value = category.value ? category.value(stat) : numberOrMissing(stat[category.stat ?? '']);
      return Number.isFinite(value) ? [{ split, value }] : [];
    }).sort((a, b) => category.lowest ? a.value - b.value : b.value - a.value);

    const top = ranked[0];
    if (!top) return { label: category.label, group: category.group, value: 'N/A', players: [{ name: 'N/A', team: '' }] };
    const formatted = category.decimals === undefined ? top.value : top.value.toFixed(category.decimals);
    const value = category.label === 'AVG' || category.label === 'BAA'
      ? String(formatted).replace(/^0/, '') : formatted;
    return {
      label: category.label,
      group: category.group,
      value,
      players: ranked.filter(entry => Math.abs(entry.value - top.value) < 0.000001)
        .map(({ split }) => ({
          name: split.player?.fullName || 'N/A',
          team: teamAbbreviations[split.team?.id ?? 0] || split.team?.name || '',
          id: split.player?.id,
        })),
    };
  });
}
