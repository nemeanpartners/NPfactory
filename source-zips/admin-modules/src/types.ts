export type OrderStatus = 'pending' | 'preparing' | 'almost_ready' | 'ready' | 'completed' | 'cancelled';

export interface Cafe {
  id: string;
  name: string;
  description: string;
  imageUrl?: string;
  logo?: string;
  ownerUid?: string;
  openingHours?: string;
  prepTime?: string;
  pickupLocation?: string;
  paymentSettings?: string;
  notificationSettings?: string;
  slug?: string;
  accentColor?: string;
  tenantToken?: string;
  rolloutStatus?: 'draft' | 'pending_approval' | 'approved' | 'rejected';
  rolloutAppName?: string;
  rolloutRequestedAt?: any;
  rolloutApprovedAt?: any;
  createdAt: any;
}

export interface MenuItem {
  id: string;
  cafeId: string; // ID of the cafe this item belongs to
  name: string;
  description?: string;
  price: number;
  category: string;
  imageUrl?: string;
  available: boolean;
  deleted?: boolean;
}

export interface OrderItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
}

export interface Order {
  id: string;
  cafeId: string; // Cafe this order was placed at
  cafeName?: string; // Visual name of the cafe for display
  customerUid: string;
  customerName: string;
  customerContact?: string;
  items: OrderItem[];
  totalPrice: number;
  status: OrderStatus;
  estimatedReadyTime?: string;
  estimatedReadyAt?: any;
  createdAt: any;
  updatedAt: any;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName?: string;
  role: 'admin' | 'cafeOwner' | 'staff' | 'customer';
  cafeId?: string; // Assigned cafe identification for staff or owner operators
  assignedCafeId?: string; // Assigned cafe lock for customer portal multi-tenant separation
  createdAt: any;
}

export interface WhiteLabelConfig {
  singleCafeMode: boolean;
  defaultCafeId: string | null;
  appName: string;
  accentColor: 'amber' | 'emerald' | 'rose' | 'slate' | 'violet' | 'indigo' | 'stone';
}

