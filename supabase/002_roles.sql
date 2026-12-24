-- =====================================================================
-- 002 — Yönetici rolü
-- schema.sql'den SONRA, Supabase SQL Editor'de bir kez çalıştırın.
--
-- Yönetici : ürün ekler/düzenler/kaldırır, Excel'den içe aktarır,
--            sayım düzeltmesi yapar, kullanıcıların rolünü değiştirir.
-- Personel : ürünleri görür, depodan alım (eksiltme) ve mal girişi yapar.
-- =====================================================================

-- 1) Rol sütunu
alter table public.profiles
  add column if not exists role text not null default 'personel'
  check (role in ('yonetici', 'personel'));

-- 2) Yönetici: kullanıcı adı "yaso" olan hesap. Diğer herkes personel.
update public.profiles
   set role = case when username = 'yaso' then 'yonetici' else 'personel' end;

-- 3) Giriş yapan kişi yönetici mi?
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'yonetici');
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- 4) Ürün ekleme/düzenleme sadece yöneticide
drop policy if exists "products insert" on public.products;
drop policy if exists "products update" on public.products;
create policy "products insert" on public.products for insert to authenticated with check (public.is_admin());
create policy "products update" on public.products for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- 5) Rol değiştirme (sadece yönetici; son yönetici kendini düşüremez)
create or replace function public.set_user_role(p_user_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Bu işlem için yönetici olmanız gerekiyor.';
  end if;
  if p_role not in ('yonetici', 'personel') then
    raise exception 'Geçersiz rol: %', p_role;
  end if;
  if p_role = 'personel'
     and (select role from public.profiles where id = p_user_id) = 'yonetici'
     and (select count(*) from public.profiles where role = 'yonetici') <= 1 then
    raise exception 'En az bir yönetici kalmalı.';
  end if;

  update public.profiles set role = p_role where id = p_user_id;
  if not found then
    raise exception 'Kullanıcı bulunamadı.';
  end if;
end;
$$;

revoke all on function public.set_user_role(uuid, text) from public, anon;
grant execute on function public.set_user_role(uuid, text) to authenticated;

-- 6) Sayım düzeltmesi sadece yöneticide (fonksiyonun geri kalanı aynı)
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

  if p_type = 'duzeltme' and not public.is_admin() then
    raise exception 'Sayım düzeltmesini sadece yönetici yapabilir.';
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

-- ---------------------------------------------------------------------
-- Gerekirse elle yönetici atamak için (kullanıcı adını değiştirin):
--   update public.profiles set role = 'yonetici' where username = 'ahmet';
-- ---------------------------------------------------------------------
