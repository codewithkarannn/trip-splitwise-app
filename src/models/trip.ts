import {AppUser} from './app-user';

export interface Trip {
  id?: string;
  name: string;
  createdBy: string;
  shareCode: string;
  tripDate: Date;
  members: string[];
  createdAt: any;
  isDemo?: boolean;
  demoMembers?: AppUser[];
  demoPlannerSeeded?: boolean;
  budget?: number | null;
}
