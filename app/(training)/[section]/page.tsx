import { notFound } from "next/navigation";
import { TrainingPage, trainingSections } from "../training-page";

export default async function Page({ params }: PageProps<"/[section]">) {
  const section = trainingSections.safeParse((await params).section);
  if (!section.success) notFound();
  return <TrainingPage section={section.data} />;
}
