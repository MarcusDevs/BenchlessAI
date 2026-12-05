import { Image, StyleSheet, View } from 'react-native';
import { benchlessColors } from '../../design/tokens';
import type { ExerciseCatalogItem } from './types';

const strengthImage = require('../../../assets/training/strength-session.jpg');
const floorImage = require('../../../assets/training/floor-session.jpg');
const gymImage = require('../../../assets/training/gym-session.jpg');

function fallbackFor(item: ExerciseCatalogItem) {
  if (item.category === 'Core' || item.category === 'Mobility') return floorImage;
  if (item.category === 'Cardio & conditioning') return gymImage;
  return strengthImage;
}

export function ExerciseThumbnail({ item, size = 52, darkMode }: { item: ExerciseCatalogItem; size?: number; darkMode: boolean }) {
  const licensedImage = item.media.find((media) => media.kind === 'image' && media.license?.trim());
  const image = licensedImage?.uri ? { uri: licensedImage.uri } : fallbackFor(item);

  return (
    <View style={[styles.frame, { width: size, height: size, borderRadius: Math.max(10, size * 0.22), backgroundColor: darkMode ? benchlessColors.dark.surfaceRaised : benchlessColors.light.surfaceRaised }]}>
      <Image accessible={false} source={image} resizeMode="cover" style={styles.image} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
});
