// Fichier écrit par outils/icones.py : ne pas le modifier à la main.
import { memo, type ComponentType } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';
import { rtl } from './langue';

/** Icône : une lettre d'une police à nous. Un seul élément à afficher, au lieu d'un dessin entier à refaire. */
export type IconType = ComponentType<{ size?: number; color?: string; strokeWidth?: number; style?: StyleProp<TextStyle> }>;
const box = { textAlign: 'center', includeFontPadding: false, textAlignVertical: 'center' } as const;
/** « sens » : icône qui montre une direction. Dans une langue écrite de droite à gauche, elle se retourne. */
const flip = { transform: [{ scaleX: -1 }] } as const;
const make = (code: number, sens = false): IconType => {
  const letter = String.fromCharCode(code), turned = sens && rtl ? flip : undefined;
  return memo(function Icone({ size = 24, color, strokeWidth = 2, style }) {
    return <Text aria-hidden allowFontScaling={false} selectable={false} style={[box, { width: size, height: size, fontSize: size, lineHeight: size, color, fontFamily: strokeWidth > 2.1 ? 'VynexIconesGras' : 'VynexIcones' }, turned, style]}>{letter}</Text>;
  });
};
/** Volume d'un vocal, de 0 à 100 par barre. Une lettre par barre : trente-deux barres ne font qu'un élément. « part » : ce qui est déjà lu, de 0 à 1. */
export const Wave = memo(function Wave({ wave, color, part = 1, align }: { wave: number[]; color: string; part?: number; align?: 'right' }) {
  const all = wave.map((x) => String.fromCharCode(0xe200 + Math.round(Math.max(0, Math.min(100, x)) * 0.22))).join(''), n = part >= 1 ? all.length : Math.round(all.length * part);
  return <Text aria-hidden allowFontScaling={false} selectable={false} numberOfLines={1} ellipsizeMode="clip" style={{ fontFamily: 'VynexIcones', fontSize: 28, lineHeight: 28, height: 28, includeFontPadding: false, color, textAlign: align }}>{all.slice(0, n)}{n < all.length && <Text style={{ color: `${color}66` }}>{all.slice(n)}</Text>}</Text>;
});
