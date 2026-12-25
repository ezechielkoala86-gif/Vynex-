import * as DocumentPicker from 'expo-document-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { toast } from '../../core/dialog';

/** Pièce prête à partir. Une image ou un PDF est envoyé tel quel, un fichier texte est recopié dans le message. */
export type Piece = { kind: 'image' | 'pdf' | 'text'; name: string; data: string; preview?: string };
const TEXT = /\.(txt|md|csv|tsv|json|xml|html?|css|jsx?|tsx?|py|java|kt|c|cpp|h|cs|php|rb|go|rs|sql|sh|ya?ml|toml|ini|log|srt|tex)$/i;
export async function toBase64(uri: string): Promise<string> { const b = new Uint8Array(await (await fetch(uri)).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 8190) s += btoa(String.fromCharCode(...b.subarray(i, i + 8190))); return s; } // 8190 est multiple de 3 : les morceaux se recollent
async function shrink(a: ImagePicker.ImagePickerAsset): Promise<Piece> {
  const k = Math.min(1, 1280 / Math.max(a.width, a.height, 1)), ctx = ImageManipulator.manipulate(a.uri); if (k < 1) ctx.resize({ width: Math.round(a.width * k), height: Math.round(a.height * k) });
  const r = await (await ctx.renderAsync()).saveAsync({ compress: 0.75, format: SaveFormat.JPEG, base64: true });
  return { kind: 'image', name: a.fileName ?? 'Image', data: `data:image/jpeg;base64,${(r.base64 ?? '').replace(/^data:[^,]+,/, '')}`, preview: r.uri };
}
export async function pickImages(left: number): Promise<Piece[]> { const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: left > 1, selectionLimit: left, quality: 1 }); return r.canceled ? [] : Promise.all(r.assets.slice(0, left).map(shrink)); }
export async function snap(): Promise<Piece[]> { if (!(await ImagePicker.requestCameraPermissionsAsync()).granted) { toast('Autorisez l\'appareil photo dans les réglages du téléphone.'); return []; } const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 }); return r.canceled ? [] : Promise.all(r.assets.map(shrink)); }
export async function pickFile(): Promise<Piece[]> {
  const r = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true }); if (r.canceled) return [];
  const a = r.assets[0], name = a.name.slice(0, 120);
  if (a.mimeType === 'application/pdf' || /\.pdf$/i.test(name)) { if ((a.size ?? 0) > 4e6) { toast('PDF trop lourd : 4 Mo au maximum.'); return []; } return [{ kind: 'pdf', name, data: `data:application/pdf;base64,${await toBase64(a.uri)}` }]; }
  if (a.mimeType?.startsWith('text/') || TEXT.test(name)) { if ((a.size ?? 0) > 400_000) { toast('Fichier trop long.'); return []; } const t = await (await fetch(a.uri)).text(); if (t.length > 30_000) toast('Fichier long : seul le début sera lu.'); return [{ kind: 'text', name, data: t.slice(0, 30_000).replace(/<\/?donnees>/g, '') }]; }
  toast('Formats acceptés : images, PDF et fichiers texte.'); return [];
}
const MARK = /\n*\[Fichier : ([^\]\n]+)\]\n<donnees>\n[\s\S]*?\n<\/donnees>/g;
export const withText = (t: string, p: Piece[]) => t + p.filter((x) => x.kind === 'text').map((x) => `\n\n[Fichier : ${x.name.replace(/[[\]]/g, '')}]\n<donnees>\n${x.data}\n</donnees>`).join('');
/** Ce que la personne a écrit, sans la consigne ajoutée par un outil ni le contenu des fichiers. */
export function shown(content: string): { text: string; names: string[] } { const names = [...content.matchAll(MARK)].map((m) => m[1]), rest = content.replace(MARK, ''); return { text: rest.replace(/^.*<donnees>\n([\s\S]*)\n<\/donnees>$/s, '$1').trim(), names }; }
