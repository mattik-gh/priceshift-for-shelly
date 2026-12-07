//__REPLACED_WITH_MAIN_CODE__

/**
 * This user script uses the weather forecast of the Open-Meteo service to select the number of cheapest hours
 * The colder the temperature, the more cheapest hours are used and the more control minutes in each hour.
 * 
 * Set the coordinates of your location below - Tampere as an example
 * You find the coordinates e.g. at https://www.openstreetmap.org/ - right-click and select "Show address"
 * 
 * Then set the temperature limits (TEMP_LEVELS) as you like
 *
 * v11: the forecast is fetched in the function USER_LOOP and the number of hours is set in the function USER_CONFIG,
 * so the logic does not wait for the weather service. The output is not touched before the forecast of the day has been
 * fetched (as before), at most one minute. If the request fails, the previous forecast is used (FORECAST_MAX_AGE_DAYS). A failed request is tried again after 10 minutes.
 */
let LATITUDE = "61.4991";
let LONGITUDE = "23.7871";

//Control that is adjusted (0 = control #1, 1 = control #2 etc.)
let INSTANCE = 0;

//Limits of the lowest temperature of the day from the coldest: [limit (°C), cheapest hours, control minutes]
//When the lowest temperature of the day is at most the limit, its hours and minutes are used. When warmer, the settings of the user interface
//E.g. [-10, 7, 45]: when the lowest temperature of the day is at most -10 °C, the output is on in the 7 cheapest hours, for the first
//45 minutes of each hour. The control minutes are used only with the price resolution "Hourly average". The coldest matching limit is used
//The limits are rounded to 0.5 °C, the temperature is compared with 0.1 °C accuracy
let TEMP_LEVELS = [
  [-15, 8, 60],
  [-10, 7, 45],
  [-5, 6, 45]
];

//How many days the latest forecast is used if a new one can't be fetched. After that, the settings of the user interface
let FORECAST_MAX_AGE_DAYS = 2;

/////////////////////////////////////////////////////////////////////////////
/// Code - no need to change anything below
/////////////////////////////////////////////////////////////////////////////

//State and temperature limits of the add-on in one string addonState (less memory than separate variables).
//Values are handled only by name: stateGet("name") and stateSet("name", value). In the build the calls are replaced by
//the string handling itself and these definitions are left out (see compactAddon, after-build.js)
//Field: [position, bytes, factor, addition, count] - stored = value * factor + addition. With addition > 0, stored 0 = no value (null)
//Count (optional): a list of values used with an index: stateGet(name, index), stateSet(name, value, index)
const STATE_FIELDS = {
  //Day when the forecast was fetched last (0 = not yet)
  day: [0, 1, 1, 0],
  //Lowest temperature of the day from the latest forecast with 0.1 °C accuracy (also the previous day until a new one is received)
  min: [1, 2, 10, 32768],
  //Settings of the user: cheapest hours and control minutes
  hours: [3, 1, 4, 0],
  minutes: [4, 1, 1, 0],
  //Time before which no new request is made (s)
  next: [5, 4, 1, 0],
  //Age of the latest forecast in days on the day of the latest request (failed requests on new days)
  age: [9, 1, 1, 0]
};
//Size of the fields: the temperature limits start here, 3 characters for each limit (temperature * 2 + 128, hours * 4, minutes)
const STATE_SIZE = 10;

let addonState = "";

//Error of the latest request ("" = succeeded)
let tempError = "";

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

