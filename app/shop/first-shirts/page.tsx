import FirstShirts from "./FirstShirts";

export const dynamic = "force-dynamic";

/**
 * First Shirts (Nick, Dec 8 2026): every first-shirt photo from the presses (lib/firstShirt.ts), the ones the AI wasn't
 * sure about waiting on Jose, Nick or Amanda first. Their to-do and phone notice open here on the one picked.
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  return <FirstShirts pick={id || ""} />;
}
