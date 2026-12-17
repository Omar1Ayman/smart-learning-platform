import { redirect } from "next/navigation";

/** Old notification links pointed here; the inbox opens the thread from ?thread=. */
export default async function MessageThreadRedirect({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/messages?thread=${encodeURIComponent(id)}`);
}
