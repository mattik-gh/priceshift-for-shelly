/**
 * (c) mattik-gh - https://github.com/mattik-gh
 * License: GNU Affero General Public License v3.0
 * Tests of PriceShift by @mattik-gh (not part of the original project shelly-porssisahko by Jussi Isotalo)
 */
/**
 * Muuttujien näkyvyys vanhoissa laiteohjelmistoissa.
 *
 * Vanhemmat laiteohjelmistot (esim. Gen 2:n 1.3.2) käsittelevät let- ja const-muuttujia kuin
 * var-muuttujia: lohkon sisällä esitelty muuttuja ei ole lohkokohtainen, vaan ylikirjoittaa
 * samannimisen muuttujan funktiossa. Koontivaihe muuttaa siksi let- ja const-muuttujat
 * var-muotoon ennen pienennystä (shelly-builder.js).
 *
 * Testit varmistavat, että koodi toimii samoin molemmilla tavoilla:
 *  - lähdekoodissa lohkon muuttujalla ei ole samaa nimeä kuin ulommalla muuttujalla
 *  - silmukan sisällä luotu funktio ei käytä silmukan let-muuttujaa (var-muodossa kaikki
 *    kierrokset jakaisivat saman muuttujan)
 *  - koontiversioissa ei ole päällekkäisiä nimiä (pienennys voisi muuten tuottaa niitä)
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const U = require('uglify-js');

const ROOT = path.join(__dirname, '..');

/** Lohkon let/const-muuttujat, joiden nimi on jo käytössä samassa funktiossa (tai sitä ulompana) */
function shadowed(code) {
  const ast = U.parse(code);
  ast.figure_out_scope();
  const hits = [];

  ast.walk(new U.TreeWalker(node => {
    if (!(node instanceof U.AST_SymbolLet || node instanceof U.AST_SymbolConst)) {
      return;
    }
    const def = node.definition();
    //Funktion tasolla esitelty muuttuja toimii samoin kuin var
    if (def.scope instanceof U.AST_Lambda || def.scope instanceof U.AST_Toplevel) {
      return;
    }
    for (let s = def.scope.parent_scope; s; s = s.parent_scope) {
      const other = s.variables.get(def.name);
      if (other && other !== def) {
        hits.push(`${def.name} rivillä ${node.start.line}`);
        break;
      }
      if (s instanceof U.AST_Lambda) {
        break;
      }
    }
  }));
  return hits;
}

/** Silmukan sisällä luodut funktiot, jotka käyttävät silmukan sisällä esiteltyä let/const-muuttujaa */
function loopClosures(code) {
  const ast = U.parse(code);
  ast.figure_out_scope();
  const hits = [];

  const walker = new U.TreeWalker(node => {
    if (!(node instanceof U.AST_Lambda)) {
      return;
    }
    //Lähin silmukka ennen ulompaa funktiota
    let loop = null;
    for (let i = walker.stack.length - 2; i >= 0; i--) {
      const p = walker.stack[i];
      if (p instanceof U.AST_Lambda) {
        break;
      }
      if (p instanceof U.AST_IterationStatement) {
        loop = p;
        break;
      }
    }
    if (!loop) {
      return;
    }
    node.walk(new U.TreeWalker(ref => {
      if (!(ref instanceof U.AST_SymbolRef) || !ref.definition()) {
        return;
      }
      const decl = ref.definition().orig[0];
      if ((decl instanceof U.AST_SymbolLet || decl instanceof U.AST_SymbolConst)
        && decl.start.pos >= loop.start.pos && decl.start.pos <= loop.end.endpos
        && !(decl.start.pos >= node.start.pos && decl.start.pos <= node.end.endpos)) {
        hits.push(`${ref.name} rivillä ${ref.start.line}`);
      }
    }));
  });
  ast.walk(walker);
  return hits;
}

