import { useEffect, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { useTheme } from './theme';
import { Button, Txt } from './ui';

export type Action = { label: string; on?: () => unknown; danger?: boolean; main?: boolean };
type Sheet = { title?: string; text?: string; actions?: Action[]; body?: (close: () => void) => ReactNode };
const useDialog = create<{ sheet: Sheet | null; toast: string }>()(() => ({ sheet: null, toast: '' }));
/** Panneau du bas : choix, confirmation ou petit formulaire. */
export const sheet = (s: Sheet) => useDialog.setState({ sheet: s });
export const closeSheet = () => useDialog.setState({ sheet: null });
export const confirm = (title: string, text: string, label: string, on: () => unknown, danger = true) => sheet({ title, text, actions: [{ label, on, danger, main: !danger }] });
export const toast = (t: string) => useDialog.setState({ toast: t });

/** Message d'erreur à montrer : nos refus sont déjà en français, le reste est traduit simplement. */
export function why(e: unknown): string {
  const x = e as { code?: string; message?: string }, m = x?.message ?? '';
  if (['42501', '22023', '23505', 'P0002', '54000'].includes(x?.code ?? '') && !/row-level|permission denied|violates|duplicate/i.test(m)) return m.charAt(0).toUpperCase() + m.slice(1) + (/[.!?]$/.test(m) ? '' : '.');
  if (/network|fetch|timeout|abort/i.test(m)) return 'Connexion impossible. Vérifie ton réseau.';
  if (/^[A-ZÉÀT].*[.]$/.test(m) && !/error|failed|invalid/i.test(m)) return m;
  return 'Action impossible pour le moment. Réessaie.';
}
export const attempt = async (f: () => unknown, done?: string) => { try { await f(); if (done) toast(done); return true; } catch (e) { toast(why(e)); return false; } };

export function Dialogs() {
  const c = useTheme(), { sheet: s, toast: t } = useDialog(), b = useSafeAreaInsets().bottom;
  useEffect(() => { if (!t) return; const x = setTimeout(() => toast(''), 3200); return () => clearTimeout(x); }, [t]);
  return (
    <>
      <Modal visible={!!s} transparent animationType="fade" onRequestClose={closeSheet} statusBarTranslucent>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <Pressable accessibilityLabel="Fermer" onPress={closeSheet} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', minHeight: 60 }} />
          <View style={{ backgroundColor: c.bg, borderTopLeftRadius: 26, borderTopRightRadius: 26, marginTop: -26, maxHeight: '82%' }}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: b + 20, gap: 10, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
              {!!s?.title && <Txt bold style={{ fontSize: 20, lineHeight: 26 }}>{s.title}</Txt>}{!!s?.text && <Txt dim style={{ marginBottom: 6 }}>{s.text}</Txt>}
              {s?.body?.(closeSheet)}
              {s?.actions?.map((a) => <Button key={a.label} label={a.label} kind={a.danger ? 'danger' : a.main ? 'main' : 'soft'} onPress={() => { closeSheet(); void a.on?.(); }} />)}
              <Button label={s?.actions?.some((a) => a.danger || a.main) ? 'Annuler' : 'Fermer'} kind="link" onPress={closeSheet} />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      {!!t && <View pointerEvents="none" style={{ position: 'absolute', left: 20, right: 20, bottom: b + 92, alignItems: 'center' }}><View accessibilityLiveRegion="polite" style={{ backgroundColor: c.isDark ? '#F6F6FA' : '#191B25', borderRadius: 18, paddingHorizontal: 18, paddingVertical: 12, maxWidth: 480 }}><Txt style={{ color: c.isDark ? '#191B25' : '#fff', textAlign: 'center' }}>{t}</Txt></View></View>}
    </>
  );
}
