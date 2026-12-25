// Exact DTOs and enums from PanierLocal_ZADNA_Backend_Reference_v1.pdf (sections 6.3, 9.2–9.14).
// Money and quantities are ALWAYS strings (Decimal on the server).

export type UserRole =
  'CUSTOMER' | 'SUPPLIER' | 'REGIONAL_MGR' | 'LOCAL_MGR' | 'DELIVERY_AGENT' | 'ADMIN';

export type Region = 'NORTH' | 'EAST' | 'WEST' | 'SOUTH';

export type WarehouseType = 'REGIONAL_DC' | 'LOCAL_WILAYA';

export type UnitType = 'UNIT' | 'WEIGHT_KG';

export type ProduceType = 'FRUIT' | 'VEGETABLE' | 'OTHER';

export type InventoryStatus = 'AVAILABLE' | 'LOW_STOCK' | 'OUT_OF_STOCK';

export type AvailabilityStatus = 'IN_STOCK' | 'COMING_SOON' | 'UNAVAILABLE';

export type MovementType =
  | 'SUPPLY_IN'
  | 'TRANSFER_OUT'
  | 'TRANSFER_IN'
  | 'RESERVE'
  | 'RELEASE'
  | 'SALE_OUT'
  | 'ADJUSTMENT'
  | 'EXPIRED_WASTE';

export type ReferenceType = 'ORDER' | 'SUB_ORDER' | 'STOCK_TRANSFER' | 'SUPPLY_REQUEST' | 'MANUAL';

export type OrderStatus =
  'PENDING' | 'CONFIRMED' | 'PREPARING' | 'READY' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'CANCELLED';

export type SubOrderStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'REJECTED'
  | 'PREPARING'
  | 'READY'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export type TransferType = 'RDC_TO_LOCAL' | 'RDC_TO_RDC';

export type TransferStatus =
  'REQUESTED' | 'APPROVED' | 'IN_TRANSIT' | 'RECEIVED' | 'REJECTED' | 'CANCELLED';

export type SupplyStatus =
  'REQUESTED' | 'APPROVED' | 'IN_TRANSIT' | 'RECEIVED' | 'REJECTED' | 'CANCELLED';

export type SupplyOrigin = 'AUTO_REPLENISHMENT' | 'SUPPLIER_PROPOSAL' | 'MANUAL';

export type AlertType = 'LOW_STOCK' | 'OUT_OF_STOCK' | 'ANTIGASPI';

export type PreferredLang = 'fr' | 'ar' | 'FR' | 'AR';

export interface PaginatedResponse<T> {
  items: T[];
  page: number;
  page_size: number;
  total: number;
}

export interface AssignedWarehouseRef {
  id: string;
  code: string;
  name_fr: string;
  type: WarehouseType;
}

export interface SupplierProfile {
  farm_name_fr: string;
  farm_name_ar: string;
  wilaya_code: number;
  address: string;
  description_fr: string;
  description_ar: string;
  logo_url: string | null;
  is_verified: boolean;
}

export interface User {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
  preferred_lang: PreferredLang;
  is_active: boolean;
  is_available: boolean | null;
  assigned_warehouse: AssignedWarehouseRef | null;
  supplier_profile: SupplierProfile | null;
  created_at: string;
  last_login_at: string | null;
}

export interface AuthResponse {
  access_token: string;
  token_type: 'bearer';
  expires_in: number;
  user: User;
}

export interface RegisterSupplierProfileInput {
  farm_name_fr: string;
  farm_name_ar: string;
  wilaya_code: number;
  address: string;
  description_fr: string;
  description_ar: string;
  logo_url: string | null;
}

