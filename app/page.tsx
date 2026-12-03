import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getViewer } from "@/lib/supabase/server";
import { shellOf } from "@/lib/stations";

export default async function Home() {
  const { user, isStaff } = await getViewer();
  // a crew phone (signed in with their employee number) goes to its main menu, never the portal's sign-in (Nov 13)
  if (!user) redirect((await cookies()).get("fbs_emp")?.value ? "/crew" : "/login");
  // a login that opens as a shop computer (the embroidery room's iPad): straight to its page
  const sh = isStaff ? shellOf(user.email) : null;
  redirect(sh && sh.home.startsWith("/shop") ? sh.home : isStaff ? "/shop" : "/portal");
}
