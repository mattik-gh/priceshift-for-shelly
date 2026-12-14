/**
 * PriceShift - settings script
 *
 * Changes the settings of PriceShift (the main script) in the memory (KVS) of the Shelly, for example remotely
 * without the web page of the device. Only the settings that you take into use are changed, the others are kept.
 *
 * 1. Install this script as a script of its own beside the main script (keep the main script running).
 *    The main script must have been started at least once, so that the settings exist.
 * 2. Take into use the settings you want to change: remove // from the start of the line and change the value.
 * 3. Save and start the script. It stops by itself when it is done (see the log below the code).
 *
 * The changes take effect at once. Transfer fees and when the day fee applies: use priceshift-kvs-transfer-fees.js
 */

/** Number of the main script (Scripts page of the Shelly, usually 1) */
let MAIN_SCRIPT_NUMBER = 1;

/** Control (1-4) whose settings are changed in CONTROL_SETTINGS below */
let CONTROL = 1;

//-------------------------------------
// Common settings
//-------------------------------------
let COMMON_SETTINGS = {
  /** Price source: 'fi', 'ee', 'lv' or 'lt' (Elering), 'ec:<area>' (Energy-Charts, e.g. 'ec:SE3') or 'px' (own proxy) */
  //g: 'fi',

  /** VAT added to the spot price [%] */
  //vat: 25.5,

  /** Names of the controls (the whole list is replaced) */
  //names: ['Water heater', 'Floor heating'],

  /** Number of controls in use (1-4) */
  //cnt: 1,

  /** Total number of history rows (0, 24, 48, 72 or 96), divided between the controls in use */
  //hist: 24,

  /** Currency of the transfer fees and price limits: 'EUR', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'HUF', 'RON' or 'CHF' (the values are in that currency).
   *  Any other value is saved as 'EUR' */
  //cur: 'EUR',
};

//-------------------------------------
// Settings of the control CONTROL
//-------------------------------------
let CONTROL_SETTINGS = {
  /** Enabled [0/1] */
  //en: 0,

  /** Mode: 0 = manual, 1 = price limit, 2 = cheapest hours */
  //mode: 0,

  /** Mode 0 (manual) */
  m0: {
    /** Output command [0/1] */
    //c: 0,
  },

  /** Mode 1 (price limit) */
  m1: {
    /** Price limit [c/kWh] (or 'avg' = average price of the day): the output is on when the price is at most this */
    //l: 0,
  },

  /** Mode 2 (cheapest hours) */
  m2: {
    /** Period length [h] (24 = cheapest hours of the day), -1 = own period, -2 = two own periods */
    //p: 24,

    /** Number of cheapest hours (decimals with 15 or 30 minute prices, e.g. 1.5) */
    //c: 0,

    /** Always on at or below this price [c/kWh] */
    //l: -999,

    /** Hours in a row [0/1] */
    //s: 0,

    /** Never on above this price [c/kWh] */
    //m: 999,

    /** Own period: start and end hour */
    //ps: 0,
    //pe: 23,

    /** Own period 2: start and end hour, number of cheapest hours and hours in a row [0/1] */
    //ps2: 0,
    //pe2: 23,
    //c2: 0,
    //s2: 0,
  },

  /** Backup hours (used when there are no prices) as bits: hour 0 = 1, hour 1 = 2... (0b111111 = 00-05) */
  //b: 0b0,

  /** Output command when the time is not known [0/1] */
  //e: 0,

  /** Outputs (the whole list is replaced), e.g. [0] or [0, 1] */
  //o: [0],

  /** Forced hours as bits (0b110000000000001100001 = 00, 05, 06, 19, 20) */
  //f: 0b0,

  /** Commands of the forced hours as bits: 1 = on, 0 = off (0b110000000000001100000 = 05, 06, 19, 20 on, 00 off) */
  //fc: 0b0,

  /** Inverted output [0/1] */
  //i: 0,

  /** Output on only for this many first minutes of the hour [min] */
  //m: 60,

  /** When the output is set: 0 = always after the logic, 1 = only when the command changes */
  //oc: 0,

  /** Price resolution: 0 = average of the hour, 1 = 15 minutes, 2 = average of 30 minutes */
  //q: 0,
};


