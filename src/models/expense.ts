export type ExpenseCategory =
  | 'food'
  | 'stay'
  | 'travel'
  | 'fuel'
  | 'activities'
  | 'shopping'
  | 'other';

export type SplitType = 'equal' | 'exact' | 'percentage' | 'shares';

export interface ExpenseSplit {
  userId: string;
  amount: number; // resolved INR amount (2 decimal places)
  value?: number; // raw percentage (0-100) or share weight (e.g., 1, 2, 3)
}

export interface Expense {
  tripId: string;
  id?: string;
  title: string;
  amount: number;
  date: Date;
  paidBy: string;
  members: string[];
  notes?: string;
  createdAt: any;

  settlements?: Settlement[];

  category?: ExpenseCategory;
  splitType?: SplitType;
  splits?: ExpenseSplit[];
}

export interface Settlement {
  userId: string;
  paid: boolean;
  paidAt?: string;   // ISO timestamp when marked as paid
  markedBy?: string; // uid of user who marked it paid/received
}