/** Sisäkkäisten nimettömien funktioiden (funktiolausekkeiden) suurin syvyys */
function anonDepth(code) {
  let max = 0;
  const walker = new U.TreeWalker(node => {
    if (node instanceof U.AST_Function) {
      max = Math.max(max, walker.stack.filter(s => s instanceof U.AST_Function).length);
    }
  });
  U.parse(code).walk(walker);
  return max;
}

/** Nimet, joille annetaan arvo, vaikka niitä ei ole esitelty missään (globaali muuttuja syntyy vahingossa) */
function undeclaredWrites(code) {
  const ast = U.parse(code);
  ast.figure_out_scope();
  const hits = new Set();
  ast.walk(new U.TreeWalker(node => {
    let sym = null;
    if (node instanceof U.AST_Assign) {
      sym = node.left;
    } else if (node instanceof U.AST_Unary && (node.operator === '++' || node.operator === '--')) {
      sym = node.expression;
    } else if (node instanceof U.AST_ForIn) {
      sym = node.init;
    }
    if (sym instanceof U.AST_SymbolRef && sym.definition().undeclared) {
      hits.add(sym.name);
    }
  }));
  return [...hits];
}

const sources = ['src/priceshift.js']
  .concat(fs.readdirSync(path.join(ROOT, 'src', 'after-build')).map(f => `src/after-build/${f}`));

//v11: pääskripti dist-hakemistossa, lisäosaversiot, työkalut ja proxyt omissa alihakemistoissaan
const builds = ['', 'addons/', 'tools/', 'proxy/'].flatMap(d => fs.readdirSync(path.join(ROOT, 'dist', d))
  .filter(f => f.endsWith('.js')).map(f => `dist/${d}${f}`));

