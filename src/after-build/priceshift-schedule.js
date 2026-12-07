//__REPLACED_WITH_MAIN_CODE__

/**
 * PriceShift - schedule add-on (v11)
 *
 * Times when the control set in the settings is overridden: for example the output off on Sundays, or the output on every morning.
 * A temporary manual override from the settings page or via the API works always.
 *
 * Install this script instead of the main script (it includes the main script).
 */

/**
 * Rules: [control, days, start, end, control state, text]
 *  control: 1-4, 0 = all controls
 *  days:    Monday, Tuesday, Wednesday, Thursday, Friday, Saturday, Sunday (1 = the rule applies, 0 = not)
 *  start, end: 'HH:MM' by the clock of the device, end at most '24:00'. If end is before start, the rule
 *           continues over midnight to the next day (e.g. '22:00' - '06:00' on Friday = Fri 22:00 - Sat 06:00)
 *  control state: false = control off, true = control on (for the whole rule)
 *           'on', 'off' = control on or off only when the rule starts, after that the output is not touched
 *           -1 = output not touched: it stays as it was when the rule started, and the user or another
 *                automation can control it. No history rows are added during the rule
 *  text:    shown on the status page (optional)
 * The first rule that applies is used. While a rule applies, the other settings of the control are not in use:
 * price control, backup hours, emergency, override hours and manual mode. Outside the rules the control works as
 * without this add-on. With the setting Inverted, the output is set opposite to the control state, as in the rest
 * of the control.
 */
let RULES = [
  [0, [0, 0, 0, 0, 0, 0, 1], '00:00', '24:00', false, 'Output off on Sundays'],
  //[1, [1, 1, 1, 1, 1, 0, 0], '22:00', '06:00', true, 'Output on weekday night'],
  //[2, [1, 1, 1, 1, 1, 1, 1], '22:00', '06:00', 'off', 'Off at 22, then home automation'],
  //[3, [1, 1, 1, 1, 1, 0, 0], '16:00', '22:00', -1, 'Controlled by home automation'],
];


/////////////////////////////////////////////////////////////////////////////
/// Code - no need to change anything below
/////////////////////////////////////////////////////////////////////////////

//State and rules in one string addonState (less memory than separate variables, also with many rules).
//Values are handled only by name: stateGet("name") and stateSet("name", value). In the build the calls are replaced by
//the string handling itself and these definitions are left out (see compactAddon, after-build.js)
//Field: [position, bytes, factor, addition, count] - stored = value * factor + addition
//Count (optional): a list of values used with an index: stateGet(name, index), stateSet(name, value, index)
const STATE_FIELDS = {
  //Rule of the latest run of each control: 0 = not run yet, 1 = no rule, 2... = rule 1...
  used: [0, 1, 1, 0, 4],
  //Rule whose start state ('on' / 'off') has been set for each control: 0 = none, 1... = rule 1...
  start: [4, 1, 1, 0, 4]
};
//Size of the fields: the rules start here, 7 characters for each rule: control (255 = not valid), days as bits
//(Monday = bit 0), start and end in minutes (2 characters each), control state (0 false, 1 true, 2 -1, 3 'on', 4 'off')
const STATE_SIZE = 8;

let addonState = "";

//Texts of the rules, separated by the character 1
let schTexts = "";

//Value by name from the string (in the build replaced by the string handling itself)
function stateGet(name, index) {
  let f = STATE_FIELDS[name];
  let p = f[0] + (index || 0) * f[1];
  let v = 0;
  for (let i = 0; i < f[1]; i++) {
    v = v * 256 + addonState.charCodeAt(p + i);
  }
  return f[3] && !v ? null : (v - f[3]) / f[2];
}

//Value by name to the string (in the build replaced by the string handling itself)
function stateSet(name, value, index) {
  let f = STATE_FIELDS[name];
  let p = f[0] + (index || 0) * f[1];
  let v = value === null ? 0 : Math.round(value * f[2] + f[3]);
  let s = "";
  for (let i = f[1] - 1; i >= 0; i--) {
    s += String.fromCharCode((v / Math.pow(256, i)) & 255);
  }
  addonState = addonState.substring(0, p) + s + addonState.substring(p + f[1]);
}

