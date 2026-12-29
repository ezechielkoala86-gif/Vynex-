/** Autocollants de Vynex, rangés dans l'app : seul leur nom est envoyé, ils partent donc même en connexion très lente. L'émoji sert aux anciennes versions et aux notifications. */
export const STICKERS: Record<string, [emoji: string, image: number]> = {
  salut: ['👋', require('../../../assets/stickers/salut.webp')], rire: ['😂', require('../../../assets/stickers/rire.webp')], amour: ['😍', require('../../../assets/stickers/amour.webp')], bisou: ['😘', require('../../../assets/stickers/bisou.webp')],
  triste: ['😢', require('../../../assets/stickers/triste.webp')], colere: ['😡', require('../../../assets/stickers/colere.webp')], choc: ['😮', require('../../../assets/stickers/choc.webp')], dodo: ['😴', require('../../../assets/stickers/dodo.webp')],
  nuit: ['🌙', require('../../../assets/stickers/nuit.webp')], fete: ['🥳', require('../../../assets/stickers/fete.webp')], bravo: ['👏', require('../../../assets/stickers/bravo.webp')], merci: ['🙏', require('../../../assets/stickers/merci.webp')],
  ok: ['👌', require('../../../assets/stickers/ok.webp')], non: ['🙅', require('../../../assets/stickers/non.webp')], cool: ['😎', require('../../../assets/stickers/cool.webp')], pense: ['🤔', require('../../../assets/stickers/pense.webp')],
  pardon: ['🥺', require('../../../assets/stickers/pardon.webp')], cafe: ['☕', require('../../../assets/stickers/cafe.webp')], appel: ['📞', require('../../../assets/stickers/appel.webp')], gateau: ['🎂', require('../../../assets/stickers/gateau.webp')],
};
