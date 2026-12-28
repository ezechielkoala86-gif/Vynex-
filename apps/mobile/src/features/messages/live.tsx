import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import * as Location from 'expo-location';
import { Navigation } from 'lucide-react-native';
import { useEffect } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { client, ok, reload, rpc } from '../../core/db';
import { attempt, sheet, toast } from '../../core/dialog';
import { hour } from '../../core/profiles';
import { tell } from '../../core/push';
import { supabase } from '../../core/supabase';
import { Txt } from '../../core/ui';
import type { Msg } from './data';
import { whereAmI } from './media';

type Share = { id: string; me: string; ends: number };
/** Mes partages en cours, gardés pour reprendre si l'app a été fermée puis rouverte avant la fin. */
const useShares = create<{ list: Share[] }>()(persist(() => ({ list: [] as Share[] }), { name: 'vynex.direct', storage: createJSONStorage(() => AsyncStorage) }));
const forget = (id: string) => useShares.setState((s) => ({ list: s.list.filter((x) => x.id !== id) }));

export function shareLive(conv: string) {
  const start = (minutes: number) => void attempt(async () => {
    const p = await whereAmI(); if (!p) return;
    const { data } = await supabase.auth.getSession(), me = data.session!.user.id, id = randomUUID();
    await rpc('send_live', { p_id: id, p_conversation: conv, p_lat: p.lat, p_lng: p.lng, p_minutes: minutes });
    useShares.setState((s) => ({ list: [...s.list, { id, me, ends: Date.now() + minutes * 60_000 }] }));
    void tell('message', id); await reload('msgs', 'inbox');
  });
  sheet({ title: 'Position en direct', text: 'Votre position est mise à jour tant que Vynex reste ouvert à l\'écran. En arrière-plan, elle s\'arrête sur le dernier point.', actions: [[15, '15 minutes'], [60, '1 heure'], [480, '8 heures']].map(([m, l]) => ({ label: l as string, on: () => start(m as number) })) });
}
/** Suit le téléphone tant qu'un de mes partages est en cours. */
export function useLiveShare(me: string) {
  const on = useShares((s) => s.list.some((x) => x.me === me));
  useEffect(() => {
    if (!on) return;
    let sub: Location.LocationSubscription | undefined, gone = false, last: Location.LocationObject | undefined;
    const push = async () => {
      for (const s of useShares.getState().list.filter((x) => x.me === me)) {
        if (s.ends <= Date.now()) { forget(s.id); continue; }
        if (!last) continue;
        const { data, error } = await supabase.rpc('move_live', { m: s.id, p_lat: Number(last.coords.latitude.toFixed(5)), p_lng: Number(last.coords.longitude.toFixed(5)) });
        if (!error && data === false) forget(s.id);
      }
    };
    void (async () => {
      if (!(await Location.getForegroundPermissionsAsync()).granted) return;
      const w = await Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, timeInterval: 15_000, distanceInterval: 10 }, (p) => { last = p; });
      if (gone) w.remove(); else sub = w;
    })().catch(() => {});
    const t = setInterval(() => void push(), 15_000);
    return () => { gone = true; clearInterval(t); sub?.remove(); };
  }, [me, on]);
}
export function LivePlace({ m, me, fg }: { m: Msg; me: string; fg: string }) {
  const q = useQuery({
    queryKey: ['live', m.id], refetchInterval: (x) => (x.state.data && Date.parse(x.state.data.ends_at) <= Date.now() ? false : 15_000), staleTime: 5000,
    queryFn: async () => ok(await supabase.from('live_locations').select('lat, lng, updated_at, ends_at').eq('message_id', m.id).single()) as { lat: number; lng: number; updated_at: string; ends_at: string },
  });
  const at = q.data, over = Date.parse(at?.ends_at ?? m.payload.live!) <= Date.now(), mine = m.sender_id === me;
  const stop = () => void attempt(async () => { await rpc('stop_live', { m: m.id }); forget(m.id); await client.invalidateQueries({ queryKey: ['live', m.id] }); }, 'Partage arrêté');
  return <View style={{ gap: 8, minWidth: 210 }}>
    <Pressable accessibilityRole="link" accessibilityLabel="Ouvrir la position sur une carte" onPress={() => { const p = at ?? m.payload; if (p.lat === undefined) return toast('Position indisponible.'); void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
      <Navigation size={26} color={fg} />
      <View style={{ flex: 1 }}><Txt bold style={{ color: fg }}>{over ? 'Partage en direct terminé' : 'Position en direct'}</Txt><Txt style={{ color: fg, fontSize: 13, opacity: 0.85 }}>{at ? `Dernier point à ${hour(at.updated_at)}${over ? '' : `, jusqu'à ${hour(at.ends_at)}`}` : 'Ouvrir sur une carte'}</Txt></View>
    </Pressable>
    {mine && !over && <Pressable accessibilityRole="button" onPress={stop} style={{ minHeight: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(128,128,150,0.22)' }}><Txt bold style={{ color: fg, fontSize: 14 }}>Arrêter le partage</Txt></Pressable>}
  </View>;
}
