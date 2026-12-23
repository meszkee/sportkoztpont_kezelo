import { useEffect, useState } from 'react';

import { useAppStore } from '@/context/AppStoreContext';
import { supabase } from '@/lib/supabase';
import type { SlotState } from '@/types/domain';
import { isWaitlistOpen } from '@/utils/waitlist';

export type WaitlistAction = (
  slot: SlotState
) => { label: string; join?: () => void; leave?: () => void } | undefined;

export function useWaitlist() {
  const {
    currentUser,
    backendMode,
    state,
    isOnline,
    enqueueLocalPlayer,
    leaveLocalWaitlist,
  } = useAppStore();
  const player = currentUser?.role === 'player' ? currentUser.id : null;
  const [positions, setPositions] = useState<Record<string, number>>({});
  const [waitlistError, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now);
  const [pending, setPending] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (player && backendMode === 'supabase' && supabase && isOnline) {
      supabase.rpc('my_waitlist_positions').then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setError('A várólista sorszámai jelenleg nem érhetők el.');
          return;
        }
        setError(null);
        const next: Record<string, number> = {};
        for (const row of data ?? []) {
          next[[player, row.court_id, row.booking_date, row.booking_hour].join(':')] = row.place;
        }
        setPositions(next);
      });
    }
    return () => { cancelled = true; };
  }, [player, backendMode, isOnline, state.bookings, refresh]);

  const waitlistAction: WaitlistAction = slot => {
    const booking = slot.booking;
    if (booking?.userId === '__hold__') return { label: 'Fenntartva' };
    if (currentUser?.isActive === false || slot.kind !== 'booked' || !booking || !player || !isWaitlistOpen(booking, player, now)) return;
    const key = [player, booking.courtId, booking.date, booking.hour].join(':');
    const place = backendMode === 'local'
      ? (state.waitlists?.[booking.id]?.indexOf(player) ?? -1) + 1
      : positions[key];
    if (pending === key) return { label: 'Mentés…' };
    if (place) {
      if (backendMode === 'supabase' && !isOnline) return { label: `${place}. hely` };
      async function leave() {
        if (!booking || !player || pending) return;
        setError(null);
        if (backendMode === 'local') {
          leaveLocalWaitlist(booking.id);
          return;
        }
        if (!supabase) return;
        setPending(key);
        try {
          const { error } = await supabase.rpc('leave_waitlist', {
            p_court: booking.courtId,
            p_date: booking.date,
            p_hour: booking.hour,
          });
          if (error) throw new Error();
          setPositions(prev => {
            const copy = { ...prev };
            delete copy[key];
            return copy;
          });
          setRefresh(value => value + 1);
        } catch {
          setError('A leiratkozás sikertelen. Próbáld újra.');
        } finally {
          setPending(null);
        }
      }
      return { label: `${place}. hely ×`, leave: pending ? undefined : leave };
    }
    if (backendMode === 'supabase' && !isOnline) return { label: 'Foglalt' };

    async function join() {
      if (!booking || !player || pending) return;
      setError(null);
      if (!isWaitlistOpen(booking, player)) {
        setNow(Date.now());
        setError('A várólista lezárult.');
        return;
      }
      if (backendMode === 'local') {
        enqueueLocalPlayer(booking.id);
        return;
      }
      if (!supabase) return;
      setPending(key);
      try {
        const { data, error } = await supabase.rpc('join_waitlist', {
          p_court: booking.courtId, p_date: booking.date, p_hour: booking.hour,
        });
        if (error || !data) throw new Error();
        setPositions(prev => ({ ...prev, [key]: data }));
        setRefresh(value => value + 1);
      } catch {
        setError('A feliratkozás sikertelen. Frissítsd a naptárat, majd próbáld újra.');
      } finally {
        setPending(null);
      }
    }
    return { label: 'Várólistára', join: pending ? undefined : join };
  };
  return { waitlistAction, waitlistError, now };
}
