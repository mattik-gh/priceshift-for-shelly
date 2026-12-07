# Unpacking the prices and the history in an external program

Suomeksi: [unpack.fi.md](unpack.fi.md)

In PriceShift, the prices and the history are returned by the HTTP interface as packed base64 strings: the prices in the field `p` of the status (`?r=s`), the history with its own request (`?r=h`). Version 3.4.0 returned them as arrays. The reason for the change is the memory of the device: the 15-minute prices of two days would not fit into the memory of the device as arrays, and the device cannot build an unpacked answer without the page load taking the memory to the edge of running out (see [vertailu-3.4.0.md](vertailu-3.4.0.md), in Finnish).

Below are ready functions with which an external program can unpack the packed 15-minute prices to rows `[time, price]` and, if needed, count 30- or 60-minute averages of them. The 60-minute averages are the same as the format of version 3.4.0. The history has a function of its own. The code is JavaScript and works as it is in a browser and in Node.js. The same functions are easy to write in other languages too.

The functions are tested automatically against the script (`test/unpack-doc.test.js`), so they stay consistent with the script's own calculation.

## Packed formats

**Prices** (`p[0]` today, `p[1]` tomorrow): 3 bytes for each price period, the integer `byte0 << 16 | byte1 << 8 | byte2` minus 8 388 608. The number is the spot price without taxes in the unit 0.01 EUR/MWh (= 0.001 c/kWh). The start of the period is `s.p[n].st` (Unix timestamp) and the length `s.p[n].sl` in seconds (900 = 15 min). VAT is added to the price only if the price is positive. The transfer fee is added by the common settings: VAT `c.vat`, day fee `c.day` and other-time fee `c.night`, hours of the day fee `c.ds`-`c.de`, transfer product and season `c.tt`, `c.ss` and `c.se`, days of the week `c.wd` and the fees of the other days `c.dw` and `c.nw`. Without these settings the day fee applies every day 07-22 as in version 3.4.0.

**History** (`?r=h`): 4 bytes for each row. The first three bytes are the minutes from 8.6.2019 (26 000 000 minutes from the start of Unix time), bit 4 of the fourth byte is the control (1 = on) and the lowest four bits the number of the state (the same as `si.st`). If the row was written before the device got the clock time, the minute field has the minutes from the start of the device (under 100 000), and the time is not known.

