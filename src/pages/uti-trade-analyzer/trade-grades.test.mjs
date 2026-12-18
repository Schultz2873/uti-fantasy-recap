import { test } from 'node:test';
import assert from 'node:assert/strict';
import { marketOffer, ownerImpact, valueGrades } from './trade-grades.ts';

const player = dynastyValue => ({ dynastyValue });
const pick = { assetType: 'draftPick', dynastyValue: 45 };

test('market bands include each upper limit and reverse with the recipient', () => {
  const expected = ['A−/A−','A−/B+','A/B','A/B−','A/C+','A/C','A+/C−','A+/D+','A+/D','A+/D−','A+/F'];
  for (let i=0; i<expected.length; i++) {
    for (const gap of [i*5+.01, i*5+5]) {
      const a = valueGrades(100-gap,100,true);
      const b = valueGrades(100,100-gap,true);
      assert.equal(a.sideA+'/'+a.sideB, expected[i]);
      assert.equal(b.sideB+'/'+b.sideA, expected[i]);
      assert.equal(a.net,-b.net);
    }
  }
  assert.equal(valueGrades(4.75,5,true).sideB,'A−');
});

test('empty, missing and zero coverage remain distinct', () => {
  assert.equal(valueGrades(0,100,false),null);
  assert.equal(valueGrades(0,0,true),null);
  assert.equal(valueGrades(NaN,100,true),null);
  assert.equal(valueGrades(0,100,true).sideB,'F');
  assert.equal(valueGrades(10,10,true).sideA,'A−');
  assert.ok(marketOffer([player(null),player(10)],true).missing);
  assert.ok(marketOffer([pick],false).missing);
  assert.deepEqual(marketOffer([pick],true),{ total:45, slots:0, missing:false });
  assert.deepEqual(marketOffer([player(0)],true),{total:0,slots:1,missing:false});
});

test('Trout for Alvarez and Schlittler uses full prices and separate BTA costs', () => {
  const a = marketOffer([player(45.43)],true);
  const b = marketOffer([player(79.46),player(83.09)],true);
  const g = valueGrades(a.total,b.total,true);
  assert.deepEqual([b.total,g.net,g.sideA,g.sideB],[162.55,117.12,'A+','F']);
  const eligible = new Map([['may',player(28.91)],['wacha',player(null)],['other',player(30)],['pick',pick]]);
  for (const [required,keys] of [[-1,[]],[0,[]],[1,['traded']],[1,['pick']],[1,['wacha']],[2,['may']],[2,['may','may']]]) {
    assert.equal(ownerImpact(g.net,required,keys,eligible),null);
  }
  assert.deepEqual(ownerImpact(g.net,1,['may'],eligible),{cost:28.91,net:88.21});
  assert.deepEqual(ownerImpact(10,2,['may','other'],eligible),{cost:58.91,net:-48.91});
  assert.equal(g.net,117.12);
});