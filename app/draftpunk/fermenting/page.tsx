import { requireBrewer } from "@/lib/draftpunk/server";
import Shell from "@/components/draftpunk/Shell";
import Dashboard from "@/components/draftpunk/Dashboard";

export const dynamic = "force-dynamic";

/** what's fermenting: the dashboard's chamber cards on a page of their own (Nick, Dec 6 2026) */
export default async function FermentingPage() {
  const { brewer, userId } = await requireBrewer();
  return <Shell name={brewer.name}><Dashboard userId={userId} name={brewer.name} only="chambers" /></Shell>;
}
