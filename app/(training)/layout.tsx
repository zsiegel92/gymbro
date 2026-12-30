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
      <Navbar email={person.email} training />
      <main className="shell dashboard">
        <NuqsAdapter>{children}</NuqsAdapter>
      </main>
    </>
  );
}
