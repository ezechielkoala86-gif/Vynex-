import { useQuery } from '@tanstack/react-query';
import * as Contacts from 'expo-contacts/legacy';
import { getLocales } from 'expo-localization';
import { client, rpc } from '../../core/db';
import { fetchProfiles, type Profile } from '../../core/profiles';
import { phoneE164, phoneIso } from '../auth/validation';

/** Personne du répertoire inscrite sur Vynex, avec le nom sous lequel elle y est notée. */
export type Known = { p: Profile; as: string };
const allowed = async () => (await Contacts.getPermissionsAsync()).granted;
export const useContactsAllowed = () => useQuery({ queryKey: ['contacts-allowed'], staleTime: 0, queryFn: allowed });
/** Demande l'autorisation, puis lance la recherche. Faux si la personne refuse. */
export async function allowContacts() {
  const { granted } = await Contacts.requestPermissionsAsync();
  client.setQueryData(['contacts-allowed'], granted);
  if (granted) await client.invalidateQueries({ queryKey: ['contacts'] });
  return granted;
}
/** Numéros du répertoire au format international. Sans indicatif : le pays de mon numéro vérifié ; sinon on essaie
 *  la région du téléphone et le Burkina, car beaucoup de téléphones réglés en français annoncent la France. */
export async function phonebook(myPhone?: string) {
  const mine = myPhone && phoneIso(`+${myPhone.replace(/^\+/, '')}`), isos = mine ? [mine] : [...new Set(['BF', getLocales()[0]?.regionCode || 'BF'])];
  const { data } = await Contacts.getContactsAsync({ fields: [Contacts.Fields.PhoneNumbers] });
  const names = new Map<string, string>();
  for (const c of data) for (const x of c.phoneNumbers ?? []) for (const iso of isos) { const n = x.number && phoneE164(x.number, iso); if (n && !names.has(n)) names.set(n, c.name ?? ''); }
  return names;
}
export const useContacts = (on: boolean, myPhone?: string) => useQuery({ queryKey: ['contacts'], enabled: on, staleTime: 1_800_000, queryFn: async (): Promise<Known[]> => {
  const names = await phonebook(myPhone), numbers = [...names.keys()].slice(0, 5000), found: { id: string; phone: string }[] = [];
  for (let i = 0; i < numbers.length; i += 1000) found.push(...(await rpc<{ id: string; phone: string }[]>('contacts_on_vynex', { p_numbers: numbers.slice(i, i + 1000) })));
  const who = await fetchProfiles(found.map((x) => x.id));
  return found.flatMap((x) => { const p = who.get(x.id); return p ? [{ p, as: names.get(x.phone) ?? '' }] : []; }).sort((a, b) => (a.as || a.p.name).localeCompare(b.as || b.p.name, 'fr'));
} });
