// Rejoue toutes les migrations dans un vrai PostgreSQL, puis attaque la base avec plusieurs comptes.
import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { before, test } from 'node:test';

const dir = new URL('../migrations/', import.meta.url), db = new PGlite();
const [A, B, C, D, M] = [1, 2, 3, 4, 5].map((i) => `00000000-0000-0000-0000-00000000000${i}`);
let n = 0;
const uuid = () => `10000000-0000-0000-0000-${String(++n).padStart(12, '0')}`;
async function as(u, sql, p = []) {
  await db.exec(`set role ${u ? 'authenticated' : 'anon'}; select set_config('my.uid', '${u ?? ''}', false)`);
  try { return (await db.query(sql, p)).rows; } finally { await db.exec('reset role'); }
}
const root = async (sql, p = []) => (await db.query(sql, p)).rows;
const no = (p, re) => assert.rejects(p, re ?? /refus|permission|policy|impossible|n'accepte pas|réservé/i);
const val = async (u, sql, p) => Object.values((await as(u, sql, p))[0])[0];
/** Compte dont le numéro a reçu son code, comme après l'inscription. « brut » : le code n'est jamais arrivé. */
const signup = (u, brut) => root('insert into auth.users (id, phone, phone_confirmed_at) values ($1, $2, $3)', [u, brut ? null : `2267${u.slice(-7)}`, brut ? null : new Date().toISOString()]);
const send = (u, conv, body, id = uuid()) => as(u, 'select * from send_message($1, $2, $3)', [id, conv, body]);
const friends = async (x, y) => { await as(x, 'select send_friend_request($1)', [y]); await as(y, 'select answer_friend_request($1, true)', [x]); };

before(async () => {
  // Ce que Supabase fournit déjà
  await db.exec(`create role anon; create role authenticated; create role service_role; create role authenticator noinherit login;
    create schema auth; create schema storage; grant usage on schema auth, storage, public to anon, authenticated, service_role;
    create table auth.users (id uuid primary key, email text, phone text, phone_confirmed_at timestamptz, raw_user_meta_data jsonb default '{}');
    create table auth.sessions (id uuid primary key, user_id uuid references auth.users on delete cascade, created_at timestamptz default now(), updated_at timestamptz default now(), refreshed_at timestamp, not_after timestamptz, aal text);
    create table auth.mfa_factors (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users on delete cascade, status text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('my.uid', true), '')::uuid $$;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text, owner_id text); alter table storage.objects enable row level security;
    create function storage.foldername(name text) returns text[] language sql as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
    grant all on storage.objects to authenticated; create publication supabase_realtime; create schema realtime; grant usage on schema realtime to authenticated;
    create table realtime.messages (id bigserial, topic text); alter table realtime.messages enable row level security; create function realtime.topic() returns text language sql stable as $$ select current_setting('realtime.topic', true) $$;
    alter default privileges in schema public grant all on tables to anon, authenticated; alter default privileges in schema public grant execute on functions to anon, authenticated;`);
  for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
  for (const [i, u] of [A, B, C, D, M].entries()) await signup(u, u === D);
  for (const [u, name, birth] of [[A, 'awa', '1995-01-01'], [B, 'bintou', '1990-05-05'], [C, 'chantal', '1988-03-03'], [M, 'mariam', `${new Date().getFullYear() - 15}-01-01`]])
    await as(u, 'select complete_onboarding($1, $2, $3)', [name + ' test', name, birth]);
});

test('toutes les tables demandées existent et ont la RLS active', async () => {
  const want = 'profiles user_settings privacy_settings friendships friend_requests blocked_users conversations conversation_members messages message_receipts message_reactions attachments stories story_views story_reactions calls call_participants communities community_members channels roles permissions notifications device_tokens subscriptions payments reports moderation_logs ai_conversations'.split(' ');
  const rows = await root("select relname, relrowsecurity r from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'");
  for (const t of want) assert.ok(rows.some((x) => x.relname === t), t + ' manque');
  assert.deepEqual(rows.filter((x) => !x.r).map((x) => x.relname), []);
});
test('inscription : numéro vérifié, âge, identifiant unique et réservé', async () => {
  await no(as(D, "select complete_onboarding('Dao', 'dao', '1990-01-01')"), /numéro de téléphone/);
  await root("update auth.users set phone = '22676000000' where id = $1", [D]); await no(as(D, "select complete_onboarding('Dao', 'dao', '1990-01-01')"), /numéro de téléphone/);
  await root('update auth.users set phone_confirmed_at = now() where id = $1', [D]);
  await no(as(D, "select complete_onboarding('Dao', 'dao', (current_date - interval '12 years')::date)"), /13 ans/);
  await no(as(D, "select complete_onboarding('Dao', 'AWA', '1990-01-01')"), /indisponible/);
  await no(as(D, "select complete_onboarding('Dao', 'admin', '1990-01-01')"), /indisponible/);
  await no(as(D, 'select open_direct($1)', [A]), /incomplet/);
  await no(as(A, "select complete_onboarding('X y', 'autre', '1990-01-01')"), /déjà/);
  await root('update auth.users set phone = null, phone_confirmed_at = null where id = $1', [D]);
});
test('visiteur non connecté : rien', async () => {
  for (const t of ['profiles', 'messages', 'visible_profiles', 'reports']) await no(as(null, `select * from ${t}`));
  await no(as(null, 'select open_direct($1)', [A]));
  assert.equal((await as(null, 'select * from plans')).length, 2);
});
test('nul ne se donne un rôle, une offre ou un autre profil', async () => {
  await no(as(A, "update accounts_private set role = 'admin'"));
  await no(as(A, "insert into subscriptions (user_id, plan_id, provider, provider_ref, status, current_period_end) values ($1, 'premium', 'web', 'x', 'active', now() + interval '1 year')", [A]));
  await no(as(A, "update profiles set username = 'vole'"));
  await as(A, "update profiles set name = 'pirate' where id = $1", [B]);
  assert.equal((await root('select name from profiles where id = $1', [B]))[0].name, 'bintou test');
  assert.equal((await as(A, 'select * from accounts_private')).length, 1);
  await no(as(A, 'select use_ai_credit($1)', [A])); await no(as(A, 'select purge_expired_messages()'));
});
test('confidentialité : champs masqués puis visibles entre amis', async () => {
  await root("update auth.users set phone = '22670000000', phone_confirmed_at = now() where id = $1", [A]); await as(A, "update profiles set bio = 'secret'"); await as(A, "update privacy_settings set bio = 'friends', phone = 'friends'");
  const see = async (u) => (await as(u, 'select * from visible_profiles where id = $1', [A]))[0];
  assert.equal((await see(B)).bio, null); assert.equal((await as(B, 'select * from profiles where id = $1', [A])).length, 0);
  await friends(A, B);
  assert.equal((await see(B)).bio, 'secret'); assert.equal((await see(B)).phone, '+22670000000'); assert.equal((await see(C)).phone, null);
  await as(A, "update privacy_settings set bio = 'friends_except', excluded = array[$1]::uuid[]", [B]); assert.equal((await see(B)).bio, null);
  await as(A, "update profiles set presence = 'invisible'"); assert.equal((await see(B)).presence, null); await as(A, "update profiles set presence = 'online'");
});
test('mineurs : introuvables par le nom, contact réservé aux amis', async () => {
  await as(M, "update privacy_settings set messages = 'everyone', calls = 'everyone', photo = 'everyone'"); await as(M, "update profiles set avatar_path = 'x/y.jpg'");
  assert.equal((await as(A, "select * from search_profiles('mariam t')")).length, 0); assert.equal((await as(A, "select * from search_profiles('mari')")).length, 0);
  assert.equal((await as(A, "select * from search_profiles('@mariam')")).length, 1);
  assert.equal((await as(A, 'select * from visible_profiles where id = $1', [M]))[0].avatar_path, null);
  await no(as(A, 'select open_direct($1)', [M])); await no(as(A, 'select start_call(array[$1]::uuid[], true)', [M]));
});
test('message entre deux comptes : reçu, distribué, lu, sans doublon', async () => {
  const c = await val(A, 'select open_direct($1)', [B]); assert.equal(await val(B, 'select open_direct($1)', [A]), c);
  const id = uuid(); await send(A, c, 'Bonjour', id); await send(A, c, 'Bonjour', id);
  assert.equal((await as(B, 'select * from messages')).length, 1); assert.equal(Number((await as(B, 'select * from my_conversations()'))[0].unread), 1);
  await as(B, 'select mark_delivered($1)', [c]); assert.equal((await as(A, 'select * from message_receipts'))[0].read_at, null);
  await as(B, 'select mark_read($1)', [c]); assert.ok((await as(A, 'select * from message_receipts'))[0].read_at); assert.equal(Number((await as(B, 'select * from my_conversations()'))[0].unread), 0);
  await as(B, 'update privacy_settings set read_receipts = false'); await send(A, c, 'Encore'); await as(B, 'select mark_read($1)', [c]);
  assert.equal((await as(A, 'select * from message_receipts where read_at is null')).length, 1);
  assert.equal((await as(C, 'select * from messages')).length, 0); assert.equal((await as(C, 'select * from conversations')).length, 0); await no(send(C, c, 'intrus'));
  await no(as(C, 'insert into messages (id, conversation_id, sender_id, body) values ($1, $2, $3, $4)', [uuid(), c, A, 'usurpation'])); await no(as(B, 'select edit_message($1, $2)', [id, 'modifié']));
  await as(A, 'select edit_message($1, $2)', [id, 'Bonjour !']); await as(B, "insert into message_reactions (message_id, user_id, emoji) values ($1, $2, '👍')", [id, B]);
  await no(as(C, "insert into message_reactions (message_id, user_id, emoji) values ($1, $2, '👍')", [id, C])); await as(A, 'select delete_message($1)', [id]);
  assert.equal((await as(B, 'select body from messages where id = $1', [id]))[0].body, '');
});
test('blocage : plus de message, d\'appel ni de profil', async () => {
  const c = await val(A, 'select open_direct($1)', [B]); await send(B, c, 'réponse');
  await as(B, 'insert into blocked_users (blocker_id, blocked_id) values ($1, $2)', [B, A]);
  await no(send(A, c, 'toc toc')); await no(as(A, 'select start_call(array[$1]::uuid[], false)', [B])); await no(as(A, 'select send_friend_request($1)', [B]));
  assert.equal((await as(A, 'select * from visible_profiles where id = $1', [B])).length, 0); assert.equal((await as(A, 'select * from blocked_users')).length, 0);
  await as(B, 'delete from blocked_users'); await friends(A, B);
});
test('anti-spam et messages temporaires', async () => {
  await friends(A, C); const c = await val(C, 'select open_direct($1)', [A]);
  await as(C, 'select send_message($1, $2, $3, p_ttl_seconds => 60)', [uuid(), c, 'éphémère']); await root("update messages set expires_at = now() - interval '1 second' where body = 'éphémère'");
  assert.equal((await as(A, 'select * from messages where conversation_id = $1', [c])).length, 0); assert.equal((await root('select purge_expired_messages() n'))[0].n, 1);
  for (let i = 0; i < 20; i++) await send(C, c, 'spam ' + i); await no(send(C, c, 'de trop'), /trop de messages/);
});
test('groupes : ajout selon la confidentialité, rôles, départ', async () => {
  const g = await val(A, "select create_group('Famille', array[$1, $2, $3]::uuid[])", [B, C, M]);
  assert.equal((await as(A, 'select * from conversation_members where conversation_id = $1', [g])).length, 3, 'Mariam ne doit pas être ajoutée');
  await as(A, 'update conversations set only_admins_send = true where id = $1', [g]); await no(send(B, g, 'non')); await as(A, "select set_member_role($1, $2, 'admin')", [g, B]); await send(B, g, 'oui');
  await no(as(C, "select set_member_role($1, $2, 'removed')", [g, B])); await as(C, "update conversations set title = 'piraté' where id = $1", [g]); assert.equal((await as(A, 'select title from conversations where id = $1', [g]))[0].title, 'Famille');
  await as(A, 'select leave_conversation($1)', [g]); assert.equal((await as(B, "select user_id from conversation_members where conversation_id = $1 and role = 'owner'", [g]))[0].user_id, B);
  assert.equal((await as(A, 'select * from messages where conversation_id = $1', [g])).length, 0);
});
test('appels : accepté, refusé, invité, intrus', async () => {
  const k = await val(A, 'select start_call(array[$1]::uuid[], true)', [B]); await as(B, "select set_call_status($1, 'accepted')", [k]); await no(as(C, "select set_call_status($1, 'accepted')", [k])); assert.equal((await as(C, 'select * from calls')).length, 0);
  assert.deepEqual(await val(A, 'select invite_to_call($1, array[$2, $3]::uuid[])', [k, C, M]), [C]); await as(B, "select set_call_status($1, 'left')", [k]); await as(C, "select set_call_status($1, 'declined')", [k]);
  assert.ok((await as(A, 'select ended_at from calls where id = $1', [k]))[0].ended_at);
});
test('stories : audience et 24 heures vérifiées par la base', async () => {
  await as(A, "insert into stories (kind, body) values ('text', 'coucou')"); const s = (await as(A, 'select id from stories'))[0].id;
  assert.equal((await as(B, 'select * from stories')).length, 1); assert.equal((await as(M, 'select * from stories')).length, 0);
  await no(as(M, 'insert into story_views (story_id, user_id) values ($1, $2)', [s, M])); await as(B, 'insert into story_views (story_id, user_id) values ($1, $2)', [s, B]);
  assert.equal((await as(A, 'select * from story_views')).length, 1); assert.equal((await as(C, 'select * from story_views')).length, 0);
  await no(as(A, "insert into stories (kind, body, expires_at) values ('text', 'x', now() + interval '1 year')")); await root("update stories set expires_at = now() - interval '1 minute'"); assert.equal((await as(B, 'select * from stories')).length, 0);
});
test('communautés : rôles, annonces, modération, bannissement', async () => {
  const k = await val(A, "select create_community('Codeurs')"); const code = await val(A, 'select create_invite($1)', [k]);
  assert.equal((await as(B, 'select * from channels')).length, 0); await as(B, 'select join_community($1)', [code]); await as(C, 'select join_community($1)', [code]);
  const ch = await as(B, 'select * from channels order by position'); await root("update messages set created_at = now() - interval '1 minute'");
  await no(send(B, ch[0].conversation_id, 'annonce')); await send(B, ch[1].conversation_id, 'salut'); await no(send(M, ch[1].conversation_id, 'intrus')); assert.equal((await as(M, 'select * from messages')).length, 0);
  await no(as(B, 'select moderate_member($1, $2, $3)', [k, C, 'ban'])); const mod = (await as(A, "select id from roles where name = 'Modérateur'"))[0].id; await no(as(B, 'select assign_role($1, $2, true)', [mod, B])); await as(A, 'select assign_role($1, $2, true)', [mod, B]);
  await send(B, ch[0].conversation_id, 'annonce'); await no(as(B, 'select moderate_member($1, $2, $3)', [k, A, 'ban'])); await no(as(B, "select save_role($1, null, 'Chef', '#000000', 99, array['ban'])", [k]));
  await as(B, 'select moderate_member($1, $2, $3)', [k, C, 'mute']); await no(send(C, ch[1].conversation_id, 'muet')); await as(B, 'select moderate_member($1, $2, $3)', [k, C, 'ban']); await no(as(C, 'select join_community($1)', [code]));
  assert.ok((await as(B, 'select * from moderation_logs')).length >= 3); assert.equal((await as(C, 'select * from moderation_logs')).length, 0);
});
test('fichiers privés', async () => { await db.exec("select set_config('request.jwt.claims', '{}', false)");
  const c = await val(A, 'select open_direct($1)', [B]), id = uuid(), path = `${c}/${A}/photo.jpg`; await as(A, "select send_message($1, $2, '', 'image')", [id, c]);
  const put = (u, b, name) => as(u, 'insert into storage.objects (bucket_id, name, owner_id) values ($1, $2, $3)', [b, name, u]), get = (u) => as(u, 'select * from storage.objects where name = $1', [path]);
  await put(A, 'attachments', path); assert.equal((await get(B)).length, 0); await as(A, "insert into attachments (message_id, path, mime, size) values ($1, $2, 'image/jpeg', 10)", [id, path]);
  assert.equal((await get(B)).length, 1); assert.equal((await get(C)).length, 0); await no(put(C, 'attachments', `${c}/${C}/x.jpg`)); await no(put(C, 'avatars', `${A}/faux.jpg`));
});
test('administration : aucun accès aux conversations privées', async () => {
  await root("update accounts_private set role = 'admin' where user_id = $1", [C]); await as(B, "insert into reports (target_type, target_id, reason) values ('user', $1, 'propos insultants')", [A]);
  assert.equal((await as(C, 'select * from reports')).length, 1); assert.equal((await as(A, 'select * from reports')).length, 0); const c = await val(A, 'select open_direct($1)', [B]); assert.equal((await as(C, 'select * from messages where conversation_id = $1', [c])).length, 0);
});
test('numéro : jamais affiché sans vérification, jamais modifiable à la main', async () => {
  const phone = async () => (await root('select phone from profiles where id = $1', [D]))[0].phone;
  await no(as(D, "update profiles set phone = '+22670000000' where id = auth.uid()"), /permission/);
  await root("update auth.users set phone = '22670123456' where id = $1", [D]); assert.equal(await phone(), null);
  await root('update auth.users set phone_confirmed_at = now() where id = $1', [D]); assert.equal(await phone(), '+22670123456');
  const N = '00000000-0000-0000-0000-000000000009'; await root("insert into auth.users (id, phone, phone_confirmed_at) values ($1, '22671000000', now())", [N]);
  assert.equal((await root('select phone from profiles where id = $1', [N]))[0].phone, '+22671000000'); await root('delete from auth.users where id = $1', [N]);
  await as(D, "update profiles set bio = 'ok' where id = auth.uid()");
});
test('fichier, sondage, épingle et durée : réservés aux membres', async () => {
  const c = await val(B, 'select open_direct($1)', [A]), m = uuid(), path = `${c}/${B}/${m}.jpg`;
  await as(B, "select send_file($1, $2, 'image', $3, 'image/jpeg', 1200)", [m, c, path]);
  assert.equal((await as(A, 'select * from attachments where path = $1', [path])).length, 1); assert.equal((await as(C, 'select * from attachments where path = $1', [path])).length, 0);
  await no(as(B, "select send_file($1, $2, 'image', $3, 'image/jpeg', 1200)", [uuid(), c, `${c}/${A}/x.jpg`]));
  await no(as(C, "select send_file($1, $2, 'image', $3, 'image/jpeg', 1200)", [uuid(), c, `${c}/${C}/x.jpg`]));
  const p = uuid(); await as(A, "select send_message($1, $2, 'Où manger ?', 'poll', '{\"options\":[\"Riz\",\"Tô\"]}')", [p, c]);
  await as(B, 'select vote_poll($1, 1)', [p]); await as(B, 'select vote_poll($1, 0)', [p]); assert.deepEqual((await as(A, 'select user_id, choice from poll_votes where message_id = $1', [p])), [{ user_id: B, choice: 0 }]);
  await no(as(C, 'select vote_poll($1, 0)', [p])); await no(as(B, 'select vote_poll($1, 2)', [p])); assert.equal((await as(C, 'select * from poll_votes')).length, 0);
  await as(A, 'select pin_message($1, true)', [p]); await no(as(C, 'select pin_message($1, false)', [p])); await as(A, 'select set_ttl($1, 86400)', [c]); await no(as(C, 'select set_ttl($1, 60)', [c]));
  const [row] = (await as(A, 'select * from inbox()')).filter((x) => x.id === c); assert.equal(row.last_id, p); assert.equal(row.last_state, 'sent'); assert.equal(row.ttl_seconds, 86400); assert.equal(row.other_id, B);
});
test('administration : chiffres réservés, suspension journalisée', async () => {
  await no(as(B, 'select admin_stats()'), /réservé/); await no(as(B, 'select admin_suspend($1, 3)', [A]), /réservé/);
  const st = await val(C, 'select admin_stats()'); assert.ok(st.comptes >= 4);
  await as(C, 'select admin_suspend($1, 2)', [B]); assert.equal((await root('select suspended_until > now() s from accounts_private where user_id = $1', [B]))[0].s, true); await as(C, 'select admin_suspend($1, 0)', [B]);
  await as(B, 'insert into blocked_users (blocker_id, blocked_id) values (auth.uid(), $1)', [C]); assert.equal((await as(B, 'select * from blocked_people()'))[0].username, 'chantal'); await as(B, 'delete from blocked_users where blocked_id = $1', [C]);
});
test('fonctions internes hors de portée de l\'API', async () => {
  const pub = (await root("select proname from pg_proc p where pronamespace = 'public'::regnamespace and has_function_privilege('authenticated', p.oid, 'execute')")).map((x) => x.proname);
  for (const f of ['are_friends', 'is_blocked', 'allowed', 'is_minor', 'use_ai_credit', 'my_plan', 'purge_expired_messages', 'on_verified_phone', 'on_signup']) assert.ok(!pub.includes(f), f);
  assert.equal((await root("select 1 from pg_proc p where pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute') and proname <> 'vx_guard'")).length, 0);
});
test('Explorer : une communauté publique se rejoint, une privée reste invisible', async () => {
  const pub = await val(A, "select create_community('Club Tech', 'Code', 'tech', true)"), priv = await val(A, "select create_community('Secret')");
  const seen = (await as(C, "select id, joined, members from explore_communities('club', 'tech')")); assert.equal(seen[0].id, pub); assert.equal(seen[0].joined, false);
  assert.ok(!(await as(C, 'select id from explore_communities()')).some((x) => x.id === priv)); assert.equal((await as(C, 'select * from channels where community_id = $1', [pub])).length, 0);
  await no(as(C, 'select join_public($1)', [priv]), /invitation/); await as(C, 'select join_public($1)', [pub]); const ch = await as(C, 'select id, kind from channels where community_id = $1', [pub]); assert.equal(ch.length, 3);
  const voice = ch.find((x) => x.kind === 'voice').id; assert.equal(await val(C, 'select voice_channel($1)', [voice]), voice); await no(as(B, 'select voice_channel($1)', [voice]), /refusé/);
  await no(as(C, 'select voice_channel($1)', [ch.find((x) => x.kind === 'text').id]), /refusé/); await as(A, "select moderate_member($1, $2, 'mute')", [pub, C]); await no(as(C, 'select voice_channel($1)', [voice]), /refusé/);
  await as(A, "select moderate_member($1, $2, 'ban')", [pub, C]); await no(as(C, 'select join_public($1)', [pub])); assert.ok(!(await as(C, 'select id from explore_communities()')).some((x) => x.id === pub)); assert.equal((await as(C, 'select * from communities where id = $1', [pub])).length, 0);
  await no(as(null, 'select * from explore_communities()'));
});
test('identifiant, suggestions, liste d\'attente, forme d\'onde', async () => {
  await no(as(B, "select set_username('chantal')"), /déjà pris/); await no(as(B, "select set_username('A B')"), /invalide/); const old = (await root('select username from profiles where id = $1', [B]))[0].username; await as(B, "select set_username('@Nouveau.Nom')"); assert.equal((await root('select username from profiles where id = $1', [B]))[0].username, 'nouveau.nom'); await as(B, 'select set_username($1)', [old]);
  for (const u of [A, B, C]) for (const s of await as(u, 'select id from friend_suggestions()')) { assert.notEqual(s.id, u); assert.notEqual(s.id, M); assert.equal((await root('select 1 from friendships where a = least($1::uuid, $2::uuid) and b = greatest($1::uuid, $2::uuid)', [u, s.id])).length, 0); }
  await as(B, 'insert into plus_waitlist (user_id) values (auth.uid())'); assert.equal((await as(A, 'select * from plus_waitlist')).length, 0); await no(as(A, 'insert into plus_waitlist (user_id) values ($1)', [B]));
  const c = await val(A, 'select open_direct($1)', [B]), id = uuid(); await as(A, "select send_file($1, $2, 'voice', $3, 'audio/mp4', 900, p_duration => 2, p_wave => array[1,5,9])", [id, c, `${c}/${A}/v.m4a`]); assert.deepEqual((await as(B, 'select payload from messages where id = $1', [id]))[0].payload.wave, [1, 5, 9]);
});
test('appareils et double authentification imposés par la base', async () => {
  const s1 = uuid(), s2 = uuid(), s3 = uuid(), jwt = (o) => db.exec(`select set_config('request.jwt.claims', '${JSON.stringify(o)}', false)`); await root('insert into auth.sessions (id, user_id) values ($1, $4), ($2, $4), ($3, $5)', [s1, s2, s3, A, B]);
  await jwt({ session_id: s1 }); await as(A, "select note_login('Mon téléphone')"); const l = await as(A, 'select * from my_sessions()'); assert.equal(l.length, 2); assert.equal(l[0].current, true); assert.equal(l[0].device, 'Mon téléphone'); assert.equal((await as(B, 'select * from logins')).length, 0);
  await no(as(A, 'select end_session($1)', [s3]), /déjà/); await no(as(A, 'select end_session($1)', [s1]), /Se déconnecter/); await as(A, 'select end_session($1)', [s2]); assert.equal((await as(A, 'select * from my_sessions()')).length, 1);
  const f = (await root("insert into auth.mfa_factors (user_id, status) values ($1, 'unverified') returning id", [A]))[0].id; await as(A, 'select vx_guard()'); await root("update auth.mfa_factors set status = 'verified' where id = $1", [f]);
  await no(as(A, 'select vx_guard()'), /double/); assert.equal((await as(A, 'select * from messages')).length, 0); assert.ok((await as(B, 'select * from messages')).length); await as(B, 'select vx_guard()'); await as(null, 'select vx_guard()');
  await jwt({ session_id: s1, aal: 'aal2' }); await as(A, 'select vx_guard()'); assert.ok((await as(A, 'select * from messages')).length); await root('delete from auth.mfa_factors'); await db.exec("select set_config('request.jwt.claims', '', false)");
  assert.equal((await root("select count(*)::int n from pg_tables t where schemaname = 'public' and not exists (select 1 from pg_policies p where p.tablename = t.tablename and p.policyname = 'mfa')"))[0].n, 0);
});
test('écoute de l\'IA : ne consomme pas de demande, mais reste plafonnée', async () => {
  await root("select set_config('request.jwt.claims', '{}', false)"); assert.equal((await root('select min(ai_daily_limit)::int n from plans'))[0].n, 1000000); // puis des limites basses pour éprouver les compteurs
  await root("update plans set ai_daily_limit = case id when 'free' then 10 when 'plus' then 100 else 300 end");
  await no(as(C, 'select use_voice_credit($1)', [C])); await root('delete from ai_usage where user_id = $1', [C]); const one = async (f) => Object.values((await root(`select ${f}($1)`, [C]))[0])[0], lim = (await root("select ai_daily_limit from plans where id = 'free'"))[0].ai_daily_limit;
  for (let i = 0; i < 3; i++) assert.equal(await one('use_voice_credit'), true); assert.equal((await root('select count from ai_usage where user_id = $1', [C]))[0].count, 0);
  for (let i = 0; i < lim; i++) assert.equal(await one('use_ai_credit'), true); assert.equal(await one('use_ai_credit'), false); assert.equal(await one('use_voice_credit'), false);
  await root('update ai_usage set count = 0, voices = $2 where user_id = $1', [C, lim * 2]); assert.equal(await one('use_voice_credit'), false);
});
test('alerte : la clé montre un message, répond et refuse un appel, rien de plus', async () => {
  const uid = (x) => db.exec(`create or replace function auth.uid() returns uuid language sql stable as $$ select ${x}::uuid $$`); await db.exec("select set_config('request.jwt.claims', '', false)"); await uid("coalesce(nullif(current_setting('my.uid', true), ''), nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')"); // comme chez Supabase
  const off = () => db.exec("select set_config('my.uid', '', false)"), c = await val(A, 'select open_direct($1)', [B]), [m] = await send(A, c, 'Tu es là ?'); await off();
  await root("insert into device_tokens(token, user_id) values ('tel-b', $1)", [B]); await root("insert into alert_keys(hash, token, user_id, message_id) values ('h1', 'tel-b', $1, $2)", [B, m.id]);
  for (const u of [A, B, null]) { await no(as(u, "select alert_open('h1')")); await no(as(u, 'select * from alert_keys')); await no(as(u, "select alert_reply('h1', gen_random_uuid(), 'x')")); } await off();
  const one = async (q, p) => Object.values((await root(q, p))[0])[0], d = await one("select alert_open('h1')"); assert.equal(d.message.body, 'Tu es là ?'); assert.equal(d.direct, true); assert.equal(d.reply, true); assert.equal(d.from, A);
  assert.equal((await root('select count(*)::int n from message_receipts where message_id = $1 and user_id = $2', [m.id, B]))[0].n, 1);
  const id = uuid(); assert.equal(await one("select alert_reply('h1', $1, ' oui ')", [id]), B); const [r] = await root('select sender_id, body, conversation_id from messages where id = $1', [id]); assert.deepEqual(r, { sender_id: B, body: 'oui', conversation_id: c });
  await no(root("select alert_reply('h1', gen_random_uuid(), '  ')")); await no(root("select alert_open('faux')"), /périmée/);
  const call = await val(A, 'select start_call(array[$1]::uuid[], true)', [B]); await off(); await root("insert into alert_keys(hash, token, user_id, call_id) values ('h2', 'tel-b', $1, $2)", [B, call]);
  assert.equal((await one("select alert_open('h2')")).video, true); const st = async () => (await root('select status from call_participants where call_id = $1 and user_id = $2', [call, B]))[0].status; assert.equal(await st(), 'ringing'); await no(root("select alert_reply('h2', gen_random_uuid(), 'x')"));
  await root("select alert_decline('h2')"); assert.equal(await st(), 'declined'); assert.equal((await one("select alert_open('h2')")).fini, true);
  await root("update alert_keys set created_at = now() - interval '25 hours' where hash = 'h1'"); await no(root("select alert_open('h1')"), /périmée/);
  await root("update device_tokens set user_id = $1 where token = 'tel-b'", [A]); await no(root("select alert_open('h2')"), /périmée/); await root("delete from device_tokens where token = 'tel-b'"); assert.equal((await root('select count(*)::int n from alert_keys'))[0].n, 0); await uid("nullif(current_setting('my.uid', true), '')");
});
test('images : limite du mois, réserve gratuite, fichiers privés', async () => { await db.exec("select set_config('request.jwt.claims', '{}', false)");
  const one = async (u, back = false) => Object.values((await root('select use_image($1, $2)', [u, back]))[0])[0]; await no(as(A, 'select use_image($1)', [A])); await no(as(A, "insert into image_usage(user_id, count) values ($1, -5)", [A]));
  for (let i = 0; i < 5; i++) assert.equal(await one(A), true); assert.equal(await one(A), false); assert.equal(await one(A, true), true); assert.equal(await one(A), true); assert.equal((await as(B, 'select * from image_usage')).length, 0);
  await root("update plans set image_pool = 6 where id = 'free'"); assert.equal(await one(B), true); assert.equal(await one(B), false); await root("update plans set image_pool = 400 where id = 'free'"); await root('delete from image_usage');
  await root("insert into storage.objects(bucket_id, name) values ('ia', $1)", [`${A}/x.jpg`]); const see = async (u) => (await as(u, "select * from storage.objects where bucket_id = 'ia'")).length; assert.equal(await see(A), 1); assert.equal(await see(B), 0);
  await no(as(A, "insert into storage.objects(bucket_id, name, owner_id) values ('ia', $1, $2)", [`${A}/y.jpg`, A])); await as(B, "delete from storage.objects where bucket_id = 'ia'"); assert.equal(await see(A), 1); await as(A, "delete from storage.objects where bucket_id = 'ia'"); assert.equal(await see(A), 0);
});
test('abonnement : rien sans paiement vérifié, tout ce qui est annoncé ensuite, et arrêt net au remboursement', async () => {
  await db.exec("select set_config('request.jwt.claims', '{}', false)"); const plan = async (u) => (await root('select id, ai_daily_limit, voice_chars from my_plan($1)', [u]))[0], badge = async () => (await as(B, 'select plus from visible_profiles where id = $1', [A]))[0].plus;
  await no(as(A, "select ask_plus(1, 'REF-001')"), /pas encore en vente/); await no(as(A, "select admin_set_plus(1500, 'x')"), /réservé/); await no(as(A, 'select admin_plus()'), /réservé/); await no(as(A, "select admin_gift_plus('x', 1)"), /réservé/);
  await no(as(A, "insert into subscriptions(user_id, plan_id, provider, provider_ref, status, current_period_end) values ($1, 'plus', 'web', 'x', 'active', now() + interval '1 year')", [A])); await no(as(A, "update plans set price_fcfa = 1")); await no(as(A, "select vx.add_plus($1, 1, 'z')", [A])); await no(as(A, 'select use_voice_chars($1, 1)', [A]));
  await root("update accounts_private set role = 'admin' where user_id = $1", [B]); await as(B, "select admin_set_plus(1500, 'Payez au responsable')");
  await no(as(A, "select ask_plus(2, 'REF-001')"), /Durée/); await no(as(A, "select ask_plus(1, 'a')"), /Référence/); const id = await val(A, "select ask_plus(3, ' ref-001 ')"); assert.equal((await plan(A)).id, 'free'); assert.equal(await badge(), false);
  await no(as(C, "select ask_plus(1, 'REF-001')"), /déjà été envoyée/); await no(as(A, 'select admin_answer_plus($1, true)', [id]), /réservé/); assert.equal((await as(C, 'select * from plus_requests')).length, 0);
  const box = (await val(B, 'select admin_plus()')).demandes; assert.equal(box[0].amount, 4500); await as(B, 'select admin_answer_plus($1, true)', [id]); await no(as(B, 'select admin_answer_plus($1, true)', [id]), /déjà traitée/);
  const on = await plan(A); assert.deepEqual([on.id, on.ai_daily_limit, on.voice_chars], ['plus', 100, 20000]); assert.equal(await badge(), true); assert.equal((await as(A, 'select amount, status from payments'))[0].amount, 4500); assert.equal((await as(C, 'select * from payments')).length, 0);
  const one = async (n) => Object.values((await root('select use_voice_chars($1, $2)', [A, n]))[0])[0]; assert.equal(await one(19000), true); assert.equal(await one(1500), false); assert.equal(await one(-19000), true); assert.equal(await one(20000), true); assert.equal(await one(1), false);
  const [{ e: before }] = await root("select max(current_period_end) e from subscriptions where user_id = $1", [A]); const two = await val(A, "select ask_plus(1, 'REF-002')"); await as(B, 'select admin_answer_plus($1, true)', [two]); const subs = await root('select id, current_period_end e from subscriptions where user_id = $1 order by current_period_end', [A]); assert.ok(new Date(subs[1].e) - new Date(before) > 27 * 864e5);
  await no(as(B, 'select admin_refund_plus($1)', [subs[0].id]), /plus récente/); for (const x of subs.reverse()) await as(B, 'select admin_refund_plus($1)', [x.id]); assert.equal((await plan(A)).id, 'free'); assert.equal(await badge(), false); assert.deepEqual([...new Set((await as(A, 'select status from payments')).map((x) => x.status))], ['refunded']);
  const [{ username }] = await root('select username from profiles where id = $1', [C]); await as(B, 'select admin_gift_plus($1, 1)', ['@' + username]); assert.equal((await plan(C)).id, 'plus'); assert.equal((await as(C, 'select * from payments')).length, 0); await root("update subscriptions set current_period_end = now() - interval '1 second' where user_id = $1", [C]); assert.equal((await plan(C)).id, 'free');
  const free = async (u, n) => Object.values((await root('select use_voice_chars($1, $2)', [u, n]))[0])[0]; await root('delete from voice_usage'); await root("update plans set voice_pool = 2500 where id = 'free'"); assert.equal(await free(A, 1500), true); assert.equal(await free(C, 1500), false); assert.equal(await free(C, 900), true); await root('delete from voice_usage'); await root("update plans set voice_pool = 10000 where id = 'free'");
  await root("delete from subscriptions"); await root("update accounts_private set role = 'user' where user_id = $1", [B]);
});
test('aperçu : ajouté une fois, par l\'expéditeur seulement', async () => {
  await db.exec("select set_config('request.jwt.claims', '{}', false)");
  const c = await val(A, 'select open_direct($1)', [B]), id = crypto.randomUUID(), t = 'QUJD'.repeat(8000), read = async () => (await as(B, 'select thumb, payload from messages where id = $1', [id]))[0]; // 32 Ko : la taille d'un vrai aperçu
  await as(A, "select id from send_file($1, $2, 'video', $3, 'video/mp4', 1000)", [id, c, `${c}/${A}/${id}.mp4`]);
  await as(B, 'select add_poster($1, $2)', [id, t]); assert.equal((await read()).thumb, null); await no(as(A, 'select add_poster($1, $2)', [id, '<svg>'.repeat(40)]), /invalide/); await no(as(A, 'select add_poster($1, $2)', [id, 'A'.repeat(50000)]), /invalide/);
  await as(A, 'select add_poster($1, $2)', [id, t]); await as(A, 'select add_poster($1, $2)', [id, 'RVpF'.repeat(60)]); const p = await read(); assert.equal(p.thumb, t); assert.equal(p.payload.mime, 'video/mp4'); await as(A, 'select delete_message($1)', [id]); assert.equal((await read()).thumb, null);
});
test('alertes : un téléphone suit le dernier compte connecté', async () => {
  await as(A, "select save_device_token('tel-1')"); await as(B, "select save_device_token('tel-1')");
  assert.deepEqual(await root("select user_id from device_tokens where token = 'tel-1'"), [{ user_id: B }]); assert.equal((await as(A, 'select * from device_tokens')).length, 0);
  await no(as(A, 'select * from push_sent')); await no(as(A, 'insert into push_sent (id) values (gen_random_uuid())'));
});
test('compte suspendu ou supprimé', async () => {
  const c = await val(A, 'select open_direct($1)', [B]); await root("update accounts_private set suspended_until = now() + interval '1 day' where user_id = $1", [A]); await no(send(A, c, 'suspendu'), /suspendu/);
  await root('delete from auth.users where id = $1', [A]); assert.equal((await root('select * from profiles where id = $1', [A])).length, 0); await as(B, 'select * from my_conversations()');
});
test('appels manqués : écrits dans la discussion, jamais ouverts sans fin', async () => {
  await root("select set_config('request.jwt.claims', '{}', false)"); await root("update calls set ended_at = now() where ended_at is null");
  await root("delete from calls"); const u = (await root("select id from profiles p where vx.is_active(id) and not exists (select 1 from blocked_users k where p.id in (k.blocker_id, k.blocked_id)) order by id limit 2")).map((x) => x.id); assert.equal(u.length, 2, 'il faut deux comptes');
  await root("update privacy_settings set calls = 'everyone', messages = 'everyone' where user_id = any($1)", [u]).catch(() => {}); await root('insert into friendships (a, b) values (least($1::uuid, $2::uuid), greatest($1::uuid, $2::uuid)) on conflict do nothing', u); const f = [{ a: u[0], b: u[1] }]; const { a, b } = f[0], id = await val(a, 'select open_direct($1)', [b]), notes = () => root("select body, sender_id, payload from messages where kind = 'system' and payload ? 'call' and conversation_id = $1 order by created_at", [id]);
  const one = await val(a, 'select start_call(array[$1]::uuid[], true)', [b]); await as(a, "select set_call_status($1, 'left')", [one]);
  let l = await notes(); assert.equal(l.length, 1); assert.equal(l[0].body, 'Appel vidéo manqué'); assert.equal(l[0].sender_id, a);
  const two = await val(a, 'select start_call(array[$1]::uuid[], false)', [b]); await root("update calls set created_at = now() - interval '1 minute' where id = $1", [two]); await no(as(a, 'select expire_calls(0)')); await root('select expire_calls()');
  assert.ok((await root('select ended_at from calls where id = $1', [two]))[0].ended_at); l = await notes(); assert.equal(l.length, 2); assert.equal(l[1].body, 'Appel audio manqué');
  const three = await val(a, 'select start_call(array[$1]::uuid[], false)', [b]); await as(b, "select set_call_status($1, 'declined')", [three]); await root('select expire_calls(0)'); assert.equal((await notes()).length, 2);
  await no(send(a, id, 'x').then(() => as(a, "select * from send_message(gen_random_uuid(), $1, 'Appel vidéo manqué', 'system')", [id])));
});
test('contacts : seuls les numéros vérifiés et ouverts à la recherche sont trouvés', async () => {
  await root("select set_config('request.jwt.claims', '{}', false)");
  const me = '00000000-0000-0000-0000-000000000021', x = '00000000-0000-0000-0000-000000000022', kid = '00000000-0000-0000-0000-000000000023', raw = '00000000-0000-0000-0000-000000000024';
  for (const [i, u] of [me, x, kid, raw].entries()) await root('insert into auth.users (id, email, phone, phone_confirmed_at) values ($1, $2, $3, $4)', [u, `c${i}@test.bf`, `2265000000${i}`, new Date().toISOString()]);
  for (const [u, n, b] of [[me, 'moi', '1990-01-01'], [x, 'xavier', '1991-01-01'], [kid, 'kader', `${new Date().getFullYear() - 15}-01-01`], [raw, 'rasmane', '1992-01-01']]) await as(u, 'select complete_onboarding($1, $2, $3)', [n + ' contact', n + '_ct', b]);
  await root('update auth.users set phone_confirmed_at = null where id = $1', [raw]);
  const all = ['+22650000000', '+22650000001', '+22650000002', '+22650000003', '+22699999999'];
  const find = async () => (await as(me, 'select * from contacts_on_vynex($1)', [all])).map((r) => r.id).sort();
  assert.deepEqual(await find(), [x]);
  await friends(me, kid); assert.deepEqual(await find(), [x, kid]);
  await as(x, 'update privacy_settings set find_by_phone = false'); assert.deepEqual(await find(), [kid]);
  await as(x, 'update privacy_settings set find_by_phone = true'); await as(x, 'insert into blocked_users (blocker_id, blocked_id) values ($1, $2)', [x, me]); assert.deepEqual(await find(), [kid]);
  await no(as(me, 'select * from contact_checks'));
  await assert.rejects(as(me, 'select * from contacts_on_vynex($1)', [Array(1001).fill('+22650000001')]), /Trop de/);
  await root('update contact_checks set n = 19999 where user_id = $1', [me]); await assert.rejects(as(me, 'select * from contacts_on_vynex($1)', [all]), /demain/);
});
test('vue unique : ouverte une fois, puis illisible ; position en direct ; listes privées', async () => {
  await root("select set_config('request.jwt.claims', '{}', false)");
  const [x, y, z] = [31, 32, 33].map((i) => `00000000-0000-0000-0000-0000000000${i}`);
  for (const [i, u] of [x, y, z].entries()) { await signup(u); await as(u, 'select complete_onboarding($1, $2, $3)', [`vue ${i}`, `vue_${i}`, '1990-01-01']); }
  await friends(x, y);
  const c = await val(x, 'select open_direct($1)', [y]), id = uuid(), path = `${c}/${x}/${id}.jpg`;
  await as(x, "insert into storage.objects (bucket_id, name, owner_id) values ('attachments', $1, $2)", [path, x]);
  const read = async (u) => (await as(u, "select * from storage.objects where bucket_id = 'attachments' and name = $1", [path])).length;
  assert.equal(await read(y), 0, 'illisible avant le message');
  await as(x, "select * from send_once($1, $2, 'image', $3, 'image/jpeg', 100)", [id, c, path]);
  const m = (await as(y, 'select * from messages where id = $1', [id]))[0];
  assert.equal(m.payload.once, true); assert.equal(m.payload.path, undefined);
  assert.equal(await read(y), 0); assert.equal(await read(x), 0, 'l’expéditeur ne la revoit pas');
  await no(as(x, 'select open_once($1)', [id])); await no(as(z, 'select open_once($1)', [id])); await no(as(y, 'insert into once_views (message_id, user_id) values ($1, $2)', [id, y]));
  assert.equal(await val(y, 'select open_once($1)', [id]), path); assert.equal(await read(y), 1); assert.equal(await read(z), 0);
  assert.equal((await as(x, 'select * from once_views where message_id = $1', [id])).length, 1);
  await root("update once_views set opened_at = now() - interval '3 minutes'");
  assert.equal(await read(y), 0); await no(as(y, 'select open_once($1)', [id]), /déjà/);

  const live = uuid();
  await no(as(x, 'select * from send_live($1, $2, 12.3, -1.5, 999)', [uuid(), c]), /durée/);
  await as(x, 'select * from send_live($1, $2, 12.3, -1.5, 15)', [live, c]);
  assert.equal(await val(x, 'select move_live($1, 12.4, -1.6)', [live]), true);
  assert.equal((await as(y, 'select * from live_locations'))[0].lat, 12.4); assert.equal((await as(z, 'select * from live_locations')).length, 0);
  assert.equal(await val(y, 'select move_live($1, 0, 0)', [live]), false, 'seul l’auteur déplace');
  await as(y, 'select stop_live($1)', [live]); assert.equal(await val(x, 'select move_live($1, 12.5, -1.6)', [live]), true);
  await as(x, 'select stop_live($1)', [live]); assert.equal(await val(x, 'select move_live($1, 1, 1)', [live]), false);
  await no(as(x, 'update live_locations set lat = 0'));
  await as(x, 'select delete_message($1)', [live]); assert.equal((await as(y, 'select * from live_locations')).length, 0);

  await as(x, 'insert into broadcast_lists (name, members) values ($1, array[$2]::uuid[])', ['Famille', y]);
  assert.equal((await as(x, 'select * from broadcast_lists')).length, 1); assert.equal((await as(y, 'select * from broadcast_lists')).length, 0);
  await no(as(y, 'insert into broadcast_lists (owner_id, name, members) values ($1, $2, array[$3]::uuid[])', [x, 'Faux', y]));
  await as(y, 'delete from broadcast_lists'); assert.equal((await as(x, 'select * from broadcast_lists')).length, 1);
});
test('envoi groupé : dans l’ordre, sans doublon, un refus n’arrête pas les autres ; la base prévient elle-même', async () => {
  await root("select set_config('request.jwt.claims', '{}', false)");
  const [x, y, z] = [41, 42, 43].map((i) => `00000000-0000-0000-0000-0000000000${i}`);
  for (const [i, u] of [x, y, z].entries()) { await signup(u); await as(u, 'select complete_onboarding($1, $2, $3)', [`groupe ${i}`, `groupe_${i}`, '1990-01-01']); }
  await friends(x, y); await friends(y, z);
  const c = await val(x, 'select open_direct($1)', [y]), autre = await val(y, 'select open_direct($1)', [z]), id = [uuid(), uuid(), uuid(), uuid()];
  // Remplace l'appel réseau de Supabase : on note seulement ce qui serait envoyé
  await db.exec("create schema net; create table net.appels (url text, body jsonb, headers jsonb); create function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int) returns bigint language sql as $$ insert into net.appels values (url, body, headers) returning 1::bigint $$;");
  const lot = (u, l) => val(u, 'select send_batch($1)', [JSON.stringify(l)]);
  let r = await lot(x, [{ id: id[0], conv: c, body: 'un' }, { id: id[1], conv: autre, body: 'intrus' }, { id: id[2], conv: c, body: 'deux', kind: 'poll', payload: { options: ['a', 'b'] } }, { id: id[3], conv: c, body: '   ' }]);
  assert.deepEqual(r.map((k) => k.id), id); assert.ok(r[0].at && r[2].at); assert.equal(r[1].code, '42501'); assert.equal(r[3].code, '22023'); assert.ok(r[0].at < r[2].at, 'ordre gardé');
  const again = await lot(x, [{ id: id[0], conv: c, body: 'un' }, { id: id[2], conv: c, body: 'deux' }]); assert.equal(again[0].at, r[0].at); assert.equal(again[1].at, r[2].at);
  assert.equal((await as(y, 'select * from messages where conversation_id = $1', [c])).length, 2, 'aucun doublon');
  assert.equal((await root('select body from net.appels')).length, 2, 'une alerte par message accepté'); const call = (await root('select * from net.appels'))[0]; assert.equal(call.body.id, id[0]); assert.match(call.url, /serveur\/arrive$/);
  await no(lot(x, []), /invalide/); await no(lot(x, Array(21).fill({ id: id[0], conv: c, body: 'x' })), /invalide/); await no(as(null, "select send_batch('[]')"));
  r = await lot(x, [{ id: uuid(), conv: c, body: 'photo', kind: 'image' }]); assert.equal(r[0].code, '22023', 'les fichiers ont leur propre chemin');
  await as(x, 'select set_ttl($1, 86400)', [c]); r = await lot(x, [{ id: uuid(), conv: c, body: 'temporaire' }]); assert.ok(Date.parse(r[0].exp) > Date.now() + 80_000_000, 'la durée de la discussion s’applique'); await as(x, 'select set_ttl($1, null)', [c]);
  // Une panne de l'alerte n'empêche jamais un message de partir
  await db.exec("create or replace function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int) returns bigint language plpgsql as $$ begin raise exception 'panne'; end $$;");
  r = await lot(x, [{ id: uuid(), conv: c, body: 'malgré la panne' }]); assert.ok(r[0].at); await db.exec('drop schema net cascade');
  await no(as(x, 'select * from vx.adresse')); await no(as(x, 'select * from files_of($1)', [x]));
});
test('canaux : publication réservée, abonnés invisibles entre eux, totaux publics, aperçu avant abonnement', async () => {
  await root("select set_config('request.jwt.claims', '{}', false)");
  const [o, x, y, z] = [51, 52, 53, 54].map((i) => `00000000-0000-0000-0000-0000000000${i}`);
  for (const [i, u] of [o, x, y, z].entries()) { await signup(u); await as(u, 'select complete_onboarding($1, $2, $3)', [`canal ${i}`, `canal_${i}`, '1990-01-01']); }
  await db.exec("create schema net; create table net.appels (url text, body jsonb, headers jsonb); create function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int) returns bigint language sql as $$ insert into net.appels values (url, body, headers) returning 1::bigint $$;");
  const sent = async () => (await root('select body from net.appels')).map((r) => r.body), k = await val(o, "select create_broadcast('Infos Ouaga', 'Les nouvelles', 'actus', true)"), secret = await val(o, "select create_broadcast('Coulisses', '', 'autres', false)");
  assert.deepEqual((await as(x, "select name, joined, members::int from explore_channels('ouaga')")), [{ name: 'Infos Ouaga', joined: false, members: 1 }]);
  assert.equal((await as(x, "select * from explore_communities('ouaga')")).length, 0, 'un canal n’est pas une communauté'); assert.equal((await as(x, 'select * from my_channels()')).length, 0);
  const [mine] = await as(o, "select * from my_channels() where name = 'Infos Ouaga'"), conv = mine.conversation_id, post = uuid(); assert.equal(mine.staff, true);
  await send(o, conv, 'Première info', post); assert.deepEqual(await sent(), [{ id: post }], 'une publication prévient les abonnés');
  // Avant de s'abonner : la fiche et l'aperçu, rien d'autre
  let card = await val(x, 'select channel_card($1)', [k]); assert.equal(card.posts[0].body, 'Première info'); assert.equal(card.joined, false); assert.equal((await as(x, 'select * from messages where conversation_id = $1', [conv])).length, 0);
  assert.equal(await val(x, 'select channel_card($1)', [secret]), null); await no(as(x, 'select join_public($1)', [secret]), /invitation/);
  await as(x, 'select join_public($1)', [k]); await as(y, 'select join_public($1)', [k]); card = await val(x, 'select channel_card($1)', [k]); assert.equal(card.members, 3); assert.equal(card.joined, true); assert.equal(card.staff, false);
  assert.equal((await as(x, 'select * from messages where conversation_id = $1', [conv])).length, 1); await no(send(x, conv, 'intrus')); await no(as(x, 'select edit_message($1, $2)', [post, 'faux']));
  // Les abonnés ne se voient pas ; les responsables, si
  assert.deepEqual((await as(x, 'select user_id from community_members where community_id = $1', [k])).map((r) => r.user_id), [x]); assert.equal((await as(o, 'select * from community_members where community_id = $1', [k])).length, 3);
  assert.equal((await as(x, 'select * from channel_people($1)', [k])).length, 0); assert.deepEqual((await as(o, 'select user_id, owner from channel_people($1)', [k])).map((r) => r.owner), [true, false, false]); assert.equal((await as(o, "select * from channel_people($1, 'canal 2')", [k])).length, 1);
  await as(x, "insert into message_reactions (message_id, user_id, emoji) values ($1, $2, '❤️')", [post, x]); await as(y, "insert into message_reactions (message_id, user_id, emoji) values ($1, $2, '❤️')", [post, y]);
  await no(as(z, "insert into message_reactions (message_id, user_id, emoji) values ($1, $2, '👍')", [post, z]));
  assert.equal((await as(x, 'select * from message_reactions where message_id = $1', [post])).length, 1, 'seulement la mienne'); assert.deepEqual((await as(x, 'select tally from messages where id = $1', [post]))[0].tally, { '❤️': 2 }); assert.equal((await as(o, 'select * from message_reactions where message_id = $1', [post])).length, 2);
  await as(y, 'delete from message_reactions where message_id = $1 and user_id = $2', [post, y]); assert.deepEqual((await as(x, 'select tally from messages where id = $1', [post]))[0].tally, { '❤️': 1 });
  const poll = uuid(); await as(o, "select * from send_message($1, $2, 'On sort ?', 'poll', '{\"options\":[\"oui\",\"non\"]}')", [poll, conv]); await as(x, 'select vote_poll($1, 0)', [poll]); await as(y, 'select vote_poll($1, 1)', [poll]);
  assert.equal((await as(x, 'select * from poll_votes where message_id = $1', [poll])).length, 1); assert.deepEqual((await as(y, 'select tally from messages where id = $1', [poll]))[0].tally, { v0: 1, v1: 1 });
  // Non lus, lecture sans accusé par abonné
  assert.equal(Number((await as(y, 'select unread from my_channels()'))[0].unread), 1, 'le sondage'); await as(y, 'select mark_read($1)', [conv]); assert.equal(Number((await as(y, 'select unread from my_channels()'))[0].unread), 0);
  assert.equal((await root('select * from message_receipts where message_id = any($1)', [[post, poll]])).length, 0);
  // Administrateurs : nommés par le propriétaire seulement
  await no(as(x, 'select set_channel_admin($1, $2, true)', [k, y])); await as(o, 'select set_channel_admin($1, $2, true)', [k, x]); await send(x, conv, 'Je publie aussi'); assert.equal((await as(x, "select data ->> 'title' t from notifications where kind = 'channel_admin'"))[0].t, 'Infos Ouaga'); assert.equal((await as(x, 'select * from community_members where community_id = $1', [k])).length, 3);
  await no(as(x, 'select set_channel_admin($1, $2, true)', [k, y])); await as(x, "select moderate_member($1, $2, 'ban')", [k, y]); assert.equal((await as(y, 'select * from messages where conversation_id = $1', [conv])).length, 0); await no(as(y, 'select join_public($1)', [k])); assert.equal((await as(y, "select * from explore_channels('ouaga')")).length, 0); assert.equal(await val(y, 'select channel_card($1)', [k]), null);
  // Qui prévenir : ni l'auteur, ni ceux qui ont coupé le son, ni ceux sans téléphone enregistré
  await as(z, 'select join_public($1)', [k]); for (const u of [x, z]) await as(u, "select save_device_token($1)", ['tel-' + u.slice(-2)]);
  const who = async () => (await root('select user_id from channel_targets($1, $2)', [conv, o])).map((r) => r.user_id).sort(); assert.deepEqual(await who(), [x, z]); await as(z, "insert into conversation_state (conversation_id, user_id, muted_until) values ($1, $2, now() + interval '1 day')", [conv, z]); assert.deepEqual(await who(), [x]); await no(as(o, 'select * from channel_targets($1, $2)', [conv, o]));
  // Canal privé : par invitation. Le nom suit partout. Un seul fil.
  const code = await val(o, 'select create_invite($1)', [secret]); await as(z, 'select join_community($1)', [code]); await as(o, "update communities set name = 'Nouveau nom' where id = $1", [secret]); assert.ok((await as(z, 'select name from my_channels()')).some((r) => r.name === 'Nouveau nom')); assert.equal((await root('select title from conversations v join channels h on h.conversation_id = v.id where h.community_id = $1', [secret]))[0].title, 'Nouveau nom');
  await no(as(o, "select create_channel($1, 'Bis')", [secret]), /seul fil/); await no(as(o, "update communities set style = 'communaute' where id = $1", [secret])); await no(as(null, "select * from explore_channels('')"));
  // Une communauté garde ses règles : ses membres se voient, ses salons restent silencieux
  const com = await val(o, "select create_community('Club', '', 'autres', true)"); await as(x, 'select join_public($1)', [com]); assert.equal((await as(x, 'select * from community_members where community_id = $1', [com])).length, 2); const before = (await sent()).length, ch = (await as(o, "select conversation_id from channels where community_id = $1 and kind = 'announcement'", [com]))[0].conversation_id;
  const ann = uuid(); await send(o, ch, 'Annonce', ann); assert.equal((await sent()).length, before, 'pas d’alerte pour un salon'); await as(x, "insert into message_reactions (message_id, user_id, emoji) values ($1, $2, '👍')", [ann, x]); assert.equal((await as(o, 'select * from message_reactions where message_id = $1', [ann])).length, 1); assert.equal((await as(o, 'select tally from messages where id = $1', [ann]))[0].tally, null);
  await db.exec('drop schema net cascade');
});
test('alertes du compte : groupe, nouvelle connexion, sécurité, appel manqué', async () => {
  const [x, y] = [61, 62].map((i) => `00000000-0000-0000-0000-0000000000${i}`), jwt = (o) => db.exec(`select set_config('request.jwt.claims', '${JSON.stringify(o)}', false)`); await jwt({});
  for (const [i, u] of [x, y].entries()) { await signup(u); await as(u, 'select complete_onboarding($1, $2, $3)', [`avis ${i}`, `avis_${i}`, '1990-01-01']); } await friends(x, y);
  await db.exec("create schema net; create table net.appels (url text, body jsonb, headers jsonb); create function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int) returns bigint language sql as $$ insert into net.appels values (url, body, headers) returning 1::bigint $$;");
  const of = async (u) => (await as(u, 'select id, kind, data, actor_id from notifications order by created_at')).filter((n) => !n.kind.startsWith('friend')), sent = async () => (await root('select body from net.appels')).map((r) => r.body.avis).filter(Boolean);
  const g = await val(x, "select create_group('Famille', array[$1]::uuid[])", [y]); let l = await of(y); assert.equal(l.length, 1); assert.equal(l[0].kind, 'group_added'); assert.deepEqual(l[0].data, { conv: g, title: 'Famille' }); assert.equal(l[0].actor_id, x); assert.deepEqual(await sent(), [l[0].id]);
  // Première connexion : rien. La suivante, sur un autre appareil : prévenu, une seule fois
  const s1 = uuid(), s2 = uuid(); await jwt({ session_id: s1 }); await as(x, "select note_login('Tecno')"); await as(x, "select save_device_token('tel-x')"); assert.equal((await of(x)).length, 0);
  await jwt({ session_id: s2 }); await as(x, "select note_login('Infinix')"); await as(x, "select note_login('Infinix')"); await jwt({}); l = await of(x); assert.equal(l.length, 1); assert.deepEqual(l[0].data, { device: 'Infinix', session: s2 }); assert.equal((await root("select session_id from device_tokens where token = 'tel-x'"))[0].session_id, s1);
  // Sécurité, écrite par la base elle-même
  const f = (await root("insert into auth.mfa_factors (user_id, status) values ($1, 'unverified') returning id", [y]))[0].id; assert.equal((await root("select * from notifications where user_id = $1 and kind = 'security'", [y])).length, 0); await root("update auth.mfa_factors set status = 'verified' where id = $1", [f]); await root('delete from auth.mfa_factors where id = $1', [f]);
  await root("update auth.users set phone = '22679999999' where id = $1", [y]); assert.deepEqual((await of(y)).filter((n) => n.kind === 'security').map((n) => n.data.what), ['mfa_on', 'mfa_off', 'phone']); assert.equal((await sent()).length, 5);
  await no(as(y, "insert into notifications (user_id, kind) values ($1, 'security')", [y]));
  // Appel de groupe manqué : dans l'historique, sans ligne inventée dans une discussion
  const call = await val(x, 'select start_call(array[$1]::uuid[], false)', [y]); await as(y, "select set_call_status($1, 'missed')", [call]); l = (await of(y)).filter((n) => n.kind === 'missed_call'); assert.equal(l.length, 1); assert.equal(l[0].actor_id, x); assert.equal(l[0].data.call, call);
  // Supprimer un compte protégé marche toujours
  await root("insert into auth.mfa_factors (user_id, status) values ($1, 'verified')", [y]); await root('delete from auth.users where id = $1', [y]); assert.equal((await root('select * from profiles where id = $1', [y])).length, 0); await db.exec('drop schema net cascade');
});
test('chiffrement : activé par un membre, plus rien en clair, une clé neuve à chaque départ', async () => {
  const [x, y, z] = [71, 72, 73].map((i) => `00000000-0000-0000-0000-0000000000${i}`), jwt = (o) => db.exec(`select set_config('request.jwt.claims', '${JSON.stringify(o)}', false)`), s = {}, dev = {};
  await jwt({}); for (const [i, u] of [x, y, z].entries()) { await signup(u); await as(u, 'select complete_onboarding($1, $2, $3)', [`chif ${i}`, `chif_${i}`, '1990-01-01']); s[u] = uuid(); dev[u] = uuid(); await root('insert into auth.sessions (id, user_id) values ($1, $2)', [s[u], u]); }
  await friends(x, y); await friends(x, z);
  const me = async (u, sql, p) => { await jwt({ session_id: s[u] }); try { return await as(u, sql, p); } finally { await jwt({}); } }, reg = (u) => me(u, 'select e2e_register($1, $2, $2, $2)', [dev[u], `${'A'.repeat(87)}=`]);
  const boxes = (...l) => JSON.stringify(Object.fromEntries(l.map((u) => [dev[u], 'B'.repeat(236)]))), shut = (k, u) => `1.${k}.${dev[u]}.${'QUJD'.repeat(40)}`, one = async (u, m) => (await me(u, 'select send_batch($1::jsonb) as r', [JSON.stringify([m])]))[0].r[0];
  const g = (await as(x, "select create_group('Chiffré', array[$1]::uuid[]) as id", [y]))[0].id, k1 = uuid(), k2 = uuid();
  await reg(x); await assert.rejects(me(x, 'select e2e_key($1, $2, $3::jsonb, true)', [g, k1, boxes(x)]), /pas encore possible/); await reg(y); // tous les membres doivent savoir chiffrer
  await assert.rejects(me(x, 'select e2e_key($1, $2, $3::jsonb, true)', [g, k1, boxes(x)]), /renouveler/); // personne n'est oublié
  await me(x, 'select e2e_key($1, $2, $3::jsonb, true)', [g, k1, boxes(x, y)]);
  assert.equal((await one(x, { id: uuid(), conv: g, body: 'en clair' })).code, '22023'); await assert.rejects(send(x, g, 'en clair'), /chiffrée/); const m = uuid(); assert.ok((await one(x, { id: m, conv: g, sealed: shut(k1, x) })).at); assert.equal((await one(x, { id: uuid(), conv: g, sealed: shut(k1, y) })).err, 'appareil refusé');
  assert.match((await me(y, 'select body from messages where id = $1', [m]))[0].body, /Message chiffré/); assert.deepEqual((await me(z, 'select e2e_state(array[$1]::uuid[]) as r', [g]))[0].r.list, []); await assert.rejects(me(z, 'select * from e2e_boxes'), /permission/); await assert.rejects(me(z, 'select e2e_people($1)', [g]), /permission/);
  await root("insert into conversation_members (conversation_id, user_id, role) values ($1, $2, 'member')", [g, z]); assert.equal((await one(x, { id: uuid(), conv: g, sealed: shut(k1, x) })).code, 'VX001'); // quelqu'un arrive : la clé d'avant ne sert plus
  await reg(z); await me(x, 'select e2e_key($1, $2, $3::jsonb)', [g, k2, boxes(x, y, z)]); await root('delete from conversation_members where conversation_id = $1 and user_id = $2', [g, z]); assert.equal((await one(x, { id: uuid(), conv: g, sealed: shut(k2, x) })).code, 'VX001'); // et quand il part non plus
  await me(y, "insert into reports (target_type, target_id, reason, copy) values ('message', $1, 'Autre', $2::jsonb)", [m, JSON.stringify({ lus: { [m]: { kind: 'text', body: 'lu ici' } } })]); const r = (await root('select copy from reports where target_id = $1', [m]))[0].copy.messages[0]; assert.equal(r.body, 'lu ici'); assert.equal(r.fourni, true);
});

test('supprimer pour moi : le message disparaît chez moi seulement, et un étranger ne peut rien masquer', async () => {
  const [A, B, C] = [6, 7, 8].map((i) => `00000000-0000-0000-0000-00000000000${i}`);
  for (const [u, name] of [[A, 'mia'], [B, 'noe'], [C, 'oza']]) { await signup(u); await as(u, 'select complete_onboarding($1, $2, $3)', [name + ' test', name + 'sup', '1995-01-01']); }
  await friends(A, B);
  const c = (await as(A, 'select open_direct($1) as c', [B]))[0].c, all = async (u) => (await as(u, 'select * from messages where conversation_id = $1', [c])).length;
  await send(A, c, 'Premier'); const id = uuid(); await send(A, c, 'Second', id); const [a, b] = [await all(A), await all(B)];
  await as(B, 'select hide_message($1)', [id]);
  assert.equal(await all(B), b - 1); assert.equal(await all(A), a);
  const row = async (u) => (await as(u, 'select * from inbox() where id = $1', [c]))[0];
  assert.equal((await row(B)).last_body, 'Premier'); assert.equal((await row(A)).last_body, 'Second');
  await as(C, 'select hide_message($1)', [id]); await as(B, 'select hide_message($1)', [id]); assert.equal((await as(C, 'select * from hidden_messages')).length, 0);
  assert.equal((await as(A, 'select * from hidden_messages')).length, 0);
  await no(as(B, 'insert into hidden_messages (user_id, message_id) values ($1, $2)', [A, id]));
});

test('messages importants : ma liste à moi, seulement pour mes discussions', async () => {
  const [A, B, C] = [9, 10, 11].map((i) => `00000000-0000-0000-0000-0000000000${String(i).padStart(2, '0')}`);
  for (const [u, name] of [[A, 'pia'], [B, 'quo'], [C, 'rui']]) { await signup(u); await as(u, 'select complete_onboarding($1, $2, $3)', [name + ' test', name + 'etoile', '1995-01-01']); }
  await friends(A, B);
  const c = (await as(A, 'select open_direct($1) as c', [B]))[0].c, id = uuid(); await send(B, c, 'À garder', id);
  const count = async (u) => (await as(u, 'select * from starred_messages')).length;
  await as(A, 'select star_message($1, true)', [id]); await as(A, 'select star_message($1, true)', [id]); await as(C, 'select star_message($1, true)', [id]);
  assert.equal(await count(A), 1); assert.equal(await count(B), 0); assert.equal(await count(C), 0);
  await no(as(A, 'insert into starred_messages (user_id, message_id) values ($1, $2)', [A, id]));
  await as(A, 'select star_message($1, false)', [id]); assert.equal(await count(A), 0);
});

test('tontine : les membres la lisent, seuls les responsables la tiennent, un étranger rien', async () => {
  const [A, B, C] = [1, 2, 3].map((i) => `00000000-0000-0000-0000-00000070000${i}`);
  for (const [u, name] of [[A, 'sia'], [B, 'tom'], [C, 'uma']]) { await signup(u); await as(u, 'select complete_onboarding($1, $2, $3)', [name + ' test', name + 'tont', '1995-01-01']); }
  const c = uuid(); await root("insert into conversations (id, type, title) values ($1, 'group', 'Amis')", [c]);
  await root("insert into conversation_members (conversation_id, user_id, role) values ($1, $2, 'owner'), ($1, $3, 'member')", [c, A, B]);
  await no(as(C, 'select tontine_create($1, $2, $3, $4, $5)', [c, 'T', 500, 'FCFA', [A, B]]), /réservé/);
  await assert.rejects(as(A, 'select tontine_create($1, $2, $3, $4, $5)', [c, 'T', 500, 'FCFA', [A, C]]), /refusés/);
  await as(A, 'select tontine_create($1, $2, $3, $4, $5)', [c, 'Tontine', 500, 'FCFA', [A, B]]);
  const read = async (u) => (await as(u, 'select * from tontines where conversation_id = $1', [c]));
  assert.equal((await read(B)).length, 1); assert.equal((await read(C)).length, 0);
  await no(as(B, 'select tontine_mark($1, $2, true)', [c, B]), /réservé/); await no(as(B, 'select tontine_delete($1)', [c]), /réservé/);
  await no(as(B, 'update tontines set round = 2 where conversation_id = $1', [c]));
  await as(A, 'select tontine_mark($1, $2, true)', [c, B]); await as(A, 'select tontine_mark($1, $2, true)', [c, B]); await as(A, 'select tontine_mark($1, $2, true)', [c, C]);
  assert.deepEqual((await read(A))[0].paid, [B]);
  await as(A, 'select tontine_next($1, 1)', [c]); await as(A, 'select tontine_next($1, 1)', [c]);
  const t = (await read(B))[0]; assert.equal(t.round, 2); assert.deepEqual(t.paid, []); assert.equal(t.history.length, 1);
  await as(A, 'select tontine_delete($1)', [c]); assert.equal((await read(A)).length, 0);
});
