import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '../../core/supabase';

/** Le sélecteur du téléphone ne donne accès qu'à la photo choisie. */
export async function pickPhoto(): Promise<string | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
  if (r.canceled) return null;
  const img = await ImageManipulator.manipulate(r.assets[0].uri).resize({ width: 512, height: 512 }).renderAsync();
  return (await img.saveAsync({ compress: 0.8, format: SaveFormat.JPEG })).uri;
}
export async function uploadPhoto(uid: string, uri: string) {
  const path = `${uid}/${Date.now()}.jpg`, { data: old } = await supabase.from('profiles').select('avatar_path').eq('id', uid).single();
  const up = await supabase.storage.from('avatars').upload(path, await (await fetch(uri)).arrayBuffer(), { contentType: 'image/jpeg' });
  if (up.error) throw up.error;
  const { error } = await supabase.from('profiles').update({ avatar_path: path }).eq('id', uid);
  if (error) { await supabase.storage.from('avatars').remove([path]); throw error; }
  if (old?.avatar_path) await supabase.storage.from('avatars').remove([old.avatar_path]);
}
