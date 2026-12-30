import { redirect } from "next/navigation";
import { Landing } from "@/components/landing";
import { Navbar } from "@/components/navbar";
import { isApproved } from "@/lib/auth/access";
import { pagePerson } from "@/lib/auth/page-access";
import { listMuscles } from "@/lib/gym/queries";

export default async function Page() {
  const person = await pagePerson();
  if (isApproved(person)) redirect("/workout");
  return (
    <>
      <Navbar email={person?.email ?? null} />
      <Landing muscles={await listMuscles()} />
    </>
  );
}
