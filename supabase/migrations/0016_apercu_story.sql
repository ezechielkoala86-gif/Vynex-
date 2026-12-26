-- Vynex 16 : image d'une story vidéo, affichée tout de suite pendant que la vidéo démarre
alter table public.stories add column thumb text check (char_length(thumb) <= 60000);
grant insert (thumb) on public.stories to authenticated;
