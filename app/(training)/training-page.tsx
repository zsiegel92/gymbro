import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Dashboard } from "@/components/dashboard";
import { GymInventory } from "@/components/gym-inventory";
import { GymSetup } from "@/components/gym-setup";
import { ManageWorkout } from "@/components/manage-workout";
import { Sessions } from "@/components/sessions";
import { EditDisclosure } from "@/components/ui/edit-disclosure";
import { trainingPerson } from "@/lib/auth/page-access";
import { getSetup } from "@/lib/gym/queries";
import {
  getHistory,
  getPlanEntries,
  getWorkoutPlan,
  visits,
} from "@/lib/workouts/queries";
import { repeatedExercises } from "@/lib/workouts/repeat";
import { buildQueue } from "@/lib/workouts/queue";

export const gymSections = z.enum(["workout", "equipment", "exercises"]);
export const trainingSections = z.enum([
  ...gymSections.options,
  "history",
  "workouts",
  "muscle-groups",
  "settings",
  "gyms",
]);
type TrainingSection = z.infer<typeof trainingSections>;

const titles = {
  workout: "Workout",
  equipment: "Machine types",
  exercises: "Exercises",
  "muscle-groups": "Muscle groups",
  workouts: "Workout history",
  history: "Workout history",
  settings: "Settings",
  gyms: "Gyms",
};

export async function TrainingPage({
  section,
  gymId,
  workoutId,
}: {
  section: TrainingSection;
  gymId?: string;
  workoutId?: string;
}) {
  const person = await trainingPerson();

  const training =
    section === "workout" || section === "workouts" || section === "history";
  const [setup, sessions, history, planEntries] = await Promise.all([
    getSetup(person.id),
    training ? visits(person.id) : [],
    training ? getHistory(person.id, "all") : [],
    training ? getPlanEntries(person.id) : [],
  ]);
  const session = sessions.find((s) => s.id === workoutId);
  if (workoutId && !session) notFound();
  if (session) gymId = session.gymId;
  const plan = session
    ? (await getWorkoutPlan(person.id, session.id)).exercises
    : [];

  const gym = setup.gyms.find((item) => item.id === gymId);
  if (gymId && !gym) notFound();
  const base = gym ? `/gyms/${gym.id}` : "";
  const machines = gym
    ? setup.machines.filter((item) => item.gymId === gym.id)
    : setup.machines;
  const typeIds = new Set(machines.map((item) => item.machineTypeId));
  const scoped = gym
    ? {
        ...setup,
        gyms: [gym],
        machines,
        machineTypes: setup.machineTypes.filter((item) => typeIds.has(item.id)),
        exercises: setup.exercises.filter((item) =>
          typeIds.has(item.machineTypeId),
        ),
      }
    : setup;

  const title = gym
    ? `${gym.name} · ${section === "equipment" ? "Equipment" : titles[section]}`
    : titles[section];
  const activeWorkout = session && !session.finished && gym;

  return (
    <>
      {!activeWorkout && (
        <header className="dashboard-heading" data-session={!!session}>
          <h1>{title}</h1>
        </header>
      )}
      {gym && !session && (
        <nav className="mb-4 flex flex-wrap gap-4">
          {gymSections.options.map((s) => (
            <Link
              key={s}
              className="text-button"
              href={s === "equipment" ? `/gym/${gym.id}` : `${base}/${s}`}
              aria-current={s === section ? "page" : undefined}
            >
              {s === "equipment" ? "Gym equipment" : titles[s]}
            </Link>
          ))}
        </nav>
      )}
      {session?.finished && (
        <EditDisclosure key={session.id} label="Edit workout">
          <ManageWorkout
            session={session}
            exercises={setup.exercises}
            sets={history.filter((row) => row.sessionId === session.id)}
          />
        </EditDisclosure>
      )}
      {activeWorkout ? (
        <Dashboard
          key={session.id}
          title={title}
          data={{
            setup: scoped,
            queue: buildQueue(
              setup,
              history,
              Date.now(),
              session.id,
              plan,
            ).filter((q) => typeIds.has(q.machineType.id)),
            history,
          }}
          sessionId={session.id}
          exercises={setup.exercises}
          catalogTypes={setup.machineTypes}
          equipmentPath={`/gym/${gym.id}`}
          plan={plan}
          session={session}
          workoutSets={history.filter((row) => row.sessionId === session.id)}
        />
      ) : training ? (
        <Sessions
          data={setup}
          sessions={sessions}
          history={history}
          startGym={gymId}
          selected={workoutId}
          plan={plan}
          repeated={repeatedExercises(planEntries, history)}
          home={section === "workout" && !session}
        />
      ) : gym && section === "equipment" ? (
        <GymInventory gym={gym} data={setup} />
      ) : (
        <GymSetup data={scoped} page={section} catalog={setup.machineTypes} />
      )}
    </>
  );
}
