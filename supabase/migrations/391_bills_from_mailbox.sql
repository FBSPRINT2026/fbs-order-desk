-- Bills from your own email (Nick, Dec 16 2026: "they should come from my email because they're my clients… I like the
-- replies… select from a list anybody on the account or copy and paste an email… reply to the last email… similar to how
-- the proof email works"). A bill sent from someone's mailbox remembers which one and its thread, so the 7-day reminder
-- goes from the same mailbox as a reply on the same thread.
alter table public.bills add column if not exists from_account uuid;
alter table public.bills add column if not exists mail_subject text not null default '';
alter table public.bills add column if not exists mail_refs text[] not null default '{}';
