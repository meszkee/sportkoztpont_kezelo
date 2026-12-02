import { ImageSource } from 'expo-image';

import { SportType } from '@/types/domain';

export const SPORT_IMAGES: Record<SportType, ImageSource> = {
  foci: require('../../assets/images/courts/foci.png'),
  kosarlabda: require('../../assets/images/courts/kosarlabda.png'),
  kezilabda: require('../../assets/images/courts/kezilabda.png'),
  vizilabda: require('../../assets/images/courts/vizilabda.png'),
  egyeb: require('../../assets/images/courts/egyeb.png'),
};

export const SPORT_TAGLINES: Record<SportType, string> = {
  foci: 'Műfüves kispálya • Reflektoros aréna',
  kosarlabda: 'Juhar parketta • Fedett csarnok',
  kezilabda: 'Verseny pálya • Sportcsarnok',
  vizilabda: 'Fedett medence • Fűtött víz',
  egyeb: 'Multifunkciós sportcsarnok',
};
