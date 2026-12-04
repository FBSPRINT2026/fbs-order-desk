import { requireBrewer } from "@/lib/draftpunk/server";
import Shell from "@/components/draftpunk/Shell";
import Dashboard from "@/components/draftpunk/Dashboard";

export const dynamic = "force-dynamic";

/** the brewery at a glance (Nick, Dec 3 2026): what's next, the chambers, what's on tap, what's on the shelf */
export default async function DashboardPage() {
  const { brewer, userId } = await requireBrewer();
  return <Shell name={brewer.name}><Dashboard userId={userId} name={brewer.name} /></Shell>;
}
