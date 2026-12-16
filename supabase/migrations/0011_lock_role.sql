-- 0011: account type (parent / player / coach) is fixed after sign-up.
-- Before this, someone could call the database directly to switch types
-- (a teen "player" becoming a "parent" to unlock messaging, or anyone becoming a "coach").
-- Admins can still change it (the "profiles admin update" policy is unchanged).

drop policy if exists "profiles update self" on public.profiles;
create policy "profiles update self" on public.profiles for update
  using (id = auth.uid())
  with check (
    id = auth.uid()
    and role = (select p.role from profiles p where p.id = auth.uid())
    and is_admin = (select p.is_admin from profiles p where p.id = auth.uid())
    and coach_verified = (select p.coach_verified from profiles p where p.id = auth.uid())
    and banned = (select p.banned from profiles p where p.id = auth.uid())
  );
