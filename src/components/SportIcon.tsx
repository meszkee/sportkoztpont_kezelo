import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';

import { SportType } from '@/types/domain';

interface SportIconProps {
  sport: SportType;
  size?: number;
  color: string;
}

export function SportIcon({ sport, size = 18, color }: SportIconProps) {
  switch (sport) {
    case 'foci':
      return <Ionicons name="football-outline" size={size} color={color} />;
    case 'kosarlabda':
      return <Ionicons name="basketball-outline" size={size} color={color} />;
    case 'kezilabda':
      return <MaterialCommunityIcons name="handball" size={size} color={color} />;
    case 'vizilabda':
      return <Ionicons name="water-outline" size={size} color={color} />;
    case 'egyeb':
    default:
      return <Ionicons name="grid-outline" size={size} color={color} />;
  }
}
