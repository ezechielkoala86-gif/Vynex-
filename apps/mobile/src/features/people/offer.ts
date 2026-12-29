import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Contacts from 'expo-contacts/legacy';
import { confirm, toast } from '../../core/dialog';
import { allowContacts } from './phonebook';

/** Explique avant que le téléphone ne demande l'autorisation. */
export async function offerContacts(me: string) {
  try {
    const key = `vynex.contacts.${me}`, p = await Contacts.getPermissionsAsync();
    if (p.granted || !p.canAskAgain || (await AsyncStorage.getItem(key))) return;
    await AsyncStorage.setItem(key, '1');
    confirm('Retrouver vos contacts ?', 'Vynex compare les numéros de votre répertoire avec les comptes inscrits, puis les affiche dans Contacts. Les numéros ne sont pas enregistrés.', 'Autoriser', async () => { if (await allowContacts()) toast('Vos contacts inscrits sont dans la page Contacts'); }, false);
  } catch { /* la proposition reste dans la page Contacts */ }
}
