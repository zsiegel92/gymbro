import { redirect } from "next/navigation";

export default async function Page({ params }: PageProps<"/gyms/[gymId]">) {
  const { gymId } = await params;
  redirect(`/gyms/${encodeURIComponent(gymId)}/workout`);
}
