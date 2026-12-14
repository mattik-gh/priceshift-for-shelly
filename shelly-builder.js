/**
 * PriceShift 11.1.0 - electricity price control for Shelly
 * https://github.com/mattik-gh/priceshift-for-shelly
 *
 * Based on version 3.4.0 of shelly-porssisahko, modified by @mattik-gh.
 * Not published or supported by the original author.
 * shelly-porssisahko
 * (c) Jussi isotalo - http://jisotalo.fi
 * https://github.com/jisotalo/shelly-porssisahko
 *
 * License: GNU Affero General Public License v3.0
 * 
 * This file is used for the build/minify process only.
 * NOTE: work-in-progress
 * 
 * Usage:
 *  npm run build : builds and creates files to ./dist
 *  npm start     : runs build and then uploads codes to shelly
 *  npm serve     : serves static file from ./src/statics at local http server port 3000
 *  npm debug     : starts listening to UDP data at port 8001 
 */
const fs = require('fs').promises;
const path = require('path');
const UglifyJS = require("uglify-js");
const minify = require('html-minifier').minify;
const zlib = require('node:zlib');
//v10: static files are compressed with Zopfli (WebAssembly version, no compiler needed).
//The result is standard gzip that every browser decompresses, but 1-3 % smaller than with zlib -
//the largest static files have a size limit (see test/memory.test.js)
const { gzipAsync: zopfliGzip } = require('@gfx/zopfli');

/**
 * v10: compresses a static file (gzip with Zopfli) and returns it as base64.
 * The result is checked by decompressing it with zlib, so a broken file can never get into the script
 */
async function gzipStatic(data) {
  const zipped = Buffer.from(await zopfliGzip(Buffer.from(data), { numiterations: 15 }));

  if (!zlib.gunzipSync(zipped).equals(Buffer.from(data))) {
    throw new Error("gzipStatic(): decompressed data differs from the original");
  }
  return Buffer.from(zipped.toString('base64'), 'utf8');
}
const dgram = require('node:dgram');

//Settings
//Address of the device for uploads: environment variable SHELLY_URL (see README, Skriptin kääntäminen)
const BASE_URL = process.env.SHELLY_URL || "http://192.168.1.50";
const RPC_URL = `${BASE_URL}/rpc`;
const MAX_CODE_CHUNK_SIZE = 1024;
const GZIP = true;
const UDP_DEBUG_PORT = 8001;
const MAX_STATIC_FILE_SIZE = -1; //Max file size served with shelly HTTP in bytes
const MAX_SCRIPT_SIZE = -1; //Max script size allowed in bytes

const log = (...args) => {
  let time = new Date().toISOString();
  time = time.substring(time.indexOf("T") + 1);

  console.log(`${time}:`, ...args);
}

/**
 * Returns all available scripts
 * @returns 
 */
const getScripts = async () => {
  log(`getScripts(): Reading all scripts from shelly...`);
  const res = await fetch(`${RPC_URL}/Script.List`);

  if (res.status !== 200) {
    throw new Error(`getScripts(): Failed to read all scripts: ${JSON.stringify(await res.json())}`)
  }

  const scripts = (await res.json()).scripts;
  log(`getScripts(): Scripts read - found ${scripts.length} scripts`);

  return scripts;
}

/**
 * Returns script id by given script name
 * 
 * If not found -> throws an error!
 * @param {*} name 
 * @returns
 */
const getScriptId = async (name) => {
  log(`getScriptId(): Reading scripts to find script named "${name}"...`);
  const scripts = await getScripts();

  const found = scripts.find(s => s.name.toLowerCase() === name.toLowerCase());

  if (found) {
    log(`getScriptId(): Found script "${found.name}" (id: ${found.id})`);
    return Number(found.id);
  }

  log(`getScriptId(): Script "${name}" was not found`);
  throw new Error(`getScriptId(): Script "${name}" was not found`);
}

/**
 * Creates a new script with given name
 * @param {*} name 
 */
const createScript = async (name) => {
  log(`createScript(): Creating script with name ${name}`);

  const res = await fetch(`${RPC_URL}/Script.Create?name="${encodeURI(name)}"`);

  if (res.status !== 200) {
    throw new Error(`createScript(): Failed to create script "${name}": ${JSON.stringify(await res.json())}`)
  }

  log(`createScript(): Script "${name}" created: ${JSON.stringify(await res.json())}`);
}

