/**
 * (c) mattik-gh - https://github.com/mattik-gh
 * License: GNU Affero General Public License v3.0
 * Tests of PriceShift by @mattik-gh (not part of the original project shelly-porssisahko by Jussi Isotalo)
 */
/**
 * v11: käyttöliittymän skriptit (dist/statics, pienennetyt) jakavat selaimessa saman globaalin nimiavaruuden.
 *
 * Jos kaksi tiedostoa esittelee saman nimen ylimmällä tasolla (esimerkiksi pienentäjän tekemä var d ja index.html:n
 * let d), selain hylkää jälkimmäisen tiedoston kokonaan ("Identifier 'd' has already been declared") ja sivu on rikki.
 * Jokainen skripti ajetaan samassa kontekstissa throw 0 -lauseella alkaen: selain ja Node tekevät globaalit
 * esittelyt ennen koodin suoritusta, joten ristiriita huomataan ajamatta itse koodia.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const dir = path.join(__dirname, '..', 'dist', 'statics');

/** Sivun <script>-lohkot */
const inline = (file) => [...fs.readFileSync(path.join(dir, file), 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .map((m, i) => [`${file} #${i + 1}`, m[1]]);

test('käyttöliittymän skripteissä ei ole päällekkäisiä globaaleja nimiä (pienennetyt koontitiedostot)', () => {
  //Sama järjestys kuin selaimessa: pääsivu, yhteiset, käännökset, välilehdet
  let parts = inline('index.nozip.html');
  for (const f of ['s', 'en', 'en-config', 'tab-status', 'tab-history', 'tab-config', 'tab-config-ext']) {
    parts.push([`${f}.js`, fs.readFileSync(path.join(dir, `${f}.nozip.js`), 'utf8')]);
  }
  for (const f of ['tab-status', 'tab-history', 'tab-config']) {
    parts.push(...inline(`${f}.nozip.html`));
  }
  assert.ok(parts.length >= 11, 'skriptejä löytyi liian vähän');

  const ctx = vm.createContext({});
  for (const [name, code] of parts) {
    try {
      new vm.Script('throw 0;' + code, { filename: name }).runInContext(ctx);
    } catch (e) {
      if (e !== 0) {
        assert.fail(`${name}: ${e.message}`);
      }
    }
  }
});
