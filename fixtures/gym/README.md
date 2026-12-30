# Community gym fixture

`community-gym.json` is the reviewed baseline for the example gym. It contains a gym, 16 reusable equipment types, one placed machine per type, 41 exercises, and all 11 muscle groups. Every exercise starts in rotation. The cable stack is modeled as a custom list because its described plates are irregular. Weight values use pounds. The leg, row/pulldown, and chest press stack ranges are provisional estimates (10–150 lb in 10 lb steps) and can be changed in this file when measured. The floor stations separate rep-based bodyweight movements from timed holds. Cardio exercise history stores duration and distance, with speed derived from those values.

Equipment photos and exercise photos live in `images/` and `exercises/`. Their source, creator, license, and conversion notes are recorded in `image-sources.json` and `exercise-sources.json`. Images are resized and converted to WebP for this fixture.

Run `make seed-fixtures` to idempotently import the baseline for `FIXTURE_USER_EMAIL` from `.env` into `DATABASE_URL`. Add `REMOTE=TRUE` to select `REMOTE_DATABASE_URL`. The template is also exposed as the authenticated MCP tool `gym_import_template`; passing `nameSuffix: "(MCP)"` creates a matching second copy. Run `make check-fixtures` after both imports to compare the copies, or use `REMOTE=TRUE` to check the remote database.
