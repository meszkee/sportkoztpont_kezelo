-- Reduce court hourly rates by ~20% to clean round RSD amounts
update public.courts
set hourly_rate = 5000
where name = 'Nagyterem (Egész csarnok)';

update public.courts
set hourly_rate = 3000
where name in ('Nagyterem – Kosár A', 'Nagyterem – Kosár B');

update public.courts
set hourly_rate = 3500
where name = 'Műfüves Foci Pálya 1';

update public.courts
set hourly_rate = 6000
where name = 'Vízilabda Medence';

-- Sync active bookings total_price with the updated court hourly_rate
update public.bookings b
set total_price = c.hourly_rate
from public.courts c
where b.court_id = c.id
  and b.status = 'active';
