"use server";
import { trainingPerson } from "./auth/page-access";
import {
  deleteMachineType,
  editExercise,
  editType,
  removeMachine,
  removePhoto,
} from "./gym/queries";
import { exercise, id, machineType, photoRef } from "./gym/schemas";
import { finishVisit, startVisit } from "./workouts/queries";
import { startInput } from "./workouts/schemas";

export async function saveExercise(input: unknown) {
  return editExercise((await trainingPerson()).id, exercise.parse(input));
}
export async function saveType(input: unknown) {
  return editType((await trainingPerson()).id, machineType.parse(input));
}
export async function unplace(input: unknown) {
  return removeMachine((await trainingPerson()).id, id.parse(input));
}
export async function deletePhoto(input: unknown) {
  return removePhoto(
    (await trainingPerson()).id,
    photoRef.extend({ id }).parse(input),
  );
}
export async function start(input: unknown) {
  return startVisit((await trainingPerson()).id, startInput.parse(input));
}
export async function finish(input: unknown) {
  return finishVisit((await trainingPerson()).id, id.parse(input));
}

export async function deleteType(input: unknown) {
  return deleteMachineType((await trainingPerson()).id, id.parse(input));
}
