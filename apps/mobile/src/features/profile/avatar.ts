import { reload } from '../../core/db';
import { attempt, confirm, sheet, toast } from '../../core/dialog';
import type { Profile } from '../../core/profiles';
import { openPhoto } from '../people/PhotoView';
import { pickPhoto, removePhoto, uploadPhoto } from './photo';

/** Toucher sa photo : la changer, en prendre une, la voir ou la retirer. */
export function photoMenu(me: string, p?: Profile) {
  const set = (camera: boolean) => () => void attempt(async () => { const u = await pickPhoto(camera); if (!u) return; await uploadPhoto(me, u); await reload('people', 'link'); toast('Photo enregistrée'); });
  sheet({ title: 'Photo de profil', actions: [
    { label: 'Choisir dans la galerie', on: set(false), main: true },
    { label: 'Prendre une photo', on: set(true) },
    ...(p?.avatar_url ? [
      { label: 'Voir ma photo', on: () => openPhoto({ name: p.name, uri: p.avatar_url }) },
      { label: 'Supprimer ma photo', danger: true, on: () => confirm('Supprimer votre photo ?', 'Vos initiales seront affichées à la place.', 'Supprimer', () => attempt(async () => { await removePhoto(me); await reload('people', 'link'); }, 'Photo supprimée')) },
    ] : []),
  ] });
}
