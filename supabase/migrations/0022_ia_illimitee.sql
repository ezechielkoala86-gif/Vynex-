-- Vynex 22 : plus de limite quotidienne de demandes à Vynex AI (1 000 000 et plus vaut « illimité » dans l'app).
-- Les images et la voix naturelle gardent leurs plafonds mensuels.
update public.plans set ai_daily_limit = 1000000;
