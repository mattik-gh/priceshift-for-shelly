/**
 * (c) mattik-gh - https://github.com/mattik-gh
 * License: GNU Affero General Public License v3.0
 * Tests of PriceShift by @mattik-gh (not part of the original project shelly-porssisahko by Jussi Isotalo)
 */
/**
 * Nord Poolin hintaindeksirajapinnan (DayAheadPriceIndices, resolutionInMinutes=15) vastausten muodostus
 * proxyskriptin testeihin.
 *
 * Rakenne kuten oikeassa vastauksessa (tarkistettu 2.11.2026): otsikkokentät ja multiIndexEntries (yksi rivi
 * jokaiselle 15 minuutin jaksolle, hinta EUR/MWh kahdella desimaalilla). Toimituspäivä on Keski-Euroopan aikaa (CET/CEST).
 */

/** Aikaero UTC:hen [s] annetulla aikavyöhykkeellä annettuna hetkenä (s) */
function tzOffset(ts, timeZone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'
  }).formatToParts(new Date(ts * 1000)).map(p => [p.type, p.value]));
  return (Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) / 1000) - ts;
}

/** Paikallisen päivän alku (s): '2026-10-25' aikavyöhykkeellä */
function dayStart(date, timeZone) {
  const [y, m, d] = date.split('-').map(Number);
  const utc = Date.UTC(y, m - 1, d) / 1000;
  return utc - tzOffset(utc - 12 * 3600, timeZone);
}

/** Seuraava päivä tekstinä */
function nextDate(date) {
  return new Date(Date.parse(date + 'T12:00:00Z') + 86400000).toISOString().substring(0, 10);
}

/** Paikallinen aika tekstinä pp.kk.vvvv hh:mm */
function localText(ts, timeZone) {
  const d = new Date((ts + tzOffset(ts, timeZone)) * 1000);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getUTCDate())}.${p(d.getUTCMonth() + 1)}.${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

/** Oletushinta EUR/MWh jakson alkuhetkelle: vaihtelee tunnin ja vartin mukaan, desimaalit mukana */
function defaultPrice(ts) {
  const h = Math.floor(ts / 3600) % 24;
  return 40 + h * 3.25 + (Math.floor(ts / 900) % 4) * 0.37;
}

/**
 * Vastauksen JSON-teksti toimituspäivälle
 *
 * @param {string} date toimituspäivä (CET) '2026-11-03'
 * @param {string} area hinta-alue
 * @param {function} price hinta EUR/MWh jakson alkuhetkestä (s)
 */
function nordpoolJson(date, area, price = defaultPrice) {
  const start = dayStart(date, 'Europe/Berlin');
  const end = dayStart(nextDate(date), 'Europe/Berlin');
  const iso = (ts) => new Date(ts * 1000).toISOString().replace('.000Z', 'Z');
  const entries = [];

  for (let ts = start; ts < end; ts += 900) {
    entries.push(`{"deliveryStart":"${iso(ts)}","deliveryEnd":"${iso(ts + 900)}","entryPerArea":{"${area}":${price(ts).toFixed(2)}}}`);
  }

  return `{"deliveryDateCET":"${date}","version":3,"updatedAt":"${iso(start - 36000)}","market":"DayAhead","indexNames":["${area}"],`
    + `"currency":"EUR","resolutionInMinutes":15,"areaStates":[{"state":"Final","areas":["${area}"]}],`
    + `"multiIndexEntries":[${entries.join(',')}]}`;
}

/** Tyhjä vastaus: julkaisematon päivä tai tuntematon alue */
function emptyJson(date, area) {
  return `{"deliveryDateCET":"${date}","version":0,"updatedAt":"2026-11-03T13:23:37.2065918Z","market":"DayAhead","indexNames":["${area}"],`
    + `"currency":"EUR","resolutionInMinutes":15,"areaStates":[],"multiIndexEntries":[]}`;
}

/**
 * Käsittelijä simulaattorin net.other-kentään: vastaa Nord Poolin osoitteisiin
 *
 * @param {object} opts
 * @param {function} opts.price hinta EUR/MWh
 * @param {function} opts.published (date) => true, jos päivän hinnat on julkaistu (muuten tyhjä lista kuten Nord Pool)
 * @param {string[]} opts.areas tunnetut alueet (muut: tyhjä lista kuten Nord Poolilla)
 * @param {function} opts.res (url) => vastaus sellaisenaan ({ code, body }) tai null
 */
function nordpoolHandler(opts = {}) {
  return (url) => {
    if (!url.startsWith('https://dataportal-api.nordpoolgroup.com/api/DayAheadPriceIndices?')) {
      return null;
    }
    const q = new URL(url).searchParams;
    const special = opts.res ? opts.res(url) : null;

    if (special) {
      return special;
    }
    //Julkaisematon päivä ja tuntematon alue: 200 ja tyhjä hintalista (tarkistettu oikeasta rajapinnasta 3.11.2026)
    if ((opts.published && !opts.published(q.get('date'))) || (opts.areas && !opts.areas.includes(q.get('indexNames')))) {
      return { code: 200, body: emptyJson(q.get('date'), q.get('indexNames')) };
    }
    return { code: 200, body: nordpoolJson(q.get('date'), q.get('indexNames'), opts.price) };
  };
}

module.exports = { nordpoolJson, nordpoolHandler, dayStart, nextDate, localText, tzOffset, defaultPrice };
