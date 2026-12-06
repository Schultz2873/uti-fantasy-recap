(() => {
  'use strict';

  const { colors, robotArt, itemArt } = window.UTIRobotLockerArt;
  const gear = {};
  const optionalSlots = ['eyes', 'shoulders', 'chest', 'back', 'feet', 'companion'];
  const slotLabels = {
    hat: 'Headwear',
    jersey: 'Jerseys',
    accessory: 'Hands',
    eyes: 'Visors',
    shoulders: 'Shoulders',
    chest: 'Power cores',
    back: 'Back',
    feet: 'Cleats',
    companion: 'Companions'
  };
  function refreshRewards() {
    const rewards = window.UTIRobotRewards?.evaluate(team, window.UTI_WEEKLY_TEAM_STATS || [], window.UTI_SEASON_RESULTS || [], 2026) || [];
    for (const group of Object.keys(slotLabels)) {
      gear[group] = rewards.filter(item => item.slot === group).map(item => ({ ...item, detail: item.requirement, available: item.unlocked }));
      if (optionalSlots.includes(group)) gear[group].unshift({
        id: 'none',
        name: 'Unequipped',
        rarity: 'Common',
        detail: 'Leave this slot empty.',
        available: true,
        metric: 'starter',
        evidence: 'Optional slot'
      });
    }
    // Keep the locker usable if achievement data cannot load, without granting earned rewards.
    if (!rewards.length) {
      for (const [group, items] of Object.entries({ hat: ['cap', 'helmet'], jersey: ['home', 'away'], accessory: ['bat', 'glove'] })) gear[group] = items.map(id => ({
        id,
        name: ({
          cap: 'Team cap',
          helmet: 'Batting helmet',
          home: 'Home jersey',
          away: 'Away jersey',
          bat: 'Clubhouse bat',
          glove: 'Fielding glove'
        })[id],
        rarity: 'Common',
        detail: 'Starter gear',
        available: true,
        metric: 'starter',
        evidence: 'Starter gear'
      }));
    }
  }
  const teams = Object.keys(window.UTI_ROSTERS?.teams || {});
  if (!teams.length) teams.push('My team');
  const defaults = () => ({
    robot: 'Slugger',
    color: 'Teal',
    hat: 'cap',
    jersey: 'home',
    accessory: 'bat',
    eyes: 'none',
    shoulders: 'none',
    chest: 'none',
    back: 'none',
    feet: 'none',
    companion: 'none'
  });
  const key = 'uti-robot-locker-v1';
  let saved = {};
  let storageAvailable = true;
  try {
    const raw = JSON.parse(localStorage.getItem(key) || '{}');
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) saved = raw;
  } catch { storageAvailable = false; }
  let team = teams[0];
  let slot = 'hat';
  let inventoryFilter = 'all';
  let look;
  const el = id => document.getElementById(id);
  const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  function validLook(value) {
    const next = defaults();
    if (!value || typeof value !== 'object') return next;
    // Slugger is the only supported body while equipment fitting is finalized.
    if (Object.hasOwn(colors, value.color)) next.color = value.color;
    for (const group of Object.keys(gear)) if (gear[group].some(item => item.id === value[group] && item.available)) next[group] = value[group];
    return next;
  }
  function persist(message) {
    saved[team] = { ...look };
    try {
      localStorage.setItem(key, JSON.stringify(saved));
      storageAvailable = true;
    } catch { storageAvailable = false; }
    renderOutfit();
    renderInventory();
    el('lockerStatus').textContent = storageAvailable ? `${message} Saved on this browser.` : `${message} Browser storage is unavailable; this look will reset after refresh.`;
  }
  function renderOutfit() {
    el('robotPreview').innerHTML = robotArt(look, `${look.robot} wearing your selected gear`);
    el('robotName').textContent = look.robot;
    el('outfitDescription').textContent = Object.keys(gear).filter(group => look[group] !== 'none').map(group => gear[group].find(item => item.id === look[group]).name).join(' · ');
    el('colorChoices').innerHTML = Object.entries(colors).map(([name, color]) => `<button type="button" data-color="${name}" style="--swatch:${color}" aria-label="${name}" aria-pressed="${look.color === name}"></button>`).join('');
    el('equipmentSlots').innerHTML = Object.entries(slotLabels).map(([group, name]) => `<div><span>${name}</span><strong>${escape(gear[group].find(item => item.id === look[group])?.name || 'Unequipped')}</strong></div>`).join('');
    el('matchupRobot').innerHTML = robotArt(look, 'Your equipped matchup robot');
  }
  function renderInventory() {
    const visible = gear[slot].filter(item => {
      switch (inventoryFilter) {
        case 'all': return true;
        case 'equipped': return look[slot] === item.id;
        case 'unlocked': return item.available;
        default: return !item.available;
      }
    });
    el('gearGrid').innerHTML = visible.length
      ? visible.map(renderGearItem).join('')
      : '<p class="gear-empty">No items in this view. Try another filter or slot.</p>';
  }

  function renderGearItem(item) {
    const equipped = look[slot] === item.id;
    const buttonState = item.available ? `aria-pressed="${equipped}"` : 'disabled';
    let label = item.metric === 'starter' ? 'STARTER GEAR' : 'EARNED';
    if (!item.available) label = 'LOCKED';
    else if (equipped) label = 'EQUIPPED';

    const progress = !item.available && item.known
      ? `<progress value="${Math.min(item.progress, item.target)}" max="${item.target}" aria-label="${escape(item.name)} progress"></progress>`
      : '';

    return `<button type="button" class="gear-item rarity-${item.rarity.toLowerCase()}" data-item="${item.id}" ${buttonState}>
      ${itemArt(item.id, look.color)}
      <span class="rarity-label">${item.rarity}</span>
      <strong>${escape(item.name)}</strong>
      <small>${escape(item.detail)}</small>
      <span class="item-state">${label}</span>
      <small>${escape(item.evidence || '')}</small>
      ${progress}
    </button>`;
  }
  function renderAchievements() {
    const achievements = Object.values(gear).flat().filter(item => item.metric !== 'starter');
    const unlocked = achievements.filter(item => item.available);
    el('achievementSummary').textContent = `${unlocked.length} of ${achievements.length} rewards earned · 2026 archive`;
    el('achievementList').innerHTML = achievements.map(item => `<article class="achievement-row"><span class="rarity-dot rarity-${item.rarity.toLowerCase()}" aria-hidden="true"></span><div><strong>${escape(item.name)}</strong><p>${escape(item.detail)}</p><small>${item.available ? 'Earned ' : ''}${escape(item.evidence || '')} · ${slotLabels[item.slot]} · ${item.rarity}</small></div><span class="achievement-state">${item.available ? 'Earned' : item.known ? `${Math.min(item.progress, item.target)} / ${item.target}` : 'Not verified'}</span></article>`).join('');
  }
  function renderTeam() {
    refreshRewards();
    look = validLook(saved[team]);
    renderOutfit();
    renderInventory();
    renderAchievements();
    el('matchupTeam').textContent = team;
  }
  el('lockerTeam').innerHTML = teams.map(name => `<option value="${escape(name)}">${escape(name)}</option>`).join('');
  el('lockerTeam').addEventListener('change', event => {
    team = event.target.value;
    el('lockerStatus').textContent = '';
    renderTeam();
  });
  el('colorChoices').addEventListener('click', event => {
    const button = event.target.closest('[data-color]');
    if (!button) return;
    look.color = button.dataset.color;
    persist('Color updated.');
  });
  const tabs = document.querySelectorAll('[data-slot]');
  tabs.forEach(button => button.addEventListener('click', () => {
    slot = button.dataset.slot;
    tabs.forEach(tab => tab.setAttribute('aria-pressed', String(tab === button)));
    renderInventory();
  }));
  el('gearGrid').addEventListener('click', event => {
    const button = event.target.closest('[data-item]');
    const item = gear[slot].find(entry => entry.id === button?.dataset.item);
    if (!item?.available) return;
    look[slot] = item.id;
    persist(`${item.name} equipped.`);
  });
  el('inventoryFilter').addEventListener('change', event => {
    inventoryFilter = event.target.value;
    renderInventory();
  });
  el('resetLook').addEventListener('click', () => {
    look = defaults();
    persist('Look reset.');
  });
  el('opponentRobot').innerHTML = robotArt({ ...defaults(), color: 'Orange', hat: 'helmet', jersey: 'away', accessory: 'glove' }, 'Example opponent robot');
  renderTeam();
  el('lockerStatus').textContent = storageAvailable ? 'Outfits save on this browser. Achievement progress uses the 2026 league archive.' : 'Browser storage is unavailable. You can still try on gear.';
})();
