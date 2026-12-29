import { LinearGradient } from 'expo-linear-gradient';
import { Check, Sparkles, WandSparkles, X, type LucideIcon } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { EFFECTS, image, type useEnhance } from './image';
import { C, Round, T } from './ui';

const Pill = ({ icon: I, t, on, press, label }: { icon: LucideIcon; t: string; on: boolean; press: () => void; label: string }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={press} style={({ pressed }) => [s.pill, on && { backgroundColor: '#fff' }, pressed && { opacity: 0.7 }]}>
    <I size={18} color={on ? '#0A1633' : '#fff'} strokeWidth={1.8} /><T w={600} style={{ fontSize: 14, color: on ? '#0A1633' : '#fff' }}>{t}</T></Pressable>
);
/** Au-dessus des commandes : effets sur sa caméra, IA sur la vidéo reçue. */
export function ImageBar({ effect, setEffect, open, setOpen, mine, theirs, ai }: { effect: string; setEffect: (e: string) => void; open: boolean; setOpen: (o: boolean) => void; mine: boolean; theirs: boolean; ai: ReturnType<typeof useEnhance> }) {
  if (!image || (!mine && !theirs)) return null;
  if (open && mine) return (
    <View style={s.panel}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16 }}><View style={{ flex: 1 }}><T w={600} style={{ fontSize: 17 }}>Effets</T><T style={{ color: C.dim, fontSize: 13 }}>Votre partenaire les voit aussi</T></View><Round icon={X} label="Fermer les effets" onPress={() => setOpen(false)} size={40} /></View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, gap: 4, paddingTop: 12 }}>
        {EFFECTS.map(([id, t, colors]) => { const on = effect === id; return (
          <Pressable key={id} accessibilityRole="button" accessibilityLabel={`Effet ${t}`} accessibilityState={{ selected: on }} onPress={() => setEffect(id)} style={{ width: 74, alignItems: 'center', gap: 6 }}>
            <View style={[s.ring, on && { borderColor: '#fff' }]}><LinearGradient colors={colors} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={s.dot}>{on && <Check size={22} color="#fff" strokeWidth={2.6} />}</LinearGradient></View>
            <T style={{ fontSize: 12, textAlign: 'center', color: on ? '#fff' : C.dim }} numberOfLines={1}>{t}</T></Pressable>); })}
      </ScrollView>
    </View>
  );
  return (
    <View style={s.pills}>
      {mine && <Pill icon={Sparkles} t={effect ? EFFECTS.find(([id]) => id === effect)![1] : 'Effets'} on={!!effect} press={() => setOpen(true)} label="Effets spéciaux" />}
      {theirs && <Pill icon={WandSparkles} t={!ai.on ? 'IA image' : ai.state === 'nette' ? 'Vidéo déjà nette' : ai.state === 'active' ? 'IA image active' : 'IA image…'} on={ai.on} press={ai.toggle} label="Améliorer la vidéo reçue avec l'IA" />}
    </View>
  );
}
const s = StyleSheet.create({
  pills: { flexDirection: 'row', justifyContent: 'center', gap: 10, marginBottom: 16 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 42, borderRadius: 21, paddingHorizontal: 16, backgroundColor: 'rgba(13,22,48,0.72)' },
  panel: { alignSelf: 'stretch', marginHorizontal: 10, marginBottom: 16, paddingVertical: 14, borderRadius: 24, backgroundColor: 'rgba(13,22,48,0.92)' },
  ring: { width: 62, height: 62, borderRadius: 31, borderWidth: 2, borderColor: 'transparent', padding: 3 },
  dot: { flex: 1, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
});
