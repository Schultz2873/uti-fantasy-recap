let baseballTier, packageTiers, isTop100Prospect;
let scoreMode = 'dynasty';
let playerData = [];
let draftPickData = [];
let assetData = [];
let packageModel;
let ownerLookup = new Map();
let selectedSideA = [];
let selectedSideB = [];

const TEAM_NAMES = [
  "Gunnarrhea",
  "BB's Bold Team",
  "Dixon Cider",
  "Goodyear Gila Monsters",
  "John's Super Team",
  "Mactown MacDaddies",
  "Me So Heorny",
  "This Is Mizerable",
  "You Don't Know Bo",
  "BTA Boyz"
];

// Edit these anytime your standings/team needs change.
const TEAM_NEEDS = {
  "Gunnarrhea": ["AVG", "NSB", "NS"],
  "BB's Bold Team": ["K", "ERA", "WHIP", "BAA"],
  "Dixon Cider": ["HR", "RBI", "TB", "K"],
  "Goodyear Gila Monsters": ["NS", "ERA", "WHIP"],
  "John's Super Team": ["R", "HR", "TB", "K"],
  "Mactown MacDaddies": ["ERA", "WHIP", "BAA", "K"],
  "Me So Heorny": ["AVG", "BB", "NSB"],
  "This Is Mizerable": ["HR", "RBI", "TB"],
  "You Don't Know Bo": ["R", "AVG", "BB"],
  "BTA Boyz": ["R", "HR", "RBI", "K", "ERA"]
};

// Draft pick values are editable. Values assume a 10-team dynasty league prospect/draft pick market.
const DRAFT_PICK_YEARS = [2027, 2028];
const DRAFT_PICK_ROUNDS = [
  { round: 1, label: "1st Round Pick", baseValue: 45 },
  { round: 2, label: "2nd Round Pick", baseValue: 28 },
  { round: 3, label: "3rd Round Pick", baseValue: 18 },
  { round: 4, label: "4th Round Pick", baseValue: 10 },
  { round: 5, label: "5th Round Pick", baseValue: 6 }
];

// Bad/older teams get a small value boost because their picks are more likely to be early.
// Tweak these any time the playoff race changes.
const TEAM_PICK_MULTIPLIER = {
  "BB's Bold Team": 0.86,
  "Goodyear Gila Monsters": 0.92,
  "Me So Heorny": 0.95,
  "Dixon Cider": 1.00,
  "John's Super Team": 1.00,
  "Mactown MacDaddies": 1.04,
  "This Is Mizerable": 1.08,
  "You Don't Know Bo": 1.10,
  "Gunnarrhea": 1.12,
  "BTA Boyz": 1.18
};

const HITTER_DISPLAY_CATEGORIES = ["R", "HR", "RBI", "NSB", "AVG", "TB", "SO", "BB"];
const PITCHER_DISPLAY_CATEGORIES = ["W", "L", "QS", "NS", "K", "ERA", "WHIP", "BAA"];
const CATEGORY_LABELS = {
  NS: "Net Saves"
};

const state = {
  sideA: selectedSideA,
  sideB: selectedSideB,
  sideATeam: "Gunnarrhea",
  sideBTeam: "Dixon Cider"
};

const elements = {
  loadError: document.getElementById("loadError"),
  sideASearch: document.getElementById("sideASearch"),
  sideBSearch: document.getElementById("sideBSearch"),
  sideASuggestions: document.getElementById("sideASuggestions"),
  sideBSuggestions: document.getElementById("sideBSuggestions"),
  sideAList: document.getElementById("sideAList"),
  sideBList: document.getElementById("sideBList"),
  sideATitle: document.getElementById("sideATitle"),
  sideBTitle: document.getElementById("sideBTitle"),
  sideATotalPill: document.getElementById("sideATotalPill"),
  sideBTotalPill: document.getElementById("sideBTotalPill"),
  sideAResultLabel: document.getElementById("sideAResultLabel"),
  sideBResultLabel: document.getElementById("sideBResultLabel"),
  sideAResult: document.getElementById("sideAResult"),
  sideBResult: document.getElementById("sideBResult"),
  differenceResult: document.getElementById("differenceResult"),
  percentResult: document.getElementById("percentResult"),
  winnerValue: document.getElementById("winnerValue"),
  fairnessPill: document.getElementById("fairnessPill"),
  resultNote: document.getElementById("resultNote"),
  resetTradeBtn: document.getElementById("resetTradeBtn"),
  playerTableFilter: document.getElementById("playerTableFilter"),
  playersTableBody: document.getElementById("playersTableBody"),
  sideATeamSelect: document.getElementById("sideATeamSelect"),
  sideBTeamSelect: document.getElementById("sideBTeamSelect"),
  sideAFitLabel: document.getElementById("sideAFitLabel"),
  sideBFitLabel: document.getElementById("sideBFitLabel"),
  sideAFitGrade: document.getElementById("sideAFitGrade"),
  sideBFitGrade: document.getElementById("sideBFitGrade"),
  categoryImpactList: document.getElementById("categoryImpactList"),
  categoryImpactText: document.getElementById("categoryImpactText"),
  riskWindowText: document.getElementById("riskWindowText")
};