export interface RegisterRequest {
  full_name: string;
  email: string;
  phone: string;
  password: string;
  role: 'CUSTOMER' | 'SUPPLIER';
  preferred_lang: 'fr' | 'ar';
  supplier_profile: RegisterSupplierProfileInput | null;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface Wilaya {
  code: number;
  name_fr: string;
  name_ar: string;
  region: Region;
  is_served: boolean;
}

export interface Category {
  id: string;
  slug: string;
  name_fr: string;
  name_ar: string;
  parent_id: string | null;
  sort_order: number;
}

export interface ProductCategoryRef {
  id: string;
  slug: string;
  name_fr: string;
  name_ar: string;
}

export interface ProductSupplierRef {
  id: string;
  farm_name_fr: string;
  farm_name_ar: string;
  wilaya_code: number;
}

export interface Product {
  id: string;
  sku: string;
  name_fr: string;
  name_ar: string;
  category: ProductCategoryRef;
  unit_type: UnitType;
  qty_step: string;
  min_order_qty: string;
  base_price_dzd: string;
  effective_price_dzd: string;
  antigaspi_active: boolean;
  antigaspi_discount_pct: string;
  is_in_season: boolean;
  availability: AvailabilityStatus;
  stock_status: InventoryStatus;
  available_qty: string;
  image_url: string | null;
  supplier: ProductSupplierRef;
}

export interface SupplierProduct {
  id: string;
  sku: string;
  name_fr: string;
  name_ar: string;
  description_fr: string;
  description_ar: string;
  category_id: string;
  unit_type: UnitType;
  base_price_dzd: string;
  qty_step: string;
  min_order_qty: string;
  is_fresh: boolean;
  antigaspi_stock_threshold: string;
  seasonal_produce_id: string | null;
  image_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  supplier?: ProductSupplierRef;
}

export type CartItemProblem = 'INSUFFICIENT_STOCK' | 'UNAVAILABLE' | null;

export interface CartItem {
  product: Product;
  quantity: string;
  unit_price: string;
  effective_price_dzd: string;
  line_total: string;
  is_antigaspi: boolean;
  problem: CartItemProblem;
}

export interface Cart {
  id: string;
  wilaya_code: number | null;
  items: CartItem[];
  subtotal_dzd: string;
  discount_total_dzd: string;
  delivery_fee_dzd: string;
  total_dzd: string;
}

export interface PutCartItemRequest {
  product_id: string;
  quantity: string;
  wilaya_code: number;
}

export interface OrderItem {
  product_id: string;
  product_name_fr: string;
  unit_type: UnitType;
  quantity: string;
  unit_price: string;
  discount_pct: string;
  discount_applied: string;
  line_total: string;
  is_antigaspi: boolean;
}

export interface SubOrderSupplierRef {
  id: string;
  farm_name_fr: string;
}

export interface SubOrder {
  id: string;
  sub_order_number: string;
  supplier: SubOrderSupplierRef;
  status: SubOrderStatus;
  subtotal_dzd: string;
  discount_total_dzd: string;
  total_dzd: string;
  confirmed_at: string | null;
  ready_at: string | null;
  delivered_at: string | null;
  rejection_reason: string | null;
  allowed_transitions: SubOrderStatus[];
  items: OrderItem[];
}

export interface DeliveryAgentRef {
  id?: string;
  full_name: string;
  phone: string;
}

export interface Order {
  id: string;
  order_number: string;
  status: OrderStatus;
  subtotal_dzd: string;
  discount_total_dzd: string;
  delivery_fee_dzd: string;
  total_dzd: string;
  payment_method: 'COD';
  delivery_address: string;
  delivery_phone: string;
  customer_note: string | null;
  delivery_code?: string;
  delivery_agent: DeliveryAgentRef | null;
  created_at: string;
  delivered_at: string | null;
  sub_orders: SubOrder[];
}

export interface CreateOrderRequest {
  payment_method: 'COD';
  address_id: string | null;
  delivery_address: string | null;
  delivery_phone: string;
  customer_note: string | null;
}

export interface CreateOrderResponse {
  order: Order;
  sub_orders: SubOrder[];
}

export interface SubOrderTransitionRequest {
  to_status: SubOrderStatus;
  reason?: string | null;
  delivery_code?: string | null;
}

export interface SubOrderTransitionResponse {
  sub_order: SubOrder;
  order_status: OrderStatus;
}

export interface OrderRatingResponse {
  id: string;
  order_id: string;
  stars: number;
  comment: string | null;
  created_at: string;
}

export interface Address {
  id: string;
  label: string;
  wilaya_code: number;
  address: string;
  phone: string;
  is_default: boolean;
  created_at: string;
}

export interface CreateAddressRequest {
  label: string;
  wilaya_code: number;
  address: string;
  phone: string;
  is_default?: boolean;
}

export interface Notification {
  id: string;
  type: string;
  title: string;
  body: string;
  reference_type: ReferenceType;
  reference_id: string;
  is_read: boolean;
  created_at: string;
}

export interface NotificationsResponse extends PaginatedResponse<Notification> {
  unread_count: number;
}

export interface Warehouse {
  id: string;
  code: string;
  name_fr: string;
  name_ar: string;
  type: WarehouseType;
  region: Region;
  wilaya_code: number | null;
  parent_rdc_id: string | null;
  address: string;
  latitude: string;
  longitude: string;
  is_active: boolean;
}

export interface InventoryRow {
  id: string;
  warehouse: { id: string; code: string; name_fr: string };
  product: { id: string; sku: string; name_fr: string; unit_type: UnitType };
  available_qty: string;
  reserved_qty: string;
  incoming_qty: string;
  min_threshold: string;
  reorder_qty: string;
  harvested_at: string | null;
  status: InventoryStatus;
  antigaspi_active: boolean;
  updated_at: string;
}

export interface Alert {
  id: string;
  warehouse_id: string;
  product: { id: string; name_fr: string };
  alert_type: AlertType;
  message: string;
  is_resolved: boolean;
  created_at: string;
  resolved_at: string | null;
}

export interface SupplyDeliveryInfo {
  date: string;
  vehicle: string;
}

export interface SupplyRequest {
  id: string;
  request_number: string;
  origin: SupplyOrigin;
  status: SupplyStatus;
  product: { id: string; name_fr: string; unit_type: UnitType };
  supplier: { id: string; farm_name_fr: string };
  dest_warehouse: { id: string; code: string; name_fr: string };
  qty_requested: string;
  qty_received: string | null;
  quality_approved: boolean | null;
  qa_note: string | null;
  harvested_at: string | null;
  delivery_info: SupplyDeliveryInfo | null;
  quality_photo_url: string | null;
  supplier_invoice_url: string | null;
  created_at: string;
  approved_at: string | null;
  shipped_at: string | null;
  received_at: string | null;
}

export interface TransferItem {
  product: { id: string; name_fr: string };
  qty_requested: string;
  qty_shipped: string | null;
  qty_received: string | null;
}

export interface Transfer {
  id: string;
  transfer_number: string;
  transfer_type: TransferType;
  status: TransferStatus;
  source_warehouse: { id: string; code: string; name_fr: string };
  dest_warehouse: { id: string; code: string; name_fr: string };
  items: TransferItem[];
  estimated_arrival_at: string | null;
  created_at: string;
  approved_at: string | null;
  shipped_at: string | null;
  received_at: string | null;
}

export interface SupplierDashboard {
  sub_orders: Record<SubOrderStatus, number>;
  products_total: number;
  products_active: number;
  revenue_delivered_dzd: string;
  is_verified: boolean;
}

export interface SupplierSubOrderItem {
  id: string;
  sub_order_number: string;
  status: SubOrderStatus;
  created_at: string;
  customer: { full_name: string };
  items: OrderItem[];
  total_dzd: string;
  allowed_transitions: SubOrderStatus[];
}

export interface WarehouseOrder {
  id: string;
  order_number: string;
  status: OrderStatus;
  customer: { full_name: string; phone: string };
  delivery_address: string;
  total_dzd: string;
  delivery_agent: DeliveryAgentRef | null;
  sub_orders: SubOrder[];
}

export interface WarehouseAgent {
  id: string;
  full_name: string;
  phone: string;
  is_available: boolean;
  active_deliveries: number;
}

export interface AssignedDelivery {
  order_id: string;
  order_number: string;
  status: 'READY' | 'OUT_FOR_DELIVERY';
  delivery_address: string;
  customer: { full_name: string; phone: string };
  items_count: number;
  total_dzd: string;
  cod_amount_dzd: string;
  payment_method: 'COD';
}

export interface DeliverySummary {
  assigned: number;
  completed_today: number;
  failed_today: number;
  cod_total_dzd: string;
}

export interface SystemSettings {
  antigaspi_hours: number;
  antigaspi_discount_pct: number;
  delivery_fee_dzd: number;
}

export interface AdminAnalytics {
  orders_by_status: Partial<Record<OrderStatus, number>>;
  revenue_dzd: string;
  antigaspi_discount_total_dzd: string;
  top_products: Array<{ product_id: string; name_fr: string; quantity: string }>;
  low_stock_open_alerts: number;
}

export interface SeasonalImportReport {
  rows_read: number;
  inserted: number;
  updated: number;
  unchanged: number;
  rejected: number;
  linked_products: number;
  rejected_rows: Array<{ line: number; raw: string; reason: string }>;
}

export interface HealthResponse {
  status: 'ok';
}
