/**
 * One control without history.
 *
 * v10: DO NOT USE THIS. Install the normal script (priceshift.js) and select in the common
 * settings "Number of controls" 1 and "History length" 0. It uses the same amount of memory or less,
 * the result is the same and the numbers can be changed later.
 *
 * If you update from version 3.x where you used this version: install the normal script and change
 * those two settings right after the update (in the update all three controls are kept
 * in use and the history length is 24 rows).
 *
 * This file is included only for compatibility.
 */

//These settings must be before the main script, which reads them at its start (see CNST in priceshift.js)
let INSTANCE_COUNT = 1;
let HIST_LEN = 0;

//__REPLACED_WITH_MAIN_CODE__
