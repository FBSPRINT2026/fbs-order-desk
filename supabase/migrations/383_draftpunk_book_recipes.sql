-- Book recipes (Nick, Dec 10 2026: "a book recipe section on the recipes page… all the recipes we've gotten from…
-- Brewing Classic Styles… that was the point of me scanning"). A book's recipes go in the Recipe database (dp_refs)
-- as the book printed them (data.bookSpec: grist shares, hops by when they go in, yeast, mash, the book's numbers)
-- with the book's numbers in data.award; lib/draftpunk/bookSpec.ts builds the full recipe when one is opened.
-- dp_load_book(owner, book, specs) replaces one book's recipes (never touches medal winners). Recipes stay in the
-- database: the code is public.
create or replace function dp_load_book(owner uuid, book text, specs jsonb) returns int language sql as $$
  delete from dp_refs where owner_id = owner and collection = book and medal is null;
  insert into dp_refs (owner_id, collection, name, style_id, data)
  select owner, book, s->>'n', nullif(s->>'s', ''), jsonb_build_object('bookSpec', s, 'award', jsonb_strip_nulls(jsonb_build_object(
    'comp', book, 'year', 0, 'medal', '', 'source', case when s ? 'p' then 'p. ' || (s->>'p') else '' end,
    'og', (s->>'og')::numeric, 'fg', coalesce((s->>'fg')::numeric, round(1 + ((s->>'og')::numeric - 1) * 0.25, 3)),
    'ibu', s->'ibu', 'srm', s->'srm',
    'abv', coalesce((s->>'abv')::numeric, round(((s->>'og')::numeric - coalesce((s->>'fg')::numeric, 1 + ((s->>'og')::numeric - 1) * 0.25)) * 131.25, 1)),
    'entered', s->>'s')))
  from jsonb_array_elements(specs) s;
  select count(*)::int from dp_refs where owner_id = owner and collection = book;
$$;
revoke all on function dp_load_book(uuid, text, jsonb) from public, anon, authenticated;
