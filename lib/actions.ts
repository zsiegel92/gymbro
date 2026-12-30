"use server";
import { trainingPerson } from "./auth/page-access";
import { editExercise, editType } from "./gym/queries";
import { exercise, id, machineType } from "./gym/schemas";
import { finishVisit, startVisit } from "./workouts/queries";
import { startInput } from "./workouts/schemas";

export async function saveExercise(input: unknown) {
  return editExercise((await trainingPerson()).id, exercise.parse(input));
}
export async function saveType(input: unknown) {
  return editType((await trainingPerson()).id, machineType.parse(input));
}
export async function start(input: unknown) {
  return startVisit((await trainingPerson()).id, startInput.parse(input));
}
export async function finish(input: unknown) {
  return finishVisit((await trainingPerson()).id, id.parse(input));
}
