# Supabase

`migrations/20261212120000_initial_schema.sql` is the initial database foundation for locations, catalog, customer profiles, orders, kitchen workflow, refunds, substitutions, and audit events.

## Apply the migration

Create a Supabase project, install the Supabase CLI, then link the workspace and push migrations:

```bash
supabase login
supabase link --project-ref <project-ref>
supabase db push
```

Alternatively, run the migration file in the Supabase SQL Editor. Do not apply it to a project containing conflicting tables or enum types without reviewing the schema first.

## Security boundaries

- Anonymous users can read active catalog and location data only.
- New authenticated profiles receive the `customer` role. Staff roles (`attendant`, `kitchen`, `manager`, `network_admin`) must be assigned by a trusted administrator; the browser cannot change a profile role.
- Kitchen staff can read order workflow and items, but cannot read customer contact details.
- Order tables do not grant direct insert/update/delete access to browser roles. Order creation and status changes must be implemented through a trusted, validated RPC or Edge Function.
- The future order-creation endpoint must calculate prices and availability from database rows; it must never accept client totals as authoritative.
- Guest order tracking must use a high-entropy access token stored only as a hash and returned to the guest securely.
- Never put a Supabase `service_role` key in Angular code, browser storage, or a public environment file. Only the publishable/anon key may be used in the client, together with these RLS policies.

## Not live yet

This migration has not been applied to a Supabase project. The Angular applications still use local mock services. Checkout remains unavailable until a project is connected, a secure guest-order endpoint is implemented, and a payment provider is selected. No payment is simulated or charged by this foundation.
