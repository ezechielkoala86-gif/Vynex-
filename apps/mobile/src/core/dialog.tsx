import { useEffect, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { dit } from './erreurs';
import { Layer } from './layer';
import { useTheme } from './theme';
import { Button, Txt } from './ui';

export type Action = { label: string; on?: () => unknown; danger?: boolean; main?: boolean };
type Sheet = { title?: string; text?: string; actions?: Action[]; body?: (close: () => void) => ReactNode };
export const useDialog = create<{ sheet: Sheet | null; n: number; toast: string }>()(() => ({ sheet: null, n: 0, toast: '' }));
/** Travail long en cours, avec sa progression. */
export const useWork = create<{ work: { title: string; text: string; pct: number; cancel: () => void } | null }>()(() => ({ work: null }));
/** Panneau du bas : choix, confirmation ou petit formulaire. */
export const sheet = (s: Sheet) => useDialog.setState((x) => ({ sheet: s, n: x.n + 1 }));
export const closeSheet = () => useDialog.setState({ sheet: null });
export const confirm = (title: string, text: string, label: string, on: () => unknown, danger = true) => sheet({ title, text, actions: [{ label, on, danger, main: !danger }] });
export const toast = (t: string) => useDialog.setState({ toast: t });

/** Message d'erreur à montrer : nos refus sont déjà en français, le reste est traduit simplement. */
export function why(e: unknown): string {
  const x = e as { code?: string; message?: string }, raw = x?.message ?? '', m = dit(raw);
  if (['42501', '22023', '23505', 'P0002', '54000'].includes(x?.code ?? '') && !/row-level|permission denied|violates|duplicate/i.test(raw)) return m.charAt(0).toUpperCase() + m.slice(1) + (/[.!?؟।]$/.test(m) ? '' : '.');
  if (m !== raw || (globalThis.__l && globalThis.__o(raw))) return m; // texte de l'app ou du serveur, déjà dans la langue de la personne
  if (/Chiffrement indisponible|clés indisponibles/.test(raw)) return 'Chiffrement indisponible sur ce téléphone pour le moment. Réessayez plus tard.';
  if (/network|fetch|timeout|abort/i.test(raw)) return 'Connexion impossible. Vérifiez votre réseau.';
  if (/^[A-ZÉÀT].*[.]$/.test(raw) && !/error|failed|invalid/i.test(raw)) return raw;
  return 'Action impossible pour le moment. Réessayez.';
}
export const attempt = async (f: () => unknown, done?: string) => { try { await f(); if (done) toast(done); return true; } catch (e) { toast(why(e)); return false; } };

/** Petit message du bas. Répété dans les rares pages qui ouvrent leur propre fenêtre, sinon il s'affiche derrière et le bouton semble mort. */
export function Toast() {
  const c = useTheme(), t = useDialog((x) => x.toast), b = useSafeAreaInsets().bottom;
  return t ? <View pointerEvents="none" style={{ position: 'absolute', left: 20, right: 20, bottom: b + 92, alignItems: 'center' }}><View accessibilityLiveRegion="polite" style={{ backgroundColor: c.isDark ? '#F6F6FA' : '#0A1633', borderRadius: 14, paddingHorizontal: 16, paddingVertical: 11, maxWidth: 480 }}><Txt style={{ color: c.isDark ? '#0A1633' : '#fff', textAlign: 'center' }}>{t}</Txt></View></View> : null;
}
function Panel({ s }: { s: Sheet }) {
  const c = useTheme(), b = useSafeAreaInsets().bottom;
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <Pressable accessibilityLabel="Fermer" onPress={closeSheet} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', minHeight: 60 }} />
      <View style={{ backgroundColor: c.panel, borderTopLeftRadius: 24, borderTopRightRadius: 24, marginTop: -24, maxHeight: '82%' }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: b + 20, gap: 10, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
          {!!s.title && <Txt bold style={{ fontSize: 20, lineHeight: 26 }}>{s.title}</Txt>}{!!s.text && <Txt dim style={{ marginBottom: 6 }}>{s.text}</Txt>}
          {s.body?.(closeSheet)}
          {s.actions?.map((a) => <Button key={`${s.title}${a.label}`} label={a.label} kind={a.danger ? 'danger' : a.main ? 'main' : 'soft'} onPress={() => { closeSheet(); void a.on?.(); }} />)}
          <Button label={s.actions?.some((a) => a.danger || a.main) ? 'Annuler' : 'Fermer'} kind="link" fast onPress={closeSheet} />
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}
function Working() {
  const c = useTheme(), w = useWork((x) => x.work); if (!w) return null;
  return (
    <Layer close={() => {}}><View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 28 }}><View style={{ backgroundColor: c.panel, borderRadius: 16, padding: 20, gap: 12, width: '100%', maxWidth: 420, alignSelf: 'center' }}>
      <Txt bold style={{ fontSize: 19, lineHeight: 25 }}>{w.title}</Txt><Txt dim>{w.text}</Txt>
      <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: w.pct }} style={{ height: 8, borderRadius: 4, backgroundColor: c.bg2, overflow: 'hidden' }}><View style={{ width: `${w.pct}%`, height: 8, borderRadius: 4, backgroundColor: c.fill }} /></View><Txt bold style={{ textAlign: 'center' }}>{`${w.pct} %`}</Txt>
      <Button label="Annuler" kind="link" onPress={() => w.cancel()} />
    </View></View></Layer>
  );
}
/** À placer une seule fois, en dernier : panneaux, travaux en cours et petits messages passent devant tout le reste. */
export function Dialogs() {
  const s = useDialog((x) => x.sheet), n = useDialog((x) => x.n), t = useDialog((x) => x.toast);
  useEffect(() => { if (!t) return; const x = setTimeout(() => toast(''), 3200); return () => clearTimeout(x); }, [t]);
  return <>{s && <Layer close={closeSheet}><Panel key={n} s={s} /></Layer>}<Working /><Toast /></>;
}
