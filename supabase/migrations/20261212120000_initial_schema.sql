create type public.app_role as enum (
  'customer',
  'attendant',
  'kitchen',
  'manager',
  'network_admin'
);

create type public.fulfillment_type as enum ('pickup', 'delivery');

create type public.order_status as enum (
  'awaiting_payment',
  'awaiting_review',
  'confirmed',
  'preparing',
  'ready',
  'completed',
  'cancelled'
);

create type public.payment_status as enum (
  'not_started',
  'processing',
  'inconclusive',
  'approved',
  'declined',
  'refunded'
);

create type public.refund_status as enum (
  'none',
  'requested',
  'processing',
  'partial',
  'refunded'
);

create type public.substitution_status as enum (
  'pending',
  'accepted',
  'declined'
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  role public.app_role not null default 'customer',
  created_at timestamptz not null default now()
);

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  city text not null,
  state char(2) not null,
  address jsonb not null default '{}'::jsonb,
  opening_hours jsonb not null default '[]'::jsonb,
  is_active boolean not null default false,
  pickup_available boolean not null default true,
  delivery_available boolean not null default false,
  delivery_fee_cents integer not null default 0 check (delivery_fee_cents >= 0),
  pickup_estimate_minutes integer not null default 0 check (pickup_estimate_minutes >= 0),
  delivery_estimate_minutes integer not null default 0 check (delivery_estimate_minutes >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (jsonb_typeof(address) = 'object'),
  check (jsonb_typeof(opening_hours) = 'array')
);

create table public.product_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  display_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.product_categories (id) on delete restrict,
  name text not null,
  description text not null default '',
  image_url text,
  display_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.location_products (
  location_id uuid not null references public.locations (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  price_cents integer not null check (price_cents >= 0),
  is_available boolean not null default true,
  stock_quantity integer check (stock_quantity is null or stock_quantity >= 0),
  updated_at timestamptz not null default now(),
  primary key (location_id, product_id)
);

create table public.product_modifier_groups (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  name text not null,
  is_required boolean not null default false,
  selection_mode text not null check (selection_mode in ('single', 'multiple')),
  min_selections integer not null default 0 check (min_selections >= 0),
  max_selections integer check (max_selections is null or max_selections > 0),
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  check (max_selections is null or max_selections >= min_selections),
  check (not is_required or min_selections > 0)
);

create table public.product_modifier_options (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.product_modifier_groups (id) on delete cascade,
  name text not null,
  additional_price_cents integer not null default 0 check (additional_price_cents >= 0),
  is_available boolean not null default true,
  display_order integer not null default 0
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number bigint generated always as identity unique,
  customer_user_id uuid references auth.users (id) on delete set null,
  guest_access_token_hash bytea unique,
  location_id uuid not null references public.locations (id) on delete restrict,
  fulfillment_type public.fulfillment_type not null,
  status public.order_status not null default 'awaiting_payment',
  payment_status public.payment_status not null default 'not_started',
  payment_method text check (payment_method is null or payment_method in ('pix', 'card')),
  subtotal_cents integer not null check (subtotal_cents >= 0),
  delivery_fee_cents integer not null default 0 check (delivery_fee_cents >= 0),
  total_cents integer not null check (total_cents = subtotal_cents + delivery_fee_cents),
  refund_status public.refund_status not null default 'none',
  refund_amount_cents integer not null default 0 check (refund_amount_cents >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (customer_user_id is not null or guest_access_token_hash is not null),
  check (fulfillment_type <> 'delivery' or delivery_fee_cents >= 0),
  check (refund_amount_cents <= total_cents)
);

create table public.order_customer_details (
  order_id uuid primary key references public.orders (id) on delete cascade,
  customer_name text not null,
  customer_email text not null,
  customer_phone text,
  delivery_address jsonb,
  created_at timestamptz not null default now(),
  check (delivery_address is null or jsonb_typeof(delivery_address) = 'object')
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  product_name_snapshot text not null,
  quantity integer not null check (quantity between 1 and 99),
  unit_price_cents integer not null check (unit_price_cents >= 0),
  selected_options_snapshot jsonb not null default '[]'::jsonb,
  note text not null default '',
  created_at timestamptz not null default now(),
  check (jsonb_typeof(selected_options_snapshot) = 'array')
);

create table public.order_status_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  from_status public.order_status,
  to_status public.order_status not null,
  note text not null default '',
  created_at timestamptz not null default now()
);

create table public.refund_cases (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  status public.refund_status not null default 'requested',
  amount_cents integer not null check (amount_cents > 0),
  reason text not null,
  requested_by uuid references public.profiles (id) on delete set null,
  processed_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.substitution_requests (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references public.order_items (id) on delete cascade,
  suggested_product_id uuid references public.products (id) on delete set null,
  suggested_product_name text not null,
  price_difference_cents integer not null default 0,
  reason text not null,
  status public.substitution_status not null default 'pending',
  requested_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  resource_type text not null,
  resource_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  check (jsonb_typeof(metadata) = 'object')
);

create index products_category_order_idx
  on public.products (category_id, display_order)
  where is_active;

create index location_products_available_idx
  on public.location_products (location_id, is_available, product_id);

create index orders_customer_created_idx
  on public.orders (customer_user_id, created_at desc);

create index orders_location_status_created_idx
  on public.orders (location_id, status, created_at);

create index order_items_order_idx on public.order_items (order_id);
create index order_status_events_order_created_idx
  on public.order_status_events (order_id, created_at desc);
create index refund_cases_status_created_idx
  on public.refund_cases (status, created_at);
create index substitution_requests_status_created_idx
  on public.substitution_requests (status, created_at);
create index audit_events_resource_created_idx
  on public.audit_events (resource_type, resource_id, created_at desc);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), new.email, '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger locations_set_updated_at
  before update on public.locations
  for each row execute function public.set_updated_at();

create trigger product_categories_set_updated_at
  before update on public.product_categories
  for each row execute function public.set_updated_at();

create trigger products_set_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

create trigger location_products_set_updated_at
  before update on public.location_products
  for each row execute function public.set_updated_at();

create trigger orders_set_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

create trigger refund_cases_set_updated_at
  before update on public.refund_cases
  for each row execute function public.set_updated_at();

create or replace function public.has_any_role(required_roles public.app_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = any (required_roles)
  );
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.has_any_role(public.app_role[]) from public, anon;
grant execute on function public.has_any_role(public.app_role[]) to authenticated;

alter table public.profiles enable row level security;
alter table public.locations enable row level security;
alter table public.product_categories enable row level security;
alter table public.products enable row level security;
alter table public.location_products enable row level security;
alter table public.product_modifier_groups enable row level security;
alter table public.product_modifier_options enable row level security;
alter table public.orders enable row level security;
alter table public.order_customer_details enable row level security;
alter table public.order_items enable row level security;
alter table public.order_status_events enable row level security;
alter table public.refund_cases enable row level security;
alter table public.substitution_requests enable row level security;
alter table public.audit_events enable row level security;

create policy "Users can read their own profile and managers can read profiles"
  on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or (select public.has_any_role(array['manager', 'network_admin']::public.app_role[]))
  );