//Rules from the settings to the string once at start (a rule that is not valid is left out, its number is kept),
//RULES is freed from memory
//Note: a function run once is not kept in memory, and its variables are not global
(function () {
  let s = "";
  let t = "";
  for (let i = 0; i < STATE_SIZE; i++) {
    s += String.fromCharCode(0);
  }
  for (let i = 0; i < RULES.length; i++) {
    let r = RULES[i];
    //'true' and 'false' as text are accepted too (easy to mix up with 'on' and 'off')
    let c = r && (r[4] === "true" ? true : r[4] === "false" ? false : r[4]);
    let cmd = [false, true, -1, "on", "off"].indexOf(c);
    let ok = r && r.length >= 5 && r[0] >= 0 && r[0] <= 4 && r[1] && r[1].length === 7 && cmd >= 0;
    let b = 0;
    let m = [];

    for (let k = 0; ok && k < 2; k++) {
      let p = typeof r[2 + k] === "string" ? r[2 + k].split(":") : [];
      let h = Number(p[0]);
      let n = Number(p[1]);
      ok = p.length === 2 && h % 1 == 0 && n % 1 == 0 && n >= 0 && n < 60 && h >= 0 && h * 60 + n <= 1440;
      m.push(h * 60 + n);
    }
    for (let k = 0; ok && k < 7; k++) {
      b = b | (r[1][k] ? 1 << k : 0);
    }
    //Start 24:00 or start = end is not valid
    if (!ok || m[0] >= 1440 || m[0] == m[1]) {
      console.log("schedule: rule " + (i + 1) + " is not valid - left out");
      s += String.fromCharCode(255, 0, 0, 0, 0, 0, 0);
    } else {
      s += String.fromCharCode(r[0], b, m[0] >> 8, m[0] & 255, m[1] >> 8, m[1] & 255, cmd);
    }
    t += (i ? String.fromCharCode(1) : "") + (ok && r[5] ? r[5] : "");
  }
  addonState = s;
  schTexts = t;
  RULES = null;
})();

//Index of the rule that applies to the control now (-1 = none)
function schRule(inst) {
  let now = new Date();
  let t = now.getHours() * 60 + now.getMinutes();
  //Today and the day before as bits (Monday = bit 0)
  let d = 1 << ((now.getDay() + 6) % 7);
  let y = d == 1 ? 64 : d >> 1;

  for (let p = STATE_SIZE; p < addonState.length; p += 7) {
    let c = addonState.charCodeAt(p);
    if (c == 255 || (c && c != inst + 1)) {
      continue;
    }
    let b = addonState.charCodeAt(p + 1);
    let s = addonState.charCodeAt(p + 2) * 256 + addonState.charCodeAt(p + 3);
    let e = addonState.charCodeAt(p + 4) * 256 + addonState.charCodeAt(p + 5);
    if (s < e ? ((b & d) && t >= s && t < e) : (((b & d) && t >= s) || ((b & y) && t < e))) {
      return (p - STATE_SIZE) / 7;
    }
  }
  return -1;
}

function USER_OVERRIDE(inst, cmd, callback) {
  try {
    let i = _.s.timeOK ? schRule(inst) : -1;
    let used = i + 2;
    stateSet("used", used, inst);

    //Temporary manual override (status 9) or no rule: the logic decides
    //After an override during the rule the start state is not set again
    if (i < 0 || _.si[inst].st === 9) {
      if (i < 0) {
        stateSet("start", 0, inst);
      }
      _.si[inst].str = "";
      callback(cmd);
      return;
    }

    let c = addonState.charCodeAt(STATE_SIZE + i * 7 + 6);
    _.si[inst].str = schTexts.split(String.fromCharCode(1))[i] || "Schedule rule " + (i + 1);

    //'on' / 'off': only at the first run of the rule (also after a restart), then -1
    if (c >= 3) {
      let n = i + 1;
      c = stateGet("start", inst) === n ? -1 : c == 3;
      stateSet("start", n, inst);
    } else {
      stateSet("start", 0, inst);
      c = c == 2 ? -1 : c == 1;
    }
    callback(c);

  } catch (err) {
    console.log("schedule: error in USER_OVERRIDE:", err);
    callback(cmd);
  }
}

//When a rule starts or ends, the logic is run again (within about 10 seconds)
function USER_LOOP() {
  loopRunning = false;

  try {
    if (!_.s.timeOK) {
      return;
    }
    for (let inst = 0; inst < _.si.length; inst++) {
      let u = stateGet("used", inst);
      if (u && _.c.i[inst].en == 1 && schRule(inst) + 2 !== u) {
        stateSet("used", 0, inst);
        _.si[inst].chkTs = 0;
      }
    }
  } catch (err) {
    console.log("schedule: error in USER_LOOP:", err);
  }
}
