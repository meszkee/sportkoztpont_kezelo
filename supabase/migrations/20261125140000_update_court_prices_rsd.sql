-- Update legacy HUF-scaled court hourly rates to realistic RSD (dinar) prices
update public.courts
set hourly_rate = 6000
where name = 'Nagyterem (Egész csarnok)' and hourly_rate >= 10000;

update public.courts
set hourly_rate = 3500
where name in ('Nagyterem – Kosár A', 'Nagyterem – Kosár B') and hourly_rate >= 10000;

update public.courts
set hourly_rate = 4500
where name = 'Műfüves Foci Pálya 1' and hourly_rate >= 10000;

update public.courts
set hourly_rate = 7500
where name = 'Vízilabda Medence' and hourly_rate >= 10000;

-- Sync existing bookings that still store the legacy HUF total_price
update public.bookings b
set total_price = c.hourly_rate
from public.courts c
where b.court_id = c.id
  and b.total_price >= 10000;