create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "Public can read active locations"
  on public.locations for select to anon, authenticated
  using (is_active);

create policy "Network admins can manage locations"
  on public.locations for all to authenticated
  using ((select public.has_any_role(array['network_admin']::public.app_role[])))
  with check ((select public.has_any_role(array['network_admin']::public.app_role[])));

create policy "Public can read active categories"
  on public.product_categories for select to anon, authenticated
  using (is_active);

create policy "Managers can manage categories"
  on public.product_categories for all to authenticated
  using ((select public.has_any_role(array['manager', 'network_admin']::public.app_role[])))
  with check ((select public.has_any_role(array['manager', 'network_admin']::public.app_role[])));

create policy "Public can read active products"
  on public.products for select to anon, authenticated
  using (
    is_active
    and exists (
      select 1
      from public.product_categories
      where product_categories.id = products.category_id
        and product_categories.is_active
    )
  );

create policy "Managers can manage products"
  on public.products for all to authenticated
  using ((select public.has_any_role(array['manager', 'network_admin']::public.app_role[])))
  with check ((select public.has_any_role(array['manager', 'network_admin']::public.app_role[])));

create policy "Public can read location catalog"
  on public.location_products for select to anon, authenticated
  using (
    exists (
      select 1 from public.locations
      where id = location_id and is_active
    )
    and exists (
      select 1 from public.products
      where id = product_id and is_active
    )
  );

create policy "Managers can manage location catalog"
  on public.location_products for all to authenticated
  using ((select public.has_any_role(array['manager', 'network_admin']::public.app_role[])))
  with check ((select public.has_any_role(array['manager', 'network_admin']::public.app_role[])));

