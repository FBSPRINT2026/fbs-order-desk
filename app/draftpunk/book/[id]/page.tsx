import { requireBrewer } from "@/lib/draftpunk/server";
import Shell from "@/components/draftpunk/Shell";
import RecipeEditor from "@/components/draftpunk/RecipeEditor";

export const dynamic = "force-dynamic";

/** a recipe from one of the brewing books: the standard recipe page, read only, Copy to mine to brew it */
export default async function BookRecipePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { brewer, userId } = await requireBrewer();
  return <Shell name={brewer.name}><RecipeEditor key={id} id={id} userId={userId} brewerName={brewer.name} book /></Shell>;
}
