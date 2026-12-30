-- Run after workout-upgrade.sql and before deploying the session-only logger.
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE workout_sessions IN ACCESS EXCLUSIVE MODE;

-- Only backfill accounts with a single gym. Ambiguous history aborts the
-- transaction at SET NOT NULL and requires an explicit assignment.
UPDATE workout_sessions s
SET gym_id = g.id
FROM gyms g
WHERE s.gym_id IS NULL AND g.user_id = s.user_id
  AND NOT EXISTS (
    SELECT 1 FROM gyms other WHERE other.user_id = g.user_id AND other.id <> g.id
  );

-- Keep the unused column during rollout. The previous app explicitly
-- writes legacy = NULL on gym-based starts.
ALTER TABLE workout_sessions
  ALTER COLUMN gym_id SET NOT NULL,
  DROP CONSTRAINT IF EXISTS workout_sessions_user_id_day_legacy_unique,
  ALTER COLUMN legacy DROP DEFAULT;
COMMIT;
