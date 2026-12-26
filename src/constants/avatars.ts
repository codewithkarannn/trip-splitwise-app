export interface PresetAvatar {
  id: string;
  label: string;
  url: string;
}

export const PRESET_AVATARS: PresetAvatar[] = [
  { id: 'explorer', label: 'Explorer', url: '/avatars/explorer.svg' },
  { id: 'mountain', label: 'Mountains', url: '/avatars/mountain.svg' },
  { id: 'beach', label: 'Beach', url: '/avatars/beach.svg' },
  { id: 'compass', label: 'Compass', url: '/avatars/compass.svg' },
  { id: 'plane', label: 'Flight', url: '/avatars/plane.svg' },
  { id: 'backpack', label: 'Backpack', url: '/avatars/backpack.svg' },
  { id: 'camera', label: 'Camera', url: '/avatars/camera.svg' },
  { id: 'sun', label: 'Sunny', url: '/avatars/sun.svg' },
  { id: 'campfire', label: 'Campfire', url: '/avatars/campfire.svg' },
  { id: 'palm', label: 'Tropical', url: '/avatars/palm.svg' },
  { id: 'cat', label: 'Nomad Cat', url: '/avatars/cat.svg' },
  { id: 'rocket', label: 'Rocket', url: '/avatars/rocket.svg' },
];
