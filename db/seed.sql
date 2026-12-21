-- Initial setup from the assignment brief: three services, eight providers, quota 10 each.
insert into services (code, name) values
  ('service_1', 'Service 1'),
  ('service_2', 'Service 2'),
  ('service_3', 'Service 3')
on conflict (code) do nothing;

insert into providers (name, email, active, monthly_quota) values
  ('Provider 1', 'provider1@prowider.test', true, 10),
  ('Provider 2', 'provider2@prowider.test', true, 10),
  ('Provider 3', 'provider3@prowider.test', true, 10),
  ('Provider 4', 'provider4@prowider.test', true, 10),
  ('Provider 5', 'provider5@prowider.test', true, 10),
  ('Provider 6', 'provider6@prowider.test', true, 10),
  ('Provider 7', 'provider7@prowider.test', true, 10),
  ('Provider 8', 'provider8@prowider.test', true, 10)
on conflict (name) do nothing;

-- Services offered by each provider.
insert into provider_services (provider_id, service_id)
select p.id, s.id
  from providers p
  join services s on (
       (p.name in ('Provider 1', 'Provider 2', 'Provider 3', 'Provider 4') and s.code in ('service_1', 'service_3'))
    or (p.name in ('Provider 5', 'Provider 6', 'Provider 7', 'Provider 8') and s.code in ('service_2', 'service_3'))
  )
on conflict do nothing;

-- Mandatory recipients per service.
insert into allocation_rules (service_id, mandatory_provider_id)
select s.id, p.id
  from services s
  join providers p on (
       (s.code = 'service_1' and p.name = 'Provider 1')
    or (s.code = 'service_2' and p.name = 'Provider 5')
    or (s.code = 'service_3' and p.name in ('Provider 1', 'Provider 4'))
  )
on conflict do nothing;

-- Remaining seats rotate through these pools in order.
insert into allocation_pools (service_id, provider_id, position)
select s.id, p.id,
       case p.name
         when 'Provider 2' then 1 when 'Provider 3' then 2 when 'Provider 4' then 3
         when 'Provider 5' then 4 when 'Provider 6' then 5 when 'Provider 7' then 6
         when 'Provider 8' then 7
       end
  from services s
  join providers p on (
       (s.code = 'service_1' and p.name in ('Provider 2', 'Provider 3', 'Provider 4'))
    or (s.code = 'service_2' and p.name in ('Provider 6', 'Provider 7', 'Provider 8'))
    or (s.code = 'service_3' and p.name in ('Provider 2', 'Provider 3', 'Provider 5', 'Provider 6', 'Provider 7', 'Provider 8'))
  )
on conflict do nothing;

insert into rotation_cursor (service_id, last_provider_id)
select id, null from services
on conflict do nothing;