/**
 * Deletes script by given script name or id
 * @param {*} name name or id
 */
const deleteScript = async (nameOrId, throwIfNotFound = false) => {
  if (typeof nameOrId === 'string') {
    try {
      nameOrId = await getScriptId(nameOrId);
    } catch (err) {
      if (throwIfNotFound) {
        throw err;
      }

      return;
    }
  }

  log(`deleteScript(): Deleting script with id ${nameOrId}`);
  const res = await fetch(`${RPC_URL}/Script.Delete?id=${nameOrId}`);

  if (res.status !== 200) {
    throw new Error(`deleteScript(): Failed to delete script with id ${nameOrId}: ${JSON.stringify(await res.json())}`)
  }

  log(`deleteScript(): Script with id ${nameOrId} deleted: ${JSON.stringify(await res.json())}`);
}

/**
 * Starts script by given script name or id
 * @param {*} name name or id
 */
/**
 * v11: new - stops script by given id (also when it is not running)
 */
const stopScript = async (id) => {
  log(`stopScript(): Stopping script with id ${id}`);
  const res = await fetch(`${RPC_URL}/Script.Stop?id=${id}`);

  if (res.status !== 200) {
    throw new Error(`stopScript(): Failed to stop script with id ${id}: ${JSON.stringify(await res.json())}`)
  }
}

const startScript = async (nameOrId) => {
  if (typeof nameOrId === 'string') {
    nameOrId = await getScriptId(nameOrId);
  }

  log(`startScript(): Starting script with id ${nameOrId}`);
  const res = await fetch(`${RPC_URL}/Script.Start?id=${nameOrId}`);

  if (res.status !== 200) {
    throw new Error(`startScript(): Failed to start script with id ${nameOrId}: ${JSON.stringify(await res.json())}`)
  }

  log(`startScript(): Script with id ${nameOrId} started: ${JSON.stringify(await res.json())}`);
}

/**
 * Sets script enable to false/true
 * @param {*} name 
 */
const setScriptEnable = async (nameOrId, enable) => {
  if (typeof nameOrId === 'string') {
    nameOrId = await getScriptId(nameOrId);
  }

  log(`setScriptEnable(): Setting script with id ${nameOrId} to enable: ${enable}`);
  const res = await fetch(`${RPC_URL}/Script.SetConfig?id=${nameOrId}&config={"enable":${enable}}`);

  if (res.status !== 200) {
    throw new Error(`setScriptEnable(): Failed to set script with id ${nameOrId} enable to ${enable}: ${JSON.stringify(await res.json())}`)
  }

  log(`setScriptEnable(): Script with id ${nameOrId} enable set to ${enable}: ${JSON.stringify(await res.json())}`);
}

/**
 * Uploads file contents to a script with given name
 * @param {*} name 
 * @param {*} filePath 
 */
const uploadScript = async (name, id, filePath) => {
  log(`uploadScript(): Starting upload of script "${name}" with id ${id} from file "${filePath}"`);
  const data = await fs.readFile(filePath);

  let pos = 0;
  let firstTime = true;
  while (pos < data.byteLength) {
    const codeChunk = data.subarray(pos, pos + MAX_CODE_CHUNK_SIZE);

    //log(`uploadScript(): Uploading script "${name}" ${pos}...${pos + codeChunk.byteLength}/${data.byteLength}... (${RPC_URL}/Script.PutCode?id=${id}&code="${encodeURIComponent(codeChunk.toString())}"&append=${!firstTime})`);
    log(`uploadScript(): Uploading script "${name}" ${pos}...${pos + codeChunk.byteLength}/${data.byteLength}...`);
    const res = await fetch(`${RPC_URL}/Script.PutCode?id=${id}&code="${encodeURIComponent(codeChunk.toString())}"&append=${!firstTime}`);

    if (res.status !== 200) {
      throw new Error(`uploadScript(): Failed to upload script chunk ${pos}...${pos + codeChunk.byteLength}/${data.byteLength}: ${JSON.stringify(await res.text())}`)
    }

    log(`uploadScript(): Uploading script "${name}" ${pos}...${pos + codeChunk.byteLength}/${data.byteLength} successful: ${JSON.stringify(await res.json())}"`);

    pos += codeChunk.byteLength;
    firstTime = false;
  }
  log(`uploadScript(): Upload of script "${name}" with id ${id} from file "${filePath} done!"`);
}


