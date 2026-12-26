-- ==============================================================================
-- MATOSHRICATPREP SECURITY & RLS FIX PATCH
-- Run this script once in the Supabase SQL Editor (safe to re-run).
-- ==============================================================================

-- 1. Prevent students from modifying their own `role` or `total_xp` directly
CREATE OR REPLACE FUNCTION public.protect_profile_sensitive_fields()
RETURNS trigger AS $$
BEGIN
    IF auth.uid() = OLD.id AND NOT public.is_faculty() THEN
        NEW.role := OLD.role;
        NEW.total_xp := OLD.total_xp;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_protect_profile_fields ON public.profiles;
CREATE TRIGGER trg_protect_profile_fields
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE PROCEDURE public.protect_profile_sensitive_fields();

-- 2. Stop exposing `correct_index` via direct public table queries on `questions`
-- Quizzes fetch questions safely through `get_quiz_questions()` and verify via `check_quiz_answer()`.
DROP POLICY IF EXISTS "Public read access" ON public.questions;
DROP POLICY IF EXISTS "Faculty can manage questions" ON public.questions;
CREATE POLICY "Faculty can manage questions" ON public.questions
    FOR ALL USING (public.is_faculty()) WITH CHECK (public.is_faculty());

-- If using the relational `options` table from db_migration.sql, also hide `is_correct`:
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'options') THEN
        DROP POLICY IF EXISTS "Public read access" ON public.options;
        DROP POLICY IF EXISTS "Faculty can manage options" ON public.options;
        CREATE POLICY "Faculty can manage options" ON public.options
            FOR ALL USING (public.is_faculty()) WITH CHECK (public.is_faculty());
    END IF;
END $$;

-- 3. Allow faculty to create, edit, and delete subjects in admin.html
DROP POLICY IF EXISTS "Faculty can manage subjects" ON public.subjects;
CREATE POLICY "Faculty can manage subjects" ON public.subjects
    FOR ALL USING (public.is_faculty()) WITH CHECK (public.is_faculty());

-- 4. Secure branch leaderboard RPC (returns only public display fields, never email/role)
CREATE OR REPLACE FUNCTION public.get_branch_leaderboard(p_branch text)
RETURNS TABLE (
    id uuid,
    full_name text,
    total_xp integer
) AS $$
BEGIN
    RETURN QUERY
    SELECT p.id, p.full_name, COALESCE(p.total_xp, 0) AS total_xp
    FROM public.profiles p
    WHERE p.branch = p_branch
    ORDER BY COALESCE(p.total_xp, 0) DESC
    LIMIT 5;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.get_branch_leaderboard(text) TO anon, authenticated;

-- 5. Atomic quiz attempt recording & XP awarding RPC
CREATE OR REPLACE FUNCTION public.award_quiz_xp(
    p_subject text,
    p_score integer,
    p_total integer,
    p_time_seconds integer
)
RETURNS integer AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_total integer := GREATEST(COALESCE(p_total, 20), 1);
    v_score integer := LEAST(GREATEST(COALESCE(p_score, 0), 0), v_total);
    v_time integer := GREATEST(COALESCE(p_time_seconds, 0), 0);
    v_xp integer;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    INSERT INTO public.attempts (user_id, subject, score, total_questions, time_taken_seconds)
    VALUES (v_uid, p_subject, v_score, v_total, v_time);

    v_xp := v_score * 10;
    IF v_score = v_total THEN
        v_xp := v_xp + 100;
    ELSIF v_score >= v_total * 0.8 THEN
        v_xp := v_xp + 50;
    END IF;
    IF v_time < 300 AND v_score >= v_total * 0.4 THEN
        v_xp := v_xp + 25;
    END IF;

    UPDATE public.profiles
    SET total_xp = COALESCE(total_xp, 0) + v_xp
    WHERE id = v_uid;

    RETURN v_xp;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.award_quiz_xp(text, integer, integer, integer) TO authenticated;

-- ==============================================================================
-- HOW TO MAKE YOUR ACCOUNT AN ADMIN (FACULTY):
-- Replace 'your-email@example.com' with the email you signed up with, and run:
--
--   UPDATE public.profiles
--   SET role = 'faculty'
--   WHERE email = 'your-email@example.com';
--
-- ==============================================================================