/////////////////////////////////////////////////////////////////////////////
/////////////////////////////////////////////////////////////////////////////
/// Code - no need to change anything below
/////////////////////////////////////////////////////////////////////////////
function getKvsKey(inst) {
  //v10: settings of version 10 are in their own keys (in version 3.x "porssi" and "porssi-1"...)
  //v11: the keys of PriceShift (in version 10 "porssisahko" and "porssisahko-1"...)
  let key = "priceshift";

  if (inst >= 0) {
    key = key + "-" + (inst + 1);
  }

  return key;
}

//v10: the settings are in KVS as a list of values in a fixed order, without the names of the settings.
//The first value is the version of the format. Texts are written with ' instead of ".
//  control: [1,en,mode,[m0.c],[m1.l],[m2.p,c,l,s,m,ps,pe,ps2,pe2,c2,s2],b,e,o,f,fc,i,m,oc,q]
//  common:  [1,g,vat,day,night,names,cnt,hist,tt,ss,se,ds,de,th,wd,dw,nw,cur]
//The same functions as in the main script (test/config-script.test.js compares them). Settings that are not offered
//here (for example the colors th and the transfer fees) go through the save as they are, so they are kept.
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

function requestReload() {
  let req = {
    //v10: all settings are loaded again (before &i=0, so the changes of the other controls took effect
    //only when the main script was restarted)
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

    Shelly.call("Script.Stop", { id: Shelly.getCurrentScriptId() }, function () { });
  });
}

//v11: the common settings first, then the selected control (before: a block for every control), then the reload
function next(inst) {
  if (inst < 0 && CONTROL >= 1 && CONTROL <= 4 && CONTROL % 1 == 0) {
    Timer.set(500, false, function () { chkConfig(CONTROL - 1); });
  } else {
    if (inst < 0) {
      console.log("CONTROL must be 1-4 - settings of the control not changed");
    }
    //Done - request PriceShift to reload
    Timer.set(500, false, requestReload);
  }
}

function chkConfig(inst) {
  let key = getKvsKey(inst);

  //Current settings
  Shelly.call('KVS.Get', { key: key }, function (res, err, msg) {
    //v10: there are no settings, if the control is not in use (number of controls) or the main script has not been started yet
    //The control is skipped - the main script creates the settings when the control is taken into use
    if (!res) {
      console.log("No settings in " + key + " - skipped (control not in use, or the main script not started yet)");
      next(inst);
      return;
    }

    let active = unpack(inst, res.value);
    console.log("Active settings (" + key + "):", JSON.stringify(active));

    //Changing what is changed
    let source = inst < 0
      ? COMMON_SETTINGS
      : CONTROL_SETTINGS;

    //Note: Hard-coded to max 2 levels
    for (let prop in source) {
      //v10: lists (outputs and names) are replaced completely - before they were merged item by item,
      //so a list could not be shortened (outputs [0,1] + [1] -> [1,1])
      if (typeof source[prop] === "object" && source[prop].length === undefined) {
        for (let innerProp in source[prop]) {
          active[prop][innerProp] = source[prop][innerProp];
        }
      } else {
        active[prop] = source[prop];
      }
    }

    //Save the new settings
    Shelly.call("KVS.Set", { key: key, value: pack(inst, active) }, function (res, err, msg) {

      if (err) {
        console.log("Error updating config (" + key + "):", err, msg);
        return;
      }

      console.log("Config changed (" + key + "):", JSON.stringify(active));
      console.log(" ");

      next(inst);
    });

  });
}

chkConfig(-1);

//-------------------------------------
// NOTE: the settings are at the top
//-------------------------------------
//end