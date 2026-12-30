import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { browserPerson, isApproved } from "./access";

export const pagePerson = cache(async () => browserPerson(await headers()));

export async function trainingPerson() {
  const person = await pagePerson();
  if (!isApproved(person)) redirect("/");
  return person;
}
