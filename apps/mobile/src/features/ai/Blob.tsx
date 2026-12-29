import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedProps, useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { usePrefs, useTheme } from '../../core/theme';

export type Mood = 'idle' | 'listen' | 'hear' | 'think' | 'speak';
const Shape = Animated.createAnimatedComponent(Path), N = 10, MID = 100;
/** Pour chaque moment : déformation, vitesse, taille. */
const FEEL: Record<Mood, [number, number, number]> = { idle: [0.05, 0.5, 52], listen: [0.1, 1, 56], hear: [0.24, 2, 62], think: [0.17, 2.1, 50], speak: [0.2, 1.5, 60] };
/** Contour fermé et lisse. La déformation monte puis redescend : la boule redevient ronde, puis recommence. */
export function outline(t: number, amp: number, r: number, shift: number): string {
  'worklet';
  const wave = 0.25 + 0.75 * Math.pow(Math.sin(t * 0.55 + shift * 0.4), 2), x: number[] = [], y: number[] = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, d = Math.sin(a * 2 + t * 1.1 + shift) * 0.5 + Math.sin(a * 3 - t * 1.6 + shift * 2) * 0.32 + Math.sin(a * 5 + t * 0.8) * 0.18, k = r * (1 + amp * wave * d);
    x.push(MID + Math.cos(a) * k); y.push(MID + Math.sin(a) * k);
  }
  let p = `M${x[0].toFixed(1)} ${y[0].toFixed(1)}`;
  for (let i = 0; i < N; i++) {
    const h = (i + N - 1) % N, j = (i + 1) % N, l = (i + 2) % N;
    p += `C${(x[i] + (x[j] - x[h]) / 6).toFixed(1)} ${(y[i] + (y[j] - y[h]) / 6).toFixed(1)} ${(x[j] - (x[l] - x[i]) / 6).toFixed(1)} ${(y[j] - (y[l] - y[i]) / 6).toFixed(1)} ${x[j].toFixed(1)} ${y[j].toFixed(1)}`;
  }
  return p + 'Z';
}
function Layer({ t, amp, r, shift, grow, fill, opacity }: { t: SharedValue<number>; amp: SharedValue<number>; r: SharedValue<number>; shift: number; grow: number; fill: string; opacity: number }) {
  const props = useAnimatedProps(() => ({ d: outline(t.value, amp.value * (1 + shift * 0.25), r.value * grow, shift) }));
  return <Shape animatedProps={props} fill={fill} opacity={opacity} />;
}
/** Boule vivante du mode vocal. « level » : volume du micro, de 0 à 1. */
export function Blob({ mood, level, size = 230 }: { mood: Mood; level: number; size?: number }) {
  const c = useTheme(), motion = usePrefs((s) => s.motion), t = useSharedValue(0), amp = useSharedValue(FEEL.idle[0]), r = useSharedValue(FEEL.idle[2]), goal = useSharedValue({ amp: 0.05, speed: 0.5, r: 52, talk: false }), skip = useSharedValue(0);
  useEffect(() => { const [a, speed, s] = FEEL[mood], v = mood === 'listen' ? level : 0; goal.value = { amp: a + v * 0.22, speed: speed + v, r: s + v * 13, talk: mood === 'speak' || mood === 'hear' }; }, [mood, level]);
  const loop = useFrameCallback((f) => {
    // 30 images par seconde suffisent, et ménagent les petits téléphones
    skip.value += f.timeSincePreviousFrame ?? 16; if (skip.value < 30) return;
    const dt = Math.min(skip.value, 80) / 1000, g = goal.value, k = Math.min(1, dt * 7); skip.value = 0;
    t.value += dt * g.speed;
    const beat = g.talk ? Math.abs(Math.sin(t.value * 3.1) * Math.sin(t.value * 1.7)) : 0;
    amp.value += (g.amp + beat * 0.06 - amp.value) * k; r.value += (g.r + beat * 7 - r.value) * k;
  }, false);
  useEffect(() => { loop.setActive(motion); return () => loop.setActive(false); }, [motion]);
  return <View pointerEvents="none" style={{ width: size, height: size }}><Svg width={size} height={size} viewBox="0 0 200 200">
    <Defs><RadialGradient id="boule" cx="38%" cy="32%" r="75%"><Stop offset="0" stopColor="#FFFFFF" stopOpacity={c.isDark ? 0.95 : 0.75} /><Stop offset="0.35" stopColor={c.main} /><Stop offset="1" stopColor={c.bub} /></RadialGradient></Defs>
    <Layer t={t} amp={amp} r={r} shift={2} grow={1.32} fill={c.main} opacity={0.14} /><Layer t={t} amp={amp} r={r} shift={1} grow={1.16} fill={c.main} opacity={0.26} /><Layer t={t} amp={amp} r={r} shift={0} grow={1} fill="url(#boule)" opacity={1} />
  </Svg></View>;
}
