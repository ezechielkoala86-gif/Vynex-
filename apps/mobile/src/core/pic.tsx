import { Image } from 'expo-image';
import { useState, type ReactElement } from 'react';
import type { ImageStyle, StyleProp } from 'react-native';

const BASE = `${process.env.EXPO_PUBLIC_SUPABASE_URL ?? ''}/storage/v1/object/sign/`;
/** Adresse fixe d'un fichier privé, sans le jeton qui change à chaque fois : c'est sous ce nom que la photo reste sur le téléphone. */
export const plainUrl = (bucket: string, path: string) => `${BASE}${bucket}/${path}`;
export const noToken = (url: string) => (url.startsWith(BASE) ? url.split('?')[0] : url);
/** Vrai si la photo est déjà sur le téléphone : pas besoin de redemander un lien au serveur. */
export async function kept(bucket: string, path: string): Promise<string | null> { const k = plainUrl(bucket, path); try { return (await Image.getCachePathAsync(k)) ? k : null; } catch { return null; } }
/** Photo gardée sur le téléphone. « keep » à faux pour les messages temporaires : mémoire seulement. */
export function Pic({ uri, style, label, fit = 'cover', keep = true, instead, blur, onSize }: { uri: string; style: StyleProp<ImageStyle>; label?: string; fit?: 'cover' | 'contain'; keep?: boolean; instead?: ReactElement; blur?: number; onSize?: (w: number, h: number) => void }) {
  const [bad, setBad] = useState(''); if (bad === uri && instead) return instead;
  return <Image source={{ uri, ...(uri.startsWith(BASE) && { cacheKey: noToken(uri) }) }} style={style} contentFit={fit} blurRadius={blur} cachePolicy={uri.startsWith('data:') ? 'memory' : keep ? 'memory-disk' : 'memory'} accessibilityLabel={label} onError={() => setBad(uri)} onLoad={onSize && ((e) => onSize(e.source.width, e.source.height))} />;
}
/** À la déconnexion : aucune photo privée ne reste sur le téléphone. */
export const forgetPics = async () => { await Image.clearMemoryCache().catch(() => {}); await Image.clearDiskCache().catch(() => {}); };