/**
 * Minifies the script file and writes to ./dist directory
 * @param {*} filePath 
 * @param {*} distPath 
 */
/**
 * v11: version of the static files for the browser cache - a short hash of their contents (see staticVersion)
 * Changes whenever any static file changes, also between releases
 */
let STATIC_VERSION = "";

/**
 * v11: folder of the name lists of the Shelly scripts: original name -> shortened name of the top level
 * The tests read internal values of the build with the original names. Not in git (see .gitignore)
 */
const SCRIPT_NAMES = './dist/names';

/**
 * v11: names of the top level that are not shortened (see renameTop)
 * Names that the add-ons and user scripts use (see README, Callable functions). Names defined by the add-ons
 * (USER_CONFIG, INSTANCE_COUNT...) are not declared in the main script, so they are kept as they are
 * E: not used, a built-in object of Espruino (the engine of the Shelly scripts). Not on the measured firmware
 * (2.0.3, 2.2.0), but a later one could have it, and a shortened name E would hide it
 */
const TOP_RESERVED = ["_", "CNST", "loopRunning", "calcPrices", "E"];

/**
 * v11: shortens the names of the top level of a minified Shelly script (about 1.6 kB smaller, and less memory)
 * A new name is only a name that is not used anywhere in the script: no local variable, parameter or other name has it.
 * The Shelly script engine does not hoist var: the minifier can give a value to a local variable before its var statement,
 * and on the device that value goes to the global variable of the same name. Before, that only made an unused global
 * variable (for example n), but a shortened name of the top level could be the same and be overwritten (measured on
 * Shelly Pro 2: a local h overwrote the function manualSaved). So UglifyJS can't shorten them (mangle.toplevel), as it
 * gives a local variable the same name as a global one that the function does not use.
 * The code does not change otherwise: printing the parsed code again gives the same code (see test/build-scope.test.js)
 *
 * @param {string} code minified script (names of the top level not shortened)
 * @param {object} names filled with original name -> new name
 */
function renameTop(code, names) {
  const ast = UglifyJS.parse(code);
  ast.figure_out_scope();
  const used = new Set(TOP_RESERVED.concat(("do if in for let new try var case else enum eval null this true void with break catch class const "
    + "false super throw while yield delete export import public return static switch typeof default extends finally package private "
    + "continue debugger function arguments interface protected implements instanceof NaN Infinity undefined").split(" ")));
  ast.walk(new UglifyJS.TreeWalker(node => {
    if (node instanceof UglifyJS.AST_Symbol && node.name) {
      used.add(node.name);
    }
  }));

  const first = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ$_";
  const next = first + "0123456789";
  let n = 0;
  const fresh = () => {
    for (;;) {
      //a...z A...Z $ _, then two characters (aa, ab...), then three
      let i = n++;
      let name = "";
      if (i < first.length) {
        name = first[i];
      } else if ((i -= first.length) < first.length * next.length) {
        name = first[Math.floor(i / next.length)] + next[i % next.length];
      } else {
        i -= first.length * next.length;
        name = first[Math.floor(i / next.length / next.length)] + next[Math.floor(i / next.length) % next.length] + next[i % next.length];
      }
      if (!used.has(name)) {
        used.add(name);
        return name;
      }
    }
  };

  //The most used names get the shortest new names
  const defs = [];
  ast.variables.each(def => {
    if (!def.undeclared && !TOP_RESERVED.includes(def.name)) {
      defs.push(def);
    }
  });
  defs.sort((a, b) => (b.orig.length + b.references.length) - (a.orig.length + a.references.length) || (a.name < b.name ? -1 : 1));

  for (const def of defs) {
    const name = fresh();
    names[def.name] = name;
    def.orig.forEach(node => node.name = name);
    def.references.forEach(node => node.name = name);
  }
  return ast.print_to_string({ comments: "some" });
}