function normalizeName(value = "") {
  return value
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toLowerCase();
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatPositions(player) {
  return Array.isArray(player.positions) ? player.positions.join(", ") : "";
}

function isDraftPick(asset) {
  return asset?.assetType === "draftPick";
}

function formatAssetType(asset) {
  if (isDraftPick(asset)) return "Pick";
  return formatPositions(asset);
}

function buildDraftPicks() {
  return TEAM_NAMES.flatMap(teamName => {
    const multiplier = TEAM_PICK_MULTIPLIER[teamName] ?? 1;
    return DRAFT_PICK_YEARS.flatMap(year => DRAFT_PICK_ROUNDS.map(pick => {
      const dynastyValue = Math.max(1, Math.round(pick.baseValue * multiplier));
      return {
        id: `pick-${year}-${pick.round}-${normalizeName(teamName)}`,
        name: `${year} ${pick.label}`,
        mlbTeam: "DRAFT",
        fantasyTeam: teamName,
        positions: ["PICK"],
        age: "—",
        dynastyValue,
        tier: pick.round === 1 ? "Premium Draft Pick" : "Draft Pick",
        categoryType: "draft pick",
        categoryFit: 0,
        categoryScores: {},
        currentProduction: 0,
        futureUpside: dynastyValue,
        riskPenalty: pick.round === 1 ? 30 : 38,
        riskTier: "draftPick",
        futureTier: "draftPick",
        assetType: "draftPick",
        draftYear: year,
        draftRound: pick.round,
        pickLabel: pick.label
      };
    }));
  });
}

function formatCategory(category) {
  return CATEGORY_LABELS[category] || category;
}

function getRosterPlayerName(entry) {
  if (!entry) return "";
  if (typeof entry === "string") return entry;
  if (typeof entry !== "object") return "";
  return entry.name || entry.playerName || entry.fullName || entry.player || entry.Player || entry.Name || "";
}

function buildOwnerLookup() {
  const ownersData = window.FANTASY_OWNERS || [];
  const lookup = new Map();

  if (Array.isArray(ownersData)) {
    ownersData.forEach(team => {
      const teamName = team?.teamName || team?.name || team?.owner || "";
      const roster = team?.players || team?.roster || [];

      roster.forEach(playerEntry => {
        const playerName = getRosterPlayerName(playerEntry);
        if (playerName && teamName) lookup.set(normalizeName(playerName), teamName);
      });
    });
  } else if (ownersData && typeof ownersData === "object") {
    Object.entries(ownersData).forEach(([playerName, fantasyTeam]) => {
      if (typeof fantasyTeam === "string") lookup.set(normalizeName(playerName), fantasyTeam);
    });
  }

  return lookup;
}

function getFantasyOwner(player) {
  // Explicit ownership from the current snapshot includes Free Agent.
  // Never resurrect a dropped player's historical owner from the old lookup.
  if (player && typeof player === "object" && player.fantasyTeam) {
    return player.fantasyTeam;
  }

  const name = typeof player === "string" ? player : player?.name;
  const normalizedName = normalizeName(name);
  return ownerLookup.get(normalizedName)
    || (typeof player === "object" ? (player.aliases || []).map(alias => ownerLookup.get(normalizeName(alias))).find(Boolean) : "")
    || (normalizedName === "shoheiohtani" ? ownerLookup.get(normalizeName("Shohei Ohtani-H")) || ownerLookup.get(normalizeName("Shohei Ohtani-P")) : "")
    || "Free Agent";
}

function enrichPlayer(player) {
  return {
    ...player,
    fantasyTeam: getFantasyOwner(player)
  };
}

function getSendingTeam(side) {
  return side === "sideA" ? state.sideATeam : state.sideBTeam;
}

function getReceivingTeam(side) {
  return side === "sideA" ? state.sideBTeam : state.sideATeam;
}

function getReceivingPackageForTeam(teamSide) {
  return teamSide === "sideA" ? state.sideB : state.sideA;
}

function belongsToSelectedTeam(player, side) {
  return getFantasyOwner(player) === getSendingTeam(side);
}

function syncSideToSelectedTeam(side) {
  const team = getSendingTeam(side);
  state[side] = state[side].filter(player => getFantasyOwner(player) === team);
  if (side === "sideA") selectedSideA = state[side];
  if (side === "sideB") selectedSideB = state[side];
}


function getPlayerKey(player) {
  return player?.id ? String(player.id) : normalizeName(player?.name);
}

function findAssetByKey(key) {
  return assetData.find(asset => getPlayerKey(asset) === String(key));
}

function isSelected(player, side) {
  return state[side].some(selected => getPlayerKey(selected) === getPlayerKey(player));
}

function getSideTotal(side) {
  return Math.round(state[side].reduce((sum, player) => sum + Number(player.dynastyValue || 0), 0) * 100) / 100;
}

function getFairness(sideATotal, sideBTotal) {
  const difference = Math.round(Math.abs(sideATotal - sideBTotal) * 100) / 100;
  const maxTotal = Math.max(sideATotal, sideBTotal, 1);
  const percentDifference = difference / maxTotal;

  if (percentDifference > 0.22) return { label: "Large value gap", className: "robbery" };
  if (percentDifference > 0.12) return { label: "Clear value gap", className: "clear" };
  if (percentDifference > 0.05) return { label: "Small value gap", className: "slight" };

  return { label: "Similar estimated value", className: "" };
}

function getTopCategories(player, limit = 3) {
  const scores = player.categoryScores || {};
  return Object.entries(scores)
    .filter(([, score]) => Number(score) > 0)
    .sort((a, b) => Number(b[1]) - Number(a[1]))
    .slice(0, limit)
    .map(([category, score]) => ({ category, score }));
}

function getCategoryTotalsForPlayers(players = []) {
  return players.reduce((totals, player) => {
    Object.entries(player.categoryScores || {}).forEach(([category, score]) => {
      totals[category] = (totals[category] || 0) + Number(score || 0);
    });
    return totals;
  }, {});
}

function getSideCategoryTotals(side) {
  return getCategoryTotalsForPlayers(state[side]);
}

function getCategoryImpactDiffs() {
  // Team A receives the package Team B sends. Team B receives the package Team A sends.
  const teamAReceives = getCategoryTotalsForPlayers(state.sideB);
  const teamBReceives = getCategoryTotalsForPlayers(state.sideA);
  const categories = [...new Set([...Object.keys(teamAReceives), ...Object.keys(teamBReceives)])];

  return categories
    .map(category => ({
      category,
      teamA: teamAReceives[category] || 0,
      teamB: teamBReceives[category] || 0,
      diff: (teamAReceives[category] || 0) - (teamBReceives[category] || 0)
    }))
    .filter(item => Math.abs(item.diff) > 0)
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
}

function getFitScoreForPlayers(players = [], teamName) {
  const categoryAssets = players.filter(asset => !isDraftPick(asset));
  if (!categoryAssets.length) return 0;

  const needs = TEAM_NEEDS[teamName] || [];
  if (!needs.length) return Math.round(average(categoryAssets.map(player => player.categoryFit || 0)));

  const total = categoryAssets.reduce((sum, player) => {
    const score = needs.reduce((needSum, category) => needSum + Number(player.categoryScores?.[category] || 0), 0) / needs.length;
    return sum + score;
  }, 0);

  return Math.round(total / categoryAssets.length);
}

function getFitScore(side, teamName) {
  return getFitScoreForPlayers(state[side], teamName);
}

function average(values) {
  const clean = values.map(Number).filter(Number.isFinite);
  if (!clean.length) return 0;
  return clean.reduce((sum, value) => sum + value, 0) / clean.length;
}

function getGrade(score) {
  if (!score) return "—";
  if (score >= 90) return "A+";
  if (score >= 85) return "A";
  if (score >= 80) return "A-";
  if (score >= 75) return "B+";
  if (score >= 70) return "B";
  if (score >= 65) return "B-";
  if (score >= 60) return "C+";
  if (score >= 55) return "C";
  if (score >= 50) return "C-";
  return "D";
}

function getRiskSummaryForPlayers(players = []) {
  if (!players.length) return { risk: 0, age: 0, prospects: 0, pitchers: 0, risky: 0, picks: 0 };

  const nonPickPlayers = players.filter(player => !isDraftPick(player));
  const prospects = nonPickPlayers.filter(player => isTop100Prospect(player)).length;
  const pitchers = nonPickPlayers.filter(player => (player.positions || []).some(pos => ["SP", "RP", "P"].includes(pos))).length;
  const risky = nonPickPlayers.filter(player => ["high", "veryHigh", "injured", "prospectPitcher", "reliever", "aging"].includes(player.riskTier)).length;
  const picks = players.filter(isDraftPick).length;

  return {
    risk: Math.round(average(nonPickPlayers.map(player => player.riskPenalty || 0))),
    age: Number(average(nonPickPlayers.map(player => player.age || 0)).toFixed(1)),
    prospects,
    pitchers,
    risky,
    picks
  };
}

function getSideRiskSummary(side) {
  return getRiskSummaryForPlayers(state[side]);
}

function renderTeamSelects() {
  const options = TEAM_NAMES.map(team => `<option value="${escapeHtml(team)}">${escapeHtml(team)}</option>`).join("");
  elements.sideATeamSelect.innerHTML = options;
  elements.sideBTeamSelect.innerHTML = options;
  elements.sideATeamSelect.value = state.sideATeam;
  elements.sideBTeamSelect.value = state.sideBTeam;
}


function updateSideLabels() {
  if (elements.sideATitle) elements.sideATitle.textContent = `${state.sideATeam} Sends`;
  if (elements.sideBTitle) elements.sideBTitle.textContent = `${state.sideBTeam} Sends`;
  if (elements.sideAResultLabel) elements.sideAResultLabel.textContent = `${state.sideATeam} receives`;
  if (elements.sideBResultLabel) elements.sideBResultLabel.textContent = `${state.sideBTeam} receives`;
  elements.sideASearch.placeholder = `Search ${state.sideATeam} roster...`;
  elements.sideBSearch.placeholder = `Search ${state.sideBTeam} roster...`;
}

function addPlayerToSide(player, side) {
  if (!belongsToSelectedTeam(player, side)) return;
  if (isSelected(player, side)) return;
  state[side].push(player);
  closeSuggestions();
  elements.sideASearch.value = "";
  elements.sideBSearch.value = "";
  renderAll();
}

function removePlayerFromSide(assetKey, side) {
  const key = String(assetKey);
  state[side] = state[side].filter(player => getPlayerKey(player) !== key);
  if (side === "sideA") selectedSideA = state[side];
  if (side === "sideB") selectedSideB = state[side];
  renderAll();
}

function closeSuggestions() {
  elements.sideASuggestions.classList.remove("show");
  elements.sideBSuggestions.classList.remove("show");
}

function getSearchMatches(query, side) {
  const normalizedQuery = normalizeName(query);

  return assetData
    .filter(player => belongsToSelectedTeam(player, side))
    .filter(player => !isSelected(player, side))
    .filter(player => {
      if (!normalizedQuery) return true;
      const haystack = [
        player.name,
        player.fantasyTeam,
        player.mlbTeam,
        formatPositions(player),
        player.tier,
        player.categoryType,
        ...getTopCategories(player).map(item => item.category)
      ].join(" ");
      return normalizeName(haystack).includes(normalizedQuery);
    });
}

function renderSuggestions(query, side, container) {
  const matches = getSearchMatches(query, side);

  if (!matches.length) {
    container.innerHTML = `
          <button class="suggestion-btn" type="button" disabled>
            <span class="suggestion-name">No players or picks found</span>
            <span class="suggestion-meta">Only the selected team's roster and draft picks are searchable here</span>
          </button>
        `;
    container.classList.add("show");
    return;
  }

  container.innerHTML = matches.map(player => `
        <button class="suggestion-btn" type="button" data-add-side="${side}" data-asset-key="${encodeURIComponent(getPlayerKey(player))}">
          <span class="suggestion-name">${escapeHtml(player.name)}</span>
          <span class="suggestion-meta">${escapeHtml(baseballTier(player, scoreMode))}</span>
          <span class="suggestion-meta">${escapeHtml(player.fantasyTeam)} • ${escapeHtml(formatAssetType(player))}</span>
        </button>
      `).join("");

  container.querySelectorAll("[data-add-side]").forEach(button => {
    button.addEventListener("click", () => {
      const assetKey = decodeURIComponent(button.dataset.assetKey);
      const selectedAsset = findAssetByKey(assetKey);
      if (selectedAsset) addPlayerToSide(selectedAsset, side);
    });
  });

  container.classList.add("show");
}

function renderSelectedList(side, container) {
  const selectedPlayers = state[side];

  if (!selectedPlayers.length) {
    container.innerHTML = `
          <div class="selected-empty">
            Your package starts here.
            Search above to add a player or pick.
          </div>
        `;
    return;
  }

  container.innerHTML = selectedPlayers.map(player => {
    const topCategories = isDraftPick(player)
      ? `<span class="mini-category-chip">${escapeHtml(player.draftYear)} Round ${escapeHtml(player.draftRound)}</span>`
      : getTopCategories(player, 4).map(item => `
              <span class="mini-category-chip">${escapeHtml(formatCategory(item.category))}</span>
            `).join("");

    return `
          <article class="selected-player">
            <div class="selected-player-top">
              <div>
                <div class="selected-player-name">${escapeHtml(player.name)}</div>
                <div class="selected-player-meta">${escapeHtml(player.fantasyTeam)} • ${escapeHtml(formatAssetType(player))}</div>

              </div>
              <span class="value-badge">${escapeHtml(baseballTier(player, scoreMode))}</span>
            </div>

            <details class="player-rating-details"><summary>Player details</summary>
                <div class="mini-category-row">${topCategories}</div>
                <div class="muted">${player.performanceRank ? `Fantrax ${escapeHtml(player.performanceSeason)} overall rank #${escapeHtml(player.performanceRank)}` : `No ranked ${escapeHtml(player.performanceSeason)} actual score`}</div>
                ${player.performanceStats ? `<div class="muted">2026 actual stats: ${Object.entries(player.performanceStats).map(([key, value]) => `${escapeHtml(key)} ${escapeHtml(value)}`).join(" / ")}</div>` : ""}
                <div class="muted">Dynasty rank: ${player.dynastyRank ? "#" + escapeHtml(player.dynastyRank) : "Unrated"}. ${escapeHtml(player.dynastyConfidence || "")}</div>
            </details>
            <button class="remove-player" type="button" data-remove-side="${side}" data-asset-key="${encodeURIComponent(getPlayerKey(player))}">
              Remove
            </button>
          </article>
        `;
  }).join("");

  container.querySelectorAll("[data-remove-side]").forEach(button => {
    button.addEventListener("click", () => {
      removePlayerFromSide(decodeURIComponent(button.dataset.assetKey), button.dataset.removeSide);
    });
  });
}

function renderResult() {
  const comparison = packageModel.comparePackages(state.sideA, state.sideB, packageModel.replacementScore(playerData), document.getElementById('rosterAdjustment').checked);
  const sideATotal = comparison.a;
  const sideBTotal = comparison.b;
  document.getElementById('rosterAdjustmentNote').textContent = comparison.active ? 'The model accounts for extra player slots using rated free-agent replacement value. Actual cuts may differ.' : 'The model uses unadjusted package values. Slot adjustment is disabled or unavailable.';
  const difference = Math.round(Math.abs(sideATotal - sideBTotal) * 100) / 100;
  const maxTotal = Math.max(sideATotal, sideBTotal, 1);
  const percentDifference = Number(((difference / maxTotal) * 100).toFixed(1));
  const fairness = getFairness(sideATotal, sideBTotal);
  const sideAFitScore = getFitScoreForPlayers(state.sideB, state.sideATeam);
  const sideBFitScore = getFitScoreForPlayers(state.sideA, state.sideBTeam);
  const teamAReceivesTotal = sideBTotal;
  const teamBReceivesTotal = sideATotal;

  updateSideLabels();
  elements.sideATotalPill.textContent = packageTiers(state.sideA, scoreMode);
  elements.sideBTotalPill.textContent = packageTiers(state.sideB, scoreMode);
  elements.sideAResult.textContent = packageTiers(state.sideB, scoreMode);
  elements.sideBResult.textContent = packageTiers(state.sideA, scoreMode);
  elements.differenceResult.textContent = fairness.label;
  elements.percentResult.textContent = "";
  elements.winnerValue.textContent = teamAReceivesTotal === teamBReceivesTotal ? "Even" : teamAReceivesTotal > teamBReceivesTotal ? state.sideATeam : state.sideBTeam;
  elements.fairnessPill.textContent = fairness.label;
  elements.fairnessPill.className = `fairness-pill ${fairness.className}`.trim();
  elements.resultNote.textContent = 'Estimated trade value. Team needs and upside still matter.';
  if ([...state.sideA, ...state.sideB].some(player => player.dynastyValue == null || (scoreMode === 'performance' && isDraftPick(player)))) {
    elements.winnerValue.textContent = 'Incomplete';
    elements.fairnessPill.textContent = 'Incomplete comparison';
    elements.fairnessPill.className = 'fairness-pill';
    elements.sideATotalPill.textContent = state.sideA.some(p => p.dynastyValue == null) ? 'Incomplete' : packageTiers(state.sideA, scoreMode);
    elements.sideBTotalPill.textContent = state.sideB.some(p => p.dynastyValue == null) ? 'Incomplete' : packageTiers(state.sideB, scoreMode);
    elements.sideAResult.textContent = state.sideB.some(p => p.dynastyValue == null || (scoreMode === 'performance' && isDraftPick(p))) ? 'Unrated' : packageTiers(state.sideB, scoreMode);
    elements.sideBResult.textContent = state.sideA.some(p => p.dynastyValue == null || (scoreMode === 'performance' && isDraftPick(p))) ? 'Unrated' : packageTiers(state.sideA, scoreMode);
    elements.differenceResult.textContent = '?';
    elements.percentResult.textContent = "";
    elements.resultNote.textContent = 'A selected asset lacks a model valuation for this view. Draft picks are supported only in dynasty mode.';
  }

  if (!state.sideA.length || !state.sideB.length) {
    elements.differenceResult.textContent = 'Pending';
    elements.winnerValue.textContent = 'Build both sides';
    elements.fairnessPill.textContent = 'Awaiting a package';
    elements.fairnessPill.className = 'fairness-pill pending';
    elements.resultNote.textContent = 'Add at least one player or pick to each team to compare the deal.';
  }

  if (state.sideA.length && state.sideB.length && [...state.sideA, ...state.sideB].some(player => !isDraftPick(player) && !player.dynastyRank && player.dynastyValue != null)) {
    elements.resultNote.textContent += ' Includes local estimates for players outside the FantraxHQ list.';
  }

  elements.sideAFitLabel.textContent = `${state.sideATeam} Receives Fit`;
  elements.sideBFitLabel.textContent = `${state.sideBTeam} Receives Fit`;
  elements.sideAFitGrade.textContent = getGrade(sideAFitScore);
  elements.sideBFitGrade.textContent = getGrade(sideBFitScore);

  renderCategoryImpact();
  renderRiskWindow();
}

function renderCategoryImpact() {
  const diffs = getCategoryImpactDiffs().slice(0, 6);

  if (!state.sideA.length && !state.sideB.length) {
    elements.categoryImpactList.innerHTML = "";
    elements.categoryImpactText.textContent = "Add players to see which side gains the better category profile.";
    return;
  }

  elements.categoryImpactList.innerHTML = diffs.map(item => {
    const team = item.diff > 0 ? state.sideATeam : state.sideBTeam;
    const className = item.diff > 0 ? "positive" : "negative";
    return `<span class="impact-chip ${className}">${escapeHtml(formatCategory(item.category))}: ${escapeHtml(team)} +${escapeHtml(Math.abs(item.diff))}</span>`;
  }).join("");

  const best = diffs[0];
  if (!best) {
    elements.categoryImpactText.textContent = "Category profile is basically even. Congrats, somehow this is not chaos.";
    return;
  }

  const side = best.diff > 0 ? state.sideATeam : state.sideBTeam;
  elements.categoryImpactText.textContent = `${side} receives the biggest category edge in ${formatCategory(best.category)}.`;
}

function renderRiskWindow() {
  const teamAReceives = getRiskSummaryForPlayers(state.sideB);
  const teamBReceives = getRiskSummaryForPlayers(state.sideA);

  if (!state.sideA.length && !state.sideB.length) {
    elements.riskWindowText.textContent = "Risk and dynasty-window notes will appear here.";
    return;
  }

  const riskier = teamAReceives.risk === teamBReceives.risk ? "Neither side" : teamAReceives.risk > teamBReceives.risk ? state.sideATeam : state.sideBTeam;
  const younger = teamAReceives.age === teamBReceives.age ? "neither side" : teamAReceives.age < teamBReceives.age ? state.sideATeam : state.sideBTeam;
  const prospectNote = teamAReceives.prospects || teamBReceives.prospects
    ? ` Prospect count received: ${state.sideATeam} ${teamAReceives.prospects}, ${state.sideBTeam} ${teamBReceives.prospects}.`
    : "";
  const pickNote = teamAReceives.picks || teamBReceives.picks
    ? ` Draft picks received: ${state.sideATeam} ${teamAReceives.picks}, ${state.sideBTeam} ${teamBReceives.picks}.`
    : "";

  elements.riskWindowText.textContent = `${riskier} receives more risk. ${younger} receives the younger dynasty window.${prospectNote}${pickNote}`;
}

function renderPlayerTable() {
  const filter = normalizeName(elements.playerTableFilter.value);
  const selectedTeams = new Set([state.sideATeam, state.sideBTeam]);
  const visiblePlayers = assetData.filter(player => selectedTeams.has(player.fantasyTeam)).filter(player => {
    if (!filter) return true;

    const haystack = [
      player.name,
      player.fantasyTeam,
      player.mlbTeam,
      formatPositions(player),
      player.tier,
      player.categoryType,
      isDraftPick(player) ? "draft pick picks draft capital" : "",
      ...getTopCategories(player).map(item => item.category)
    ].join(" ");

    return normalizeName(haystack).includes(filter);
  }).slice(0, 260);

  if (!visiblePlayers.length) {
    elements.playersTableBody.innerHTML = `
          <tr>
            <td colspan="8" class="muted">No players or picks match that search for the selected teams.</td>
          </tr>
        `;
    return;
  }

  elements.playersTableBody.innerHTML = visiblePlayers.map(player => {
    const topCategoryText = isDraftPick(player)
      ? `${player.draftYear} • Round ${player.draftRound}`
      : getTopCategories(player, 3)
        .map(item => `${formatCategory(item.category)}`)
        .join(" · ");

    return `
          <tr>
            <td>
              <strong>${escapeHtml(player.name)}</strong>${isDraftPick(player) ? ` <span class="category-chip">PICK</span>` : ""}
              <div class="muted">${escapeHtml(player.mlbTeam || "—")}</div>
            </td>
            <td>${escapeHtml(player.fantasyTeam)}</td>
            <td>${escapeHtml(formatAssetType(player))}</td>
            <td>${escapeHtml(player.age)}</td>
            <td><strong class="league-score">${escapeHtml(baseballTier(player, scoreMode))}</strong></td>
            <td>${isDraftPick(player) ? "Draft capital" : scoreMode === "dynasty" ? "Dynasty outlook" : "Season performance"}</td>
            <td>
              <span class="category-chip">${escapeHtml(player.categoryType || "—")} ${isDraftPick(player) ? "" : ""}</span>
              <div class="muted">${escapeHtml(topCategoryText)}</div>
            </td>
            <td>
              ${player.fantasyTeam === state.sideATeam ? `<button class="add-small-btn" type="button" data-table-add="sideA" data-asset-key="${encodeURIComponent(getPlayerKey(player))}">Send</button>` : ""}
              ${player.fantasyTeam === state.sideBTeam ? `<button class="add-small-btn" type="button" data-table-add="sideB" data-asset-key="${encodeURIComponent(getPlayerKey(player))}">Send</button>` : ""}
            </td>
          </tr>
        `;
  }).join("");

  elements.playersTableBody.querySelectorAll("[data-table-add]").forEach(button => {
    button.addEventListener("click", () => {
      const assetKey = decodeURIComponent(button.dataset.assetKey);
      const selectedAsset = findAssetByKey(assetKey);
      if (selectedAsset) addPlayerToSide(selectedAsset, button.dataset.tableAdd);
    });
  });
}

function renderAll() {
  updateSideLabels();
  renderSelectedList("sideA", elements.sideAList);
  renderSelectedList("sideB", elements.sideBList);
  renderResult();
  renderPlayerTable();
}

function setupSearch(input, side, suggestionsContainer) {
  input.addEventListener("input", () => renderSuggestions(input.value, side, suggestionsContainer));
  input.addEventListener("focus", () => renderSuggestions(input.value, side, suggestionsContainer));
}

function setupEvents() {
  document.getElementById('scoreMode').addEventListener('change', async event => {
    scoreMode = event.target.value;
    const { withScoreMode } = await import('./dynasty-outlook.mjs');
    playerData = playerData.map(player => withScoreMode(player, scoreMode));
    assetData = [...playerData, ...draftPickData];
    for (const side of ['sideA', 'sideB']) state[side] = state[side].map(asset => assetData.find(player => getPlayerKey(player) === getPlayerKey(asset)) || asset);
    closeSuggestions();
    renderAll();
  });
  document.getElementById('rosterAdjustment').addEventListener('change', renderResult);
  setupSearch(elements.sideASearch, "sideA", elements.sideASuggestions);
  setupSearch(elements.sideBSearch, "sideB", elements.sideBSuggestions);

  document.addEventListener("click", event => {
    const isSearchArea = event.target.closest(".player-search-wrap");
    if (!isSearchArea) closeSuggestions();
  });

  elements.sideATeamSelect.addEventListener("change", () => {
    state.sideATeam = elements.sideATeamSelect.value;
    syncSideToSelectedTeam("sideA");
    elements.sideASearch.value = "";
    closeSuggestions();
    renderAll();
  });

  elements.sideBTeamSelect.addEventListener("change", () => {
    state.sideBTeam = elements.sideBTeamSelect.value;
    syncSideToSelectedTeam("sideB");
    elements.sideBSearch.value = "";
    closeSuggestions();
    renderAll();
  });

  elements.resetTradeBtn.addEventListener("click", () => {
    state.sideA = [];
    state.sideB = [];
    selectedSideA = state.sideA;
    selectedSideB = state.sideB;
    renderAll();
  });

  elements.playerTableFilter.addEventListener("input", renderPlayerTable);
}

async function loadPlayersModule() {
  const cacheBust = `dynasty-outlook-${new Date().toISOString().slice(0, 10)}`;
  const primaryUrl = new URL("../data/players.js", window.location.href).href;
  const fallbackUrls = [
    primaryUrl,
    new URL("/data/players.js", window.location.origin).href,
    new URL("data/players.js", window.location.href).href
  ];

  const urls = [...new Set(fallbackUrls)].map((url) => `${url}?v=${cacheBust}`);
  const errors = [];

  for (const url of urls) {
    try {
      const loadedModule = await import(url);
      if (loadedModule?.players && Array.isArray(loadedModule.players)) {
        console.info("Loaded player values from:", url);
        return loadedModule;
      }
      throw new Error(`Loaded ${url}, but it did not export a players array.`);
    } catch (error) {
      errors.push({ url, message: error?.message || String(error) });
    }
  }

  const details = errors.map((entry) => `${entry.url} — ${entry.message}`).join("\n");
  console.error("Player module failed to load from all URLs:", errors);
  throw new Error(`Could not load players.js. Tried:\n${details}`);
}

async function init() {
  try {
    ownerLookup = buildOwnerLookup();
    renderTeamSelects();

    // Initialize team choices before loading optional rating dependencies.
    const tiers = await import('./baseball-tiers.mjs?v=explicit-rankings-1');
    const rankings = window.TOP_100_PLAYERS ?? [];
    baseballTier = (player, mode) => tiers.baseballTier(player, mode, rankings);
    packageTiers = (players, mode) => tiers.packageTiers(players, mode, rankings);
    isTop100Prospect = player => tiers.isTop100Prospect(player, rankings);

    const module = await loadPlayersModule();
    if (!module.players || !Array.isArray(module.players)) {
      throw new Error("players.js loaded, but it did not export a players array.");
    }

    packageModel = await import('./trade-package-values.mjs');
    const { reconcileRosters } = await import('./trade-rosters.mjs');
    const [{ fantraxPlayerScores }, { applyExportScore }, { buildDynastyOutlook, withScoreMode }] = await Promise.all([
      import('../data/fantrax-player-scores.js'), import('./fantrax-player-scores.mjs'), import('./dynasty-outlook.mjs')
    ]);
    playerData = reconcileRosters(module.players, window.UTI_ROSTERS)
      .map(player => withScoreMode(buildDynastyOutlook(applyExportScore(player, fantraxPlayerScores)), scoreMode))
      .sort((a, b) => b.dynastyValue - a.dynastyValue);
    const statCount = playerData.filter(player => player.modelBreakdown).length;
    const summary = document.getElementById('ratingsSummary');
    summary.textContent = `${fantraxPlayerScores.season} actual Fantrax league scores / Imported ${fantraxPlayerScores.imported.slice(0, 10)} / Rosters ${window.UTI_ROSTERS.updated}`;

    draftPickData = buildDraftPicks();
    assetData = [...playerData, ...draftPickData].sort((a, b) => b.dynastyValue - a.dynastyValue);

    setupEvents();
    renderAll();
  } catch (error) {
    console.error(error);
    elements.loadError.hidden = false;
    elements.loadError.innerHTML = `
          <strong>Could not load player values.</strong><br>
          This page must be at <code>tools/uti-trade-analyzer.html</code> and your values file must be at <code>data/players.js</code>.<br>
          <span class="muted">Browser error:</span>
          <pre style="white-space:pre-wrap;margin:8px 0 0;font-size:0.72rem;line-height:1.25;">${escapeHtml(error?.message || String(error))}</pre>
        `;
    elements.playersTableBody.innerHTML = `
          <tr>
            <td colspan="8" class="muted">Player values failed to load. Check the error box above for the exact URL GitHub Pages tried.</td>
          </tr>
        `;
  }
}

init();
