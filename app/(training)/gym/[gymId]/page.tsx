import { TrainingPage } from "../../training-page";
export default async function Page({ params }: PageProps<"/gym/[gymId]">) {
  return <TrainingPage section="equipment" gymId={(await params).gymId} />;
}
