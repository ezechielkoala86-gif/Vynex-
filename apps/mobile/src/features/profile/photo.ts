import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '../../core/supabase';

/** Le sélecteur du téléphone ne donne accès qu'à la photo choisie. */
export async function pickPhoto(camera = false): Promise<string | null> {
  if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new Error('Autorisez l\'appareil photo dans les réglages du téléphone.');
  const how: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 };
  const r = await (camera ? ImagePicker.launchCameraAsync(how) : ImagePicker.launchImageLibraryAsync(how));
  if (r.canceled) return null;
  const img = await ImageManipulator.manipulate(r.assets[0].uri).resize({ width: 512, height: 512 }).renderAsync();
  return (await img.saveAsync({ compress: 0.8, format: SaveFormat.JPEG })).uri;
}
export async function pickCover(): Promise<string | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [16, 7], quality: 1 });
  if (r.canceled) return null;
  const img = await ImageManipulator.manipulate(r.assets[0].uri).resize({ width: 1200 }).renderAsync();
  return (await img.saveAsync({ compress: 0.78, format: SaveFormat.JPEG })).uri;
}
export async function uploadPhoto(uid: string, uri: string, field: 'avatar_path' | 'cover_path' = 'avatar_path') {
  const path = `${uid}/${Date.now()}.jpg`, { data: old } = await supabase.from('profiles').select('avatar_path, cover_path').eq('id', uid).single();
  const up = await supabase.storage.from('avatars').upload(path, await (await fetch(uri)).arrayBuffer(), { contentType: 'image/jpeg' });
  if (up.error) throw up.error;
  const { error } = await supabase.from('profiles').update({ [field]: path }).eq('id', uid);
  if (error) { await supabase.storage.from('avatars').remove([path]); throw error; }
  if (old?.[field]) await supabase.storage.from('avatars').remove([old[field]!]);
}
export async function removePhoto(uid: string) {
  const { data: old } = await supabase.from('profiles').select('avatar_path').eq('id', uid).single();
  const { error } = await supabase.from('profiles').update({ avatar_path: null }).eq('id', uid);
  if (error) throw error;
  if (old?.avatar_path) await supabase.storage.from('avatars').remove([old.avatar_path]);
}
