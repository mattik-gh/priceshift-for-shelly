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
 * Build step after shelly-builder.js: the add-on versions (src/after-build) and (v11) the price proxies (src/proxy).
 */
const fs = require('fs').promises;
const path = require('path');
const zlib = require('zlib');
const UglifyJS = require('uglify-js');

const SOURCE_PATH = './src/after-build/';
//v11: the add-on versions, separate tools (scripts without the main code) and the price proxies in own folders
const ADDON_PATH = './dist/addons/';
const TOOLS_PATH = './dist/tools/';
const PROXY_PATH = './dist/proxy/';

/** v11: price proxies - one source, one file for each source of the prices (see variant) */
const PROXY_SOURCE = './src/proxy/proxy.js';
const PROXY_VARIANTS = ['nordpool', 'entso', 'energycharts'];

/**
 * v11: code of one proxy variant from the common source: lines between //#<variant> and //#end are kept
 * for that variant only, the lines of the other variants are left out (the marker lines too)
 * v11: a block can be for several variants: //#nordpool,energycharts
 * v11.1: the last line is //end as in the other scripts
 *
 * @param {string} code source (src/proxy/proxy.js)
 * @param {string} name variant (nordpool, entso, energycharts)
 */
function variant(code, name) {
  const out = [];
  let block = null;

  for (const line of code.split('\n')) {
    const m = line.trim().match(/^\/\/#([\w,]+)$/);
    if (m) {
      if (m[1] === 'end') {
        if (!block) {
          throw new Error('variant(): //#end without a block');
        }
        block = null;
      } else {
        const names = m[1].split(',');
        if (block || !names.every(x => PROXY_VARIANTS.includes(x))) {
          throw new Error(`variant(): unexpected //#${m[1]}`);
        }
        block = names;
      }
      continue;
    }
    if (!block || block.includes(name)) {
      out.push(line);
    }
  }
  if (block) {
    throw new Error('variant(): //#' + block + ' without //#end');
  }
  return out.join('\n').trimEnd() + '\n//end';
}

/**
 * v11.1: published price proxy of a source: its variant (see variant), the code part compacted like in the add-ons
 * (see PROXY_CODE_MARKER) and the build id. variant ends with //end, which is added again after the compacting
 *
 * @param {string} code source of the proxies (src/proxy/proxy.js)
 * @param {string} name source of the prices (see PROXY_VARIANTS)
 */
function proxyBuild(code, name) {
  code = variant(code, name).slice(0, -'//end'.length);
  if (!PROXY_CODE_MARKER.test(code)) {
    throw new Error('after-build: proxy-' + name + ': no // CODE heading after the settings');
  }
  return stampBuild(compactAddon('proxy-' + name, code, PROXY_CODE_MARKER).trimEnd() + '\n//end');
}

/**
 * v11: package of the proxy for Node.js (tar.gz): installer, runtime, the proxies and the READMEs in one folder
 * The same content gives always the same package: fixed time and owner (root) of the files, fixed order, and no
 * time in the gzip header. So the package changes in the repository only when its content changes, and the edit
 * times of the files are not published
 */
const PROXY_PACKAGE = [
  ['install.sh', './proxy/install.sh', 0o755],
  ['node-run.js', './proxy/node-run.js', 0o644],
  ['proxy-nordpool.js', './dist/proxy/proxy-nordpool.js', 0o644],
  ['proxy-entso.js', './dist/proxy/proxy-entso.js', 0o644],
  ['proxy-energycharts.js', './dist/proxy/proxy-energycharts.js', 0o644],
  ['README.md', './proxy/README.md', 0o644],
  ['README.fi.md', './proxy/README.fi.md', 0o644]
];
const PROXY_PACKAGE_DIR = 'priceshift-proxy';
/** Time of the files in the package (1.1.2026 00:00 UTC) */
const PROXY_PACKAGE_TIME = 1767225600;

/**
 * Tar archive (ustar) gzipped, with fixed times and owners
 *
 * @param {Array<[string, Buffer, number]>} entries [name, content, mode] (a name ending with / is a folder)
 */
function tarGz(entries) {
  const blocks = [];

  for (const [name, data, mode] of entries) {
    const h = Buffer.alloc(512);
    const field = (value, offset, length) => h.write(value, offset, length, 'ascii');
    const octal = (value, offset, length) => field(value.toString(8).padStart(length - 1, '0') + '\0', offset, length);
    const dir = name.endsWith('/');

    field(name, 0, 100);
    octal(mode, 100, 8);
    octal(0, 108, 8);
    octal(0, 116, 8);
    octal(dir ? 0 : data.length, 124, 12);
    octal(PROXY_PACKAGE_TIME, 136, 12);
    field('        ', 148, 8);
    field(dir ? '5' : '0', 156, 1);
    field('ustar\0' + '00', 257, 8);
    field('root', 265, 32);
    field('root', 297, 32);
    let sum = 0;
    for (const b of h) {
      sum += b;
    }
    field(sum.toString(8).padStart(6, '0') + '\0 ', 148, 8);
    blocks.push(h);

    if (!dir) {
      blocks.push(data, Buffer.alloc((512 - data.length % 512) % 512));
    }
  }
  blocks.push(Buffer.alloc(1024));

  const gz = zlib.gzipSync(Buffer.concat(blocks), { level: 9 });
  //OS of the gzip header: always Unix (zlib puts the OS it was built for)
  gz[9] = 3;
  return gz;
}

/** v11: the proxy package from the files (the proxies must be built first) */
async function proxyPackage() {
  const entries = [[PROXY_PACKAGE_DIR + '/', Buffer.alloc(0), 0o755]];

  for (const [name, source, mode] of PROXY_PACKAGE) {
    entries.push([PROXY_PACKAGE_DIR + '/' + name, await fs.readFile(source), mode]);
  }
  return tarGz(entries);
}

/**
 * v11: end of the settings in an add-on: a line "/// Code - ..." (or "/// Koodi - ...") and a line of slashes after it.
 * The settings and their comments above are kept as they are, the code below is compacted (see compactAddon)
 */
const CODE_MARKER = /^\/{3} (Code|Koodi) - [^\n]*\n\/{5,}\n/m;

/**
 * v11.1: end of the settings in a price proxy: the heading "// CODE" between two lines of dashes. Compacted like an add-on
 * (see compactAddon): the settings and their comments stay, the code below is on one line without comments. The script
 * engine of a Shelly reads the code as text when running it, so comments and whitespace inside loops cost time
 */
const PROXY_CODE_MARKER = /^\/\/-{10,}\n\/\/ CODE\n\/\/-{10,}\n/m;

/**
 * v11: compacts the code part of an add-on (below CODE_MARKER): comments and whitespace are removed and the code is on
 * one line. Names are not shortened and the code is not changed otherwise (the add-on uses names of the main script,
 * and its top-level names must not collide with the shortened names of the main script). An add-on without the marker
 * is kept as it is. The source (src/after-build) stays readable, the published file is meant to be edited only in its settings
 *
 * @param {string} file name of the add-on (for errors)
 * @param {string} data source of the add-on
 * @param {RegExp} marker end of the settings (v11.1: PROXY_CODE_MARKER for the price proxies)
 */
function compactAddon(file, data, marker = CODE_MARKER) {
  const m = data.match(marker);
  if (!m) {
    return data;
  }
  const end = m.index + m[0].length;
  let ast;
  try {
    ast = UglifyJS.parse(data.substring(end));
    expandState(ast);
  } catch (e) {
    throw new Error(file + ': ' + e.message);
  }
  return data.substring(0, end) + ast.print_to_string({ comments: false }) + '\n';
}

/**
 * v11: named values of an add-on in one string (see priceshift-open-meteo-api.js): the add-on defines at the top level
 * const STATE_FIELDS = { name: [position, bytes, factor, addition, count], ... } (count optional: a list of values, used
 * with an index: stateGet(name, index), stateSet(name, value, index)), const STATE_SIZE = <number> (optional: size of
 * the fields, the own data of the add-on follows),
 * the string addonState and the functions stateGet(name) and stateSet(name, value). In the source they work as functions
 * (the simulator runs them as they are). Here the calls are replaced by the string handling itself and the definitions
 * are left out, so they take no memory in the device (each function would take ~80 B).
 * The name must be a text. The index, and the value of stateSet if the field has several bytes or an addition, must be
 * a simple expression (name, number or property), because it is repeated. null is stored as 0 in a field with an addition. Stored = round(value * factor + addition), with addition > 0 stored 0 = null
 *
 * @param {UglifyJS.AST_Toplevel} ast code part of the add-on (changed in place)
 */
function expandState(ast) {
  const defs = {};
  //Definitions at the top level
  ast.body = ast.body.filter(node => {
    if (node instanceof UglifyJS.AST_Definitions && node.definitions.length === 1 && ['STATE_FIELDS', 'STATE_SIZE'].includes(node.definitions[0].name.name)) {
      defs[node.definitions[0].name.name] = new Function('return ' + node.definitions[0].value.print_to_string())();
      return false;
    }
    if (node instanceof UglifyJS.AST_Defun && ['stateGet', 'stateSet'].includes(node.name.name)) {
      return false;
    }
    return true;
  });
  const fields = defs.STATE_FIELDS;
  if (!fields) {
    return;
  }

  const expr = (code) => UglifyJS.parse('(' + code + ')').body[0].body;

  ast.transform(new UglifyJS.TreeTransformer(null, (node) => {
    if (node instanceof UglifyJS.AST_SymbolRef && node.name === 'STATE_SIZE' && defs.STATE_SIZE !== undefined) {
      return expr(String(defs.STATE_SIZE));
    }
    if (!(node instanceof UglifyJS.AST_Call) || !(node.expression instanceof UglifyJS.AST_SymbolRef) || !['stateGet', 'stateSet'].includes(node.expression.name)) {
      return node;
    }
    const name = node.args[0] instanceof UglifyJS.AST_String ? node.args[0].value : null;
    const f = fields[name];
    if (!f) {
      throw new Error(`${node.expression.name}: unknown field ${node.args[0] ? node.args[0].print_to_string() : ''}`);
    }
    const [pos0, n, factor, add, count] = f;
    const get = node.expression.name === 'stateGet';
    const simple = (a) => a instanceof UglifyJS.AST_SymbolRef || a instanceof UglifyJS.AST_Constant
      || (a instanceof UglifyJS.AST_UnaryPrefix && a.operator === '-' && a.expression instanceof UglifyJS.AST_Number)
      || (a instanceof UglifyJS.AST_PropAccess && simple(a.expression) && (a instanceof UglifyJS.AST_Dot || simple(a.property)));

    //Position of the value: a list field is used with an index (stateGet(name, index), stateSet(name, value, index))
    const index = node.args[get ? 1 : 2];
    if (!count !== !index) {
      throw new Error(`${node.expression.name}("${name}"): ${count ? 'the index is missing' : 'the field is not a list'}`);
    }
    if (index && !simple(index)) {
      throw new Error(`${node.expression.name}("${name}"): the index must be a name, a number or a property (it is repeated)`);
    }
    const at = (i) => index ? `${pos0 + i}+${index.print_to_string()}${n > 1 ? '*' + n : ''}` : String(pos0 + i);
    const byte = (i) => `addonState.charCodeAt(${at(i)})`;

    if (get) {
      let raw = byte(0);
      for (let i = 1; i < n; i++) {
        raw = `(${raw}*256+${byte(i)})`;
      }
      const value = add ? `(${raw}-${add})` : raw;
      const scaled = factor !== 1 ? `${value}/${factor}` : value;
      return expr(add ? `${raw}?${scaled}:null` : scaled);
    }

    const arg = node.args[1];
    if (!arg || ((n > 1 || add) && !simple(arg))) {
      throw new Error(`stateSet("${name}"): the value must be a name, a number or a property (it is repeated)`);
    }
    //null is stored as 0 (= no value) in a field with an addition
    let v = `Math.round(${arg.print_to_string()}${factor !== 1 ? '*' + factor : ''}${add ? '+' + add : ''})`;
    if (add) {
      v = arg instanceof UglifyJS.AST_Null ? '0' : `(${arg.print_to_string()}===null?0:${v})`;
    }
    const bytes = [];
    for (let i = n - 1; i >= 0; i--) {
      bytes.push(i ? `${v}>>>${8 * i}&255` : `${v}&255`);
    }
    return expr(`addonState=addonState.substring(0,${at(0)})+String.fromCharCode(${bytes.join(',')})+addonState.substring(${at(n)})`);
  }));

  //Nothing of the definitions may be left
  ast.walk(new UglifyJS.TreeWalker(node => {
    if (node instanceof UglifyJS.AST_SymbolRef && ['stateGet', 'stateSet', 'STATE_FIELDS', 'STATE_SIZE'].includes(node.name)) {
      throw new Error(`${node.name} is still used (only stateGet("name") and stateSet("name", value) calls are replaced)`);
    }
  }));
}

/** v11: placeholder of the build id in the scripts (main script _.s.b, proxy st.b) */
const BUILD_PLACEHOLDER = '"__BUILD__"';

/**
 * v11: sets the build id: the first 7 hex characters of the SHA-256 of the built script with the placeholder
 * -> the same code always gives the same id, and any change gives a new one (no git hash: dist is in git)
 */
function stampBuild(code) {
  if (code.split(BUILD_PLACEHOLDER).length !== 2) {
    throw new Error('build id placeholder ' + BUILD_PLACEHOLDER + ' must be in the script exactly once');
  }
  const id = require('crypto').createHash('sha256').update(code, 'utf8').digest('hex').substring(0, 7);
  return code.replace(BUILD_PLACEHOLDER, '"' + id + '"');
}

const run = async () => {
  let filePath = `dist/priceshift.js`;
  //Main code with the placeholder: each add-on build gets its own id
  let mainCode = (await fs.readFile(filePath)).toString();

  //currency: the add-on versions have the settings page without the hints (see noHints in shelly-builder.js)
  let addonCode = mainCode;
  for (const [file, noHint] of [['tab-config.html', 'tab-config.nohint.html'], ['en-config.js', 'en-config.nohint.js']]) {
    const page = (await fs.readFile('./dist/statics/' + file)).toString();
    if (addonCode.split(page).length !== 2) {
      throw new Error('after-build: ' + file + ' not found once in the main code');
    }
    addonCode = addonCode.replace(page, (await fs.readFile('./dist/statics/' + noHint)).toString());
  }

  //v11.1: the last line of every script is //end, so it shows that the whole script is there. In an add-on version, the
  //main code ends with //end of main
  if (!addonCode.endsWith('\n//end')) {
    throw new Error('after-build: the main code does not end with //end');
  }
  addonCode = addonCode.slice(0, -'//end'.length) + '//end of main';

  //Creating all examples
  let files = await fs.readdir(SOURCE_PATH, { recursive: false });
  await fs.mkdir(ADDON_PATH, { recursive: true });
  await fs.mkdir(TOOLS_PATH, { recursive: true });
  await fs.mkdir(PROXY_PATH, { recursive: true });

  for (let file of files) {
    const sourcePath = path.join(SOURCE_PATH, file);
    let data = (await fs.readFile(sourcePath)).toString();

    //v11: an add-on version has the main code, a tool (for example the settings script) is a separate script
    const addon = data.includes('//__REPLACED_WITH_MAIN_CODE__');
    const destPath = path.join(addon ? ADDON_PATH : TOOLS_PATH, file);

    //v11: the code part of an add-on is compacted (the separate tools are kept as they are)
    if (addon) {
      data = compactAddon(file, data);
    }

    //Replacing the main script placeholder with actualy code
    //v11: a function, so that the code is inserted as it is: with a text, replace() treats $& $' $` $$ in it as special
    //patterns (the shortened top-level name $ gave "$&&", which inserted the placeholder into the code)
    data = data.replace('//__REPLACED_WITH_MAIN_CODE__', () => addonCode).trimEnd() + '\n//end';

    console.log("After build file:", destPath);

    //Only the scripts with the main code have the build id (not the separate settings script)
    await fs.writeFile(destPath, Buffer.from(data.includes(BUILD_PLACEHOLDER) ? stampBuild(data) : data, 'utf8'));
  }

  //Main script last (the add-ons above need it with the placeholder)
  if (mainCode.includes(BUILD_PLACEHOLDER)) {
    console.log("After build file:", filePath);
    await fs.writeFile(filePath, Buffer.from(stampBuild(mainCode), 'utf8'));
  }

  //v11: price proxies
  const proxy = (await fs.readFile(PROXY_SOURCE)).toString();
  for (const name of PROXY_VARIANTS) {
    const file = path.join(PROXY_PATH, `proxy-${name}.js`);
    console.log("After build file:", file);
    await fs.writeFile(file, Buffer.from(proxyBuild(proxy, name), 'utf8'));
  }

  //v11: proxy package for Node.js
  const pkg = path.join(PROXY_PATH, PROXY_PACKAGE_DIR + '.tar.gz');
  console.log("After build file:", pkg);
  await fs.writeFile(pkg, await proxyPackage());

  await checksums();
}

/** v11: files that are published for the users (paths relative to dist) - see checksums */
const CHECKSUM_DIRS = ['', 'addons', 'tools', 'proxy'];
const CHECKSUM_FILE = './dist/SHA256SUMS.txt';

/**
 * v11: SHA-256 of every published file to dist/SHA256SUMS.txt in the standard format ("<hash>  <file>", paths relative to dist),
 * so it can be checked with sha256sum -c or shasum -a 256 -c (see README). Only hash lines - a comment would be a warning
 * in the checking tools
 */
async function checksums() {
  const lines = [];

  for (const dir of CHECKSUM_DIRS) {
    const files = (await fs.readdir(path.join('./dist', dir))).filter(f => /\.(js|tar\.gz)$/.test(f)).sort();

    for (const f of files) {
      const rel = dir ? dir + '/' + f : f;
      const hash = require('crypto').createHash('sha256').update(await fs.readFile(path.join('./dist', rel))).digest('hex');
      lines.push(hash + '  ' + rel);
    }
  }
  console.log("After build file:", CHECKSUM_FILE);
  await fs.writeFile(CHECKSUM_FILE, lines.join('\n') + '\n');
}

if (require.main === module) {
  run();
}

module.exports = { variant, proxyBuild, stampBuild, compactAddon, CODE_MARKER, PROXY_CODE_MARKER, BUILD_PLACEHOLDER, PROXY_VARIANTS, proxyPackage, PROXY_PACKAGE, PROXY_PACKAGE_DIR, PROXY_PACKAGE_TIME, CHECKSUM_DIRS, CHECKSUM_FILE };
