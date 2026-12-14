/**
 * PriceShift - transfer fee script
 *
 * Sets the transfer fees of PriceShift (the main script): the day fee and the fee for other times, and when the day fee applies
 * (days of the week, hours and season). Tariffs 1-8 are also options of the settings page. Use this script for other
 * days, hours or season (TARIFF 99), or when the settings page can't be used (e.g. remotely). Other settings are kept.
 *
 * 1. Install this script as a script of its own beside the main script (keep the main script running).
 *    The main script must have been started at least once, so that the settings exist.
 * 2. Select your tariff (TARIFF) and set the fees (DAY_FEE and NIGHT_FEE). If no tariff fits, select 99 and
 *    set your own values in CUSTOM.
 * 3. Save and start the script. It stops by itself when it is done (see the log below the code).
 *
 * The changes take effect at once. The settings page shows the days and hours after the fees.
 * Public holidays are not taken into account (a holiday on a weekday has the fee of a weekday).
 */

/** Number of the main script (Scripts page of the Shelly, usually 1) */
let MAIN_SCRIPT_NUMBER = 1;

/** Fees [c/kWh] as on the settings page, e.g. 4.5. null = the current fee is kept
 *  NIGHT_FEE = the fee for other times ("other times" on the settings page, the name is from earlier versions) */
let DAY_FEE = null;
let NIGHT_FEE = null;

/**
 * Own fees of the other days (the days without the day fee, e.g. the weekend) [c/kWh]: the day fee during the same hours,
 * the other-time fee at other times. null = not in use: the other days have the other-time fee all day (as without these).
 * Give both or neither. The settings page shows them after the fees
 */
let OTHER_DAYS_DAY_FEE = null;
let OTHER_DAYS_NIGHT_FEE = null;

/**
 * Tariff - when the day fee applies (otherwise the other-time fee). null = not selected yet (nothing is changed):
 *  1 = every day 06-22
 *  2 = every day 07-22 (Finnish aikasiirto)
 *      Single rate, the same fee all day: select 2 and give the same fee to DAY_FEE and NIGHT_FEE
 *  3 = weekdays (Mon-Fri) 06-22, the weekend has the other-time fee
 *  4 = weekdays (Mon-Fri) 07-22, the weekend has the other-time fee
 *  5 = weekdays (Mon-Fri) 07-23, the weekend has the other-time fee
 *  6 = weekdays (Mon-Fri) 07-23 in winter time, 08-24 in summer time, the weekend has the other-time fee
 *  7 = winter season 1 Nov - 31 Mar, weekdays (Mon-Fri) 06-22, otherwise the other-time fee
 *  8 = winter season 1 Nov - 31 Mar, Mon-Sat 07-22, otherwise the other-time fee (Finnish kausisiirto)
 *  99 = own values (CUSTOM below)
 */
let TARIFF = null;

/** Own values (TARIFF = 99) */
let CUSTOM = {
  /** Days of the day fee: Monday, Tuesday, Wednesday, Thursday, Friday, Saturday, Sunday (1 = day fee, 0 = other-time fee all day) */
  days: [1, 1, 1, 1, 1, 0, 0],

  /** Hours of the day fee: from start to end (7 and 22 = 07-22, end at most 24) */
  start: 7,
  end: 22,

  /** Hours in winter time [0/1]:
   * 1 = the network company keeps the times of its tariff in winter time (standard time) all year,
   *     so in summer time the day fee is one hour later in the clock (07-23 -> 08-24).
   * 0 = the hours follow the clock all year */
  winterTime: 0,

  /** Season [0/1]: 1 = the day fee only from seasonStart to seasonEnd (also over the turn of the year), 0 = all year */
  season: 0,

  /** First and last day of the season:
   * day first: e.g. '1.11.' and '31.3.' (1 Nov - 31 Mar, a common winter season) */
  seasonStart: '1.11.',
  seasonEnd: '31.3.',
};


/////////////////////////////////////////////////////////////////////////////
/////////////////////////////////////////////////////////////////////////////
/// Code - no need to change anything below
/////////////////////////////////////////////////////////////////////////////
/**
 * Tariffs 1-8 by their number: [season (tt), days of the day fee as bits (wd), start, end]
 * The numbers are kept between versions (a saved script keeps its meaning): a new tariff gets the next free number.
 * 0 is reserved (single rate, if it is added to the settings page later)
 * wd: bit 0 = Sunday, bit 1 = Monday... bit 6 = Saturday, bit 7 = hours in winter time (see wd in the main script)
 */
