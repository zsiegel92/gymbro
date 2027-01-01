import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { GymSetup } from "@/components/gym-setup";
import { MachineDetails } from "@/components/machine-details";
import { trainingPerson } from "@/lib/auth/page-access";
import { getSetup } from "@/lib/gym/queries";
import { defaultRepeatHours, id, muscleId } from "@/lib/gym/schemas";
import { workoutDetailPath } from "@/lib/workouts/links";
import { findVisit } from "@/lib/workouts/queries";

const section = z.enum(["exercises", "equipment", "muscle-groups", "machines"]);
const labels = {
  exercises: "Exercises",
  equipment: "Machine types",
  "muscle-groups": "Muscle groups",
  machines: "Machines",
};
export default async function Page({
  params,
  searchParams,
}: PageProps<"/[section]/[itemId]">) {
  const route = await params;
  const result = section.safeParse(route.section);
  if (!result.success) notFound();
  const page = result.data;
  const key = (page === "muscle-groups" ? muscleId : id).safeParse(
    route.itemId,
  );
  if (!key.success) notFound();
  const person = await trainingPerson();
  const workoutId = id.safeParse((await searchParams)["workoutId"]);
  const [data, workout] = await Promise.all([
    getSetup(person.id),
    workoutId.success ? findVisit(person.id, workoutId.data) : undefined,
  ]);
  const records = {
    exercises: data.exercises,
    equipment: data.machineTypes,
    "muscle-groups": data.muscles,
    machines: data.machines,
  };
  const item = records[page].find((i) => i.id === key.data);
  if (!item) notFound();
  const machine = data.machines.find((m) => m.id === item.id);
  const gym =
    page === "machines"
      ? data.gyms.find((g) => g.id === machine?.gymId)
      : undefined;
  const typeId =
    page === "equipment"
      ? item.id
      : page === "machines"
        ? machine?.machineTypeId
        : undefined;
  const exercise =
    page === "exercises"
      ? data.exercises.find((e) => e.id === item.id)
      : undefined;
  const type = data.machineTypes.find(
    (t) => t.id === (exercise?.machineTypeId ?? typeId),
  );
  const related = data.exercises.filter((e) =>
    page === "muscle-groups"
      ? e.muscleIds.includes(item.id)
      : e.machineTypeId === typeId,
  );
  const placements = data.machines.filter(
    (m) => m.machineTypeId === (exercise?.machineTypeId ?? typeId),
  );
  return (
    <>
      {workout ? (
        <nav aria-label="Breadcrumb">
          <Link
            className="text-button inline-flex min-h-11 items-center gap-1"
            href={`/workout/${workout.id}`}
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
            Back to workout
          </Link>
        </nav>
      ) : (
        <Link
          className="text-button"
          href={gym ? `/gym/${gym.id}` : `/${page}`}
        >
          ← {gym?.name ?? labels[page]}
        </Link>
      )}
      <h1>{item.name}</h1>
      {page === "machines" ? (
        machine &&
        type && <MachineDetails data={data} machine={machine} type={type} />
      ) : (
        <GymSetup
          data={data}
          page={page}
          catalog={data.machineTypes}
          itemId={item.id}
        />
      )}
      <div className="mt-4 grid gap-4">
        {exercise && (
          <section className="panel grid gap-3">
            <h2>Training targets</h2>
            <p>
              {exercise.setsPerSession ?? 3} sets per workout
              {type &&
                ["custom", "linear"].includes(type.settings.kind) &&
                ` · ${exercise.numberPerSet ?? 7} starting reps · ${exercise.targetSetsBeforeLevelUp ?? 3 * (exercise.setsPerSession ?? 3)} qualifying sets to level up`}
            </p>
            <p>
              Repeat after{" "}
              {(exercise.minIntervalForRepeat ?? defaultRepeatHours) ===
              defaultRepeatHours
                ? "one full day off"
                : `${exercise.minIntervalForRepeat} hours`}
            </p>
            <div className="flex flex-wrap gap-3">
              {data.muscles
                .filter((m) => exercise.muscleIds.includes(m.id))
                .map((m) => (
                  <Link
                    key={m.id}
                    className="text-button"
                    href={workoutDetailPath(
                      `/muscle-groups/${m.id}`,
                      workout?.id,
                    )}
                  >
                    {m.name}
                  </Link>
                ))}
            </div>
          </section>
        )}
        {type && page !== "equipment" && (
          <Link
            className="panel text-button"
            href={workoutDetailPath(`/equipment/${type.id}`, workout?.id)}
          >
            Machine type · {type.name} →
          </Link>
        )}
        {!exercise && (
          <section className="panel grid gap-3">
            <h2>Exercises</h2>
            {!related.length && <p>No linked exercises yet.</p>}
            {related.map((e) => (
              <Link
                key={e.id}
                className="text-button"
                href={workoutDetailPath(`/exercises/${e.id}`, workout?.id)}
              >
                {e.name} →
              </Link>
            ))}
          </section>
        )}
        {type && !gym && (
          <section className="panel grid gap-3">
            <h2>Machines by gym</h2>
            {!placements.length && (
              <Link className="text-button" href="/gyms">
                Choose a gym to add a machine →
              </Link>
            )}
            {placements.map((m) => (
              <Link
                key={m.id}
                className="text-button"
                href={workoutDetailPath(`/machines/${m.id}`, workout?.id)}
              >
                {data.gyms.find((g) => g.id === m.gymId)?.name} · {m.name} →
              </Link>
            ))}
          </section>
        )}
      </div>
    </>
  );
}