/**
 * v11: the Shelly script engine does not hoist var (see renameTop): a value given to a local variable before its var
 * statement goes to a global variable, which then stays in memory (for example a Date object). The minifier can move
 * a var statement after the first use of the variable (it joins var statements), so such variables are declared
 * at the start of their function with an own statement without a value (var x;). Only these variables: moving all
 * var statements (compress.hoist_vars) changed the code so much that calcPrices stopped with "Too much recursion" on Gen 2
 *
 * @param {string} code minified script
 * @param {object} early filled with function of the top level -> count of variables declared at its start
 *   (checked by test/build-scope.test.js: a new place needs a device test with a Gen 2 device)
 */
function declareEarly(code, early) {
  const ast = UglifyJS.parse(code);
  ast.figure_out_scope();
  let count = 0;
  const walker = new UglifyJS.TreeWalker(node => {
    if (!(node instanceof UglifyJS.AST_Lambda)) {
      return;
    }
    const vars = [];
    node.variables.each(def => {
      const decl = Math.min(...def.orig.map(o => o.start.pos));
      if (!(def.orig[0] instanceof UglifyJS.AST_SymbolFunarg) && def.references.some(r => r.start.pos < decl)) {
        vars.push(new UglifyJS.AST_VarDef({ name: new UglifyJS.AST_SymbolVar({ name: def.name }) }));
      }
    });
    if (vars.length > 0) {
      node.body.unshift(new UglifyJS.AST_Var({ definitions: vars }));
      const top = walker.stack.find(s => s instanceof UglifyJS.AST_Defun) || node;
      const name = top.name ? top.name.name : "?";
      early[name] = (early[name] || 0) + vars.length;
      count += vars.length;
    }
  });
  ast.walk(walker);
  return count > 0 ? ast.print_to_string({ comments: "some" }) : code;
}

/**
 * v11: the static files are referred to with ?r=<file>&v=<version>, and the script allows the browser to keep them
 * in its cache (the main page is never cached). A new version is a new address, so an old copy can't be used
 * index.html is left out (it is not cached), and so is the local development file dev.local.js
 */
const staticVersion = async (files) => {
  const hash = require('crypto').createHash('sha1');
  //v11: also the build itself and the minifier version - they change the files too (otherwise a browser could keep an old
  //copy, for example after a change of the minifier settings)
  hash.update(await fs.readFile(__filename));
  hash.update(require('uglify-js/package.json').version);
  for (let file of files.sort()) {
    if (file != 'index.html' && file != 'dev.local.js') {
      hash.update(file);
      hash.update(await fs.readFile(path.join('./src/statics', file)));
    }
  }
  return hash.digest('hex').substring(0, 8);
}

