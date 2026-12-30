import { notFound } from "next/navigation";
import { gymSections, TrainingPage } from "../../../training-page";

export default async function Page({
  params,
}: PageProps<"/gyms/[gymId]/[section]">) {
  const { gymId, section } = await params;
  const parsed = gymSections.safeParse(section);
  if (!parsed.success) notFound();
  return <TrainingPage section={parsed.data} gymId={gymId} />;
}
