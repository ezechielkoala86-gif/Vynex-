/**
 * Plugin Babel : à côté de chaque texte français de l'app, il met son numéro dans les traductions.
 *   'Fermer'            →  (__l ? __t(412) : 'Fermer')
 *   `${n} personnes`    →  (__l ? __t(57, [n]) : `${n} personnes`)
 * Le code reste écrit en français. Les traductions sont dans langues/, une par langue ; tables.js en fait les tableaux lus par l'app.
 * Dans une traduction : {0}, {1}… sont les valeurs du texte ; [un|plusieurs] choisit d'après {0}, [2:un|plusieurs] d'après {2}.
 */
const visit = require('./textes');
const place = new Map(Object.keys(require('./langues/en.json').textes).map((k, i) => [k, i]));

module.exports = ({ types: t }) => ({
  name: 'vynex-langue',
  visitor: {
    Program(program, state) {
      const file = (state.filename ?? '').replace(/\\/g, '/');
      if (/node_modules/.test(file) || !/\/src\/|\/App\.tsx$/.test(file) || /core\/(langue|erreurs)\.ts$/.test(file)) return;
      const done = new WeakSet(), call = (i, values) => t.callExpression(t.identifier('__t'), [t.numericLiteral(i), ...(values?.length ? [t.arrayExpression(values.map((v) => t.cloneNode(v, true)))] : [])]);
      program.traverse(visit((key, p, kind, raw) => {
        if (done.has(p.node)) return;
        let i = place.get(key), pad = ['', ''];
        if (i === undefined && kind === 'texte') { const k = key.trim(); i = k ? place.get(k) : undefined; pad = [/^\s*/.exec(key)[0], /\s*$/.exec(key)[0]]; }
        if (i === undefined) return;
        if (kind === 'jsx') pad = [/^\s*/.exec(raw)[0], /\s*$/.exec(raw)[0]];
        const fr = kind === 'modele' ? p.node : t.stringLiteral(kind === 'jsx' ? raw : p.node.value);
        let other = call(i, kind === 'modele' ? p.node.expressions : undefined);
        if (pad[0]) other = t.binaryExpression('+', t.stringLiteral(pad[0]), other);
        if (pad[1]) other = t.binaryExpression('+', other, t.stringLiteral(pad[1]));
        done.add(fr); t.traverseFast(other, (n) => { done.add(n); });
        const both = t.conditionalExpression(t.identifier('__l'), other, fr);
        p.replaceWith(kind === 'jsx' || p.parentPath.isJSXAttribute() ? t.jsxExpressionContainer(both) : both);
        p.skip();
      }));
    },
  },
});
