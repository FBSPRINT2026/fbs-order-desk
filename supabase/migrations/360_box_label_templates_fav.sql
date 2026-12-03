-- Labels: favorite templates (the shop's, shown first) and when each was last used (Nick, Dec 3 2026)
alter table public.box_label_templates add column if not exists favorite boolean not null default false;
alter table public.box_label_templates add column if not exists last_used timestamptz;
