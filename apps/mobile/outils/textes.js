/** Repère les textes d'un fichier, pour le plugin Babel (langue.js) et pour le test qui cherche les textes sans traduction. */
const clean = (s) => { // même règle que JSX pour les retours à la ligne
  const l = s.split(/\r\n|\n|\r/); let last = 0; l.forEach((x, i) => { if (/[^ \t]/.test(x)) last = i; });
  return l.map((x, i) => { x = x.replace(/\t/g, ' '); if (i) x = x.replace(/^ +/, ''); if (i !== l.length - 1) x = x.replace(/ +$/, ''); return x && i !== last ? x + ' ' : x; }).join('');
};
const typed = (p) => p.findParent((x) => x.isTSType() || x.isTSEnumMember() || x.isImportDeclaration() || x.isExportNamedDeclaration() && x.node.source) != null;
const keyOf = (n) => n.quasis.map((q, i) => q.value.cooked + (i < n.expressions.length ? `{${i}}` : '')).join('');
/** on(clé, chemin, genre) pour chaque texte ; en sortie de nœud, pour que l'intérieur soit déjà traité. */
module.exports = (on) => ({
  JSXText: { exit(p) { const s = clean(p.node.value), k = s.trim(); if (k) on(k, p, 'jsx', s); } },
  StringLiteral: { exit(p) {
    if (typed(p) || p.parentPath.isTSLiteralType() || p.parentPath.isObjectProperty({ key: p.node }) && !p.parentPath.node.computed && p.key === 'key' || p.parentPath.isCallExpression() && /^(require|import)$/.test(p.parentPath.node.callee.name ?? '')) return;
    // Nom d'une page, dans « navigate('Contacts') » ou « <Stack.Screen name="Contacts"> » : ce n'est pas un texte
    if (p.parentPath.isCallExpression() && p.key === 0 && /^(navigate|replace|push|popTo)$/.test(p.parentPath.node.callee.property?.name ?? '') || p.parentPath.isJSXAttribute() && p.parentPath.node.name.name === 'name' && /Screen$/.test(p.parentPath.parent.name.property?.name ?? '')) return;
    on(p.node.value, p, 'texte');
  } },
  TemplateLiteral: { exit(p) { if (!typed(p) && !p.parentPath.isTaggedTemplateExpression()) on(keyOf(p.node), p, 'modele'); } },
});
