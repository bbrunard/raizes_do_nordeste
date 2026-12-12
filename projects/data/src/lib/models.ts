export type Availability = 'available' | 'unavailable' | 'unknown';

export interface Product {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly category: string;
  readonly priceInCents?: number;
  readonly availability: Availability;
  readonly imageUrl?: string;
  readonly modifierGroups?: readonly ProductModifierGroup[];
}

export interface ProductModifierOption {
  readonly id: string;
  readonly name: string;
  readonly additionalPriceInCents: number;
}

export interface ProductModifierGroup {
  readonly id: string;
  readonly name: string;
  readonly required: boolean;
  readonly selection: 'single' | 'multiple';
  readonly maxSelections?: number;
  readonly options: readonly ProductModifierOption[];
}

export interface SelectedProductOption {
  readonly groupId: string;
  readonly groupName: string;
  readonly optionId: string;
  readonly optionName: string;
  readonly additionalPriceInCents: number;
}

export interface CartLine {
  readonly key: string;
  readonly product: Product;
  readonly selectedOptions: readonly SelectedProductOption[];
  readonly note: string;
  readonly quantity: number;
  readonly unitPriceInCents: number;
}

export type OrderStatus =
  | 'awaiting_review'
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'completed'
  | 'cancelled';

export type PaymentStatus = 'processing' | 'inconclusive' | 'approved' | 'declined' | 'refunded';
export type PaymentMethod = 'pix' | 'card';
export type FulfillmentType = 'pickup' | 'delivery';

export interface DeliveryAddress {
  readonly street: string;
  readonly number: string;
  readonly neighborhood: string;
  readonly reference?: string;
}

export interface OrderSummary {
  readonly id: string;
  readonly customerId?: string;
  readonly status: OrderStatus;
  readonly paymentStatus: PaymentStatus;
  readonly paymentMethod?: PaymentMethod;
  readonly fulfillmentType: FulfillmentType;
  readonly storeLocation: StoreLocation;
  readonly deliveryAddress?: DeliveryAddress;
  readonly createdAt: string;
  readonly totalInCents: number;
  /** Amount authorized by the simulated payment flow. */
  readonly paymentAmountInCents?: number;
  readonly customerName?: string;
  readonly customerEmail?: string;
  readonly customerPhone?: string;
  readonly items?: readonly CartLine[];
}

export type RefundStatus = 'none' | 'requested' | 'processing' | 'partial' | 'refunded';
export type SubstitutionStatus = 'pending' | 'accepted' | 'declined';

export interface SubstitutionRequest {
  readonly originalProductName: string;
  readonly suggestedProductName: string;
  readonly priceDifferenceInCents: number;
  readonly reason: string;
  readonly status: SubstitutionStatus;
}

export interface AdminOrder extends OrderSummary {
  readonly refundStatus: RefundStatus;
  readonly refundAmountInCents?: number;
  readonly substitution?: SubstitutionRequest;
}

export interface AuditEvent {
  readonly id: string;
  readonly orderId: string;
  readonly action: string;
  readonly actorRole: AdminRole;
  readonly createdAt: string;
}

export type AdminRole = 'attendant' | 'kitchen' | 'manager' | 'network_admin';

export interface StoreLocation {
  readonly id: string;
  readonly name: string;
  readonly city: string;
  readonly state: string;
  readonly address: string;
  readonly openingHours?: string;
  readonly pickupAvailable: boolean;
  readonly deliveryAvailable: boolean;
  readonly deliveryFeeInCents: number;
  readonly pickupEstimateMinutes: number;
  readonly deliveryEstimateMinutes: number;
}

export type LoyaltyTransactionType = 'credit' | 'debit';

export interface LoyaltyTransaction {
  readonly id: string;
  readonly customerId: string;
  readonly orderId?: string;
  readonly points: number;
  readonly type: LoyaltyTransactionType;
  readonly description: string;
  readonly createdAt: string;
}

export interface LoyaltyAccount {
  readonly customerId: string;
  readonly balance: number;
  readonly transactions: readonly LoyaltyTransaction[];
}
