-- Prowider schema. Every object is created idempotently so db-setup can run repeatedly.

create table if not exists services (
  id           serial primary key,
  code         text not null unique,
  name         text not null unique,
  created_at   timestamptz not null default now()
);

create table if not exists providers (
  id                    serial primary key,
  name                  text not null unique,
  email                 text not null,
  active                boolean not null default true,
  monthly_quota         integer not null default 10 check (monthly_quota >= 0),
  quota_period_start    timestamptz not null default now(),
  notifications_blocked boolean not null default false,
  created_at            timestamptz not null default now()
);

create table if not exists provider_services (
  provider_id integer not null references providers(id) on delete cascade,
  service_id  integer not null references services(id) on delete cascade,
  primary key (provider_id, service_id)
);

-- Allocation rules live in the database, not in code, so a restart cannot change them.
create table if not exists allocation_rules (
  service_id            integer not null references services(id) on delete cascade,
  mandatory_provider_id integer not null references providers(id) on delete cascade,
  primary key (service_id, mandatory_provider_id)
);

create table if not exists allocation_pools (
  service_id  integer not null references services(id) on delete cascade,
  provider_id integer not null references providers(id) on delete cascade,
  position    integer not null,
  primary key (service_id, provider_id)
);

create table if not exists rotation_cursor (
  service_id       integer not null references services(id) on delete cascade,
  last_provider_id integer,
  updated_at       timestamptz not null default now(),
  primary key (service_id)
);

create table if not exists leads (
  id                bigserial primary key,
  customer_name     text not null,
  mobile            text not null,
  mobile_normalized text not null,
  city              text not null,
  service_id        integer not null references services(id),
  description       text not null,
  status            text not null default 'pending_allocation'
                    check (status in ('allocated', 'pending_allocation')),
  pending_reason    text,
  created_at        timestamptz not null default now(),
  -- The duplicate-enquiry rule, enforced by the database for simultaneous requests too.
  constraint leads_unique_mobile_service unique (mobile_normalized, service_id)
);

create index if not exists leads_service_created_idx on leads (service_id, created_at desc);
create index if not exists leads_status_idx on leads (status);

create table if not exists lead_assignments (
  id                      bigserial primary key,
  lead_id                 bigint not null references leads(id) on delete cascade,
  provider_id             integer not null references providers(id),
  assigned_at             timestamptz not null default now(),
  notification_status     text not null default 'pending'
                          check (notification_status in ('pending', 'sent', 'failed')),
  notification_attempts   integer not null default 0,
  last_notification_error text,
  last_attempt_at         timestamptz,
  -- No provider can receive the same lead twice.
  constraint lead_assignments_unique unique (lead_id, provider_id)
);

create index if not exists lead_assignments_provider_idx
  on lead_assignments (provider_id, assigned_at desc);

create table if not exists notification_events (
  id            bigserial primary key,
  assignment_id bigint not null references lead_assignments(id) on delete cascade,
  attempt       integer not null,
  status        text not null check (status in ('sent', 'failed')),
  error         text,
  created_at    timestamptz not null default now()
);

create table if not exists payments (
  id          bigserial primary key,
  provider_id integer not null references providers(id),
  amount      numeric(10, 2) not null default 499.00,
  currency    text not null default 'INR',
  status      text not null default 'pending'
              check (status in ('pending', 'success', 'failed')),
  event_id    text unique,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Every webhook delivery is recorded once; the unique event_id is the idempotency key.
create table if not exists payment_events (
  id          bigserial primary key,
  event_id    text not null unique,
  provider_id integer,
  payment_id  bigint,
  status      text not null,
  payload     jsonb not null,
  received_at timestamptz not null default now(),
  processed   boolean not null default false
);

-- Database-level quota guard. Even a buggy caller cannot push a provider past its quota.
create or replace function enforce_provider_quota() returns trigger as $$
declare
  quota        integer;
  period_start timestamptz;
  used         integer;
begin
  select monthly_quota, quota_period_start
    into quota, period_start
    from providers
   where id = new.provider_id;

  select count(*)
    into used
    from lead_assignments
   where provider_id = new.provider_id
     and assigned_at >= period_start;

  if used >= quota then
    raise exception 'provider_quota_exceeded: provider % has no quota left in the current period', new.provider_id
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$ language plpgsql;

drop trigger if exists lead_assignments_quota_guard on lead_assignments;
create trigger lead_assignments_quota_guard
  before insert on lead_assignments
  for each row execute function enforce_provider_quota();