describe('muuttujien näkyvyys vanhoissa laiteohjelmistoissa', () => {
  for (const file of sources) {
    const code = fs.readFileSync(path.join(ROOT, file), 'utf8');

    test(`${file}: lohkon muuttujalla ei ole samaa nimeä kuin ulommalla`, () => {
      assert.deepEqual(shadowed(code), []);
    });

    test(`${file}: silmukassa luotu funktio ei käytä silmukan let-muuttujaa`, () => {
      assert.deepEqual(loopClosures(code), []);
    });
  }

  for (const file of builds) {
    test(`${file}: ei päällekkäisiä nimiä`, () => {
      assert.deepEqual(shadowed(fs.readFileSync(path.join(ROOT, file), 'utf8')), []);
    });
  }

  test('pääskriptin koontiversiossa ei ole let- eikä const-muuttujia', () => {
    const code = fs.readFileSync(path.join(ROOT, 'dist', 'priceshift.js'), 'utf8');
    const ast = U.parse(code);
    let count = 0;
    ast.walk(new U.TreeWalker(node => {
      if (node instanceof U.AST_Let || node instanceof U.AST_Const) {
        count++;
      }
    }));
    assert.equal(count, 0);
  });

  //v11: Shellyn tulkki ei tue merkkijonoissa \u-merkintää (Language Reference), vaan muut kuin ASCII-merkit kirjoitetaan
  //UTF-8:na tai \xHH-tavuina. Pienennys voisi tuottaa \u-merkinnän, joten koonneista se tarkistetaan
  for (const file of builds) {
    test(`${file}: ei \\u-merkintöjä`, () => {
      assert.deepEqual(fs.readFileSync(path.join(ROOT, file), 'utf8').match(/\\u[0-9a-fA-F{]/g) || [], []);
    });
  }

  //v11: koontiversiossa myös ylätason nimet on lyhennetty (shelly-builder.js)
  test('pääskriptin koontiversiossa lisäosien käyttämät ylätason nimet ovat ennallaan', () => {
    const ast = U.parse(fs.readFileSync(path.join(ROOT, 'dist', 'priceshift.js'), 'utf8'));
    ast.figure_out_scope();
    for (const name of ['_', 'CNST', 'loopRunning', 'calcPrices']) {
      assert.ok(ast.variables.get(name), name);
    }
    //Muut on lyhennetty
    assert.equal(ast.variables.get('onServerRequest'), undefined);
    //Espruinon sisäänrakennettu olio E ei peity lyhennetyllä nimellä (varattu, vaikka mitatuissa laiteohjelmistoissa sitä ei ole)
    assert.equal(ast.variables.get('E'), undefined);
  });

  //v11: Shellyn skriptitulkki ei nosta var-esittelyjä funktion alkuun (hoisting): jos pienennetty koodi antaa paikalliselle
  //muuttujalle arvon ennen sen var-lausetta, arvo menee laitteessa samannimiseen globaaliin muuttujaan (mitattu Pro 2:lla:
  //paikallinen h ylikirjoitti funktion manualSaved). Siksi ylätason nimi ei saa olla minkään paikallisen nimen kanssa sama
  //Hoisting on Shellyn dokumentaatiossa mainittu tukemattomaksi: https://shelly-api-docs.shelly.cloud/gen2/Scripts/LanguageReference
  //Koskee kaikkia koonteja (myös proxyt ja lisäosat): myös funktion parametri, jolla on ylätason nimi, peittäisi
  //ylätason funktion (esim. proxyn onRequest(request) ja funktio request)
  for (const file of builds) {
    test(`${file}: ylätason nimet eivät ole samoja kuin mikään paikallinen nimi`, () => {
      const ast = U.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));
      ast.figure_out_scope();
      const top = new Set();
      ast.variables.each(def => top.add(def.name));
      const same = new Set();
      ast.walk(new U.TreeWalker(node => {
        if (node instanceof U.AST_Scope && !(node instanceof U.AST_Toplevel)) {
          node.variables.each(def => {
            if (top.has(def.name)) {
              same.add(def.name);
            }
          });
        }
      }));
      assert.deepEqual([...same], []);
    });

    //v11: arvo ennen var-lausetta menisi laitteessa globaaliin muuttujaan (jää muistiin tai ylikirjoittaa ylätason nimen).
    //Koontivaihe esittelee tällaiset muuttujat funktion alussa (shelly-builder.js: declareEarly)
    test(`${file}: ei arvoa paikalliselle muuttujalle ennen sen var-lausetta`, () => {
      const ast = U.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));
      ast.figure_out_scope();
      const hits = [];
      ast.walk(new U.TreeWalker(node => {
        if (node instanceof U.AST_Lambda) {
          node.variables.each(def => {
            const decl = Math.min(...def.orig.map(o => o.start.pos));
            if (def.references.some(r => r.start.pos < decl)) {
              hits.push(def.name);
            }
          });
        }
      }));
      assert.deepEqual(hits, []);
    });

    //v11: arvo esittelemättömälle nimelle (esim. kirjoitusvirhe, var puuttuu) tekee siitä globaalin muuttujan, joka jää muistiin
    test(`${file}: ei arvoa esittelemättömälle muuttujalle`, () => {
      assert.deepEqual(undeclaredWrites(fs.readFileSync(path.join(ROOT, file), 'utf8')), []);
    });

    //v11: Shellyn tulkki ei pysty jäsentämään montaa sisäkkäistä nimetöntä funktiota: yli 2-3 tasoa kaataa laitteen
    //(Language Reference). Nyt enintään 2 tasoa (nimetön funktio toisen sisällä); kolmas taso tehdään nimetyllä funktiolla
    test(`${file}: sisäkkäisiä nimettömiä funktioita enintään 2 tasoa`, () => {
      assert.ok(anonDepth(fs.readFileSync(path.join(ROOT, file), 'utf8')) <= 2);
    });
  }

  //v11: koontivaihe esittelee funktion alussa muuttujat, joita pienentäjän koodi käyttää ennen var-lausetta (declareEarly).
  //Esittelyn lisääminen uuteen funktioon pitää kokeilla Gen 2 -laitteella: muuttujien esittely funktion alussa voi muuttaa
  //pinon käyttöä, ja Gen 2:n kutsupino on pieni (kaikkien esittelyjen siirto pysäytti calcPricesin "Too much recursion").
  //Simulaattori ei näe pinon rajoja
  test('koontivaiheen funktion alkuun lisäämät esittelyt ovat hyväksytyt (uusi kohta: laitetesti Gen 2 -laitteella)', () => {
    //Hyväksytyt: funktio -> esiteltyjen muuttujien määrä (laitetestattu Pro 2:lla)
    const approved = { getPrices: 1 };
    const early = JSON.parse(fs.readFileSync(path.join(ROOT, 'dist', 'names', 'priceshift.early.json'), 'utf8'));
    const added = Object.keys(early).filter(f => early[f] > (approved[f] || 0));
    const gone = Object.keys(approved).filter(f => !(early[f] >= approved[f]));
    assert.deepEqual(added, [], `Koontivaihe lisäsi esittelyn uuteen kohtaan: ${added.map(f => f + ' (' + early[f] + ')').join(', ')}. `
      + 'Shellyn tulkki ei nosta esittelyjä, joten koontivaihe esitteli muuttujan funktion alussa. Aja laitetesti Gen 2 -laitteella '
      + '(Pro 2: npm run test:device -- <osoite> --upgrade) ja lisää kohta tämän testin hyväksyttyihin');
    assert.deepEqual(gone, [], `Esittely poistui kohdasta: ${gone.join(', ')}. Poista se tämän testin hyväksytyistä (laitetestiä ei tarvita)`);
  });

  test('pääskriptin koontiversion tulostus jäsennettynä uudelleen on sama (nimien vaihto ei muuta muuta koodia)', () => {
    const code = fs.readFileSync(path.join(ROOT, 'dist', 'priceshift.js'), 'utf8').replace(/\n\/\/end$/, '');
    assert.equal(U.parse(code).print_to_string({ comments: 'some' }), code);
  });

  test('pääskriptin nimilista vastaa koontiversiota (testit lukevat sisäisiä arvoja sen avulla)', () => {
    const names = JSON.parse(fs.readFileSync(path.join(ROOT, 'dist', 'names', 'priceshift.names.json'), 'utf8'));
    const ast = U.parse(fs.readFileSync(path.join(ROOT, 'dist', 'priceshift.js'), 'utf8'));
    ast.figure_out_scope();
    for (const short of Object.values(names)) {
      assert.ok(ast.variables.get(short), short);
    }
    assert.equal(new Set(Object.values(names)).size, Object.keys(names).length, 'jokaisella oma nimi');
  });

  for (const file of builds) {
    test(`${file}: ylätason nimet esitellään vain kerran (lisäosan nimet eivät osu pääskriptin lyhennettyihin)`, () => {
      const ast = U.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));
      ast.figure_out_scope();
      const twice = [];
      ast.variables.each(def => {
        if (def.orig.length > 1) {
          twice.push(def.name);
        }
      });
      assert.deepEqual(twice, []);
    });
  }

  test('tarkistukset tunnistavat ongelmalliset kohdat', () => {
    assert.deepEqual(shadowed('function f(t) { if (t < 0) { let t = 1; } return t; }'), ['t rivillä 1']);
    assert.deepEqual(shadowed('function f(t) { if (t < 0) { let u = 1; } return t; }'), []);
    assert.deepEqual(loopClosures('function f(a) { for (let i = 0; i < 3; i++) { a.push(function () { return i; }); } }'), ['i rivillä 1']);
    assert.deepEqual(loopClosures('function f(a) { for (let i = 0; i < 3; i++) { a.push(function (x) { let y = x; return y; }); } }'), []);
    assert.equal(anonDepth('f(function () { g(function () { h(function () {}); }); });'), 3);
    assert.equal(anonDepth('function a() { f(function () {}); }'), 1);
    assert.deepEqual(undeclaredWrites('function f() { var a = 1; b = 2; c++; for (d in {}) {} }'), ['b', 'c', 'd']);
    assert.deepEqual(undeclaredWrites('var a; function f() { a = 1; }'), []);
  });
});
