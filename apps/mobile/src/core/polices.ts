import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_400Regular_Italic } from '@expo-google-fonts/inter/400Regular_Italic';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { useFonts } from '@expo-google-fonts/inter/useFonts';

/** Polices de l'app : l'écriture et les icônes. Sur Android elles sont déjà dans l'app (voir polices.android.ts). */
export function usePolices(): boolean {
  const [on, failed] = useFonts({ Inter_400Regular, Inter_400Regular_Italic, Inter_600SemiBold, VynexIcones: require('../../assets/icones/VynexIcones.ttf'), VynexIconesGras: require('../../assets/icones/VynexIconesGras.ttf') });
  return on || !!failed;
}
