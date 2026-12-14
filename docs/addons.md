# Data for your own add-on

Suomeksi: [addons.fi.md](addons.fi.md)

The add-on functions `USER_CONFIG`, `USER_OVERRIDE` and `USER_LOOP` can read the status and the settings of the main script from the object `_`. The functions are described in the [manual](manual.md#hook-functions). The name `_` and the names of its fields stay the same in the build. The data is meant to be read; the fields that can be written are mentioned separately.

`inst` is the number of the control `0`-`3` (control 1 of the settings page = `0`).

## Status of a control `_.si[inst]`

| Field | Meaning |
| --- | --- |
| `st` | status of the logic, see [Status codes](#status-codes-st) |
| `cmd` | current command of the output: `1` = on, `0` = off, `-1` = not determined yet |
| `chkTs` | when the logic was run last (epoch, s). **Writable:** `0` asks to run the logic again on the next round of the main loop (see the [example](#slow-data-fetch-in-user_loop-decide-in-user_override)) |
| `str` | **Writable:** own explanation of the add-on, shown on the status page below the status (`""` = none) |
| `fCmdTs` | end time of the temporary manual override (epoch, s), `0` = no override |
| `fCmd` | direction of the temporary manual override: `1` = on, `0` = off |
| `configOK` | `1` when the settings of the control have been read and checked |
| `oe` | an output that does not exist in the device (`-1` = all outputs OK) |

## Status codes `st`

| `st` | Status |
| --- | --- |
| `0` | Starting |
| `1` | Manual |
| `2` | Price below limit |
| `3` | Price over limit |
| `4` | Not among cheapest in this period |
| `5` | Among cheapest in this period |
| `6` | Price below always on limit |
| `7` | Backup control (no prices, time known) |
| `8` | Emergency control (time unknown) |
| `9` | Manual override (temporary, from the settings page or the interface) |
| `10` | Override hour (setting Override hours) |
| `11` | Price over max. limit |
| `12` | User script overwriting (set by the main script when `USER_OVERRIDE` changes the command or skips the run) |
| `13` | Control minutes of this hour already used |

When `USER_OVERRIDE` is called, `st` and the parameter `cmd` are already final: manual mode, override hours and the temporary manual override have been taken into account.

## Common status `_.s`

| Field | Meaning |
| --- | --- |
| `timeOK` | `1` when the clock of the device is right |
| `upTs` | when the script started (epoch, s, when the clock was right for the first time) |
| `enCnt` | number of controls in use |
| `tz`, `tzh` | time zone as text, e.g. `+02:00` (with UTC `Z`), and the difference to UTC in hours |
| `errCnt` | number of failed price requests in a row (`0` = the latest request succeeded) |
| `fx` | exchange rate of the currency, see below |
| `p[0]`, `p[1]` | summary of the prices of today and tomorrow, see below |

Summary of the prices `_.s.p[0]` (today) and `_.s.p[1]` (tomorrow). The prices are c/kWh in euros, with VAT and transfer fees.

| Field | Meaning |
| --- | --- |
| `ts` | when the prices were fetched (epoch, s), `0` = no prices |
| `st` | start of the first price of the day (epoch, s) |
| `sl` | length of one price in seconds (`900` or `3600`) |
| `now` | average price of the current hour (today only) |
| `low`, `high`, `avg` | lowest and highest hourly price and the average price of the day |

The prices and settings are always in euros in the add-ons, even if another [currency](manual.md#currency) has been selected in the settings. The rate is in the field `_.s.fx`: how many units of the selected currency one euro is. With the euro it is `1`. With another currency, the script takes the saved fallback rate into use at start and fetches a new rate before the prices are fetched.

`_.s.fx` is `0` only in two situations: the currency has been changed elsewhere than on the settings page and the new rate has not been received yet, or the script starts for the first time with a new currency and the rate service does not answer. Don't convert the prices then:

```js
if (_.s.fx > 0) {
  let nowLocal = _.s.p[0].now * _.s.fx;
}
```

The ready add-ons don't use the rate.

## Settings `_.c`

- `_.c.c`: common settings (e.g. `vat`, `day`, `night`, `names`, `cnt`)
- `_.c.i[inst]`: settings of the control (e.g. `en`, `mode`, `m0.c`, `m1.l`, `m2.c`, `o`, `i`, `q`)

The meanings of the fields are the same as in the settings script [`priceshift-kvs-config.js`](../dist/tools/priceshift-kvs-config.js) and in [unpack.md](unpack.md). `USER_CONFIG` can change the settings in memory, for example the number of cheapest hours `_.c.i[inst].m2.c`. The change is not saved to the memory of the device (KVS). The transfer fees and price limits are in euros also with another currency.

## Prices

The prices (`_.p`) are packed strings. The function `calcPrices(dayIndex, start, end, unit)` gives them as numbers:

- `dayIndex`: `0` = today, `1` = tomorrow
- `start`, `end`: first hour and last hour + 1 from the start of the day (e.g. `0, 24` = the whole day)
- `unit`: length of one price in seconds: `3600` (average of the hour), `1800` or `900`

It returns a list of prices (c/kWh, with VAT and transfer fees), or an empty list if there are no prices for the day.

## Example: output off on Sundays

The settings page has no choice of weekdays for a control. A ready solution for this is the [schedule add-on](#ready-add-on-priceshift-schedulejs), and the example shows how `USER_OVERRIDE` works. The add-on sets the output off on Sundays, but leaves the temporary manual override in effect:

```js
function USER_OVERRIDE(inst, cmd, callback) {
  //The temporary manual override (status: 9) works also on Sundays: cmd is already its command
  if (_.si[inst].st === 9) {
    _.si[inst].str = "";
    callback(cmd);
    return;
  }

  //On Sundays (by the clock of the device) the control set in the settings is overridden:
  //output off: callback(false), on: callback(true), or callback(-1) if the state of the output is left as it is.
  if (new Date().getDay() === 0) {
    //The explanation is shown on the status page below the status
    _.si[inst].str = "Output off on Sundays";
    callback(false);
    return;
  }

  //On other days the control works as without the add-on
  _.si[inst].str = "";
  callback(cmd);
}
```

Values of `callback`: `true` / `false` = command of the control before a possible inversion, `null` = the logic is run again on the next round of the main loop (within about 10 seconds), `-1` = the run is skipped (the output is not touched and no history row is added).

## Ready add-on `priceshift-schedule.js`

For several periods there is a ready add-on version [`priceshift-schedule.js`](../dist/addons/priceshift-schedule.js), installed instead of the main script. The rules are set at the start of the script in the list `RULES`:

```js
let RULES = [
  //[control, days Mon...Sun, start, end, control state, text]
  [0, [0, 0, 0, 0, 0, 0, 1], '00:00', '24:00', false, 'Output off on Sundays'],
  [1, [1, 1, 1, 1, 1, 0, 0], '22:00', '06:00', true, 'Output on weekday night'],
  [2, [1, 1, 1, 1, 1, 1, 1], '22:00', '06:00', 'off', 'Off at 22, then home automation'],
  [3, [1, 1, 1, 1, 1, 0, 0], '16:00', '22:00', -1, 'Controlled by home automation'],
];
```

- **Control:** `1`-`4`, or `0` = all controls.
- **Days:** from Monday to Sunday, `1` = the rule applies on that day.
- **Start and end:** `'HH:MM'` by the clock of the device, end at most `'24:00'`. If end is before start, the rule continues over midnight to the next day, and the day means the day of the start (Friday `'22:00'`-`'06:00'` = Fri 22:00 - Sat 06:00).
- **Control state:**
  - `false` = control off and `true` = control on for the whole time the rule applies. The output is set again at every check of the control by the price resolution. If the output is switched elsewhere in between, for example in the Shelly app, the change is undone the next time.
    - **Exception for the values `false` and `true`:** when the control setting **Write outputs** is **On-change**, the output is set only when the rule starts, and a change made elsewhere stays.
  - `'off'` / `'on'` = the control off or on only when the rule starts. After that the output is not touched. The start state is set again if the script restarts during the rule. After a temporary manual override the output is not touched. If the override started before the rule and ends during the rule, the start state is set then.
  - `-1` = the output is not touched. It stays in the state it had when the rule started, and the user or another automation can control it while the rule applies. No history rows are added.
- **Text** (optional) is shown on the status page, by default `Schedule rule <number>`.

Inverted control: when the control setting **Inverted** is on, the output is set opposite to the control state, as in the rest of the control.

The first rule that applies decides. While a rule applies, the other settings of the control are not in use: price control, backup hours, emergency, override hours and manual mode. Only a temporary manual override from the settings page or via the API always works. Outside the rules the control works as without the add-on. The start and end of a rule take effect within about 10 seconds, also in the middle of a price period. A rule that is not valid is left out, and a line is written to the log of the script.

## Saving memory: named values

Every variable and function of an add-on takes memory of the device all the time. The state of the add-on, such as the day, the temperature and times, can be saved as named values in one string, which takes clearly less memory than separate variables. There is an example in the add-on `priceshift-open-meteo-api.js`.

```js
//Named values - name: [position, bytes, factor, addition]
// position: place in the string (the next field starts after the previous one)
// bytes:    1 = 0...255, 2 = 0...65535, 4 = large numbers (e.g. time in seconds)
// factor:   accuracy of decimals (10 = 0.1)
// addition: added to the value so that negative numbers can be saved: half of the range, e.g. 2 bytes: 32768,
//           so with factor 10 the range is -3276.8...+3276.7. When addition > 0, a value not saved yet is null
const STATE_FIELDS = {
  day: [0, 1, 1, 0],         //day 1-31
  min: [1, 2, 10, 32768],    //temperature with 0.1 °C accuracy, also below zero
  next: [3, 4, 1, 0]         //time in seconds
};

//Room for all fields: 1 + 2 + 4 = 7 characters
let addonState = String.fromCharCode(0, 0, 0, 0, 0, 0, 0);

let temp = -12.3;
stateSet("min", temp);
let t = stateGet("min");     //-12.3 (null if no value has been saved yet)
```

The values are handled only by name, and the other code does not need to know how they are stored. The functions `stateGet` and `stateSet` are normal functions in the source. Copy them and the fields from the example add-on. The build replaces the calls with the string handling itself and leaves the definitions out, so they take no memory in the device. A field with several bytes is given a variable or a number, not a calculation, because the build repeats the value. An optional fifth number makes the field a list used with an index, e.g. for each control `stateGet("used", inst)` and `stateSet("used", value, inst)`. When the field has an addition, `stateSet("name", null)` clears the value. There is an example in the add-on `priceshift-schedule.js`.

## Slow data: fetch in `USER_LOOP`, decide in `USER_OVERRIDE`

If the add-on needs data that takes time to get, for example an HTTP request or an RPC call to another device, it should not be fetched in `USER_OVERRIDE`. The work is split into two parts:

1. `USER_LOOP` fetches the data in advance and seldom, for example every 5 minutes, and saves it in a variable with a timestamp of when the reading was received. The main script calls `USER_LOOP` about every 10 seconds when it has nothing else to do. The function must write `loopRunning = false` when it is done.
2. `USER_OVERRIDE` only reads the variable and calls `callback` at once. If the data is missing or too old, the command of the logic `cmd` (or another safe default) is used.

Example: the output of control 1 on when the temperature measured by another Shelly is below 40 °C:

```js
let tempVal = null;   //Latest reading (null = not received yet)
let tempValTs = 0;    //When the reading was received (epoch, s)
let tempTs = 0;       //When the latest request was started (epoch, s)

function USER_LOOP() {
  let now = Date.now() / 1000;

  //Fetch at most every 5 minutes - at other times the loop is released at once
  if (now - tempTs < 300) {
    loopRunning = false;
    return;
  }

  //The time is set before the request, so a failed request also waits 5 minutes
  //(a device that doesn't answer does not get requests every 10 seconds)
  tempTs = now;

  Shelly.call("HTTP.GET", { url: "http://192.168.1.60/rpc/Temperature.GetStatus?id=0", timeout: 5 }, function (res, err) {
    //Only save in the response handler, no heavy calculation (in Gen 2 devices there is little stack here)
    if (!err && res && res.code == 200) {
      let before = tempVal;
      tempVal = JSON.parse(res.body).tC;
      tempValTs = Date.now() / 1000;

      //If the decision changes (first reading, or the limit is crossed), the logic is run again
      //on the next round of the main loop (within about 10 s) and not only at the start of the next period. Otherwise running it again would be useless
      if (before === null || (before < 40) !== (tempVal < 40)) {
        _.si[0].chkTs = 0;
      }
    }

    //Always release the loop, also on errors - otherwise the main script keeps waiting
    loopRunning = false;
  });
}

function USER_OVERRIDE(inst, cmd, callback) {
  //Only control 1 - the other controls work as without the add-on
  if (inst != 0) {
    callback(cmd);
    return;
  }

  //A reading is valid for 15 minutes - old data is not used for control (failed requests do not update the time of the reading)
  let fresh = tempVal !== null && Date.now() / 1000 - tempValTs < 900;

  if (!fresh) {
    //No fresh data: the command of the logic (the control works as without the add-on)
    callback(cmd);
    return;
  }

  //Decision at once, without waiting
  callback(tempVal < 40 ? true : cmd);
}
```

Why this way and not a request in `USER_OVERRIDE`:

- **The control does not depend on the network.** If the other device or service does not answer, `USER_OVERRIDE` does not wait for a timeout on every run, but controls at once with the latest data or without it.
- **The stack stays low.** If `callback` is called inside a `Shelly.call` response handler, setting the outputs of the main script is also run there. In Gen 2 devices there is little stack in response handlers, and the script can stop with the error "Too much recursion". When `callback` is called at once, this does not happen.
- **The memory peak stays lower.** `USER_LOOP` is called when the logic has already been run and its state has been freed. So the HTTP response is not in memory at the same time as the state of the logic.
- **Quick reaction when the decision changes.** When a new reading changes the decision in the middle of a period, for example when the temperature drops below the limit, the response handler sets `_.si[0].chkTs = 0`, and the logic is run on the next round of the main loop. The main loop runs every 10 seconds, so the logic is run within about 10 seconds. The main script runs it in the normal way, not inside the response handler. When the decision does not change, the logic is not run in vain.
