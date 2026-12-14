/**
 * (c) mattik-gh - https://github.com/mattik-gh
 * License: GNU Affero General Public License v3.0
 * Tests of PriceShift by @mattik-gh (not part of the original project shelly-porssisahko by Jussi Isotalo)
 */
/**
 * Käyttöliittymän yhteiset funktiot (t, tr, dur, pad2, drawChart, maskNum, msg, n, limit, canon) tiedostosta src/statics/s.js testien käyttöön.
 * Funktiot otetaan lähdekoodista sellaisinaan (kommenttien shared-start ja shared-end väli).
 * v11: siirtomaksu feeAt tiedostosta src/statics/tab-status.html (sivu määrittelee sen globaaliksi, koska s.js on täynnä).
 *
 * Käyttö: vm.createContext({ ...uiShared(), ... }) tai englanniksi uiShared('en')
 */
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.join(__dirname, '..', '..', 'src', 'statics');

/** Lukee käännökset tiedostoista en.js ja en-config.js (asetussivun tekstit) */
function translations() {
  return new Function(`let TR; ${fs.readFileSync(path.join(DIR, 'en.js'), 'utf8')}; ${fs.readFileSync(path.join(DIR, 'en-config.js'), 'utf8')}; return TR;`)();
}

function uiShared(lang = 'fi', doc = {}) {
  const source = fs.readFileSync(path.join(DIR, 's.js'), 'utf8');
  const match = /\/\* shared-start[\s\S]*?\/\* shared-end \*\//.exec(source);

  if (!match) {
    throw new Error('s.js: yhteistä osaa ei löydy');
  }

  const LANG = lang;
  const TR = lang == 'en' ? translations() : {};

  return { LANG, TR, ...new Function('LANG', 'TR', 'doc', `${match[0]}; return { t, tr, dur, pad2, drawChart, maskNum, msg, n, limit, canon, FX, CU, pr };`)(LANG, TR, doc), feeAt: feeAt(), ...currency() };
}

/** Siirtomaksu ajan mukaan (feeAt) tiedostosta tab-status.html sellaisenaan */
function feeAt() {
  const html = fs.readFileSync(path.join(DIR, 'tab-status.html'), 'utf8');
  const match = /window\.feeAt = (\(c, d\) => \{[\s\S]*?\n  \});/.exec(html);

  if (!match) {
    throw new Error('tab-status.html: feeAt ei löydy');
  }
  return new Function(`return ${match[1]}`)();
}

/**
 * valuutta: asetussivun valuuttafunktiot (lc, curOpt, curChg) tiedostosta index.html sellaisinaan (currency-start ... currency-end).
 * Kurssi FX = 1 (asetukset euroina). fetch, document, n, msg ja t annetaan testistä.
 */
function currency(env = {}) {
  const html = fs.readFileSync(path.join(DIR, 'index.html'), 'utf8');
  const match = /\/\* currency-start[\s\S]*?\/\* currency-end \*\//.exec(html);

  if (!match) {
    throw new Error('index.html: valuuttafunktioita ei löydy');
  }
  let CU = 'c/kWh';
  return new Function('FX', 'CU', 'fetch', 'document', 'n', 'msg', 't', `${match[0]}; return { lc, curOpt, curChg, nines, curSet, cuOf, curQ };`)(
    1, CU, env.fetch, env.document || { querySelector: () => null, querySelectorAll: () => [] }, env.n || Number, env.msg || (() => { }), env.t || (x => x));
}

module.exports = { uiShared, translations, currency };
