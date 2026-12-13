-- ระบบจัดการห้องเช่า: schema เฟส 1
-- รันใน Supabase SQL Editor หรือ `supabase db push`
-- แอปเข้าถึงฐานข้อมูลด้วย service role key ฝั่งเซิร์ฟเวอร์เท่านั้น จึงเปิด RLS ไว้โดยไม่มี policy
-- (ปิดทางเข้าจาก anon key ทั้งหมด)

create extension if not exists pgcrypto;

-- ทรัพย์สิน: ตึก 1, ตึก 2, คอนโด, บ้าน
create table properties (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null check (kind in ('dorm', 'apartment', 'condo', 'house')),
  address text,
  -- โหมดค่าน้ำ/ค่าไฟ: none = ไม่เก็บ, direct = มิเตอร์ตรง (ผู้เช่าจ่ายการไฟฟ้า/ประปาเอง),
  -- master = มิเตอร์รวม (เจ้าของจดมิเตอร์ย่อยแล้วเก็บตามหน่วย), flat = เหมาจ่ายต่อเดือน
  water_mode text not null default 'master' check (water_mode in ('none', 'direct', 'master', 'flat')),
  water_rate numeric(10,2) not null default 0,      -- บาท/หน่วย (master) หรือ บาท/เดือน (flat)
  water_min_charge numeric(10,2) not null default 0, -- ค่าขั้นต่ำต่อเดือน (master)
  electric_mode text not null default 'master' check (electric_mode in ('none', 'direct', 'master', 'flat')),
  electric_rate numeric(10,2) not null default 0,
  electric_min_charge numeric(10,2) not null default 0,
  common_fee numeric(10,2) not null default 0,       -- ค่าส่วนกลางคงที่ต่อเดือน (ถ้ามี)
  bill_day smallint not null default 25 check (bill_day between 1 and 28),
  due_day smallint not null default 5 check (due_day between 1 and 28),
  -- ค่าปรับ
  late_fee_enabled boolean not null default false,
  late_fee_grace_days smallint not null default 0,
  late_fee_flat numeric(10,2) not null default 0,     -- ครั้งเดียวเมื่อพ้นช่วงผ่อนผัน
  late_fee_per_day numeric(10,2) not null default 0,  -- ต่อวันหลังพ้นช่วงผ่อนผัน
  late_fee_cap numeric(10,2),                         -- เพดาน (null = ไม่จำกัด)
  -- บัญชีรับเงิน
  promptpay_id text not null,                         -- เบอร์โทร, เลขบัตร 13 หลัก หรือเลขนิติบุคคล
  promptpay_name text,
  created_at timestamptz not null default now()
);

-- กฎการแจ้งเตือน: วันห่างจากวันครบกำหนด (ลบ = ก่อน, 0 = วันครบกำหนด, บวก = หลัง)
create table reminder_rules (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  offset_days smallint not null,
  send_hour smallint not null default 9 check (send_hour between 0 and 23),
  unique (property_id, offset_days)
);

create table units (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  floor text,
  number text not null,
  base_rent numeric(10,2) not null default 0,
  status text not null default 'vacant' check (status in ('vacant', 'reserved', 'occupied', 'maintenance')),
  note text,
  created_at timestamptz not null default now(),
  unique (property_id, number)
);

create table tenants (
  id uuid primary key default gen_random_uuid(),
  line_user_id text unique,
  line_display_name text,
  full_name text,
  phone text,
  created_at timestamptz not null default now()
);

create table leases (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references units(id) on delete restrict,
  tenant_id uuid references tenants(id) on delete set null,
  invite_code text not null unique,      -- รหัสเชิญให้ผู้เช่าผูกห้องผ่าน LIFF
  monthly_rent numeric(10,2) not null,
  deposit numeric(10,2) not null default 0,
  start_date date not null,
  end_date date,
  status text not null default 'pending' check (status in ('pending', 'active', 'ended')),
  created_at timestamptz not null default now()
);
create unique index one_open_lease_per_unit on leases (unit_id) where status in ('pending', 'active');

create table meter_readings (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references units(id) on delete cascade,
  period text not null,                  -- 'YYYY-MM' เดือนที่จด
  kind text not null check (kind in ('water', 'electric')),
  reading numeric(12,2) not null,        -- เลขมิเตอร์ ณ วันจด
  created_at timestamptz not null default now(),
  unique (unit_id, period, kind)
);

-- บิลรวมจากการไฟฟ้า/ประปาของทั้งตึก (มิเตอร์รวม) ใช้คำนวณส่วนต่าง/ค่าส่วนกลาง
create table master_utility_bills (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  period text not null,
  kind text not null check (kind in ('water', 'electric')),
  units_used numeric(12,2),
  amount numeric(10,2) not null,
  unique (property_id, period, kind)
);

create table invoices (
  id uuid primary key default gen_random_uuid(),
  lease_id uuid not null references leases(id) on delete restrict,
  period text not null,                  -- 'YYYY-MM' รอบบิล
  issue_date date not null,
  due_date date not null,
  subtotal numeric(10,2) not null,       -- ยอดก่อนค่าปรับ
  late_fee numeric(10,2) not null default 0,
  late_fee_waived boolean not null default false,
  paid_amount numeric(10,2) not null default 0,
  status text not null default 'unpaid' check (status in ('unpaid', 'partial', 'paid', 'void')),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  unique (lease_id, period)
);

create table invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references invoices(id) on delete cascade,
  kind text not null check (kind in ('rent', 'water', 'electric', 'common', 'other')),
  description text not null,
  quantity numeric(12,2),
  unit_price numeric(10,2),
  amount numeric(10,2) not null
);

create table payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid references invoices(id) on delete set null,
  tenant_id uuid references tenants(id) on delete set null,
  method text not null check (method in ('promptpay', 'cash', 'transfer')),
  amount numeric(10,2) not null,
  trans_ref text unique,                 -- เลขอ้างอิงธนาคาร กันสลิปซ้ำ
  trans_at timestamptz,
  status text not null check (status in ('verified', 'review', 'rejected')),
  review_reason text,
  slip_path text,
  raw jsonb,
  created_at timestamptz not null default now()
);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid references invoices(id) on delete cascade,
  kind text not null,                    -- 'bill' หรือ 'reminder:<offset>'
  sent_at timestamptz not null default now(),
  unique (invoice_id, kind)
);

alter table properties enable row level security;
alter table reminder_rules enable row level security;
alter table units enable row level security;
alter table tenants enable row level security;
alter table leases enable row level security;
alter table meter_readings enable row level security;
alter table master_utility_bills enable row level security;
alter table invoices enable row level security;
alter table invoice_items enable row level security;
alter table payments enable row level security;
alter table notifications enable row level security;

-- ที่เก็บรูปสลิป (private)
insert into storage.buckets (id, name, public) values ('slips', 'slips', false)
on conflict (id) do nothing;
