BEGIN;
ALTER TABLE exercises
 ADD COLUMN min_interval_for_repeat integer NOT NULL DEFAULT 48,
 ADD COLUMN number_per_set integer NOT NULL DEFAULT 7,
 ADD COLUMN sets_per_session integer NOT NULL DEFAULT 3,
 ADD COLUMN target_sets_before_level_up integer;
ALTER TABLE workout_sessions
 ADD COLUMN gym_id uuid,
 ADD COLUMN finished boolean NOT NULL DEFAULT false,
 ADD COLUMN legacy boolean DEFAULT true,
 ADD CONSTRAINT session_gym_fk FOREIGN KEY(user_id,gym_id) REFERENCES gyms(user_id,id),
 DROP CONSTRAINT workout_sessions_user_id_day_unique,
 ADD CONSTRAINT workout_sessions_user_id_day_legacy_unique UNIQUE(user_id,day,legacy);
ALTER TABLE workout_session_sets ADD COLUMN machine_id uuid;
COMMIT;
