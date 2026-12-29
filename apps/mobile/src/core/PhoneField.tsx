import { ChevronDown, X } from './icones';
import { useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { COUNTRIES, flag, hereIso } from './countries';
import { phoneE164, phoneIso, phonePretty } from '../features/auth/validation';
import { DIM, useTheme } from './theme';
import { Ico, SearchBar, Txt } from './ui';

export type PhoneValue = { iso: string; text: string };
export const newPhone = (): PhoneValue => ({ iso: hereIso(), text: '' });
const flat = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ').toLowerCase();
/** Numéro de n'importe quel pays : indicatif choisi dans la liste, ou reconnu quand on tape ou colle « +… ». */
export function PhoneField({ label, value, on, error, onSubmit, auto }: { label: string; value: PhoneValue; on: (v: PhoneValue) => void; error?: string; onSubmit?: () => void; auto?: boolean }) {
  const c = useTheme(), [open, setOpen] = useState(false), [focus, setFocus] = useState(false), here = COUNTRIES.find((x) => x[0] === value.iso)!, full = phoneE164(value.text, value.iso);
  const type = (text: string) => { const iso = phoneIso(text); on({ iso: iso ?? value.iso, text }); };
  return (
    <View style={{ gap: 6 }}>
      <Txt dim style={{ fontSize: 14 }}>{label}</Txt>
      {/* Un numéro s'écrit de gauche à droite dans toutes les langues */}
      <View style={{ direction: 'ltr', flexDirection: 'row', alignItems: 'center', backgroundColor: c.field, borderRadius: DIM.radius, borderWidth: 1, borderColor: error ? c.danger : focus ? c.main : c.line }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Pays : ${here[1]}, +${here[2]}`} onPress={() => setOpen(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: DIM.field - 2, paddingLeft: 13, paddingRight: 9, borderRightWidth: 1, borderColor: c.line }}><Txt style={{ fontSize: 20 }}>{flag(here[0])}</Txt><Txt>{`+${here[2]}`}</Txt><ChevronDown size={16} color={c.dim} /></Pressable>
        <TextInput accessibilityLabel={label} value={value.text} onChangeText={type} autoFocus={auto} placeholder="Numéro" placeholderTextColor={c.dim} keyboardType="phone-pad" autoComplete="tel" maxLength={24} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} onSubmitEditing={onSubmit} style={{ flex: 1, minWidth: 0, minHeight: DIM.field - 2, paddingHorizontal: 12, fontSize: 16, color: c.text, fontFamily: 'Inter_400Regular' }} />
      </View>
      {error ? <Txt style={{ color: c.danger, fontSize: 14 }}>{error}</Txt> : <Txt dim style={{ fontSize: 14 }}>{full ? phonePretty(full) : 'Touchez le drapeau pour changer de pays'}</Txt>}
      {open && <Countries picked={value.iso} close={() => setOpen(false)} on={(iso) => { on({ iso, text: /^\s*(\+|00)/.test(value.text) ? '' : value.text }); setOpen(false); }} />}
    </View>
  );
}
// La liste est rangée en français : en anglais, on la range de nouveau
const ALL = globalThis.__l ? [...COUNTRIES].sort((a, b) => a[1].localeCompare(b[1])) : COUNTRIES;
function Countries({ picked, on, close }: { picked: string; on: (iso: string) => void; close: () => void }) {
  const c = useTheme(), [q, setQ] = useState('');
  const list = useMemo(() => { const x = flat(q.trim()), d = x.replace(/^(\+|00)/, ''), all = [...ALL.filter((y) => y[0] === picked), ...ALL.filter((y) => y[0] !== picked)]; return !x ? all : /^\d+$/.test(d) ? all.filter((y) => y[2].startsWith(d)).sort((a, b) => a[2].length - b[2].length) : all.filter((y) => flat(y[1]).includes(x) || y[0].toLowerCase() === x); }, [q, picked]);
  return (
    <Modal visible animationType="slide" onRequestClose={close}><SafeAreaProvider><SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: DIM.side, paddingRight: 8, minHeight: 58 }}><Txt bold style={{ flex: 1, fontSize: 19 }}>Choisir un pays</Txt><Ico icon={X} label="Fermer la liste des pays" on={close} /></View>
      <SearchBar value={q} on={setQ} placeholder="Pays ou indicatif" />
      <FlatList data={list} keyExtractor={(x) => x[0]} keyboardShouldPersistTaps="handled" initialNumToRender={16} contentContainerStyle={{ paddingVertical: 8 }} ListEmptyComponent={<Txt dim style={{ textAlign: 'center', padding: 28 }}>Aucun pays trouvé.</Txt>}
        renderItem={({ item: x }) => <Pressable accessibilityRole="radio" accessibilityState={{ checked: x[0] === picked }} accessibilityLabel={`${x[1]}, +${x[2]}`} onPress={() => on(x[0])} style={{ flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 54, paddingHorizontal: DIM.side }}><Txt style={{ fontSize: 24, lineHeight: 32 }}>{flag(x[0])}</Txt><Txt bold={x[0] === picked} style={{ flex: 1, color: x[0] === picked ? c.main : c.text }}>{x[1]}</Txt><Txt dim>{`+${x[2]}`}</Txt></Pressable>} />
    </KeyboardAvoidingView></SafeAreaView></SafeAreaProvider></Modal>
  );
}
