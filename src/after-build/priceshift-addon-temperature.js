//__REPLACED_WITH_MAIN_CODE__

/**
 * This user script overrides the output of control 1 when needed, by the temperature
 * measured by the Shelly Plus Add-on.
 *
 * The idea: if the temperature is high enough, the output is not turned on in vain.
 * And if the temperature is too low, the output is turned on even if it is expensive.
 *
 * Otherwise the spot price control decides.
 *
 * v10: a change of the temperature takes effect within about 10 seconds (before only when the control was
 * checked the next time, i.e. once an hour with hourly prices). The limits have a hysteresis, so that the output
 * does not switch back and forth when the temperature is near a limit. Original project, issue #39.
 */

//------------------------------
// Settings - change as you like
//------------------------------

//Number of the temperature sensor (the sensors of the Add-on are 100-104, the first one usually 100)
//v10: new. The number is shown in the Shelly web UI at the sensor, if there are several sensors
let TEMP_SENSOR = 100;

//Upper limit (°C): when the temperature is above this, the output is off (even if the spot price control is on)
let TEMP_HIGH = 15;

//Lower limit (°C): when the temperature is below this, the output is on (even if the spot price control is off)
let TEMP_LOW = 5;

//Hysteresis (°C): the override of the upper limit ends only when the temperature has dropped to (TEMP_HIGH - TEMP_HYST),
//and the override of the lower limit only when the temperature has risen to (TEMP_LOW + TEMP_HYST). 0 = no hysteresis
//NOTE: if the value is 0 or very small (less than the variation of the sensor reading, e.g. 0.1), the output can switch
//back and forth when the temperature is at the limit. Then the switching is limited only by TEMP_MIN_INTERVAL
let TEMP_HYST = 0.5;

//React to a change of the temperature at once (within about 10 s)
//false = the temperature is taken into account only when the control is checked anyway (as before version 10)
let TEMP_REACT = true;

//Shortest time (minutes) between two checks caused by a change of the temperature
//Limits the switching if the temperature changes quickly. The normal checks are not affected
let TEMP_MIN_INTERVAL = 5;

/////////////////////////////////////////////////////////////////////////////
/// Code - no need to change anything below
/////////////////////////////////////////////////////////////////////////////

//State of the hysteresis: 1 = override of the upper limit in effect, -1 = override of the lower limit, 0 = no override
let tempZone = 0;

//State of the hysteresis when the control was checked last (null = not checked yet or there was no reading)
let tempZoneUsed = null;

//Uptime of the device (s) when a check was requested last because of the temperature (-1 = not yet)
let tempReqUptime = -1;

/**
 * Updates the state of the hysteresis by the temperature and returns it (1, -1 or 0)
 * With the first reading the state follows the limits without the hysteresis
 */
function updateTempZone(tC) {
  if (tC > TEMP_HIGH) {
    tempZone = 1;
  } else if (tC < TEMP_LOW) {
    tempZone = -1;
  } else if (tempZone == 1 && tC <= TEMP_HIGH - TEMP_HYST) {
    tempZone = 0;
  } else if (tempZone == -1 && tC >= TEMP_LOW + TEMP_HYST) {
    tempZone = 0;
  }
  return tempZone;
}

function USER_OVERRIDE(inst, cmd, callback) {
  //State of the main script
  const state = _;

  //Other controls than #1 are not touched
  if (inst != 0) {
    callback(cmd);
    return;
  }

  try {
    //If there is no reading, the next valid reading checks the control again (see USER_LOOP)
    tempZoneUsed = null;

    //console.log("Running USER_OVERRIDE. Command before: ", cmd);
    let temp = Shelly.getComponentStatus("temperature:" + TEMP_SENSOR);

    if (!temp) {
      state.si[inst].str = "Lämpötilaohjauksen virhe - anturia " + TEMP_SENSOR + " ei löytynyt";
      throw new Error("Lämpötila-anturia " + TEMP_SENSOR + " ei löytynyt");
    }

    if (temp.tC == null) {
      state.si[inst].str = "Lämpötilaohjauksen virhe - onko anturi kytketty?";
      throw new Error("Onko anturi kytketty?");
    }

    let zone = updateTempZone(temp.tC);
    tempZoneUsed = zone;

    if (cmd && zone == 1) {
      state.si[inst].str = "Lämpötila " + temp.tC + "°C " + (temp.tC > TEMP_HIGH ? "on yli " + TEMP_HIGH + "°C" : "ei ole vielä laskenut " + (TEMP_HIGH - TEMP_HYST) + " asteeseen") + " -> ohjaus pois";
      console.log("Lämpötila on yli ylärajan, asetetaan ohjaus pois. Lämpötila nyt:", temp.tC);
      cmd = false;

    } else if (!cmd && zone == -1) {
      state.si[inst].str = "Lämpötila " + temp.tC + "°C " + (temp.tC < TEMP_LOW ? "on alle " + TEMP_LOW + "°C" : "ei ole vielä noussut " + (TEMP_LOW + TEMP_HYST) + " asteeseen") + " -> ohjaus päälle";
      console.log("Lämpötila on alle alarajan, asetetaan ohjaus päälle. Lämpötila nyt:", temp.tC);
      cmd = true;

    } else {
      state.si[inst].str = "Lämpötila " + temp.tC + "°C -> mennään ohjauksen mukaan";
    }

    //console.log("USER_OVERRIDE done. Command now: ", cmd);
    callback(cmd);

  } catch (err) {
    console.log("Virhe tapahtui USER_OVERRIDE-funktiossa. Virhe:", err);
    state.si[inst].str = "Lämpötilaohjauksen virhe:" + err;
    callback(cmd);
  }
}

/**
 * v10: the main script calls this about every 10 seconds when it has nothing else to do
 * If the state of the hysteresis has changed since the latest check of the control, a new check is requested.
 * The main script makes it on the next round (USER_OVERRIDE decides the state of the output)
 */
function USER_LOOP() {
  //The loop of the main script is released at once: this function does nothing that would wait
  //(so the loop is not left busy even if there is an error below)
  loopRunning = false;

  try {
    if (!TEMP_REACT || _.c.i[0].en != 1) {
      return;
    }

    let temp = Shelly.getComponentStatus("temperature:" + TEMP_SENSOR);

    //A missing reading changes nothing (the sensor can drop out)
    if (!temp || temp.tC == null) {
      return;
    }

    let zone = updateTempZone(temp.tC);

    if (zone === tempZoneUsed) {
      return;
    }

    //The uptime does not change when the clock is changed, so the interval stays right
    let up = (Shelly.getComponentStatus("sys") || {}).uptime;

    if (typeof up !== "number") {
      return;
    }

    if (tempReqUptime >= 0 && up - tempReqUptime < TEMP_MIN_INTERVAL * 60) {
      return;
    }

    tempReqUptime = up;
    console.log("Lämpötila " + temp.tC + "°C, rajan ohitus muuttui -> tarkistetaan ohjaus #1");
    _.si[0].chkTs = 0;

  } catch (err) {
    console.log("Virhe tapahtui USER_LOOP-funktiossa. Virhe:", err);
  }
}
