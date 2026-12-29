import { setStringAsync } from 'expo-clipboard';
import { Copy } from '../../core/icones';
import { memo, type ReactNode } from 'react';
import { Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { toast } from '../../core/dialog';
import { useTheme } from '../../core/theme';
import { Txt } from '../../core/ui';

const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });
type Block = { k: 'code'; lang: string; t: string } | { k: 'h'; n: number; t: string } | { k: 'li'; mark: string; pad: number; t: string } | { k: 'quote' | 'p'; t: string } | { k: 'table'; rows: string[][] } | { k: 'hr' };
/** Découpe un texte Markdown. Un bloc de code pas encore fermé s'affiche déjà, pendant que la réponse s'écrit. */
export function blocks(src: string): Block[] {
  const out: Block[] = [], l = src.replace(/\r/g, '').split('\n');
  for (let i = 0; i < l.length; i++) {
    const s = l[i], f = /^\s*```+\s*([\w+#.-]*)/.exec(s); let m: RegExpExecArray | null;
    if (f) { const c: string[] = []; for (i++; i < l.length && !/^\s*```+\s*$/.test(l[i]); i++) c.push(l[i]); out.push({ k: 'code', lang: f[1], t: c.join('\n') }); }
    else if (!s.trim()) continue;
    else if ((m = /^(#{1,6})\s+(.*)/.exec(s))) out.push({ k: 'h', n: m[1].length, t: m[2].replace(/\s#+$/, '') });
    else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(s)) out.push({ k: 'hr' });
    else if ((m = /^(\s*)([-*+•]|\d+[.)])\s+(.*)/.exec(s))) out.push({ k: 'li', pad: Math.min(3, Math.floor(m[1].length / 2)), mark: /\d/.test(m[2]) ? m[2].replace(')', '.') : '•', t: m[3] });
    else if (/^\s*>/.test(s)) out.push({ k: 'quote', t: s.replace(/^\s*>\s?/, '') });
    else if (/^\s*\|.*\|\s*$/.test(s)) { const rows: string[][] = []; for (; i < l.length && /^\s*\|.*\|\s*$/.test(l[i]); i++) if (!/^[\s|:-]+$/.test(l[i])) rows.push(l[i].trim().slice(1, -1).split('|').map((x) => x.trim())); i--; out.push({ k: 'table', rows }); }
    else { const last = out[out.length - 1]; if (last?.k === 'p' && i > 0 && l[i - 1].trim()) last.t += '\n' + s; else out.push({ k: 'p', t: s }); }
  }
  return out;
}
const RICH = /(`[^`\n]+`)|\*\*([^*]+)\*\*|__([^_]+)__|\*([^*\n]+)\*|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?])/g;
function Rich({ t }: { t: string }) {
  const c = useTheme(), out: ReactNode[] = []; let at = 0, i = 0;
  for (const m of t.matchAll(RICH)) {
    if (m.index > at) out.push(t.slice(at, m.index)); at = m.index + m[0].length; const k = i++;
    if (m[1]) out.push(<Text key={k} style={{ fontFamily: MONO, fontSize: 14 * c.size, backgroundColor: c.field, color: c.text }}>{` ${m[1].slice(1, -1)} `}</Text>);
    else if (m[2] || m[3]) out.push(<Text key={k} style={{ fontFamily: 'Inter_600SemiBold' }}>{m[2] ?? m[3]}</Text>);
    else if (m[4]) out.push(<Text key={k} style={{ fontFamily: 'Inter_400Regular_Italic' }}>{m[4]}</Text>);
    else { const url = m[6] ?? m[7]; out.push(<Text key={k} accessibilityRole="link" onPress={() => void Linking.openURL(url)} style={{ color: c.main, textDecorationLine: 'underline' }}>{m[5] ?? url}</Text>); }
  }
  if (at < t.length) out.push(t.slice(at));
  return <>{out}</>;
}
export const Markdown = memo(function Markdown({ text }: { text: string }) {
  const c = useTheme();
  return <View style={{ gap: 9 }}>{blocks(text).map((b, i) => b.k === 'code' ? (
    <View key={i} style={{ borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: c.bg2, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 12, borderBottomWidth: 1, borderColor: c.line }}><Txt dim style={{ flex: 1, fontSize: 13 }}>{b.lang || 'Code'}</Txt><Pressable accessibilityRole="button" accessibilityLabel="Copier le code" onPress={() => { void setStringAsync(b.t); toast('Code copié'); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 12 }}><Copy size={15} color={c.dim} /><Txt dim style={{ fontSize: 13 }}>Copier</Txt></Pressable></View>
      <ScrollView horizontal contentContainerStyle={{ padding: 12 }}><Text selectable style={{ fontFamily: MONO, fontSize: 13.5 * c.size, lineHeight: 20 * c.size, color: c.text }}>{b.t}</Text></ScrollView></View>)
    : b.k === 'h' ? <Txt key={i} bold style={{ fontSize: b.n < 2 ? 21 : b.n < 3 ? 19 : 17, marginTop: i ? 5 : 0 }}><Rich t={b.t} /></Txt>
    : b.k === 'li' ? <View key={i} style={{ flexDirection: 'row', gap: 8, paddingLeft: 4 + b.pad * 16 }}><Txt style={{ color: c.main, minWidth: 12 }}>{b.mark}</Txt><View style={{ flex: 1 }}><Txt><Rich t={b.t} /></Txt></View></View>
    : b.k === 'quote' ? <View key={i} style={{ borderLeftWidth: 3, borderColor: c.main, paddingLeft: 12 }}><Txt dim><Rich t={b.t} /></Txt></View>
    : b.k === 'hr' ? <View key={i} style={{ height: 1, backgroundColor: c.line, marginVertical: 4 }} />
    : b.k === 'table' ? <ScrollView key={i} horizontal><View style={{ borderWidth: 1, borderColor: c.line, borderRadius: 10, overflow: 'hidden' }}>{b.rows.map((r, y) => <View key={y} style={{ flexDirection: 'row', backgroundColor: y ? 'transparent' : c.bg2, borderTopWidth: y ? 1 : 0, borderColor: c.line }}>{r.map((x, z) => <View key={z} style={{ width: 128, padding: 8 }}><Txt bold={!y} style={{ fontSize: 14 }}><Rich t={x} /></Txt></View>)}</View>)}</View></ScrollView>
    : <Txt key={i}><Rich t={b.t} /></Txt>)}</View>;
});
