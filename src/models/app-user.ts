
export type AvatarType = 'google' | 'preset' | 'initials';

export interface AppUser {
  uid: string;
  name: string | null;
  email: string | null;
  photoURL: string | null;
  googlePhotoURL?: string | null;
  avatarType?: AvatarType;
  upiId?: string;
  isGuest?: boolean;
  createdAt?: any;

}