let TARIFFS = [
  null,
  [0, 127, 6, 22],
  [0, 127, 7, 22],
  [0, 62, 6, 22],
  [0, 62, 7, 22],
  [0, 62, 7, 23],
  [0, 190, 7, 23],
  [1, 62, 6, 22],
  [1, 126, 7, 22]
];

//The settings are in KVS as a list of values in a fixed order, without the names of the settings.
//The first value is the version of the format. Texts are written with ' instead of ".
//  common:  [1,g,vat,day,night,names,cnt,hist,tt,ss,se,ds,de,th,wd,dw,nw,cur]
//The same functions as in the main script (test/config-script.test.js compares them)
function pack(inst, c) {
  let m = c.m2;

  return swapQ(JSON.stringify(inst < 0
    ? [1, c.g, c.vat, c.day, c.night, c.names, c.cnt, c.hist, c.tt, c.ss, c.se, c.ds, c.de, c.th, c.wd, c.dw, c.nw, c.cur]
    : [1, c.en, c.mode, [c.m0.c], [c.m1.l], [m.p, m.c, m.l, m.s, m.m, m.ps, m.pe, m.ps2, m.pe2, m.c2, m.s2], c.b, c.e, c.o, c.f, c.fc, c.i, c.m, c.oc, c.q]));
}

function unpack(inst, value) {
  let a = JSON.parse(swapQ(value));

  if (inst < 0) {
    return { g: a[1], vat: a[2], day: a[3], night: a[4], names: a[5], cnt: a[6], hist: a[7], tt: a[8], ss: a[9], se: a[10], ds: a[11], de: a[12], th: a[13], wd: a[14], dw: a[15], nw: a[16], cur: a[17] };
  }

  let m = a[5] || [];

  return {
    en: a[1], mode: a[2], m0: { c: (a[3] || [])[0] }, m1: { l: (a[4] || [])[0] },
    m2: { p: m[0], c: m[1], l: m[2], s: m[3], m: m[4], ps: m[5], pe: m[6], ps2: m[7], pe2: m[8], c2: m[9], s2: m[10] },
    b: a[6], e: a[7], o: a[8], f: a[9], fc: a[10], i: a[11], m: a[12], oc: a[13], q: a[14]
  };
}

//Swaps the characters " and '
function swapQ(str) {
  let a = str.split("\"");
  let res = "";

  for (let i = 0; i < a.length; i++) {
    let b = a[i].split("'");

    for (let j = 0; j < b.length; j++) {
      res += (j ? "\"" : "") + b[j];
    }

    if (i < a.length - 1) {
      res += "'";
    }
  }

  return res;
}

function stop() {
  Shelly.call("Script.Stop", { id: Shelly.getCurrentScriptId() }, function () { });
}

/** A valid day of the season: month * 100 + day */
function validDay(v) {
  return v % 1 == 0 && v >= 101 && v <= 1231 && v % 100 >= 1 && v % 100 <= 31;
}

/**
 * Day of the season as month * 100 + day (as in the main script), -1 = not valid
 * A text is read day first ('1.11.', also with / - or a space, the last dot optional), a number as month * 100 + day (1101)
 * Note: without a regular expression (characters one by one)
 */
function seasonDay(v) {
  if (typeof v === "number") {
    return validDay(v) ? v : -1;
  }
  if (typeof v !== "string") {
    return -1;
  }
  let n = [];
  let d = "";
  v = v + ".";
  for (let i = 0; i < v.length; i++) {
    let c = v.charAt(i);
    if (c >= "0" && c <= "9") {
      d = d + c;
    } else if (".-/ ".indexOf(c) >= 0) {
      if (d !== "") {
        n.push(Number(d));
        d = "";
      }
    } else {
      return -1;
    }
  }
  if (n.length !== 2 || n[1] < 1 || n[1] > 12) {
    return -1;
  }
  return validDay(n[1] * 100 + n[0]) ? n[1] * 100 + n[0] : -1;
}

