create policy riders_update_own
  on public.riders for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());
