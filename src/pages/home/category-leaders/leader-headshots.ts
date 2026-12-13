import { espnHeadshot, mlbHeadshot } from '../../../shared/player-headshot';

// MLBAM and ESPN identities verified against both providers by name and date of birth.
// These alternate URLs cover archived leaders while MLB serves generic current photos.
const verifiedEspnIds = new Map<number, number>([
  [455119, 32903], // Chris Martin
  [489446, 32623], // Kirby Yates
  [547973, 30442], // Aroldis Chapman
  [578428, 30382], // Jose Iglesias
  [592450, 33192], // Aaron Judge
  [621366, 36192], // Ryan Borucki
  [621566, 32767], // Matt Olson
  [623352, 32760], // Josh Hader
  [641329, 40884], // Bryan Baker
  [642207, 33224], // Devin Williams
  [650333, 39572], // Luis Arraez
  [656941, 33712], // Kyle Schwarber
  [660271, 39832], // Shohei Ohtani
  [660670, 36185], // Ronald AcuÃ±a Jr.
  [663728, 41292], // Cal Raleigh
  [664747, 4905920], // Alexis DÃ­az
  [664854, 39909], // Ryan Helsley
  [665742, 36969], // Juan Soto
  [669373, 42409], // Tarik Skubal
  [670280, 38303], // David Bednar
  [670541, 36018], // Yordan Alvarez
  [675911, 4307825], // Spencer Strider
  [676475, 4345070], // Alec Burleson
  [676609, 42135], // JosÃ© Caballero
  [676979, 4297835], // Garrett Crochet
  [680664, 5133392], // Eduardo Valencia
  [682842, 4917865], // Abner Uribe
  [683083, 4728688], // Nasim NuÃ±ez
  [691718, 4717833], // Pete Crow-Armstrong
  [694819, 5080761], // Jacob Misiorowski
  [805299, 5202600], // Brandyn Garcia
]);
const urls = new Map<number, string>();

export function leaderHeadshot(mlbId?: number): string | undefined {
  if (!mlbId) return undefined;
  const cached = urls.get(mlbId);
  if (cached) return cached;
  const espnId = verifiedEspnIds.get(mlbId);
  const url = espnId ? espnHeadshot(espnId) : mlbHeadshot(mlbId, 120);
  urls.set(mlbId, url);
  return url;
}
