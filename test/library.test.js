/**
 * (c) mattik-gh - https://github.com/mattik-gh
 * License: GNU Affero General Public License v3.0
 * Tests of PriceShift by @mattik-gh (not part of the original project shelly-porssisahko by Jussi Isotalo)
 */
/**
 * Shellyn Library-luettelo (shelly-library.json): Shellyn käyttöliittymä hakee luettelon annetusta osoitteesta ja
 * muodostaa skriptin osoitteen luettelon kansiosta ja kentästä fname. Luettelo on repon juuressa, joten fname on polku
 * repon juuresta. Mukana kaikki Shellyyn asennettavat jaettavat skriptit, ei ENTSO-E-proxya (ei toimi Shellyssä) eikä
 * yhteensopivuusversiota priceshift-1-instance-no-history.js (ei suositella, tiedosto jää dist/addons-kansioon).
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
//Yhteensopivuusversio, jota ei suositella: ei kirjastossa
const NOT_LISTED = 'priceshift-1-instance-no-history.js';
const list = JSON.parse(fs.readFileSync(path.join(ROOT, 'shelly-library.json'), 'utf8'));

describe('Shellyn Library-luettelo (shelly-library.json)', () => {
  test('taulukko, jokaisella kohdalla fname, title ja description tekstinä', () => {
    assert.ok(Array.isArray(list) && list.length > 0);
    for (const e of list) {
      assert.deepEqual(Object.keys(e).sort(), ['description', 'fname', 'title']);
      for (const k of ['fname', 'title', 'description']) {
        assert.equal(typeof e[k], 'string');
        assert.ok(e[k].length > 0, k);
      }
    }
  });

  test('jokainen fname on olemassa oleva tiedosto, eikä sama tiedosto toistu', () => {
    for (const e of list) {
      assert.ok(fs.existsSync(path.join(ROOT, e.fname)), e.fname);
    }
    assert.equal(new Set(list.map(e => e.fname)).size, list.length);
  });

  test('ensimmäisenä pääskripti, mukana lisäosaversiot (ei yhteensopivuusversiota) ja työkalut sekä Shellyssä toimivat proxyt', () => {
    assert.equal(list[0].fname, 'dist/priceshift.js');
    const want = ['addons', 'tools'].flatMap(d => fs.readdirSync(path.join(ROOT, 'dist', d))
      .filter(f => f.endsWith('.js') && f !== NOT_LISTED).map(f => `dist/${d}/${f}`))
      .concat(['dist/proxy/proxy-nordpool.js', 'dist/proxy/proxy-energycharts.js']);
    const got = list.map(e => e.fname);
    for (const f of want) {
      assert.ok(got.includes(f), f);
    }
    assert.equal(got.length, want.length + 1);
    assert.ok(!got.includes('dist/proxy/proxy-entso.js'), 'ENTSO-E-proxy ei toimi Shellyssä');
    assert.ok(!got.includes('dist/addons/' + NOT_LISTED), 'yhteensopivuusversiota ei tarjota kirjastossa');
  });
});