create policy "Public can read modifiers for active products"
  on public.product_modifier_groups for select to anon, authenticated
  using (
    exists (
      select 1 from public.products
      where id = product_id and is_active
    )
  );

create policy "Managers can manage modifier groups"
  on public.product_modifier_groups for all to authenticated
  using ((select public.has_any_role(array['manager', 'network_admin']::public.app_role[])))
  with check ((select public.has_any_role(array['manager', 'network_admin']::public.app_role[])));

create policy "Public can read available modifier options"
  on public.product_modifier_options for select to anon, authenticated
  using (
    is_available
    and exists (
      select 1
      from public.product_modifier_groups groups
      join public.products on products.id = groups.product_id
      where groups.id = group_id and products.is_active
    )
  );

create policy "Managers can manage modifier options"
  on public.product_modifier_options for all to authenticated
  using ((select public.has_any_role(array['manager', 'network_admin']::public.app_role[])))
  with check ((select public.has_any_role(array['manager', 'network_admin']::public.app_role[])));

create policy "Customers and authorized staff can read orders"
  on public.orders for select to authenticated
  using (
    customer_user_id = (select auth.uid())
    or (select public.has_any_role(array['attendant', 'kitchen', 'manager', 'network_admin']::public.app_role[]))
  );

create policy "Customers and authorized staff can read order items"
  on public.order_items for select to authenticated
  using (
    exists (
      select 1 from public.orders
      where orders.id = order_id
        and (
          orders.customer_user_id = (select auth.uid())
          or (select public.has_any_role(array['attendant', 'kitchen', 'manager', 'network_admin']::public.app_role[]))
        )
    )
  );

create policy "Customers and authorized staff can read order status events"
  on public.order_status_events for select to authenticated
  using (
    exists (
      select 1 from public.orders
      where orders.id = order_id
        and (
          orders.customer_user_id = (select auth.uid())
          or (select public.has_any_role(array['attendant', 'kitchen', 'manager', 'network_admin']::public.app_role[]))
        )
    )
  );

create policy "Customers and authorized staff can read order contact details"
  on public.order_customer_details for select to authenticated
  using (
    exists (
      select 1 from public.orders
      where orders.id = order_id
        and (
          orders.customer_user_id = (select auth.uid())
          or (select public.has_any_role(array['attendant', 'manager', 'network_admin']::public.app_role[]))
        )
    )
  );

create policy "Managers can read and manage refunds"
  on public.refund_cases for all to authenticated
  using ((select public.has_any_role(array['manager', 'network_admin']::public.app_role[])))
  with check ((select public.has_any_role(array['manager', 'network_admin']::public.app_role[])));

create policy "Staff can read and manage substitutions"
  on public.substitution_requests for all to authenticated
  using ((select public.has_any_role(array['attendant', 'manager', 'network_admin']::public.app_role[])))
  with check ((select public.has_any_role(array['attendant', 'manager', 'network_admin']::public.app_role[])));

create policy "Managers can read audit events"
  on public.audit_events for select to authenticated
  using ((select public.has_any_role(array['manager', 'network_admin']::public.app_role[])));

revoke all on table
  public.profiles,
  public.locations,
  public.product_categories,
  public.products,
  public.location_products,
  public.product_modifier_groups,
  public.product_modifier_options,
  public.orders,
  public.order_customer_details,
  public.order_items,
  public.order_status_events,
  public.refund_cases,
  public.substitution_requests,
  public.audit_events
from anon, authenticated;

grant usage on schema public to anon, authenticated;
grant usage on type
  public.app_role,
  public.fulfillment_type,
  public.order_status,
  public.payment_status,
  public.refund_status,
  public.substitution_status
to anon, authenticated;

grant select on
  public.locations,
  public.product_categories,
  public.products,
  public.location_products,
  public.product_modifier_groups,
  public.product_modifier_options
to anon, authenticated;

grant select on
  public.profiles,
  public.orders,
  public.order_customer_details,
  public.order_items,
  public.order_status_events,
  public.refund_cases,
  public.substitution_requests,
  public.audit_events
to authenticated;

grant update (display_name) on public.profiles to authenticated;
grant insert, update, delete on
  public.product_categories,
  public.products,
  public.location_products,
  public.product_modifier_groups,
  public.product_modifier_options
to authenticated;
grant insert, update, delete on public.locations to authenticated;