**Packed answer of the price proxy** (`f=p`, see [proxy/README.md](../proxy/README.md#interface-own-proxy)): `1;<clock of the proxy>;<source and area>;<time when fetched from the source>;<start>;<length of a period>;<prices base64>`. The prices are in the same format as above, so they are unpacked with the same function when the fields are given to it (see Use).

## Functions

```js
/**
 * Unpacks the prices of one day to rows [epoch, price] - one row for each price slot (15 min).
 * Price is c/kWh with VAT and transfer fee, as in version 3.4.0 (which had one row for each hour).
 *
 * @param {string} packed state.p[0] or state.p[1] (base64)
 * @param {number} start state.s.p[n].st - start time of the day (epoch, seconds)
 * @param {number} slot state.s.p[n].sl - length of one slot (seconds, 900 = 15 min)
 * @param {number} vat state.c.vat - VAT [%] (added only to positive prices)
 * @param {number} day state.c.day - day transfer fee [c/kWh]
 * @param {number} night state.c.night - night transfer fee [c/kWh]
 * @param {object} [c] state.c - transfer product and its days and hours (tt, ss, se, ds, de, wd; not in version 3.4.0,
 *   wd not in version 10.0.0, dw and nw new in version 11).
 *   Without it: day fee every day 07-22, as in version 3.4.0
 * @returns {Array<[number, number]>} rows [epoch, price c/kWh]
 */
function unpackPrices(packed, start, slot, vat, day, night, c = {}) {
  const tt = c.tt ?? 0, ss = c.ss ?? 1101, se = c.se ?? 331, ds = c.ds ?? 7, de = c.de ?? 22;
  // Days of the week of the day fee as bits (bit 0 = Sunday ... bit 6 = Saturday, as Date.getDay()).
  // Without it (version 10.0.0): seasonal transfer Monday...Saturday, time-of-day transfer every day.
  // Bit 7: ds and de are hours in winter time, in summer time one hour later in the clock
  const wd = c.wd ?? (tt ? 126 : 127);
  // Own day and other-time fees of the other days (not in wd), if they are set (null or missing = the other-time fee all day)
  const dw = c.dw ?? null, nw = c.nw ?? null;

  const raw = atob(packed);
  const rows = [];

  for (let i = 0; i < raw.length; i += 3) {
    // Raw price [0.01 EUR/MWh] -> EUR/MWh -> c/kWh
    const price = ((raw.charCodeAt(i) << 16 | raw.charCodeAt(i + 1) << 8 | raw.charCodeAt(i + 2)) - 8388608) / 100 / 10;
    const epoch = start + (i / 3) * slot;
    const date = new Date(epoch * 1000);
    // Summer time: the UTC offset is larger than in January (time zone of this computer = time zone of the device)
    const hour = date.getHours() - (wd > 127 && date.getTimezoneOffset() < new Date(date.getFullYear(), 0).getTimezoneOffset() ? 1 : 0);
    // Seasonal transfer (tt 1): day fee only in the season (ss...se as month * 100 + day, also over the turn of the year).
    // Time-of-day transfer (tt 0): all year. Both: only on the days of wd
    const md = (date.getMonth() + 1) * 100 + date.getDate();
    const season = ss <= se ? md >= ss && md <= se : md >= ss || md <= se;
    const other = (wd >> date.getDay() & 1) == 0 && nw !== null;
    const dayFee = (!tt || season) && ((wd >> date.getDay() & 1) == 1 || other);
    const fee = (dayFee && hour >= ds && hour < de) ? (other ? dw : day) : (other ? nw : night);

    rows.push([epoch, price * (100 + (price > 0 ? vat : 0)) / 100 + fee]);
  }
  return rows;
}

/**
 * Averages of the rows returned by unpackPrices() for longer periods.
 * With 3600 (the default) the result has the same format and row count as in version 3.4.0 (one row for each hour);
 * with 1800 the result has 30 minute averages, as the script uses with the 30 min price resolution.
 * The last period of the day may be incomplete (clock change days); its average uses the slots it has.
 *
 * @param {Array<[number, number]>} rows rows from unpackPrices()
 * @param {number} unit length of the period in seconds: 3600 = hour (default), 1800 = 30 min
 * @returns {Array<[number, number]>} rows [epoch of the period, average price c/kWh]
 */
function averageRows(rows, unit = 3600) {
  const periods = [];

  for (const [epoch, price] of rows) {
    const start = Math.floor(epoch / unit) * unit;
    const last = periods[periods.length - 1];

    if (last && last[0] === start) {
      last[1] += price;
      last[2]++;
    } else {
      periods.push([start, price, 1]);
    }
  }
  return periods.map(p => [p[0], p[1] / p[2]]);
}

/**
 * Unpacks the history to rows [epoch, cmd, state] as in version 3.4.0 (oldest first).
 * Time is in minutes, so epoch is a full minute. Epoch is 0 if the row was written before the device had the clock time.
 *
 * @param {string} packed response of ?r=h (base64)
 * @returns {Array<[number, number, number]>} rows [epoch, cmd 0/1, state number]
 */
function unpackHistory(packed) {
  const raw = atob(packed);
  const rows = [];

  for (let i = 0; i < raw.length; i += 4) {
    const minutes = raw.charCodeAt(i) << 16 | raw.charCodeAt(i + 1) << 8 | raw.charCodeAt(i + 2);
    const epoch = minutes < 100000 ? 0 : (minutes + 26000000) * 60;

    rows.push([epoch, raw.charCodeAt(i + 3) >> 4 & 1, raw.charCodeAt(i + 3) & 15]);
  }
  return rows;
}
```

## Use

```js
const base = "http://192.168.1.50/script/1";
const state = await (await fetch(`${base}?r=s&i=0`)).json();

// Today's prices for each 15 min slot, as hourly rows like in version 3.4.0, and as 30 minute averages
const today = unpackPrices(state.p[0], state.s.p[0].st, state.s.p[0].sl, state.c.vat, state.c.day, state.c.night, state.c);
const todayHourly = averageRows(today);
const todayHalfHours = averageRows(today, 1800);

// Tomorrow's prices (empty until they have been fetched, after 15:00)
const tomorrow = state.p[1] ? unpackPrices(state.p[1], state.s.p[1].st, state.s.p[1].sl, state.c.vat, state.c.day, state.c.night, state.c) : [];

// History of control #1
const history = unpackHistory(await (await fetch(`${base}?r=h&i=0`)).text());

// Packed answer of the price proxy (f=p): the fields of the answer are given to the same function
const f = (await (await fetch("http://192.168.1.50:8780/prices?f=p&start=2026-11-01T00:00:00%2b02:00&end=2026-11-01T23:59:59%2b02:00&k=abcd-efgh-ijkm")).text()).split(";");
const proxyPrices = unpackPrices(f[6], Number(f[4]), Number(f[5]), state.c.vat, state.c.day, state.c.night, state.c);
```

Notes:

- The prices are accurate to 0.001 c/kWh before adding VAT and the transfer fee. Version 3.4.0 gave the full decimals, so the results may differ in the fourth decimal.
- The hourly and 30-minute averages are counted from the prices of the periods with VAT and transfer fee, exactly as the script does when it controls with the hour and 30-minute resolution.
- The times of the history are accurate to a minute. In version 3.4.0 they were accurate to a second.
- The device answers with code 503 if the script is just running the logic. Then try again after a moment.
