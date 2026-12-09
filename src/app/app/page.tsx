import { redirect } from "next/navigation";
import { configured, sessionClient } from "@/lib/server/supabase";
import { WorkspaceUI } from "@/components/workspace";
export const dynamic = "force-dynamic";
export default async function AppPage() {
  if (!configured()) redirect("/login");
  const db = await sessionClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect("/login");
  return <WorkspaceUI demo={false} />;
}
