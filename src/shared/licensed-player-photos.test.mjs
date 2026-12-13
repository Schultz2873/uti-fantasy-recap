import assert from 'node:assert/strict';
import test from 'node:test';
import { findLicensedPlayerPhotos } from './licensed-player-photos.ts';

test('finds arbitrary exact MLB IDs and only returns Commons photos with valid attribution', async t => {
  const binding = (id, name) => ({ id: { value: String(id) },
    image: { value: 'http://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(name) } });
  const file = (name, license, author = 'Photographer', restrictions = '') => ({
    title: 'File:' + name, imageinfo: [{
      thumburl: 'https://thumb.wikimedia.org/photo.jpg?utm_source=commons',
      descriptionurl: 'https://commons.wikimedia.org/wiki/File:' + name,
      extmetadata: {
        Artist: { value: author }, LicenseShortName: { value: license },
        LicenseUrl: { value: 'https://creativecommons.org/licenses/by/4.0/' },
        Restrictions: { value: restrictions },
      },
    }],
  });
  const lookup = t.mock.method(globalThis, 'fetch', async url => {
    const request = new URL(url);
    if (request.hostname === 'query.wikidata.org') {
      assert.match(request.searchParams.get('query'), /wdt:P3541/);
      return Response.json({ results: { bindings: [
        binding(801001, 'Good.jpg'), binding(801002, 'Nonfree.jpg'),
        binding(801003, 'Restricted.jpg'), binding(801004, 'Noncredited.jpg'),
        binding(999999, 'Unrequested.jpg'),
      ] } });
    }
    assert.equal(request.searchParams.get('origin'), '*');
    assert.doesNotMatch(request.searchParams.get('titles'), /Unrequested/);
    return Response.json({ query: { pages: [
      file('Good.jpg', 'CC BY 4.0'), file('Nonfree.jpg', 'CC BY-NC 4.0'),
      file('Restricted.jpg', 'CC BY 4.0', 'Photographer', 'Restriction'),
      file('Noncredited.jpg', 'CC BY 4.0', ''),
    ] } });
  });
  assert.equal((await findLicensedPlayerPhotos([0, -1, 1.5], text => text)).size, 0);
  const result = await findLicensedPlayerPhotos([801001, 801002, 801003, 801004, 801001], text => text);
  assert.deepEqual([...result.keys()], [801001]);
  assert.equal(result.get(801001).url, 'https://thumb.wikimedia.org/photo.jpg');
  assert.equal(result.get(801001).artist, 'Photographer');
  assert.equal(result.get(801001).licenseUrl, 'https://creativecommons.org/licenses/by/4.0/');
  assert.equal(lookup.mock.callCount(), 2);
});

