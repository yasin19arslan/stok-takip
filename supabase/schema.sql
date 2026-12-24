-- =====================================================================
-- Kafe Stok Takip — Supabase şeması
-- Supabase Dashboard > SQL Editor içine yapıştırıp bir kez çalıştırın.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Kullanıcı profilleri (her hesap için ad soyad + kullanıcı adı)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null,
  username    text not null unique,
  created_at  timestamptz not null default now()
);

-- Yeni hesap açıldığında profili otomatik oluştur
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, username)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data ->> 'username', split_part(new.email, '@', 1))
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- 2) Ürünler
-- ---------------------------------------------------------------------
create table if not exists public.products (
  id            bigint generated always as identity primary key,
  name          text not null,
  category      text,
  unit          text not null check (unit in ('adet', 'gram', 'kg', 'ml', 'litre', 'kutu', 'paket', 'koli', 'şişe')),
  quantity      numeric(12, 3) not null default 0 check (quantity >= 0),
  min_quantity  numeric(12, 3) not null default 0 check (min_quantity >= 0),
  is_active     boolean not null default true,
  created_by    uuid references public.profiles (id) default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create unique index if not exists products_name_unique on public.products (lower(name)) where is_active;

-- ---------------------------------------------------------------------
-- 3) Stok işlemleri (toplu)
--    Bir "batch" = depodan alınan bir liste ya da gelen bir sevkiyat.
--    İçindeki her ürün satırı stock_movements tablosunda tutulur.
-- ---------------------------------------------------------------------
create table if not exists public.stock_batches (
  id          bigint generated always as identity primary key,
  type        text not null check (type in ('giris', 'cikis', 'duzeltme')),
  note        text,
  user_id     uuid not null references public.profiles (id) default auth.uid(),
  created_at  timestamptz not null default now()
);

create table if not exists public.stock_movements (
  id              bigint generated always as identity primary key,
  batch_id        bigint not null references public.stock_batches (id) on delete cascade,
  product_id      bigint not null references public.products (id),
  change          numeric(12, 3) not null,          -- + giriş, - çıkış
  quantity_after  numeric(12, 3) not null,
  created_at      timestamptz not null default now()
);

create index if not exists stock_movements_product_idx on public.stock_movements (product_id, created_at desc);
create index if not exists stock_movements_batch_idx   on public.stock_movements (batch_id);
create index if not exists stock_batches_created_idx   on public.stock_batches (created_at desc);

-- ---------------------------------------------------------------------
-- 4) Stoğu değiştirmenin TEK yolu: apply_stock_batch
--    p_type : 'giris' | 'cikis' | 'duzeltme'
--    p_items: [{"product_id": 1, "amount": 2.5}, ...]
--      giris/cikis -> amount eklenecek/düşülecek miktar (> 0)
--      duzeltme    -> amount ürünün YENİ miktarı (sayım sonucu, >= 0)
--    Hepsi tek işlemde yapılır; biri hatalıysa hiçbiri kaydedilmez.
-- ---------------------------------------------------------------------
create or replace function public.apply_stock_batch(p_type text, p_items jsonb, p_note text default null)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user     uuid := auth.uid();
  v_batch_id bigint;
  v_item     jsonb;
  v_pid      bigint;
  v_amount   numeric;
  v_product  public.products%rowtype;
  v_change   numeric;
  v_new_qty  numeric;
begin
  if v_user is null then
    raise exception 'Giriş yapmanız gerekiyor.';
  end if;

  if p_type not in ('giris', 'cikis', 'duzeltme') then
    raise exception 'Geçersiz işlem türü: %', p_type;
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'En az bir ürün seçmelisiniz.';
  end if;

  insert into public.stock_batches (type, note, user_id)
  values (p_type, nullif(trim(p_note), ''), v_user)
  returning id into v_batch_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_pid    := (v_item ->> 'product_id')::bigint;
    v_amount := (v_item ->> 'amount')::numeric;

    select * into v_product from public.products where id = v_pid for update;
    if not found then
      raise exception 'Ürün bulunamadı (id: %).', v_pid;
    end if;

    if v_amount is null or v_amount < 0 or (p_type <> 'duzeltme' and v_amount = 0) then
      raise exception '"%" için geçersiz miktar.', v_product.name;
    end if;

    if p_type = 'giris' then
      v_change := v_amount;
    elsif p_type = 'cikis' then
      v_change := -v_amount;
    else
      v_change := v_amount - v_product.quantity;
    end if;

    v_new_qty := v_product.quantity + v_change;

    if v_new_qty < 0 then
      raise exception '"%" için yeterli stok yok. Mevcut: % %, istenen: % %',
        v_product.name, trim_scale(v_product.quantity), v_product.unit, trim_scale(v_amount), v_product.unit;
    end if;

    update public.products
       set quantity = v_new_qty, updated_at = now()
     where id = v_pid;

    insert into public.stock_movements (batch_id, product_id, change, quantity_after)
    values (v_batch_id, v_pid, v_change, v_new_qty);
  end loop;

  return v_batch_id;
end;
$$;

revoke all on function public.apply_stock_batch(text, jsonb, text) from public, anon;
grant execute on function public.apply_stock_batch(text, jsonb, text) to authenticated;

-- ---------------------------------------------------------------------
-- 5) Yetkiler (Row Level Security)
--    Giriş yapmış herkes her şeyi görebilir.
--    Ürün eklenebilir/düzenlenebilir ama MİKTAR sadece fonksiyonla değişir.
--    İşlem kayıtları sadece fonksiyonla eklenir, kimse silemez/değiştiremez.
-- ---------------------------------------------------------------------
alter table public.profiles        enable row level security;
alter table public.products        enable row level security;
alter table public.stock_batches   enable row level security;
alter table public.stock_movements enable row level security;

drop policy if exists "profiles read"   on public.profiles;
drop policy if exists "profiles update" on public.profiles;
create policy "profiles read"   on public.profiles for select to authenticated using (true);
create policy "profiles update" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "products read"   on public.products;
drop policy if exists "products insert" on public.products;
drop policy if exists "products update" on public.products;
create policy "products read"   on public.products for select to authenticated using (true);
create policy "products insert" on public.products for insert to authenticated with check (true);
create policy "products update" on public.products for update to authenticated using (true) with check (true);

drop policy if exists "batches read"   on public.stock_batches;
drop policy if exists "movements read" on public.stock_movements;
create policy "batches read"   on public.stock_batches   for select to authenticated using (true);
create policy "movements read" on public.stock_movements for select to authenticated using (true);

-- Tablo/sütun yetkileri: miktar doğrudan değiştirilemesin
revoke all on public.profiles, public.products, public.stock_batches, public.stock_movements from anon, authenticated;

grant select on public.profiles, public.products, public.stock_batches, public.stock_movements to authenticated;
grant update (full_name) on public.profiles to authenticated;
grant insert (name, category, unit, min_quantity) on public.products to authenticated;
grant update (name, category, unit, min_quantity, is_active) on public.products to authenticated;
