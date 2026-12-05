import { requireBrewer } from "@/lib/draftpunk/server";
import { createAdminClient } from "@/lib/supabase/admin";
import Shell from "@/components/draftpunk/Shell";
import Blog, { type Post } from "@/components/draftpunk/Blog";

export const dynamic = "force-dynamic";

/** the club's blog: what we brewed, what we learned, what's going on (Nick, Dec 4 2026) */
export default async function BlogPage() {
  const { brewer, userId } = await requireBrewer();
  const db = createAdminClient();
  const [{ data: posts }, { data: people }, { data: brews }] = await Promise.all([
    db.from("dp_posts").select("id, author_id, title, body, brew_id, created_at, updated_at").is("removed_at", null).order("created_at", { ascending: false }).limit(200),
    db.from("dp_brewers").select("user_id, name"),
    db.from("dp_brews").select("id, brewed_on, status, recipe_snapshot->>name").order("brewed_on", { ascending: false }).limit(30),
  ]);
  const names = new Map((people || []).map((p) => [p.user_id, p.name as string]));
  const brewList = (brews || []).map((b) => ({ id: b.id as string, label: `${(b as { name?: string }).name || "Brew"} · ${new Date(b.brewed_on + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}${b.status === "planned" ? " (planned)" : ""}` }));
  const list: Post[] = (posts || []).map((p) => ({ id: p.id, title: p.title, body: p.body, created_at: p.created_at, edited: p.updated_at && new Date(p.updated_at).getTime() - new Date(p.created_at).getTime() > 60_000,
    author: names.get(p.author_id) || "A brewer", mine: p.author_id === userId || brewer.club_role === "admin", brew: brewList.find((b) => b.id === p.brew_id) || null }));
  return (
    <Shell name={brewer.name}>
      <Blog posts={list} brews={brewList} />
    </Shell>
  );
}
