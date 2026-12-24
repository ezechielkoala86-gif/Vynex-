import * as Apple from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { supabase } from '../../core/supabase';

/** Renvoie false si la personne ferme la fenêtre. */
export async function signInGoogle(): Promise<boolean> {
  const redirectTo = Linking.createURL('auth');
  const { data, error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: true } });
  if (error) throw error;
  const r = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (r.type !== 'success') return false;
  const code = Linking.parse(r.url).queryParams?.code;
  if (typeof code !== 'string') throw new Error('Google n\'a pas confirmé la connexion.');
  const x = await supabase.auth.exchangeCodeForSession(code);
  if (x.error) throw x.error;
  return true;
}
export const appleAvailable = () => Apple.isAvailableAsync();
export async function signInApple(): Promise<boolean> {
  const raw = Crypto.randomUUID(), nonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, raw);
  try {
    const c = await Apple.signInAsync({ requestedScopes: [Apple.AppleAuthenticationScope.FULL_NAME, Apple.AppleAuthenticationScope.EMAIL], nonce });
    if (!c.identityToken) throw new Error('Apple n\'a pas confirmé la connexion.');
    const { error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: c.identityToken, nonce: raw });
    if (error) throw error;
    return true;
  } catch (e) { if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') return false; throw e; }
}
