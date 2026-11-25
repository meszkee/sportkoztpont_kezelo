import { PalyapontPersistedState, UserRole } from '@/types/domain';
import { toDateKey } from '@/utils/bookingRules';
import { hashPassword } from '@/utils/crypto';

export interface DemoAccountPreset {
  id: string;
  name: string;
  role: UserRole;
  email: string;
  password: string;
  points: number;
}

export const DEMO_ACCOUNTS: DemoAccountPreset[] = [
  {
    id: 'user-manager',
    name: 'Dr. Nagy Eszter',
    role: 'manager',
    email: 'vezeto@palyapont.hu',
    password: 'admin123',
    points: 100,
  },
  {
    id: 'user-player-1',
    name: 'Kovács Bence',
    role: 'player',
    email: 'bence@palyapont.hu',
    password: 'jatek123',
    points: 100,
  },
  {
    id: 'user-player-low',
    name: 'Szabó Márk',
    role: 'player',
    email: 'mark@palyapont.hu',
    password: 'jatek123',
    points: 45,
  },
  {
    id: 'user-receptionist',
    name: 'Tóth Anna',
    role: 'receptionist',
    email: 'recepcio@palyapont.hu',
    password: 'recep123',
    points: 100,
  },
];

export function createInitialSeedState(baseDate = new Date()): PalyapontPersistedState {
  const dayOffset = (days: number) => {
    const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + days);
    return toDateKey(d);
  };

  const today = dayOffset(0);
  const tomorrow = dayOffset(1);
  const dayAfter = dayOffset(2);
  const maintenanceStart = dayOffset(3);
  const maintenanceEnd = dayOffset(4);
  const nowIso = baseDate.toISOString();

  return {
    center: {
      name: 'PályaPont Sportközpont',
      address: '1117 Budapest, Bogdánfy Ödön u. 10.',
      latitude: 47.4735,
      longitude: 19.0558,
    },
    users: [
      {
        id: 'user-player-1',
        name: 'Kovács Bence',
        email: 'bence@palyapont.hu',
        phone: '+36 30 111 2233',
        passwordHash: hashPassword('jatek123'),
        role: 'player',
        emailVerified: true,
        reliabilityPoints: 100,
        pointHistory: [
          {
            id: 'pt-init-1',
            delta: 100,
            reason: 'Kezdő megbízhatósági egyenleg (regisztráció)',
            createdAt: dayOffset(-14) + 'T09:00:00.000Z',
          },
          {
            id: 'pt-hist-1',
            delta: -10,
            reason: 'Késői lemondás (24 órán belül) – Foci Pálya 1',
            createdAt: dayOffset(-7) + 'T14:20:00.000Z',
          },
          {
            id: 'pt-hist-2',
            delta: 5,
            reason: 'Megjelenés a foglaláson – Kosár A',
            createdAt: dayOffset(-3) + 'T19:00:00.000Z',
          },
          {
            id: 'pt-hist-3',
            delta: 5,
            reason: 'Megjelenés a foglaláson – Foci Pálya 1',
            createdAt: dayOffset(-1) + 'T20:00:00.000Z',
          },
        ],
        createdAt: dayOffset(-14) + 'T09:00:00.000Z',
      },
      {
        id: 'user-player-low',
        name: 'Szabó Márk',
        email: 'mark@palyapont.hu',
        phone: '+36 30 444 5566',
        passwordHash: hashPassword('jatek123'),
        role: 'player',
        emailVerified: true,
        reliabilityPoints: 45,
        pointHistory: [
          {
            id: 'pt-low-1',
            delta: 100,
            reason: 'Kezdő megbízhatósági egyenleg (regisztráció)',
            createdAt: dayOffset(-20) + 'T10:00:00.000Z',
          },
          {
            id: 'pt-low-2',
            delta: -20,
            reason: 'No-show (nem jelent meg senki) – Foci Pálya 1',
            createdAt: dayOffset(-10) + 'T18:15:00.000Z',
          },
          {
            id: 'pt-low-3',
            delta: -20,
            reason: 'No-show (nem jelent meg senki) – Kosár B',
            createdAt: dayOffset(-6) + 'T19:15:00.000Z',
          },
          {
            id: 'pt-low-4',
            delta: -15,
            reason: 'Korábbi késői lemondások',
            createdAt: dayOffset(-2) + 'T11:00:00.000Z',
          },
        ],
        createdAt: dayOffset(-20) + 'T10:00:00.000Z',
      },
      {
        id: 'user-manager',
        name: 'Dr. Nagy Eszter',
        email: 'vezeto@palyapont.hu',
        phone: '+36 30 999 8877',
        passwordHash: hashPassword('admin123'),
        role: 'manager',
        emailVerified: true,
        reliabilityPoints: 100,
        pointHistory: [
          {
            id: 'pt-mgr-1',
            delta: 100,
            reason: 'Előre felvett vezetői fiók',
            createdAt: dayOffset(-30) + 'T08:00:00.000Z',
          },
        ],
        createdAt: dayOffset(-30) + 'T08:00:00.000Z',
      },
      {
        id: 'user-receptionist',
        name: 'Tóth Anna',
        email: 'recepcio@palyapont.hu',
        phone: '+36 30 777 6655',
        passwordHash: hashPassword('recep123'),
        role: 'receptionist',
        emailVerified: true,
        reliabilityPoints: 100,
        pointHistory: [
          {
            id: 'pt-rec-1',
            delta: 100,
            reason: 'Előre felvett recepciós fiók',
            createdAt: dayOffset(-30) + 'T08:00:00.000Z',
          },
        ],
        createdAt: dayOffset(-30) + 'T08:00:00.000Z',
      },
    ],
    courts: [
      {
        id: 'court-nagyterem',
        name: 'Nagyterem (Egész csarnok)',
        sport: 'kezilabda',
        hourlyRate: 5000,
        openHour: 7,
        closeHour: 22,
        recommendedCapacity: 14,
        parentCourtId: null,
        isDivisibleParent: true,
      },
      {
        id: 'court-kosar-a',
        name: 'Nagyterem – Kosár A',
        sport: 'kosarlabda',
        hourlyRate: 3000,
        openHour: 7,
        closeHour: 22,
        recommendedCapacity: 10,
        parentCourtId: 'court-nagyterem',
        isDivisibleParent: false,
      },
      {
        id: 'court-kosar-b',
        name: 'Nagyterem – Kosár B',
        sport: 'kosarlabda',
        hourlyRate: 3000,
        openHour: 7,
        closeHour: 22,
        recommendedCapacity: 10,
        parentCourtId: 'court-nagyterem',
        isDivisibleParent: false,
      },
      {
        id: 'court-foci-1',
        name: 'Műfüves Foci Pálya 1',
        sport: 'foci',
        hourlyRate: 3500,
        openHour: 8,
        closeHour: 22,
        recommendedCapacity: 12,
        parentCourtId: null,
        isDivisibleParent: false,
      },
      {
        id: 'court-medence',
        name: 'Vízilabda Medence',
        sport: 'vizilabda',
        hourlyRate: 6000,
        openHour: 6,
        closeHour: 21,
        recommendedCapacity: 14,
        parentCourtId: null,
        isDivisibleParent: false,
      },
    ],
    closures: [
      {
        id: 'closure-1',
        courtId: 'court-medence',
        startDate: maintenanceStart,
        endDate: maintenanceEnd,
        reason: 'Vízforgató és szűrőrendszer karbantartás',
        createdAt: nowIso,
      },
    ],
    bookings: [
      {
        id: 'book-1',
        courtId: 'court-kosar-a',
        userId: 'user-player-low',
        userName: 'Szabó Márk',
        date: tomorrow,
        hour: 18,
        participantsCount: 10,
        totalPrice: 3000,
        status: 'active',
        createdAt: nowIso,
      },
      {
        id: 'book-2',
        courtId: 'court-foci-1',
        userId: 'user-player-1',
        userName: 'Kovács Bence',
        date: dayAfter,
        hour: 19,
        participantsCount: 12,
        totalPrice: 3500,
        status: 'active',
        createdAt: nowIso,
      },
      {
        id: 'book-3',
        courtId: 'court-nagyterem',
        userId: 'user-player-1',
        userName: 'Kovács Bence',
        date: tomorrow,
        hour: 20,
        participantsCount: 14,
        totalPrice: 5000,
        status: 'active',
        createdAt: nowIso,
      },
      {
        id: 'book-4',
        courtId: 'court-foci-1',
        userId: 'user-player-low',
        userName: 'Szabó Márk',
        date: today,
        hour: 17,
        participantsCount: 10,
        totalPrice: 3500,
        status: 'active',
        createdAt: nowIso,
      },
    ],
    notifications: [
      {
        id: 'notif-1',
        userId: 'user-player-1',
        title: 'Üdvözlünk a PályaPontban!',
        message: 'A fiókod aktív, 100 megbízhatósági ponttal rendelkezel. Foglalj szabad pályát online!',
        type: 'info',
        read: false,
        createdAt: nowIso,
      },
      {
        id: 'notif-2',
        userId: 'user-player-low',
        title: '50 pont alatti korlátozás aktív',
        message:
          'Jelenleg 45 pontod van, ezért egyszerre legfeljebb 1 aktív foglalásod lehet.',
        type: 'warning',
        read: false,
        createdAt: nowIso,
      },
    ],
    currentUserId: null,
  };
}
