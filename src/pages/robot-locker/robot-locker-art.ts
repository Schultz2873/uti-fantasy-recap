import type { RobotSlot } from './robot-rewards';

export type RobotLook = Record<RobotSlot, string> & { robot: string; color: string };
type Box = [number, number, number, number];

export const colors: Readonly<Record<string, string>> = { Teal: '#19d3c5', Orange: '#f59955', Purple: '#ad92ed', Blue: '#619eef' };
const escape = (value: string) => value.replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
} as Record<string, string>)[char]);

// Slugger-only fitting coordinates in the common 260 x 310 preview space.
// Keep these explicit: head, face, torso, shoulders, hands, and feet have different anchors.
const sluggerFit: Record<string, Box> = {
  crown: [81, 4, 114, 74], headset: [74, 38, 126, 94],
  shoulders: [20, 105, 220, 70],
  chest: [113, 157, 36, 36], feet: [70, 235, 130, 45],
  back: [42, 111, 177, 163], companion: [3, 127, 37, 45],
};
const itemCrops: Partial<Record<string, Box>> = {
  cap: [50, 70, 440, 360], helmet: [560, 45, 420, 405],
  home: [1060, 45, 440, 425], away: [40, 552, 450, 440],
  bat: [712, 522, 120, 485], glove: [1060, 552, 440, 430],
};
const hues: Readonly<Record<string, number>> = { Teal: 0, Orange: 205, Purple: 95, Blue: 45 };
function gearSprite(id: string, box: Box, color = 'Teal') {
  const crop = itemCrops[id];
  if (!crop) return '';
  const [x, y, width, height] = box;
  const tint = (id === 'home' || id === 'cap') ? ` style="filter:hue-rotate(${hues[color]}deg)"` : '';
  return `<svg x="${x}" y="${y}" width="${width}" height="${height}" viewBox="${crop.join(' ')}" preserveAspectRatio="none" overflow="hidden"${tint}><image href="assets/robots/robot-gear-v2.webp" width="1536" height="1024"/></svg>`;
}
function specialArt(id: string, color: string) {
  if (!id || id === 'none') return '';
  if (id === 'crown') return '<path d="M12 73 5 20 30 39 50 8 70 39 95 20 88 73Z" fill="#e4b94f" stroke="#ffe6a0" stroke-width="3"/><path d="M14 62H86" stroke="#9e6828" stroke-width="5"/><circle cx="50" cy="53" r="6" fill="#19d3c5"/>';
  if (id === 'silver') return '<path d="M7 53 9 25 20 9 32 15 37 41 32 63 19 70ZM63 41 68 15 80 9 91 25 93 53 81 70 68 63Z" fill="#a8bdcf" stroke="#eff6ff" stroke-width="2"/><path d="M12 32 21 20 29 24M71 24 79 20 88 32" fill="none" stroke="#506780" stroke-width="4"/>';
  if (id === 'core') return '<circle cx="50" cy="50" r="35" fill="#263951" stroke="#e4b94f" stroke-width="7"/><circle cx="50" cy="50" r="21" fill="#19d3c5"/><path d="M51 29 38 53H50L46 73 64 46H52Z" fill="#fff4b5"/>';
  if (id === 'cape') return `<path d="M31 8 12 90 50 80 88 90 69 8Z" fill="${color}" stroke="#99eee6" stroke-width="3"/><path d="M38 24 27 77M62 24 73 77" stroke="#071c33" opacity=".5" stroke-width="5"/>`;
  if (id === 'rickey' || id === 'boots') return `<path d="M12 41 14 19Q24 10 35 19L38 44Q46 54 46 75L43 85H4L3 73Q3 51 12 41ZM62 41 64 19Q75 10 85 19L88 44Q97 54 97 75L94 85H55L54 73Q54 51 62 41Z" fill="${id === 'rickey' ? '#bd9146' : '#557a9c'}" stroke="#cbd9e4" stroke-width="2"/><path d="M7 68Q24 53 43 68M58 68Q75 53 94 68" fill="none" stroke="${id === 'rickey' ? '#f4d584' : '#a5c9e8'}" stroke-width="8"/><path d="M6 83H43M57 83H94" stroke="#21354c" stroke-width="6"/><path d="M17 30H32M17 41H33M67 30H82M67 41H83" stroke="#24394c" stroke-width="3"/><path d="M9 87H15M33 87H40M60 87H66M84 87H91" stroke="${color}" stroke-width="3"/>`;
  if (id === 'orb') return `<circle cx="50" cy="45" r="27" fill="#eee8d7" stroke="#adc0d0" stroke-width="3"/><path d="M34 23Q55 45 34 67M66 23Q45 45 66 67" fill="none" stroke="#d96a55" stroke-width="3"/><ellipse cx="50" cy="82" rx="31" ry="5" fill="none" stroke="${color}" stroke-width="3"/>`;
  if (id === 'headset') return `<path d="M15 63V40Q15 5 50 5T85 40V63" fill="none" stroke="#92b4cc" stroke-width="8"/><rect x="7" y="42" width="18" height="31" rx="7" fill="${color}"/><rect x="75" y="42" width="18" height="31" rx="7" fill="${color}"/><path d="M82 68 68 84H49" fill="none" stroke="#92b4cc" stroke-width="5"/>`;
  return '';
}
function placedSpecial(id: string, box: Box, color: string) {
  return `<svg class="robot-special robot-special-${id}" x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}" viewBox="0 0 100 100" preserveAspectRatio="none" overflow="visible">${specialArt(id, color)}</svg>`;
}
function equippedSprite(id: string, box: Box, color: string) {
  const base = ({ gold: 'home', bonds: 'bat', ichiro: 'bat', ryan: 'glove', flame: 'bat' } as Record<string, string>)[id] || id;
  const filter = ({ gold: 'grayscale(1) sepia(1) saturate(2.5)', bonds: 'sepia(.45) brightness(.72)', ichiro: 'brightness(1.3)', ryan: 'hue-rotate(165deg)', flame: 'drop-shadow(0 -3px 5px #ff8734)' } as Record<string, string>)[id];
  return `<g${filter ? ` style="filter:${filter}"` : ''}>${gearSprite(base, box, color)}</g>`;
}
// Clothing and hand equipment are painted onto Slugger in complete poses.
// Columns: home / away. Rows: fitted cap / bare head. Each cell is 627px square.
function fittedOutfit(outfit: RobotLook) {
  const column = outfit.jersey === 'away' ? 1 : 0;
  const mitt = ['glove', 'ryan'].includes(outfit.accessory);
  const helmet = outfit.hat === 'helmet';
  // Helmet atlas rows are bat / mitt; other atlases use cap / bare head.
  const row = helmet ? (mitt ? 1 : 0) : outfit.hat === 'cap' ? 0 : 1;
  const x = column * 627;
  const y = row * 627;
  const atlas = helmet ? 'slugger-fitted-helmet-v1.webp' : mitt ? 'slugger-fitted-mitt-v2.webp' : 'slugger-fitted-bat-v1.webp';
  const image = `<image href="assets/robots/${atlas}" width="1254" height="1254"/>`;
  const paintOffset = helmet && mitt ? 20 : 0;
  const polygon = (points: number[][]) => points.map(([px, py]) => `${(x + px) / 1254 * 100}% ${(y + py + paintOffset) / 1254 * 100}%`).join(',');
  const shirt = [[109, 284], [126, 247], [159, 219], [211, 206], [246, 211], [276, 222], [351, 222], [389, 210], [437, 208], [mitt ? 482 : 451, 223], [mitt ? 517 : 451, 253], [mitt ? 542 : 449, 285], [mitt ? 505 : 438, 310], [438, 320], [438, 430], [mitt ? 410 : 432, 446], [392, 458], [320, 466], [250, 459], [199, 444], [178, 427], [171, 309], [145, 326], [111, 306]];
  const cap = [[210, 89], [225, 38], [281, 9], [344, 9], [405, 37], [433, 102], [389, 104], [355, 89], [275, 90], [239, 112]];
  const colored = (points: number[][], filter: string) => `<image href="assets/robots/${atlas}" width="1254" height="1254" style="clip-path:polygon(${polygon(points)});filter:${filter}"/>`;
  const shirtFilter = outfit.jersey === 'gold' ? 'grayscale(1) sepia(1) saturate(2.5)' : `hue-rotate(${hues[outfit.color]}deg)`;
  const tintShirt = outfit.jersey === 'gold' || (column === 0 && outfit.color !== 'Teal');
  const tintCap = outfit.hat === 'cap' && outfit.color !== 'Teal';
  // Finishes apply only to the rendered equipment, preserving the fingers, cuff, and metal arm.
  const equipment = mitt
    ? [[470, 397], [515, 405], [540, 431], [534, 477], [487, 510], [443, 512], [416, 479], [415, 450], [441, 420]]
    : [[475, 109], [517, 105], [537, 129], [530, 179], [507, 292], [490, 309], [464, 299], [463, 270]];
  const finish = ({ bonds: 'sepia(.5) brightness(.72)', ichiro: 'brightness(1.25)', ryan: 'hue-rotate(165deg)', flame: 'saturate(1.8) brightness(1.12) drop-shadow(0 0 5px #ff8734)' } as Record<string, string>)[outfit.accessory];
  return `<svg x="0" y="25" width="260" height="260" viewBox="${x} ${y} 627 627" overflow="hidden">${image}${tintShirt ? colored(shirt, shirtFilter) : ''}${tintCap ? colored(cap, `hue-rotate(${hues[outfit.color]}deg)`) : ''}${finish ? colored(equipment, finish) : ''}</svg>`;
}
// Render the visor as part of Slugger's head, with separate cap/helmet/bare-head variants.
// Atlas columns: cap, helmet, bare. Rows: gold optical housing, upgraded gunmetal housing.
function opticHead(outfit: RobotLook) {
  if (!['clean', 'precision'].includes(outfit.eyes)) return '';
  const column = outfit.hat === 'cap' ? 0 : outfit.hat === 'helmet' ? 1 : 2;
  const row = outfit.eyes === 'precision' ? 1 : 0;
  const x = column * 512;
  const y = row * 512;
  const image = '<image href="assets/robots/slugger-optic-visors-v1.webp" width="1536" height="1024"/>';
  const capClip = [[80, 145], [105, 95], [145, 60], [220, 40], [300, 45], [370, 75], [415, 130], [440, 185], [400, 205], [350, 190], [255, 170], [180, 175], [130, 205], [90, 200]].map(([px, py]) => `${(x + px) / 1536 * 100}% ${(y + py) / 1024 * 100}%`).join(',');
  const tint = column === 0 && outfit.color !== 'Teal' ? `<image href="assets/robots/slugger-optic-visors-v1.webp" width="1536" height="1024" style="clip-path:polygon(${capClip});filter:hue-rotate(${hues[outfit.color]}deg)"/>` : '';
  const top = outfit.hat === 'helmet' && ['glove', 'ryan'].includes(outfit.accessory) ? 20 : 12;
  return `<svg class="robot-optic-head" x="61" y="${top}" width="144" height="118" viewBox="${x} ${y} 512 512" preserveAspectRatio="none" overflow="hidden">${image}${tint}</svg>`;
}
export function robotArt(outfit: RobotLook, label: string) {
  const fit = sluggerFit;
  const color = colors[outfit.color];
  const body = fittedOutfit(outfit);
  const layers: [string, Box][] = [
    [outfit.shoulders, fit.shoulders],
    [outfit.chest, fit.chest],
    [outfit.feet, fit.feet],
    [outfit.companion, fit.companion],
  ];
  const decorations = layers.filter(([id]) => id && id !== 'none')
    .map(([id, box]) => placedSpecial(id, box, color)).join('');
  return `<svg viewBox="0 0 260 310" role="img" aria-label="${escape(label)}"><ellipse cx="130" cy="287" rx="81" ry="10" fill="#050c18"/><ellipse cx="130" cy="286" rx="65" ry="7" fill="none" stroke="${color}" opacity=".5"/>${outfit.back === 'cape' ? placedSpecial('cape', fit.back, color) : ''}${body}${opticHead(outfit)}${outfit.hat === 'crown' ? placedSpecial('crown', fit.crown, color) : ''}${outfit.hat === 'headset' ? placedSpecial('headset', fit.headset, color) : ''}${decorations}</svg>`;
}
export function itemArt(id: string, color: string) {
  if (['clean', 'precision'].includes(id)) return `<svg viewBox="1024 ${id === 'precision' ? 620 : 108} 512 352" aria-hidden="true"><image href="assets/robots/slugger-optic-visors-v1.webp" width="1536" height="1024"/></svg>`;
  if (id === 'helmet') return '<svg viewBox="172 0 306 215" aria-hidden="true"><image href="assets/robots/slugger-fitted-helmet-v1.webp" width="1254" height="1254"/></svg>';
  if (id === 'none') return '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="25" fill="none" stroke="#7f91a9" stroke-width="2" stroke-dasharray="5 5"/><path d="M35 50H65" stroke="#7f91a9" stroke-width="3"/></svg>';
  const base = ({ gold: 'home', bonds: 'bat', ichiro: 'bat', ryan: 'glove', flame: 'bat' } as Record<string, string>)[id] || id;
  if (itemCrops[base]) return `<svg viewBox="0 0 140 110" aria-hidden="true">${equippedSprite(id, base === 'bat' ? [57, 3, 26, 102] : [15, 6, 110, 98], color)}</svg>`;
  return `<svg viewBox="0 0 100 100" aria-hidden="true">${specialArt(id, colors[color])}</svg>`;
}