const createDistFile = async (filePath, distPath, isShellyScript) => {
  log(`createDistFile(): Minifying script "${filePath}"...`);
  let data = (await fs.readFile(filePath)).toString();

  if (!isShellyScript) {
    //v11: version of the static files (see staticVersion)
    data = data.replace(/__V__/g, STATIC_VERSION);
  }

  if (isShellyScript) {
    let staticFileMatches = data.matchAll(/\#\[(.*)\]/gm);
    for (const staticFileMatch of staticFileMatches) {
      //v11: a function, so that $ patterns in the content are not special (see after-build.js)
      const content = (await fs.readFile(path.join('./dist/statics', staticFileMatch[1]))).toString();
      data = data.replace(staticFileMatch[0], () => content);
    }
  }

  let outputBuffer = Buffer.alloc(0);
  let gzippedBuffer = Buffer.alloc(0);

  if (filePath.endsWith(".js")) {
    //Shelly scripts: let and const are changed to var before minifying (not needed for the browser files)
    //Older firmware (for example 1.3.2 on Gen 2) handles let and const like var (no block scope).
    //The minifier would otherwise give a variable inside a block the same name as a variable outside it,
    //and on such firmware the inner one would overwrite the outer one.
    //With var the minifier knows the real scope, so the code works the same on all firmware versions.
    if (isShellyScript) {
      data = UglifyJS.parse(data).transform(new UglifyJS.TreeTransformer(function (node) {
        if (node instanceof UglifyJS.AST_Let || node instanceof UglifyJS.AST_Const) {
          return new UglifyJS.AST_Var({
            start: node.start,
            end: node.end,
            definitions: node.definitions.map(def => {
              def.name = new UglifyJS.AST_SymbolVar(def.name);
              return def;
            })
          });
        }
      })).print_to_string({ comments: "some" });
    }

    const minified = UglifyJS.minify(data, {
      toplevel: true,
      output: {
        comments: "some" //leaving @license comment
      },
      mangle: {
        //Names of the top level are not shortened here (v11: for a Shelly script they are shortened after this, see renameTop)
        toplevel: false,
        reserved: [
          //Some issues atm. with global constants -> setting so that names will not be mangled
          "CNST",
          "_" //Keeping state variable name as _ for user scripts
        ]
      },
      compress: {
        pure_funcs: [
          'DBG',
          'me'
        ],
        unsafe: true,
        //v11: browser files: let and const are not changed to var. All files of the page share the global scope, so a
        //var at the top level of one file (a block) could clash with a name of another file (for example d in index.html)
        varify: isShellyScript
      },
    });

    if (minified.error) {
      log(`createDistFile(): Minifying script "${filePath}" failed: ${minified.error}`);
      throw new Error(`createDistFile(): Minifying script "${filePath}" failed: ${minified.error}`);
    }

    
    outputBuffer = minified.code;
    
    if (isShellyScript) {
      //v11: names of the top level shortened (see renameTop)
      const names = {};
      const early = {};
      outputBuffer = renameTop(declareEarly(outputBuffer, early), names) + "\n//end";

      //v11: original and shortened names of the top level for the tests of the build (see test/sim/shelly-sim.js)
      //Not uploaded to the device: upload() takes only the files directly in ./dist (the main script)
      await fs.mkdir(SCRIPT_NAMES, { recursive: true });
      await fs.writeFile(path.join(SCRIPT_NAMES, path.basename(distPath, '.js') + '.names.json'), JSON.stringify(names, null, 1));
      //v11: variables declared at the start of their function (see declareEarly)
      await fs.writeFile(path.join(SCRIPT_NAMES, path.basename(distPath, '.js') + '.early.json'), JSON.stringify(early, null, 1));
    }

    if (GZIP && !isShellyScript) {
      gzippedBuffer = await gzipStatic(outputBuffer);
    }

    log(`createDistFile(): Minifying script "${filePath}" done - size is now ${(100.0 - (minified.code.length / data.length * 100.0)).toFixed(0)}% smaller`);

  } else if (filePath.endsWith(".html") || filePath.endsWith(".css")) {
    //CSS comments (including the license header) are removed - the HTML minifier does not touch them in a .css file
    if (filePath.endsWith(".css")) {
      data = data.replace(/\/\*[\s\S]*?\*\//g, "");
    }

    const minified = minify(data, {
      removeAttributeQuotes: true,
      preserveLineBreaks: false,
      removeTagWhitespace: true,
      collapseWhitespace: true,
      removeComments: true,
      removeOptionalTags: true,
      removeScriptTypeAttributes: true,
      useShortDoctype: true,
      minifyCSS: true,
      minifyJS: true,
      removeRedundantAttributes: true,
      html5: true,
    });

    let trimmedData = minified.replace(/[\n\r]/g, '');
    trimmedData = trimmedData.replace(/\s+/g, " ");
    /*
        if (filePath.endsWith(".css")) {
          trimmedData = trimmedData.replaceAll("{ ", "{");
          trimmedData = trimmedData.replaceAll(" {", "{");
          trimmedData = trimmedData.replaceAll(" }", "}");
          trimmedData = trimmedData.replaceAll("} ", "}");
          trimmedData = trimmedData.replaceAll(": ", ":");
          trimmedData = trimmedData.replaceAll("; ", ";");
        }
    */
    outputBuffer = Buffer.from(trimmedData, 'utf8');

    if (GZIP) {
      gzippedBuffer = await gzipStatic(outputBuffer);
    }

  } else {
    outputBuffer = Buffer.from(data, 'utf8');
  }
  //log(data);
  //log(minified.code);

  log(`createDistFile(): Creating dist file for "${filePath}" done`);

  await fs.writeFile(distPath, GZIP && !isShellyScript ? gzippedBuffer : outputBuffer);

  if (GZIP && !isShellyScript) {
    const fileExt = path.extname(distPath);

    await fs.writeFile(distPath.replace(fileExt, `.nozip${fileExt}`), outputBuffer);
  }
}

/**
 * Uploads script file/s() from ./dist to the Shelly
 * Orders by name
 * v11: without files only the main script (the files directly in ./dist), others with their path in ./dist
 * (for example addons/priceshift-addon-temperature.js) - the name of the script is the name of the file
 */
const upload = async (files = []) => {
  if (!files || files.length === 0) {
    files = await fs.readdir('./dist', { recursive: false });
  }

  for (let file of files.sort()) {
    const distPath = path.join('./dist', file);
    const fileInfo = await fs.stat(distPath);

    if (!fileInfo.isFile()) {
      continue;
    }
    //v11: an existing script is overwritten (the first chunk replaces the code), not deleted and created again:
    //the id (and the address /script/<id>/) stays the same, and deleting a script crashes the device if it has
    //virtual components (Shelly firmware 2.0.1 - 2.0.3, see test/README.md)
    const name = path.basename(file);
    let id = null;
    try {
      id = await getScriptId(name);
      await stopScript(id);
    } catch (err) {
      await createScript(name);
      id = await getScriptId(name);
    }
    await uploadScript(name, id, distPath);
    await setScriptEnable(id, true);
    await startScript(id);
  }

  log(`All files uploaded!`);
  printStats();
}

/**
 * currency: hint of a setting on the settings page: <b class="ph" ...>Name<span>hint</span></b>
 */
const HINT = /(<b class="ph"[^>]*>)([^<]*)<span>([\s\S]*?)<\/span><\/b>/g;

/**
 * currency: versions of the settings page and its translations without the hints of the settings (help texts behind the
 * names), dist/statics/tab-config.nohint.html and en-config.nohint.js. The add-on versions use them (see after-build.js):
 * they have more code, and the hints take ~2.7 kB of the script. A translation is left out only if its text is not used
 * anywhere else on the settings page
 */
async function noHints() {
  const html = (await fs.readFile('./src/statics/tab-config.html')).toString();
  const texts = new Set();
  const page = html.replace(HINT, (m, b, name, hint) => {
    hint.split(/<[^>]+>/).forEach(x => x.trim() && texts.add(x.trim()));
    return '<b>' + name + '</b>';
  });
  const others = page + await fs.readFile('./src/statics/tab-config.js') + await fs.readFile('./src/statics/tab-config-ext.js');
  const en = (await fs.readFile('./src/statics/en-config.js')).toString().split('\n').filter(line => {
    const m = line.match(/^\s*("(?:[^"\\]|\\.)*"):/);
    return !(m && texts.has(JSON.parse(m[1])) && !others.includes(JSON.parse(m[1])));
  }).join('\n');

  await fs.mkdir('./dist/nohint');
  await fs.writeFile('./dist/nohint/tab-config.html', page);
  await fs.writeFile('./dist/nohint/en-config.js', en);
  await createDistFile('./dist/nohint/tab-config.html', './dist/statics/tab-config.nohint.html', false);
  await createDistFile('./dist/nohint/en-config.js', './dist/statics/en-config.nohint.js', false);
  await fs.rm('./dist/nohint', { recursive: true });
}

/**
 * Builds and creates ./dist files from all ./src files
 */
const build = async (files = []) => {
  await fs.rm('./dist', { recursive: true, force: true });
  await fs.mkdir('./dist');
  await fs.mkdir('./dist/statics');

  //Static files (build all)
  let staticFiles = await fs.readdir('./src/statics', { recursive: false });
  STATIC_VERSION = await staticVersion(staticFiles);
  log(`Version of the static files: ${STATIC_VERSION}`);

  for (let file of staticFiles.sort()) {
    const filePath = path.join('./src/statics', file);
    const distPath = path.join('./dist/statics', file);

    const fileInfo = await fs.stat(filePath);

    if (!fileInfo.isFile()) {
      continue;
    }
    await createDistFile(filePath, distPath, false);
  }

  //currency: the settings page without the hints for the add-on versions (see noHints)
  await noHints();


  //Shelly files (build all or provided ones)
  if (!files || files.length === 0) {
    files = await fs.readdir('./src', { recursive: false });
  }

  for (let file of files.sort()) {
    const filePath = path.join('./src', file);
    const distPath = path.join('./dist', file);

    const fileInfo = await fs.stat(filePath);

    if (!fileInfo.isFile()) {
      continue;
    }

    await createDistFile(filePath, distPath, true);
  }
  log(`All files built!`);
  printStats();
}

const printStats = async () => {

  log('--------------------------------------------------');
  log('Static files:');
  log('');
  let statics = await fs.readdir('./dist/statics', { recursive: false });
  for (let file of statics.sort()) {

    if (file.includes(".nozip.")) {
      continue;
    }

    const distPath = path.join('./dist/statics', file);
    const fileInfo = await fs.stat(distPath);

    if (!fileInfo.isFile()) {
      continue;
    }

    log(`  ${file}`);
    if (MAX_STATIC_FILE_SIZE > 0 && MAX_STATIC_FILE_SIZE - fileInfo.size < 100) {
      log(`    ${(fileInfo.size / 1024.0).toFixed(1)} KB\t${(MAX_STATIC_FILE_SIZE - fileInfo.size)} bytes left (used ${(fileInfo.size / MAX_STATIC_FILE_SIZE * 100.0).toFixed(0)} %) <---- WARNING!!!`);
    } else if (MAX_STATIC_FILE_SIZE > 0) {
      log(`    ${(fileInfo.size / 1024.0).toFixed(1)} KB\t${(MAX_STATIC_FILE_SIZE - fileInfo.size)} bytes left (used ${(fileInfo.size / MAX_STATIC_FILE_SIZE * 100.0).toFixed(0)} %)`);
    } else {
      log(`    ${(fileInfo.size / 1024.0).toFixed(1)} KB`);
    }
  }

  log('--------------------------------------------------');
  let files = await fs.readdir('./dist', { recursive: false });

  log('File stats:');
  log('');

  let count = 0;
  for (let file of files.sort()) {
    const distPath = path.join('./dist', file);
    const fileInfo = await fs.stat(distPath);

    if (!fileInfo.isFile()) {
      continue;
    }

    log(`  ${file}`);
    if (MAX_SCRIPT_SIZE > 0) {
      log(`    ${(fileInfo.size / 1024.0).toFixed(1)} KB\t${(MAX_SCRIPT_SIZE - fileInfo.size)} bytes left (used ${(fileInfo.size / MAX_SCRIPT_SIZE * 100.0).toFixed(0)} %)`);
    } else {
      log(`    ${(fileInfo.size / 1024.0).toFixed(1)} KB`);
    }
    count++;
  }
  log('');
  log(`Scripts in use ${count}/3`);

  log('--------------------------------------------------');
}

const uploadAndBuildAll = async () => {
  await buildAll();
  await uploadAll();
}

const listenUdp = async () => {
  fs.unlink("./log.txt").catch(err => { });

  const socket = dgram.createSocket('udp4');

  socket.addListener('message', (msg, rinfo) => {
    let str = msg.toString('utf-8');
    str = str.substring(str.indexOf("|") + 1);
    str = str.substring(str.indexOf(" ") + 1);
    str = str.trim();

    if (str.includes("1 clears ")) {
      return;
    }

    log(str);

    let time = new Date().toISOString();
    time = time.substring(time.indexOf("T") + 1);
    fs.appendFile("./log.txt", `${time}: ${str} \n`).catch();
  });

  socket.bind(UDP_DEBUG_PORT, () => {
    log(`Listening to UDP port ${UDP_DEBUG_PORT}`);
  });
}

//Handling command line parameters
const args = process.argv.splice(2);

switch (args[0]) {
  case '--buildAll':
    build();
    break;

  case '--build':
    build([args[1]]);
    break;

  case '--uploadAll':
    upload();
    break;

  case '--upload':
    upload([args[1]]);
    break;

  case '--debug':
    listenUdp();
    break;

  case undefined:
  default:
    console.log(`Error: Unknown command-line arguments: ${args}`);
}

//