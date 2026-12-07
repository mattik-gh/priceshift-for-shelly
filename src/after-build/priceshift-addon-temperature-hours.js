//__REPLACED_WITH_MAIN_CODE__

/**
 * This user script changes the settings of control 1
 * by the temperature measured by the Shelly Plus Add-on.
 * 
 * The colder the temperature, the more cheapest hours are used
 * and the more control minutes in each hour.
 *
 * v11: the limits have a hysteresis (as in the add-on priceshift-addon-temperature.js), so that the number of hours
 * does not change from period to period when the temperature is near a limit.
 */
//Number of the temperature sensor (the sensors of the Add-on are 100-104, the first one usually 100)
//v10: new. The number is shown in the Shelly web UI at the sensor, if there are several sensors
let TEMP_SENSOR = 100;

//Control that is adjusted (0 = control #1, 1 = control #2 etc.)
let INSTANCE = 0;

//Temperature limits from the coldest: [limit (°C), cheapest hours, control minutes]
//When the temperature is at most the limit, its hours and minutes are used. When warmer, the settings of the user interface
//E.g. [-10, 7, 45]: when the temperature is at most -10 °C, the output is on in the 7 cheapest hours, for the first
//45 minutes of each hour. The control minutes are used only with the price resolution "Hourly average". The coldest matching limit is used
//The limits are rounded to 0.5 °C, the temperature and the hysteresis (TEMP_HYST) are used with 0.1 °C accuracy
let TEMP_LEVELS = [
  [-15, 8, 60],
  [-10, 7, 45],
  [-5, 6, 45]
];

//Hysteresis (°C): a colder limit is taken into use at once, but the control returns only when the temperature has risen
//above (limit + TEMP_HYST), e.g. limit -5 °C and 0.5: 6 hours until the temperature is above -4.5 °C. 0 = no hysteresis
//v11: new
let TEMP_HYST = 0.5;

/////////////////////////////////////////////////////////////////////////////
/// Code - no need to change anything below
/////////////////////////////////////////////////////////////////////////////

//State and temperature limits of the add-on in one string addonState (less memory than separate variables).
//Values are handled only by name: stateGet("name") and stateSet("name", value). In the build the calls are replaced by
//the string handling itself and these definitions are left out (see compactAddon, after-build.js)
//Field: [position, bytes, factor, addition, count] - stored = value * factor + addition. With addition > 0, stored 0 = no value (null)
//Count (optional): a list of values used with an index: stateGet(name, index), stateSet(name, value, index)
const STATE_FIELDS = {
  //State of the hysteresis: number of the limit in effect (number of limits = no limit, null = no reading yet)
  level: [0, 1, 1, 1],
  //Settings of the user: cheapest hours and control minutes
  hours: [1, 1, 4, 0],
  minutes: [2, 1, 1, 0]
};
//Size of the fields: the temperature limits start here, 3 characters for each limit (temperature * 2 + 128, hours * 4, minutes)
const STATE_SIZE = 3;

let addonState = "";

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

//State to the initial values and the limits after it (values are rounded). TEMP_LEVELS is freed from memory
//Note: a function run once is not kept in memory, and its variables are not global
(function () {
  let s = "";
  for (let i = 0; i < STATE_SIZE; i++) {
    s += String.fromCharCode(0);
  }
  for (let i = 0; i < TEMP_LEVELS.length; i++) {
    let r = TEMP_LEVELS[i];
    for (let k = 0; k < 3; k++) {
      s += String.fromCharCode(Math.max(0, Math.min(255, Math.round(k ? r[k] * (k == 1 ? 4 : 1) : r[0] * 2 + 128))));
    }
  }
  addonState = s;
  stateSet("minutes", 60);
  TEMP_LEVELS = null;
})();

function USER_CONFIG(inst, initialized) {
  //Settings of other controls are not touched
  if (inst != INSTANCE) {
    return;
  }

  const state = _;
  const config = state.c.i[inst];

  //No settings yet (new installation): nothing is done
  if (typeof config.m2 == "undefined") {
    console.log("Tallenna asetukset kerran käyttäjäskriptiä varten");
    return;
  }

  //The original settings are saved (control minutes are missing from very old settings: then 60)
  //So the values saved on the settings page are used as the base
  if (initialized) {
    let c = config.m2.c;
    let m = config.m == null ? 60 : config.m;
    stateSet("hours", c);
    stateSet("minutes", m);
    console.log("Alkuperäiset asetukset:", c, "h,", m, "min");
  }

  //The settings of the user interface as the base
  let hours = stateGet("hours");
  let minutes = stateGet("minutes");

  try {
    let t = Shelly.getComponentStatus("temperature:" + TEMP_SENSOR);

    if (!t) {
      state.si[inst].str = "Lämpötilaohjauksen virhe - anturia " + TEMP_SENSOR + " ei löytynyt";
      throw new Error("Lämpötila-anturia " + TEMP_SENSOR + " ei löytynyt");
    }

    if (t.tC == null) {
      state.si[inst].str = "Lämpötilaohjauksen virhe - onko anturi kytketty?";
      throw new Error("Onko anturi kytketty?");
    }

    let temp = t.tC;

    //State of the hysteresis: to a colder limit at once, to a warmer only over the hysteresis (first reading without hysteresis)
    let n = (addonState.length - STATE_SIZE) / 3;
    let raw = n;
    let hyst = n;
    for (let i = n - 1; i >= 0; i--) {
      let limit = (addonState.charCodeAt(STATE_SIZE + i * 3) - 128) / 2;
      if (temp <= limit) {
        raw = i;
      }
      if (temp - TEMP_HYST <= limit) {
        hyst = i;
      }
    }
    let level = stateGet("level");
    if (level === null || raw < level) {
      level = raw;
    } else if (hyst > level) {
      level = hyst;
    }
    stateSet("level", level);

    let held = "";
    if (level < n) {
      let p = STATE_SIZE + level * 3;
      let limit = (addonState.charCodeAt(p) - 128) / 2;
      hours = addonState.charCodeAt(p + 1) / 4;
      minutes = addonState.charCodeAt(p + 2);

      //The limit is in effect because of the hysteresis
      if (temp > limit) {
        held = " (ei vielä yli " + (limit + TEMP_HYST) + "°C)";
      }
    }

    state.si[inst].str = "Lämpötila " + temp.toFixed(1) + "°C" + held + " -> halvat tunnit: " + hours + " h" + (config.q ? "" : ", ohjaus: " + minutes + " min");
    console.log("Lämpötila:", temp.toFixed(1), "°C -> asetettu halvimpien tuntien määräksi ", hours, "h ja ohjausminuuteiksi", minutes, "min");

  } catch (err) {
    state.si[inst].str = "Virhe lämpötilaohjauksessa:" + err;
    console.log("Virhe tapahtui USER_CONFIG-funktiossa. Virhe:", err);
  }

  //The values to the settings
  config.m2.c = hours;
  config.m = minutes;
}
