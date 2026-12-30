import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Dashboard } from "@/components/dashboard";
import { GymSetup } from "@/components/gym-setup";
import { trainingPerson } from "@/lib/auth/page-access";
import { getSetup } from "@/lib/gym/queries";
import { getHistory, getQueue } from "@/lib/workouts/queries";

export const gymSections = z.enum(["workout", "equipment", "exercises"]);
export const trainingSections = z.enum([
  ...gymSections.options,
  "history",
  "settings",
  "gyms",
]);
type TrainingSection = z.infer<typeof trainingSections>;

const titles = {
  workout: "Workout",
  equipment: "Equipment",
  exercises: "Exercises",
  history: "Workout history",
  settings: "Settings",
  gyms: "Gyms",
};

export async function TrainingPage({
  section,
  gymId,
}: {
  section: TrainingSection;
  gymId?: string;
}) {
  const person = await trainingPerson();
  const setup = await getSetup(person.id);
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

  return (
    <>
      <header className="dashboard-heading">
        <h1>{gym ? `${gym.name} · ${titles[section]}` : titles[section]}</h1>
        {section === "workout" && (
          <nav aria-label="Choose a gym" className="flex-wrap">
            <Link
              href="/workout"
              className="aria-[current=page]:font-semibold aria-[current=page]:underline"
              aria-current={!gym ? "page" : undefined}
            >
              All gyms
            </Link>
            {setup.gyms.map((item) => (
              <Link
                key={item.id}
                href={`/gyms/${item.id}`}
                className="aria-[current=page]:font-semibold aria-[current=page]:underline"
                aria-current={gym?.id === item.id ? "page" : undefined}
              >
                {item.name}
              </Link>
            ))}
          </nav>
        )}
      </header>
      {gym && (
        <nav aria-label="Current gym" className="mb-5 flex-wrap">
          {gymSections.options.map((item) => (
            <Link
              key={item}
              href={`${base}/${item}`}
              className="aria-[current=page]:font-semibold aria-[current=page]:underline"
              aria-current={section === item ? "page" : undefined}
            >
              {titles[item]}
            </Link>
          ))}
        </nav>
      )}
      {section === "workout" ? (
        <Workout
          userId={person.id}
          setup={setup}
          scoped={scoped}
          equipmentPath={`${base}/equipment`}
        />
      ) : section === "history" ? (
        <History userId={person.id} setup={setup} />
      ) : (
        <GymSetup
          data={scoped}
          page={section}
          gymId={gym?.id}
          catalog={setup.machineTypes}
        />
      )}
    </>
  );
}

async function Workout({
  userId,
  setup,
  scoped,
  equipmentPath,
}: {
  userId: string;
  setup: Awaited<ReturnType<typeof getSetup>>;
  scoped: Awaited<ReturnType<typeof getSetup>>;
  equipmentPath: string;
}) {
  const [queue, history] = await Promise.all([
    getQueue(userId, Promise.resolve(setup)),
    getHistory(userId),
  ]);
  const visible = new Set(scoped.exercises.map((item) => item.id));
  return (
    <Dashboard
      data={{
        setup: scoped,
        queue: queue.filter((item) => visible.has(item.exercise.id)),
        history,
      }}
      equipmentPath={equipmentPath}
    />
  );
}

async function History({
  userId,
  setup,
}: {
  userId: string;
  setup: Awaited<ReturnType<typeof getSetup>>;
}) {
  const history = await getHistory(userId);
  const names = new Map(setup.exercises.map((item) => [item.id, item.name]));
  return (
    <section className="panel">
      {history.length ? (
        <ul className="history-list">
          {history.map(({ id, exerciseId, performance, createdAt }) => (
            <li key={id}>
              <span>
                {names.get(exerciseId) ?? "Exercise"}
                <br />
                <small>{createdAt.slice(0, 10)}</small>
              </span>
              <span>
                {performance.kind === "strength"
                  ? `${performance.weight} lb × ${performance.reps}`
                  : performance.kind === "cardio"
                    ? `${performance.seconds} s · ${performance.meters} m`
                    : `${performance.seconds} s`}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p>No sets recorded yet.</p>
      )}
    </section>
  );
}
