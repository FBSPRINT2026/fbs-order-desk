import { requireBrewer } from "@/lib/draftpunk/server";
import Shell from "@/components/draftpunk/Shell";
import Workshop from "@/components/draftpunk/Workshop";

export const dynamic = "force-dynamic";

export default async function Page() {
  const { brewer, userId } = await requireBrewer();
  return <Shell name={brewer.name}><Workshop userId={userId} brewerName={brewer.name} /></Shell>;
}
