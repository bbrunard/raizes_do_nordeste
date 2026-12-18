export type Availability = 'available' | 'unavailable' | 'unknown';

export interface ProductLocationOverride {
  readonly availability?: Availability;
  readonly priceInCents?: number;
}

export interface Product {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly category: string;
  readonly priceInCents?: number;
  readonly availability: Availability;
  readonly imageUrl?: string;
  readonly modifierGroups?: readonly ProductModifierGroup[];
  readonly locationOverrides?: Readonly<Record<string, ProductLocationOverride>>;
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
  'awaiting_review' | 'confirmed' | 'preparing' | 'ready' | 'completed' | 'cancelled';

export type PaymentStatus = 'processing' | 'inconclusive' | 'approved' | 'declined' | 'refunded';
export type OrderOrigin = 'customer' | 'admin_demo';
export type PaymentMethod = 'pix' | 'card';
export type FulfillmentType = 'pickup' | 'delivery';

export interface DeliveryAddress {
  readonly street: string;
  readonly number: string;
  readonly neighborhood: string;
  readonly reference?: string;
}

export interface OrderFeedback {
  readonly rating: 1 | 2 | 3 | 4 | 5;
  readonly kind: 'evaluation' | 'complaint';
  readonly comment: string;
  readonly createdAt: string;
}

export interface OrderSummary {
  readonly id: string;
  readonly revision: number;
  readonly origin: OrderOrigin;
  readonly customerId?: string;
  readonly status: OrderStatus;
  readonly paymentStatus: PaymentStatus;
  readonly paymentMethod?: PaymentMethod;
  readonly fulfillmentType: FulfillmentType;
  readonly storeLocation: StoreLocation;
  readonly deliveryAddress?: DeliveryAddress;
  readonly createdAt: string;
  readonly subtotalInCents?: number;
  readonly deliveryFeeInCents?: number;
  readonly discountInCents?: number;
  readonly promotionCode?: string;
  readonly totalInCents: number;
  readonly paymentAmountInCents?: number;
  readonly customerName?: string;
  readonly customerEmail?: string;
  readonly customerPhone?: string;
  readonly items?: readonly CartLine[];
  readonly refundStatus: RefundStatus;
  readonly refundAmountInCents?: number;
  readonly refundRequestedAmountInCents?: number;
  readonly substitution?: SubstitutionRequest;
  readonly cancellationRequested?: boolean;
  readonly cancellationReason?: string;
  readonly cancelledBy?: 'customer' | AdminRole;
  readonly needsRefundOnApproval?: boolean;
  readonly feedback?: OrderFeedback;
}

export type RefundStatus = 'none' | 'requested' | 'processing' | 'partial' | 'refunded';
export type SubstitutionStatus = 'pending' | 'accepted' | 'declined';
export type SubstitutionKind = 'replace' | 'add_product' | 'add_modifiers';

export interface CustomerSubstitutionProposal {
  readonly kind: SubstitutionKind;
  readonly originalItemKey?: string;
  readonly productId?: string;
  readonly selectedOptionIds?: readonly string[];
  readonly quantity?: number;
  readonly reason?: string;
}

export interface SubstitutionRequest {
  readonly kind?: SubstitutionKind;
  readonly originalProductName: string;
  readonly originalItemKey?: string;
  readonly originalQuantity?: number;
  readonly suggestedProductName: string;
  readonly suggestedProduct?: Product;
  readonly selectedOptions?: readonly SelectedProductOption[];
  readonly priceDifferenceInCents: number;
  readonly reason: string;
  readonly status: SubstitutionStatus;
  readonly complementaryChargeSimulated?: boolean;
  readonly complementaryChargeAmountInCents?: number;
}

export type AdminOrder = OrderSummary;

export type AuditOperationType =
  | 'order_review'
  | 'kitchen_progress'
  | 'pickup_confirmation'
  | 'cancellation'
  | 'refund'
  | 'substitution'
  | 'catalog'
  | 'location'
  | 'payment_resolution';

export interface AuditEvent {
  readonly id: string;
  readonly orderId: string;
  readonly action: string;
  readonly actorRole: AdminRole;
  readonly actorName?: string;
  readonly operationType?: AuditOperationType;
  readonly context?: string;
  readonly createdAt: string;
}

export type AdminRole = 'attendant' | 'kitchen' | 'manager' | 'network_admin';

export type AdminPermission =
  | 'view_overview'
  | 'view_orders'
  | 'view_revenue'
  | 'confirm_order'
  | 'confirm_pickup'
  | 'advance_kitchen'
  | 'manage_substitutions'
  | 'cancel_order'
  | 'manage_refunds'
  | 'manage_catalog'
  | 'manage_locations'
  | 'manage_users'
  | 'view_audit';

export interface StoreLocation {
  readonly id: string;
  readonly name: string;
  readonly city: string;
  readonly state: string;
  readonly address: string;
  readonly openingHours?: string;
  readonly active?: boolean;
  readonly pickupAvailable: boolean;
  readonly deliveryAvailable: boolean;
  readonly deliveryFeeInCents: number;
  readonly pickupEstimateMinutes: number;
  readonly deliveryEstimateMinutes: number;
}

export interface Promotion {
  readonly id: string;
  readonly code: string;
  readonly title: string;
  readonly description: string;
  readonly discountType: 'percentage' | 'fixed_cents';
  readonly discountValue: number;
  readonly minSubtotalInCents: number;
  readonly validUntil: string;
  readonly active: boolean;
  readonly applicableCategories?: readonly string[];
  readonly locationIds?: readonly string[];
}

export interface PromotionEvaluation {
  readonly valid: boolean;
  readonly promotion?: Promotion;
  readonly discountInCents: number;
  readonly reason?: string;
}

export interface CustomerAccount {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly phone: string;
  readonly createdAt: string;
  readonly isDemo: true;
}

export interface PrivacyPreferences {
  readonly personalization: boolean;
  readonly marketing: boolean;
  readonly updatedAt: string;
}

export interface LgpdRequest {
  readonly id: string;
  readonly customerId: string;
  readonly type: 'access_export' | 'deletion';
  readonly status: 'registered_demo';
  readonly note: string;
  readonly createdAt: string;
}

export interface LoyaltyReward {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly pointsCost: number;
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
