export type Language = 'ta' | 'en';

export type ShopType = string;

export type PaymentMode = 'cash' | 'upi';

export type UserRole = 'super_admin' | 'shop_admin' | 'staff';

export type UserAccountStatus = 'pending_otp' | 'otp_sent' | 'verified';

export type SuperAdminSection = 'shops' | 'staff' | 'presets';

export type AppTab = 'billing' | 'expense' | 'ledger' | 'shop_admin' | 'super_admin' | 'profile';

export interface ProductCategory {
  id: string;
  nameTa: string;
  nameEn: string;
}

export interface MenuItem {
  id: string;
  nameTa: string;
  nameEn: string;
  price: number;
  category: string;
  active: boolean;
  sortOrder: number;
  updatedAt: number;
}

export interface ExpenseCategory {
  id: string;
  nameTa: string;
  nameEn: string;
}

export interface BillLineItem {
  itemId: string;
  nameTa: string;
  nameEn: string;
  unitPrice: number;
  qty: number;
}

export interface LedgerEntry {
  id: string;
  type: 'income' | 'expense';
  source: 'bill' | 'quick_income' | 'expense';
  amount: number;
  paymentMode: PaymentMode;
  categoryId: string;
  categoryNameTa: string;
  categoryNameEn: string;
  items?: BillLineItem[];
  note: string;
  timestamp: number;
  updatedAt: number;
}

export interface ShopProfile {
  shopType: ShopType;
  shopNameTa: string;
  shopNameEn: string;
  defaultPaymentMode: PaymentMode;
  autoSync: boolean;
  updatedAt: number;
}

export interface ShopPresetTemplate {
  type: ShopType;
  labelTa: string;
  labelEn: string;
  subtitleTa: string;
  subtitleEn: string;
  defaultShopNameTa: string;
  defaultShopNameEn: string;
  categories: ProductCategory[];
  products: Omit<MenuItem, 'active' | 'sortOrder' | 'updatedAt'>[];
  expenseCategories: ExpenseCategory[];
  isBuiltIn?: boolean;
  updatedAt?: number;
}

export interface SyncStatusInfo {
  configured: boolean;
  namespace: string;
  vectorCount: number;
  dimension: number;
  embeddingModel: string | null;
  similarityFunction: string | null;
  error?: string;
}

export interface AuthSystemStatus {
  superAdminConfigured: boolean;
}

export interface UserAccount {
  id: string;
  role: UserRole;
  shopId: string;
  shopName: string;
  shopType: ShopType | string;
  name: string;
  email: string;
  status: UserAccountStatus;
  mustChangePassword?: boolean;
  createdAt: number;
  otpSetAt: number | null;
  otpExpiresAt: number | null;
  otpPurpose?: 'verify' | 'reset' | null;
  passwordResetRequestedAt?: number | null;
  verifiedAt: number | null;
}

export interface DailyTodoItem {
  id: string;
  text: string;
  done: boolean;
  createdAt: number;
}

export type ContactCategory =
  | 'supplier'
  | 'delivery'
  | 'service'
  | 'staff'
  | 'customer'
  | 'other';

export interface ShopContact {
  id: string;
  name: string;
  phone: string;
  altPhone?: string;
  category: ContactCategory;
  note: string;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface NonCloudBackupPayload {
  type: 'kadai_kanakku_local_backup';
  version: 1;
  exportedAt: number;
  shopName?: string;
  contacts: ShopContact[];
  dailyTodo: {
    dateKey: string;
    items: DailyTodoItem[];
  };
}


