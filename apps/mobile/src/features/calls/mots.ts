/** Un appel en toutes lettres : une phrase entière par cas, car chaque langue a sa propre tournure. */
type Suite = 'manque' | 'attente' | 'sortant' | 'recu';
const VIDEO: Record<Suite, string> = { manque: 'Appel vidéo manqué', attente: 'Appel vidéo sans réponse', sortant: 'Appel vidéo sortant', recu: 'Appel vidéo reçu' };
const AUDIO: Record<Suite, string> = { manque: 'Appel audio manqué', attente: 'Appel audio sans réponse', sortant: 'Appel audio sortant', recu: 'Appel audio reçu' };
export const callText = (video: boolean, x: Suite) => (video ? VIDEO : AUDIO)[x];
