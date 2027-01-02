export type Language = 'ta' | 'en';

export type ShopType = string;

export type PaymentMode = 'cash' | 'upi';

export type UserRole = 'super_admin' | 'shop_admin' | 'staff';

export type UserAccountStatus = 'pending_otp' | 'otp_sent' | 'verified';

export type SuperAdminSection = 'shops' | 'staff' | 'presets' | 'upstash';

export type AppTab =
  | 'billing'
  | 'expense'
  | 'ledger'
  | 'personal'
  | 'shop_admin'
  | 'super_admin'
  | 'profile';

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
  sortOrder?: number;
  updatedAt?: number;
}

export interface PersonalExpenseCategory {
  id: string;
  nameTa: string;
  nameEn: string;
  isDefault?: boolean;
  createdAt: number;
}

export interface PersonalExpenseEntry {
  id: string;
  amount: number;
  categoryId: string;
  categoryNameTa: string;
  categoryNameEn: string;
  paymentMode: PaymentMode;
  note: string;
  timestamp: number;
  updatedAt: number;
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

export type ShopIconPreset =
  | 'store'
  | 'utensils'
  | 'coffee'
  | 'soup'
  | 'shopping_bag'
  | 'sprout'
  | 'cake'
  | 'book';

export type MobileAppIconKey =
  | 'default'
  | 'emerald'
  | 'amber'
  | 'indigo'
  | 'rose'
  | 'slate';

export interface ShopProfile {
  shopType: ShopType;
  shopNameTa: string;
  shopNameEn: string;
  defaultPaymentMode: PaymentMode;
  autoSync: boolean;
  logoDataUrl?: string;
  iconPreset?: ShopIconPreset;
  iconColor?: string;
  mobileAppIcon?: MobileAppIconKey;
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

export type DailyTodoPhase = 'open' | 'close';

export interface DailyTodoItem {
  id: string;
  text: string;
  done: boolean;
  phase: DailyTodoPhase;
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

export type ShopGenericKind = 'todo' | 'expense_category' | 'product_category' | 'contact';

export interface ShopGenericRecord {
  id: string;
  kind: ShopGenericKind;
  updatedAt: number;
  data: Record<string, unknown>;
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

export interface FullShopBackupPayload {
  type: 'kadai_kanakku_full_backup';
  version: 2;
  exportedAt: number;
  shopName?: string;
  profile?: ShopProfile;
  products: MenuItem[];
  entries: LedgerEntry[];
  expenseCategories: ExpenseCategory[];
  contacts: ShopContact[];
  dailyTodo: {
    dateKey: string;
    items: DailyTodoItem[];
  };
  genericRecords: ShopGenericRecord[];
}

export type UpstashTableName =
  | 'user_account'
  | 'shop_preset'
  | 'shop_profile'
  | 'menu_item'
  | 'ledger_entry'
  | 'shop_generic'
  | 'other';

export interface UpstashNamespaceMetric {
  name: string;
  vectorCount: number;
  pendingVectorCount: number;
}

export interface UpstashTableMetric {
  table: UpstashTableName;
  labelEn: string;
  labelTa: string;
  prefixPattern: string;
  count: number;
  latestUpdatedAt: number | null;
}

export interface UpstashShopBreakdown {
  shopId: string;
  shopName: string;
  isOrphan: boolean;
  profileCount: number;
  menuItemCount: number;
  ledgerEntryCount: number;
  genericCount: number;
  otherCount: number;
  totalRecords: number;
  latestUpdatedAt: number | null;
}

export interface UpstashOrphanSummary {
  totalCount: number;
  ledgerEntryCount: number;
  menuItemCount: number;
  shopProfileCount: number;
  shopGenericCount: number;
  otherCount: number;
  orphanShopIds: string[];
}

export interface UpstashMetricsResponse {
  ok: boolean;
  configured: boolean;
  host: string | null;
  activeNamespace: string;
  selectedNamespace: string;
  totalVectorCount: number;
  namespaceVectorCount: number;
  pendingVectorCount: number;
  indexSizeBytes: number | null;
  dimension: number;
  embeddingModel: string | null;
  similarityFunction: string | null;
  namespaces: UpstashNamespaceMetric[];
  tables: UpstashTableMetric[];
  shopsBreakdown: UpstashShopBreakdown[];
  orphans: UpstashOrphanSummary;
  scannedCount: number;
  truncated: boolean;
  fetchedAt: number;
}

export interface UpstashInspectedRecord {
  id: string;
  table: UpstashTableName;
  shopId: string | null;
  shopName: string | null;
  isOrphan: boolean;
  summary: string;
  updatedAt: number | null;
  metadata: Record<string, unknown>;
}

export interface UpstashRecordsResponse {
  ok: boolean;
  configured: boolean;
  namespace: string;
  table: UpstashTableName | 'all';
  shopId: string | null;
  orphanOnly: boolean;
  q: string;
  records: UpstashInspectedRecord[];
  nextCursor: string | null;
  hasMore: boolean;
  scannedCount: number;
  fetchedAt: number;
}

export interface UpstashOrphanDeleteResponse {
  ok: boolean;
  namespace: string;
  scope: 'ledger_only' | 'all_orphans';
  shopId: string | null;
  deletedCount: number;
  deletedByTable: {
    ledger_entry: number;
    menu_item: number;
    shop_profile: number;
    shop_generic: number;
    other: number;
  };
  truncated: boolean;
}



