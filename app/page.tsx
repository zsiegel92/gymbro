import { headers } from "next/headers";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { Dashboard } from "@/components/dashboard";
import { Landing } from "@/components/landing";
import { Navbar } from "@/components/navbar";
import { browserPerson, isApproved } from "@/lib/auth/access";
import { getSetup, listMuscles } from "@/lib/gym/queries";
import { getHistory, getQueue } from "@/lib/workouts/queries";

export default async function Page() {
  const person = await browserPerson(await headers());
  const approved = isApproved(person);
  if (approved) {
    const setupRequest = getSetup(person.id);
    const [setup, queue, history] = await Promise.all([
      setupRequest,
      getQueue(person.id, setupRequest),
      getHistory(person.id),
    ]);
    return (
      <>
        <Navbar email={person.email} />
        <NuqsAdapter>
          <Dashboard
            data={{ setup, queue, history }}
            equipmentPath="/equipment"
          />
        </NuqsAdapter>
      </>
    );
  }
  return (
    <>
      <Navbar email={person?.email ?? null} />
      <Landing muscles={await listMuscles()} />
    </>
  );
}
