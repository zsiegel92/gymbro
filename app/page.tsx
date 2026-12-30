import { headers } from "next/headers";
import { Dashboard } from "@/components/dashboard";
import { Landing } from "@/components/landing";
import { Navbar } from "@/components/navbar";
import { browserPerson } from "@/lib/auth/access";
import { listMuscles } from "@/lib/gym/queries";

export default async function Page() {
  const person = await browserPerson(await headers());
  const approved = Boolean(person?.emailVerified && person.approved);
  return (
    <>
      <Navbar email={person?.email ?? null} approved={approved} />
      {approved ? <Dashboard /> : <Landing muscles={await listMuscles()} />}
    </>
  );
}