/** A valid fee: null (kept) or a number */
function validFee(v) {
  return v === null || (typeof v === "number" && v > -1000 && v < 1000);
}

/**
 * The settings from TARIFF and CUSTOM: [tt, wd, ds, de, ss, se], or an error message (text)
 */
function settings() {
  if (!validFee(DAY_FEE) || !validFee(NIGHT_FEE)) {
    return "DAY_FEE and NIGHT_FEE must be numbers (or null)";
  }

  if (!validFee(OTHER_DAYS_DAY_FEE) || !validFee(OTHER_DAYS_NIGHT_FEE) || (OTHER_DAYS_DAY_FEE === null) != (OTHER_DAYS_NIGHT_FEE === null)) {
    return "OTHER_DAYS_DAY_FEE and OTHER_DAYS_NIGHT_FEE must be both numbers or both null";
  }

  //Note: null first - in a comparison null is 0 (null >= 0 is true)
  if (TARIFF === null) {
    return "select your tariff in TARIFF (see the list at the top)";
  }

  if (typeof TARIFF === "number" && TARIFF >= 1 && TARIFF < TARIFFS.length && TARIFF % 1 == 0) {
    let t = TARIFFS[TARIFF];
    return [t[0], t[1], t[2], t[3], 1101, 331];
  }

  if (TARIFF !== 99) {
    return "TARIFF must be 1-" + (TARIFFS.length - 1) + " or 99";
  }

  let c = CUSTOM;
  //Days Monday...Sunday -> bits 1...6 and 0 (as Date.getDay()), bit 7 = hours in winter time
  let wd = c.winterTime ? 128 : 0;

  if (typeof c.days !== "object" || c.days.length !== 7) {
    return "CUSTOM.days must have 7 values (Monday...Sunday)";
  }

  for (let i = 0; i < 7; i++) {
    if (c.days[i]) {
      wd = wd | (1 << ((i + 1) % 7));
    }
  }

  if (!(c.start % 1 == 0 && c.end % 1 == 0 && c.start >= 0 && c.start < c.end && c.end <= 24)) {
    return "CUSTOM.start and end must be hours 0-24, start before end";
  }

  let ss = seasonDay(c.seasonStart);
  let se = seasonDay(c.seasonEnd);

  if (ss < 0 || se < 0) {
    return "CUSTOM.seasonStart and seasonEnd must be days, day first, e.g. '1.11.'";
  }

  return [c.season ? 1 : 0, wd, c.start, c.end, ss, se];
}

function requestReload() {
  let req = {
    url: "http://localhost/script/" + MAIN_SCRIPT_NUMBER + "?r=r",
    timeout: 5,
    ssl_ca: "*"
  };

  Shelly.call("HTTP.GET", req, function (res, err, msg) {
    if (!err) {
      console.log("Config changed");
    } else {
      console.log("Error:", err, msg);
    }

    stop();
  });
}

function setFees() {
  let s = settings();

  if (typeof s === "string") {
    console.log("Error: " + s + " - nothing changed");
    stop();
    return;
  }

  Shelly.call("KVS.Get", { key: "priceshift" }, function (res, err, msg) {
    if (!res) {
      console.log("Error: no settings - start the main script first");
      stop();
      return;
    }

    let c = unpack(-1, res.value);
    console.log("Active settings:", JSON.stringify(c));

    c.tt = s[0];
    c.wd = s[1];
    c.ds = s[2];
    c.de = s[3];
    c.ss = s[4];
    c.se = s[5];

    if (DAY_FEE !== null) {
      c.day = DAY_FEE;
    }
    if (NIGHT_FEE !== null) {
      c.night = NIGHT_FEE;
    }
    //Fees of the other days: null = not in use
    c.dw = OTHER_DAYS_DAY_FEE;
    c.nw = OTHER_DAYS_NIGHT_FEE;

    Shelly.call("KVS.Set", { key: "priceshift", value: pack(-1, c) }, function (res, err, msg) {
      if (err) {
        console.log("Error updating config:", err, msg);
        stop();
        return;
      }

      console.log("Config changed:", JSON.stringify(c));
      Timer.set(500, false, requestReload);
    });
  });
}

setFees();

//-------------------------------------
// NOTE: the settings are at the top
//-------------------------------------
//end