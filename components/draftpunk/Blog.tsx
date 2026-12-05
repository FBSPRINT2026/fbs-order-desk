"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addPost, editPost, removePost } from "@/app/draftpunk/actions";

export type Post = { id: string; title: string; body: string; created_at: string; edited?: boolean; author: string; mine: boolean; brew: { id: string; label: string } | null };
type BrewOpt = { id: string; label: string };

const when = (s: string) => new Date(s).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });

/** the club's blog: newest first, one box to write in at the top */
export default function Blog({ posts, brews }: { posts: Post[]; brews: BrewOpt[] }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [brew, setBrew] = useState("");
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<{ id: string; title: string; body: string } | null>(null);
  const [msg, setMsg] = useState("");

  const post = () => start(async () => {
    const r = await addPost(title, body, brew || null);
    if (!r.ok) { setMsg(r.msg || "Couldn't post"); return; }
    setTitle(""); setBody(""); setBrew(""); setOpen(false); setMsg(""); router.refresh();
  });
  const save = () => edit && start(async () => {
    const r = await editPost(edit.id, edit.title, edit.body);
    if (!r.ok) { setMsg(r.msg || "Couldn't save"); return; }
    setEdit(null); setMsg(""); router.refresh();
  });
  const take = (id: string) => { if (!window.confirm("Take this post down?")) return; start(async () => { const r = await removePost(id); if (!r.ok) setMsg(r.msg || ""); router.refresh(); }); };

  return (
    <div className="dp-blog">
      <div className="dp-blog-head"><h1 className="dp-h1">Blog</h1>{!open && <button className="dp-btn dp-go" onClick={() => setOpen(true)}>+ New post</button>}</div>
      <p className="dp-dim" style={{ marginTop: -6 }}>What we brewed, what we learned, what&apos;s going on.</p>
      {open && (
        <section className="dp-card dp-blog-new">
          <input placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <textarea placeholder="What happened?" value={body} onChange={(e) => setBody(e.target.value)} rows={6} />
          <div className="dp-blog-row">
            <select value={brew} onChange={(e) => setBrew(e.target.value)} aria-label="About a brew">
              <option value="">Not about one brew</option>
              {brews.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
            </select>
            <button className="dp-btn" onClick={() => { setOpen(false); setMsg(""); }} disabled={busy}>Cancel</button>
            <button className="dp-btn dp-go" onClick={post} disabled={busy || (!title.trim() && !body.trim())}>{busy ? "Posting…" : "Post"}</button>
          </div>
        </section>
      )}
      {msg && <p className="dp-dim" style={{ color: "#c0392b" }}>{msg}</p>}
      {!posts.length && !open && <section className="dp-card"><p className="dp-dim" style={{ margin: 0 }}>Nothing yet. Press New post to write the first one.</p></section>}
      {posts.map((p) => (
        <article key={p.id} className="dp-card dp-blog-post">
          {edit?.id === p.id ? (
            <>
              <input value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} />
              <textarea value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} rows={8} />
              <div className="dp-blog-row"><span /><button className="dp-btn" onClick={() => setEdit(null)} disabled={busy}>Cancel</button><button className="dp-btn dp-go" onClick={save} disabled={busy}>Save</button></div>
            </>
          ) : (
            <>
              <div className="dp-blog-meta">{when(p.created_at)} · {p.author}{p.edited ? " · edited" : ""}</div>
              {p.title && <h2 className="dp-blog-t">{p.title}</h2>}
              <div className="dp-blog-b">{p.body.split(/\n{2,}/).map((para, i) => <p key={i}>{para}</p>)}</div>
              {(p.brew || p.mine) && (
                <div className="dp-blog-foot">
                  {p.brew ? <Link href={`/draftpunk/brews/${p.brew.id}`}>{p.brew.label}</Link> : <span />}
                  {p.mine && <span className="dp-blog-acts"><button className="dp-linkbtn" onClick={() => setEdit({ id: p.id, title: p.title, body: p.body })}>Edit</button><button className="dp-linkbtn" onClick={() => take(p.id)}>Take down</button></span>}
                </div>
              )}
            </>
          )}
        </article>
      ))}
    </div>
  );
}
