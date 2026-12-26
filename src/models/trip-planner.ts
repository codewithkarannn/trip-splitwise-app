export type NoteColor = 'default' | 'info' | 'warning' | 'success';

export interface TripNote {
  id?: string;
  tripId: string;
  title: string;
  content: string;
  pinned: boolean;
  color: NoteColor;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type PackingCategory =
  | 'clothes'
  | 'documents'
  | 'electronics'
  | 'toiletries'
  | 'essentials'
  | 'other';

export interface PackingItem {
  id?: string;
  tripId: string;
  label: string;
  category: PackingCategory;
  packed: boolean;
  assignedTo?: string | null;
  quantity?: number;
  createdBy: string;
  createdAt: string;
}

export interface ItineraryItem {
  id?: string;
  tripId: string;
  day: number;
  date?: string;
  time?: string;
  title: string;
  location?: string;
  notes?: string;
  estimatedCost?: number | null;
  createdBy: string;
  createdAt: string;
}

export interface PackingCategoryMeta {
  id: PackingCategory;
  label: string;
  emoji: string;
}

export const PACKING_CATEGORIES: PackingCategoryMeta[] = [
  {id: 'essentials', label: 'Essentials', emoji: '🎒'},
  {id: 'documents', label: 'Documents', emoji: '🪪'},
  {id: 'clothes', label: 'Clothes', emoji: '👕'},
  {id: 'electronics', label: 'Electronics', emoji: '🔌'},
  {id: 'toiletries', label: 'Toiletries', emoji: '🧴'},
  {id: 'other', label: 'Other', emoji: '📦'},
];

export const PACKING_STARTER_PACKS: {
  id: 'essentials' | 'beach' | 'trek';
  label: string;
  emoji: string;
  items: {label: string; category: PackingCategory; quantity?: number}[];
}[] = [
  {
    id: 'essentials',
    label: 'Essentials',
    emoji: '🎒',
    items: [
      {label: 'ID proof / Aadhaar / Passport', category: 'documents'},
      {label: 'Phone charger & power bank', category: 'electronics'},
      {label: 'First aid kit & basic meds', category: 'essentials'},
      {label: 'Reusable water bottle', category: 'essentials'},
      {label: 'Toothbrush & toothpaste', category: 'toiletries'},
      {label: 'Sunglasses', category: 'other'},
    ],
  },
  {
    id: 'beach',
    label: 'Beach / Goa',
    emoji: '🏖️',
    items: [
      {label: 'Sunscreen SPF 50+', category: 'toiletries'},
      {label: 'Swimwear', category: 'clothes'},
      {label: 'Flip-flops / sandals', category: 'clothes'},
      {label: 'Beach towel', category: 'essentials'},
      {label: 'Waterproof phone pouch', category: 'electronics'},
      {label: 'Driving licence (for scooters)', category: 'documents'},
    ],
  },
  {
    id: 'trek',
    label: 'Mountains / Trek',
    emoji: '⛰️',
    items: [
      {label: 'Warm jacket / fleece', category: 'clothes'},
      {label: 'Trekking shoes', category: 'clothes'},
      {label: 'Torch / headlamp', category: 'electronics'},
      {label: 'Rain poncho', category: 'essentials'},
      {label: 'Electrolytes / energy bars', category: 'essentials'},
      {label: 'Thermos flask', category: 'other'},
    ],
  },
];
