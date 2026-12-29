/** m : le message ; t : son aperçu, une image en base64 ; l : un point de la position en direct. */
export type Part = 'm' | 't' | 'l';
/** Appareil d'une personne : ses deux clés publiques. */
export type Appareil = { id: string; user: string; box: string; sign: string };
/** Message ouvert, ou pourquoi il ne l'est pas : clé absente, appareil inconnu, modifié, version plus récente. */
export type Lu = { text?: string; bad?: 'cle' | 'appareil' | 'faux' | 'version' };
/** Chiffrement de bout en bout. Les clés ne quittent jamais ce module : l'app ne voit que des textes ouverts et des boîtes fermées. */
export interface Coffre {
  works(): Promise<boolean>;
  identity(me: string): Promise<{ id: string; box: string; sign: string; proof: string }>;
  trust(me: string, l: Appareil[]): Promise<Appareil[]>;
  /** Personnes dont un nouvel appareil a été vu par une alerte, app fermée. */
  changes(me: string): Promise<string[]>;
  /** Trente chiffres, puis « : » et le nombre d'appareils de cette personne, tels que ce téléphone les connaît vraiment. */
  code(me: string, conv: string, user: string, l: Appareil[]): Promise<string>;
  has(me: string, kids: string[]): Promise<string[]>;
  /** La clé que le serveur dit en service. Vrai si ce téléphone peut s'en servir ; une clé remplacée ne resservira jamais. */
  serving(me: string, conv: string, kid: string | null): Promise<boolean>;
  newKey(me: string, conv: string): Promise<string>;
  wrap(me: string, conv: string, kid: string, to: Appareil[]): Promise<Record<string, string>>;
  take(me: string, l: { conv: string; kid: string; from: string; box: string }[]): Promise<number>;
  seal(me: string, conv: string, kid: string, id: string, part: Part, clear: string): Promise<string>;
  open(me: string, l: { conv: string; id: string; user: string; part: Part; sealed: string }[]): Promise<Lu[]>;
  /** Ferme un fichier du téléphone ; rend sa clé et le fichier fermé, prêt à partir. */
  sealFile(uri: string, name: string): Promise<{ key: string; uri: string; size: number }>;
  /** Ouvre un fichier fermé, déjà téléchargé (dans le navigateur : son adresse). Rend l'adresse du fichier ouvert. */
  openFile(from: string, key: string, to: string, mime: string): Promise<string>;
  newCode(): Promise<string>;
  useCode(me: string, code: string): Promise<string>;
  hasCode(me: string): Promise<string | null>;
  dropCode(me: string): Promise<void>;
  copies(me: string, most: number): Promise<Record<string, string>>;
  copied(me: string, kids: string[]): Promise<void>;
  restore(me: string, code: string, sign: string, l: Record<string, string>): Promise<number>;
  forget(me: string): Promise<void>;
}