//Sets the number of hours and the control minutes by the latest forecast (before every run of the logic)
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

  //The original settings are saved in memory (the values saved on the settings page are used as the base)
  //Control minutes are missing from very old settings: then 60 (default of the main script)
  if (initialized) {
    let c = config.m2.c;
    let m = config.m == null ? 60 : config.m;
    stateSet("hours", c);
    stateSet("minutes", m);
    console.log("Alkuperäiset asetukset:", c, "h,", m, "min");
  }

  let hours = stateGet("hours");
  let minutes = stateGet("minutes");
  let min = stateGet("min");
  //Age of the forecast today (+1 if today's request has not been made yet)
  let age = stateGet("age") + (stateGet("day") == new Date().getDate() ? 0 : 1);
  let text = "";

  //The forecast is used for at most FORECAST_MAX_AGE_DAYS days
  if (min !== null && age <= FORECAST_MAX_AGE_DAYS) {
    //The coldest limit that the lowest temperature of the day is below
    for (let i = addonState.length - 3; i >= STATE_SIZE; i -= 3) {
      if (min <= (addonState.charCodeAt(i) - 128) / 2) {
        hours = addonState.charCodeAt(i + 1) / 4;
        minutes = addonState.charCodeAt(i + 2);
      }
    }
    let d = new Date(Date.now() - age * 864e5);
    text = (age ? "Viimeisin onnistunut ennuste " + d.getDate() + "." + (d.getMonth() + 1) + ".: " : "Kylmintä tänään: ") + min.toFixed(1) + "°C -> ";
  }

  state.si[inst].str = (tempError ? "Virhe lämpötilaohjauksessa:" + tempError + " -> " : "") + text + "halvat tunnit: " + hours + " h" + (config.q ? "" : ", ohjaus: " + minutes + " min");

  //The values to the settings
  //NOTE: if you use two own periods, the hours of the 2nd period can be set in "config.m2.c2"
  config.m2.c = hours;
  config.m = minutes;
}

//Fetches the forecast of the day (about every 10 s when the main script has nothing else to do). The response handler only
//saves the result and asks to run the logic, and then USER_CONFIG sets the number of hours
function USER_LOOP() {
  try {
    let now = Math.floor(Date.now() / 1000);

    if (!_.s.timeOK || _.c.i[INSTANCE].en != 1 || (stateGet("day") == new Date().getDate() && !tempError) || now < stateGet("next")) {
      loopRunning = false;
      return;
    }

    //Next try after 10 minutes at the earliest
    now += 600;
    stateSet("next", now);

    let req = {
      url: "https://api.open-meteo.com/v1/forecast?latitude=" + LATITUDE + "&longitude=" + LONGITUDE + "&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1",
      timeout: 5,
      ssl_ca: "*"
    };

    console.log("Haetaan lämpötilatietoja:", req.url);

    Shelly.call("HTTP.GET", req, function (res, err, msg) {
      try {
        req = null;

        if (err === 0 && res != null && res.code === 200 && res.body) {
          let data = JSON.parse(res.body);
          res.body = null;

          //Checking that the response is valid
          if (data.daily.temperature_2m_min != undefined && data.daily.temperature_2m_max != undefined) {
            let min = data.daily.temperature_2m_min[0];
            stateSet("min", min);
            stateSet("age", 0);
            tempError = "";
            console.log("Kylmintä tänään:", min);

          } else {
            throw new Error("Virheellinen lämpötiladata");
          }
        } else {
          throw new Error("Lämpötilojen haku epäonnistui:" + msg);
        }

      } catch (err) {
        tempError = "" + err;
        console.log("Virhe lämpötiloja käsitellessä:", err);
        //The first failed request of a new day: the forecast is one day older
        if (stateGet("day") != new Date().getDate()) {
          stateSet("age", Math.min(255, stateGet("age") + 1));
        }
      }
      let day = new Date().getDate();
      stateSet("day", day);

      //The logic is run again with the new values (on the next round of the main loop)
      _.si[INSTANCE].chkTs = 0;
      loopRunning = false;
    });

  } catch (err) {
    console.log("Virhe tapahtui USER_LOOP-funktiossa. Virhe:", err);
    loopRunning = false;
  }
}

//The output is not touched before the forecast of the day is fetched (so that it does not switch for a moment): at most
//one minute from midnight or from the start
function USER_OVERRIDE(inst, cmd, callback) {
  let d = new Date();
  let t = Math.min(d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds(), Date.now() / 1000 - (_.s.upTs || 0));

  callback(inst == INSTANCE && _.s.timeOK && stateGet("day") != d.getDate() && t < 60 ? -1 : cmd);
}
