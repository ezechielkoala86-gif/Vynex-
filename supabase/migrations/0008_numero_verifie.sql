-- Vynex 8 : un numéro n'apparaît dans un profil qu'après vérification par code.
-- Le téléphone ne peut plus l'écrire lui-même : seul Supabase Auth, une fois le code validé, le remplit.
revoke update (phone) on public.profiles from authenticated;
create function public.on_verified_phone() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set phone = case when new.phone_confirmed_at is not null and coalesce(new.phone, '') <> '' then '+' || ltrim(new.phone, '+') end where id = new.id;
  return new;
end $$;
revoke execute on function public.on_verified_phone() from public, anon, authenticated;
-- Le nom place ce déclencheur après « on_signup », qui crée le profil
create trigger on_signup_verified_phone after insert or update of phone, phone_confirmed_at on auth.users for each row execute function public.on_verified_phone();
update public.profiles p set phone = (select '+' || ltrim(u.phone, '+') from auth.users u where u.id = p.id and u.phone_confirmed_at is not null and u.phone <> '');
create unique index profiles_phone_unique on public.profiles (phone) where phone is not null;
