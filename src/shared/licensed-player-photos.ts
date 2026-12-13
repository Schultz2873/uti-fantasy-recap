const wikidata = 'https://query.wikidata.org/sparql';
const commons = 'https://commons.wikimedia.org/w/api.php';

export interface LicensedPlayerPhoto {
  url: string;
  source: string;
  title: string;
  artist: string;
  license: string;
  licenseUrl?: string;
}

type Binding = { id: { value: string }; image: { value: string } };
type Metadata = Record<string, { value: string } | undefined>;

interface CommonsFile {
  title: string;
  imageinfo?: {
    thumburl?: string;
    descriptionurl: string;
    extmetadata: Metadata;
  }[];
}

async function get<T>(endpoint: string, params: Record<string, string>): Promise<T> {
  const response = await fetch(endpoint + '?' + new URLSearchParams(params), {
    signal: AbortSignal.timeout(6500),
  });
  if (!response.ok) throw Error('Photo metadata is temporarily unavailable');
  return response.json() as Promise<T>;
}

function fileTitle(value: string) {
  const url = new URL(value);
  const prefix = '/wiki/Special:FilePath/';
  if (url.hostname !== 'commons.wikimedia.org' || !url.pathname.startsWith(prefix)) return '';
  return 'File:' + decodeURIComponent(url.pathname.slice(prefix.length)).replaceAll('_', ' ');
}

function commonsPhoto(page: CommonsFile, text: (markup: string) => string): LicensedPlayerPhoto | undefined {
  const info = page.imageinfo?.[0];
  if (!info?.thumburl) return;
  const url = new URL(info.thumburl);
  const source = new URL(info.descriptionurl);
  if (url.protocol !== 'https:' || !['upload.wikimedia.org', 'thumb.wikimedia.org'].includes(url.hostname) ||
      source.protocol !== 'https:' || source.hostname !== 'commons.wikimedia.org') return;
  const meta = info.extmetadata;
  if (!meta) return;
  const license = meta['LicenseShortName']?.value ?? '';
  const creativeCommons = /^CC (?:BY(?:-SA)?|0)(?: [\d.]+)?$/i.test(license);
  const rawLicenseUrl = meta['LicenseUrl']?.value;
  const licenseUrl = rawLicenseUrl?.replace(/^http:/, 'https:');
  if (creativeCommons && !licenseUrl?.startsWith('https://creativecommons.org/')) return;
  if (!creativeCommons && !/^public domain$/i.test(license)) return;
  if (meta['Restrictions']?.value?.trim()) return;
  const artist = text(meta['Attribution']?.value || meta['Artist']?.value || '');
  if (!artist) return;
  url.search = '';
  return { url: url.href, source: source.href, artist, license, licenseUrl: creativeCommons ? licenseUrl : undefined,
    title: page.title.replace(/^File:/, '') };
}

export async function findLicensedPlayerPhotos(
  ids: readonly number[], text: (markup: string) => string,
): Promise<Map<number, LicensedPlayerPhoto>> {
  const requested = new Set(ids.filter(id => Number.isSafeInteger(id) && id > 0));
  if (!requested.size) return new Map();
  const values = [...requested].map(id => JSON.stringify(String(id))).join(' ');
  const query = `SELECT DISTINCT ?id ?image WHERE {
    VALUES ?id { ${values} }
    ?person wdt:P3541 ?id ; wdt:P18 ?image .
  } ORDER BY ?id ?image`;
  const wikidataRows = await get<{ results: { bindings: Binding[] } }>(wikidata, { query, format: 'json' });
  const files = new Map<number, Set<string>>();
  for (const row of wikidataRows.results.bindings) {
    const id = Number(row.id.value);
    const file = fileTitle(row.image.value);
    if (!requested.has(id) || !file) continue;
    if (!files.has(id)) files.set(id, new Set());
    files.get(id)?.add(file);
  }
  const titles = [...new Set([...files.values()].flatMap(names => [...names]))];
  const licensed = new Map<string, LicensedPlayerPhoto>();
  for (let index = 0; index < titles.length; index += 24) {
    const result = await get<{ query?: { pages: CommonsFile[] } }>(commons, {
      action: 'query', titles: titles.slice(index, index + 24).join('|'),
      prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '120',
      iiextmetadatafilter: 'Artist|Attribution|LicenseShortName|LicenseUrl|Restrictions',
      format: 'json', formatversion: '2', origin: '*',
    });
    for (const page of result.query?.pages ?? []) {
      const photo = commonsPhoto(page, text);
      if (photo) licensed.set(page.title, photo);
    }
  }
  const photos = new Map<number, LicensedPlayerPhoto>();
  for (const [id, names] of files) {
    for (const name of names) {
      const photo = licensed.get(name);
      if (!photo) continue;
      photos.set(id, photo);
      break;
    }
  }
  return photos;
}

