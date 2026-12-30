import Link from "next/link";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import type { ReactNode } from "react";
import { Navbar } from "@/components/navbar";
import { trainingPerson } from "@/lib/auth/page-access";

export default async function TrainingLayout({
  children,
}: {
  children: ReactNode;
}) {
  const person = await trainingPerson();
  return (
    <>
      <Navbar email={person.email} />
      <main className="shell dashboard">
        <nav className="mb-5 flex-wrap" aria-label="Training">
          <Link href="/workout">Workout</Link>
          <Link href="/gyms">Gyms</Link>
          <Link href="/equipment">Equipment</Link>
          <Link href="/exercises">Exercises</Link>
          <Link href="/history">History</Link>
          <Link href="/settings">Settings</Link>
        </nav>
        <NuqsAdapter>{children}</NuqsAdapter>
      </main>
    </>
  );
}
