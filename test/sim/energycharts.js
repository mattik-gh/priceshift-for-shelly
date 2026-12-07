/**
 * (c) mattik-gh - https://github.com/mattik-gh
 * License: GNU Affero General Public License v3.0
 * Tests of PriceShift by @mattik-gh (not part of the original project shelly-porssisahko by Jussi Isotalo)
 */
/**
 * Energy-Chartsin hintarajapinnan (https://api.energy-charts.info/price) vastausten muodostus proxyskriptin testeihin (v11).
 *
 * Rakenne kuten oikeassa vastauksessa (tarkistettu 21.11.2026): {license_info, unix_seconds[], price[], unit, deprecated},
 * hinta EUR/MWh. Pyyntö bzn=<alue>&start=<unix>&end=<unix>: jaksot, joiden alku osuu väliin (molemmat päät mukaan).
 * Julkaisematon päivä: 404 "no content available". Rajoitus: 429 ja Retry-After (oikeasti 2 pyyntöä minuutissa).
 */
const { dayStart, nextDate, defaultPrice } = require('./nordpool');

const LICENSE_PRIVATE = 'The data provided herein is for private and internal use only. The utilization of any data, whether in its raw or derived form, for external or commercial purposes is expressly prohibited. Should you require licensing for market-related data, please direct your inquiries to the original data providers, including but not limited to EPEX SPOT SE.';

/** Toimituspäivä (CET) hetkestä (s) */
function cetDate(ts) {
  for (let date = new Date((ts - 86400) * 1000).toISOString().substring(0, 10); ; date = nextDate(date)) {
    if (dayStart(nextDate(date), 'Europe/Berlin') > ts) {
      return date;
    }
  }
}

/**
 * Vastauksen JSON-teksti aikavälille [a, b] (s)
 *
 * @param {number} a alku (s)
 * @param {number} b loppu (s), mukana
 * @param {function} price hinta EUR/MWh jakson alkuhetkestä (s), null = puuttuva hinta
 * @param {number} sl jakson pituus (s)
 */
function energyChartsJson(a, b, price = defaultPrice, sl = 900) {
  const unix = [];
  const prices = [];
  for (let t = a; t <= b; t += sl) {
    unix.push(t);
    const v = price(t);
    prices.push(v === null ? null : Math.round(v * 100) / 100);
  }
  return JSON.stringify({ license_info: LICENSE_PRIVATE, unix_seconds: unix, price: prices, unit: 'EUR / MWh', deprecated: false });
}

/**
 * HTTP-käsittelijä simulaattorin net.other-kenttään
 *
 * @param {object} opts
 * @param {function} opts.price hinta EUR/MWh
 * @param {function} opts.published (date) => true, jos toimituspäivän (CET) hinnat on julkaistu (muuten 404)
 * @param {string[]} opts.areas tunnetut alueet (muut: 400)
 * @param {function} opts.res (url) => vastaus sellaisenaan ({ code, body, headers }) tai null
 * @param {number} opts.sl jakson pituus (s), oletus 900
 */
function energyChartsHandler(opts = {}) {
  return (url) => {
    if (!url.startsWith('https://api.energy-charts.info/price?')) {
      return null;
    }
    const q = new URL(url).searchParams;
    const special = opts.res ? opts.res(url) : null;

    if (special) {
      return special;
    }
    const bzn = q.get('bzn');
    if (opts.areas && !opts.areas.includes(bzn)) {
      return { code: 400, body: `'${bzn}' is not the code for an available bidding zone.` };
    }
    const a = Number(q.get('start'));
    let b = Number(q.get('end'));
    if (opts.published && !opts.published(cetDate(a))) {
      return { code: 404, body: 'no content available' };
    }
    //v11: väli kahdesta CET-päivästä (pääskripti pyytää laitteen paikallista päivää, esim. EET): julkaisemattoman
    //päivän jaksot jäävät pois (vajaa vastaus)
    if (opts.published && !opts.published(cetDate(b))) {
      b = dayStart(cetDate(b), 'Europe/Berlin') - 1;
    }
    return { code: 200, headers: { 'Content-Type': 'application/json' }, body: energyChartsJson(a, b, opts.price, opts.sl || 900) };
  };
}

module.exports = { energyChartsJson, energyChartsHandler, cetDate, LICENSE_PRIVATE };
