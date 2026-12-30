import { client } from '../../core/db';
import { calm } from '../../core/reseau';
import { fetchFriends, type Profile } from '../../core/profiles';
import { callsQ } from '../calls/History';
import { communityQ, type Found } from '../communities/data';
import { sharedQ } from '../messages/ConvInfo';
import { warmFriends, type Row } from '../messages/data';
import { commonQ } from '../people/Person';
import { plansQ } from '../settings/Plans';
import { blockedQ } from '../people/actions';
import { loginsQ, mfaQ, permsQ, privacyQ, sessionsQ, usageQ, voicesQ } from '../settings/Settings';

/** Prépare les pages une par une, sans bruit, après l'ouverture. Quand on les ouvre, tout est déjà là. Sur une connexion lente, cela attend. */
export async function warmPages(me: string) {
  await calm();
  const friends: Profile[] = await client.ensureQueryData({ queryKey: ['friends'], queryFn: () => fetchFriends(me) }).catch(() => []);
  await warmFriends(me, friends.map((f) => f.id));
  const people = [...new Set([...(client.getQueryData<Row[]>(['inbox']) ?? []).flatMap((r) => (r.other_id ? [r.other_id] : [])), ...friends.map((f) => f.id)])].slice(0, 20);
  const jobs: (() => Promise<unknown>)[] = [
    () => client.prefetchQuery(callsQ(me)), () => client.prefetchQuery(privacyQ(me)), () => client.prefetchQuery(plansQ()), () => client.prefetchQuery(mfaQ()), () => client.prefetchQuery(sessionsQ()), () => client.prefetchQuery(loginsQ()), () => client.prefetchQuery(blockedQ()), () => client.prefetchQuery(usageQ(me)), () => client.prefetchQuery(permsQ()), () => client.prefetchQuery(voicesQ()),
    ...(client.getQueryData<Found[]>(['communities', '', '']) ?? []).filter((x) => x.joined).slice(0, 8).map((x) => () => client.prefetchQuery(communityQ(x.id))),
    ...people.map((id) => () => client.prefetchQuery(commonQ(id))),
    ...(client.getQueryData<Row[]>(['inbox']) ?? []).slice(0, 12).map((r) => () => client.prefetchQuery(sharedQ(r.id))),
  ];
  for (const go of jobs) { await calm(); await go().catch(() => {}); }
}
