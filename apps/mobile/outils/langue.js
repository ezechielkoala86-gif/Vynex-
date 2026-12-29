/**
 * Plugin Babel : met la version anglaise à côté de chaque texte français de l'app, d'après en.json.
 *   'Fermer'  →  (__en ? 'Close' : 'Fermer')
 * Le code reste écrit en français. Un texte absent de en.json reste en français dans les deux langues.
 * Dans en.json : {0}, {1}… sont les valeurs du texte ; [un|plusieurs] choisit d'après {0}, [2:un|plusieurs] d'après {2}.
 */
const visit = require('./textes');
const dict = new Map(Object.entries(require('./en.json')));

module.exports = ({ types: t }) => {
  /** « {0} [person|people] » → morceaux de texte et valeurs, prêts pour un modèle. */
  const parts = (en, values) => {
    const out = [''], ex = [];
    for (const m of en.matchAll(/\{(\d+)\}|\[(?:(\d+):)?([^[\]|]*)\|([^[\]|]*)\]|[\s\S]/g)) {
      if (m[1] !== undefined) { ex.push(t.cloneNode(values[Number(m[1])], true)); out.push(''); }
      else if (m[3] !== undefined) { ex.push(t.conditionalExpression(t.binaryExpression('===', t.callExpression(t.identifier('Number'), [t.cloneNode(values[Number(m[2] ?? 0)], true)]), t.numericLiteral(1)), t.stringLiteral(m[3]), t.stringLiteral(m[4]))); out.push(''); }
      else out[out.length - 1] += m[0];
    }
    if (!ex.length) return t.stringLiteral(out[0]);
    const raw = (s) => s.replace(/[\\`]|\$\{/g, '\\$&');
    return t.templateLiteral(out.map((s, i) => t.templateElement({ raw: raw(s), cooked: s }, i === out.length - 1)), ex);
  };
  return {
    name: 'vynex-langue',
    visitor: {
      Program(program, state) {
        const file = (state.filename ?? '').replace(/\\/g, '/');
        if (/node_modules/.test(file) || !/\/src\/|\/App\.tsx$/.test(file) || /core\/(langue|erreurs)\.ts$/.test(file)) return;
        const done = new WeakSet();
        program.traverse(visit((key, p, kind, raw) => {
          if (done.has(p.node)) return;
          let en = dict.get(key), pad = ['', ''];
          if (en === undefined && kind === 'texte') { const k = key.trim(); en = k ? dict.get(k) : undefined; pad = [/^\s*/.exec(key)[0], /\s*$/.exec(key)[0]]; }
          if (en === undefined) return;
          if (kind === 'jsx') pad = [/^\s*/.exec(raw)[0], /\s*$/.exec(raw)[0]];
          const fr = kind === 'modele' ? p.node : t.stringLiteral(kind === 'jsx' ? raw : p.node.value);
          const other = kind === 'modele' ? parts(en, p.node.expressions) : t.stringLiteral(pad[0] + en + pad[1]);
          done.add(fr); t.traverseFast(other, (n) => { done.add(n); });
          const both = t.conditionalExpression(t.identifier('__en'), other, fr);
          p.replaceWith(kind === 'jsx' || p.parentPath.isJSXAttribute() ? t.jsxExpressionContainer(both) : both);
          p.skip();
        }));
      },
    },
  };
};
