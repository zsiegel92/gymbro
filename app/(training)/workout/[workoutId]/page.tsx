import { TrainingPage } from "../../training-page";
export default async function Page({
  params,
}: PageProps<"/workout/[workoutId]">) {
  return (
    <TrainingPage section="workout" workoutId={(await params).workoutId} />
  );
}
