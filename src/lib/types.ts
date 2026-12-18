export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface ReadinessResponse {
  status: string;
  checks: {
    database: {
      status: string;
      provider: string;
      pooled: boolean;
      latency_ms?: number;
    };
  };
}

export interface MembershipSummary {
  id: string;
  tenant_id: string;
  tenant_name: string;
  tenant_slug: string;
  role: string;
  all_branches: boolean;
  branch_ids: string[];
  is_active: boolean;
}

export interface TenantMembership {
  id: string;
  tenant_id: string;
  user_id: string;
  user_email: string;
  role: string;
  all_branches: boolean;
  assigned_branch_ids: string[];
  is_active: boolean;
  created_at: string;
}

export interface CurrentUser {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  phone: string;
  is_platform_admin: boolean;
  mfa_enabled: boolean;
  memberships: MembershipSummary[];
}

export interface Branch {
  id: string;
  tenant_id: string;
  name: string;
  code: string;
  city: string;
  state: string;
  is_headquarters: boolean;
  is_active: boolean;
}

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  status: string;
  currency: string;
  timezone: string;
  is_active: boolean;
  created_at: string;
}

export interface Vehicle {
  id: string;
  tenant_id: string;
  branch: string;
  branch_id: string;
  branch_name?: string;
  stock_number: string;
  barcode: string;
  vin: string;
  engine_number?: string;
  make: string;
  model: string;
  trim: string;
  year: number;
  condition: string;
  transmission: string;
  fuel_type: string;
  mileage: number;
  colour: string;
  plate_number?: string;
  key_count?: number;
  location?: string;
  description?: string;
  status: string;
  currency: string;
  purchase_price: string;
  landed_cost: string;
  asking_price: string;
  created_at: string;
}

export interface VehicleStockMovement {
  id: string;
  movement_type: string;
  from_status: string;
  to_status: string;
  performed_by_email: string | null;
  notes: string;
  created_at: string;
}

export interface VehicleBarcodeLookup {
  code: string;
  matched_by: "barcode" | "vin" | "stock_number";
  vehicle: Vehicle;
  images_count: number;
  documents_count: number;
  latest_inspection: {
    id: string;
    status: string;
    overall_condition: string;
    odometer_reading: number;
    recommended_repairs_cost: string;
    inspector_email: string;
    submitted_at: string | null;
    reviewed_at: string | null;
    created_at: string;
  } | null;
  latest_valuation: {
    id: string;
    status: string;
    market_value: string;
    recommended_asking_price: string;
    minimum_selling_price: string;
    created_at: string;
  } | null;
  active_reservation: {
    id: string;
    reference_number: string;
    customer_name: string;
    deposit_paid: string;
    expires_at: string;
  } | null;
  sales_order: {
    id: string;
    order_number: string;
    status: string;
    customer_name: string;
    net_total: string;
    confirmed_at: string | null;
  } | null;
  recent_movements: VehicleStockMovement[];
}

export interface Supplier {
  id: string;
  name: string;
  supplier_type: string;
  contact_name: string;
  email: string;
  phone: string;
  is_active: boolean;
}

export interface AcquisitionCost {
  id: string;
  cost_type: string;
  description: string;
  amount: string;
  incurred_date: string;
  reference: string;
}

export interface Acquisition {
  id: string;
  branch: string;
  supplier: string;
  vehicle: string;
  reference_number: string;
  acquisition_date: string;
  currency: string;
  purchase_price: string;
  total_landed_cost: string;
  status: string;
  notes: string;
  costs: AcquisitionCost[];
}

export interface InspectionItem {
  id: string;
  category: string;
  item_name: string;
  condition_rating: string;
  notes: string;
  estimated_repair_cost: string;
}

export interface Inspection {
  id: string;
  vehicle: string;
  branch_id: string;
  inspector_email: string;
  status: string;
  overall_condition: string;
  odometer_reading: number;
  recommended_repairs_cost: string;
  summary_notes: string;
  items: InspectionItem[];
  created_at: string;
}

export interface Valuation {
  id: string;
  vehicle: string;
  inspection: string | null;
  valued_by_email: string;
  currency: string;
  market_value: string;
  estimated_repair_cost: string;
  recommended_asking_price: string;
  minimum_selling_price: string;
  status: string;
  created_at: string;
}

export interface Customer {
  id: string;
  branch: string;
  customer_type: string;
  reference_code: string;
  full_name: string;
  email: string;
  phone: string;
  city: string;
  state: string;
  is_active: boolean;
}

export interface Lead {
  id: string;
  branch: string;
  customer: string;
  interested_vehicle: string | null;
  source: string;
  status: string;
  budget_min: string;
  budget_max: string;
  notes: string;
  created_at: string;
}

export interface Quotation {
  id: string;
  branch_id: string;
  customer: string;
  vehicle: string;
  quote_number: string;
  currency: string;
  unit_price: string;
  discount_amount: string;
  fees_amount: string;
  total_amount: string;
  valid_until: string;
  status: string;
}

export interface Reservation {
  id: string;
  branch_id: string;
  customer: string;
  vehicle: string;
  reference_number: string;
  currency: string;
  deposit_required: string;
  deposit_paid: string;
  expires_at: string;
  status: string;
}

export interface TradeIn {
  id: string;
  sales_order_id: string;
  make: string;
  model: string;
  year: number;
  vin: string;
  offered_allowance: string;
  status: string;
}

export interface Handover {
  id: string;
  sales_order_id: string;
  odometer_at_handover: number;
  keys_handed_over: number;
  customer_acknowledged: boolean;
  acknowledged_by_name: string;
  handed_over_at: string;
}

export interface SalesOrder {
  id: string;
  branch_id: string;
  customer: string;
  vehicle: string;
  order_number: string;
  currency: string;
  vehicle_price: string;
  discount_amount: string;
  trade_in_allowance: string;
  fees_amount: string;
  net_total: string;
  status: string;
  trade_in?: TradeIn | null;
  handover?: Handover | null;
  created_at: string;
}

export interface Payment {
  id: string;
  branch: string;
  customer: string;
  receipt_number: string;
  payment_method: string;
  payment_date: string;
  currency: string;
  amount: string;
  allocated_amount: string;
  refunded_amount: string;
  status: string;
  journal_entry_id: string | null;
}

export interface ExpenseCategory {
  id: string;
  name: string;
  account: string;
  is_active: boolean;
}

export interface Expense {
  id: string;
  branch: string;
  category: string;
  reference_number: string;
  expense_date: string;
  vendor_name: string;
  description: string;
  payment_method: string;
  currency: string;
  amount: string;
  status: string;
  journal_entry_id: string | null;
}

export interface Account {
  id: string;
  code: string;
  name: string;
  account_type: string;
  normal_balance: string;
  is_system: boolean;
  is_active: boolean;
}

export interface JournalEntry {
  id: string;
  entry_number: string;
  entry_date: string;
  description: string;
  currency: string;
  status: string;
  source_type: string;
  reversed_entry_id: string | null;
  lines: {
    id: string;
    account_code: string;
    account_name: string;
    debit: string;
    credit: string;
  }[];
}

export interface TrialBalance {
  as_of_date: string | null;
  currency: string;
  accounts: {
    account_id: string;
    code: string;
    name: string;
    account_type: string;
    normal_balance: string;
    debit: string;
    credit: string;
    balance: string;
  }[];
  total_debits: string;
  total_credits: string;
  is_balanced: boolean;
}

export interface ProfitAndLoss {
  currency: string;
  revenues: { code: string; name: string; amount: string }[];
  expenses: { code: string; name: string; amount: string }[];
  total_revenue: string;
  total_expenses: string;
  net_profit: string;
}

export interface BalanceSheet {
  currency: string;
  total_assets: string;
  total_liabilities: string;
  total_equity: string;
  total_liabilities_and_equity: string;
  is_balanced: boolean;
}

export interface DealershipOverview {
  tenant: {
    id: string;
    name: string;
    slug: string;
    currency: string;
    timezone: string;
  };
  inventory: {
    total_vehicles: number;
    by_status: Record<string, number>;
    active_stock_count: number;
    total_landed_cost: string;
    total_asking_price: string;
  };
  crm: {
    total_customers: number;
    total_leads: number;
    won_leads: number;
    conversion_rate_pct: number;
  };
  sales: {
    completed_orders: number;
    total_sales_value: string;
  };
  payments: {
    total_collected: string;
    total_refunded: string;
    outstanding_receivables: string;
  };
}

export interface StockAgeingReport {
  currency: string;
  buckets: {
    key: string;
    label: string;
    count: number;
    landed_cost: string;
  }[];
  vehicles: {
    vehicle_id: string;
    stock_number: string;
    vin: string;
    title: string;
    branch: string;
    status: string;
    days_in_stock: number;
    landed_cost: string;
    asking_price: string;
  }[];
}

export interface VehicleMarginsReport {
  currency: string;
  total_revenue: string;
  total_landed_cost: string;
  total_gross_margin: string;
  sales: {
    sales_order_id: string;
    order_number: string;
    stock_number: string;
    vehicle: string;
    branch: string;
    customer: string;
    net_sale_price: string;
    landed_cost: string;
    gross_margin: string;
    margin_pct: number;
  }[];
}

export interface DocumentRecord {
  id: string;
  branch_id: string | null;
  category: string;
  resource_type: string;
  resource_id: string;
  title: string;
  original_filename: string;
  content_type: string;
  file_size_bytes: number;
  object_key: string;
  status: string;
  uploaded_by_email: string;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  channel: string;
  event_type: string;
  subject: string;
  body: string;
  recipient_email: string;
  status: string;
  sent_at: string | null;
  read_at: string | null;
  created_at: string;
}

export interface AuditEvent {
  id: string;
  action: string;
  resource_type: string;
  resource_id: string;
  actor_email: string | null;
  correlation_id: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface VehicleCustomsRecord {
  id?: string;
  vehicle_id: string;
  exists: boolean;
  country_of_origin?: string;
  country_of_export?: string;
  port_of_loading?: string;
  port_of_entry?: string;
  terminal_operator?: string;
  shipping_line?: string;
  vessel_name?: string;
  voyage_number?: string;
  bill_of_lading_number?: string;
  container_number?: string;
  arrival_date?: string | null;
  form_m_number?: string;
  paar_number?: string;
  sgd_number?: string;
  assessment_number?: string;
  assessment_date?: string | null;
  hs_code?: string;
  customs_duty_certificate_number?: string;
  release_order_number?: string;
  clearance_date?: string | null;
  cif_value?: string;
  exchange_rate?: string;
  import_duty_amount?: string;
  surcharge_amount?: string;
  levy_amount?: string;
  ciss_amount?: string;
  etls_amount?: string;
  vat_amount?: string;
  other_charges_amount?: string;
  total_duty_paid?: string;
  duty_payment_reference?: string;
  duty_payment_date?: string | null;
  clearing_agent_name?: string;
  clearing_agent_license?: string;
  verification_status?: "pending" | "verified" | "flagged";
  verification_status_display?: string;
  verified_by_name?: string;
  verified_at?: string | null;
  notes?: string;
}

export interface InvoiceDocumentSummary {
  kind: "invoice" | "receipt";
  kind_label: string;
  object_id: string;
  number: string;
  currency: string;
  issued_at: string;
  status: string;
  total_label: string;
  total: string;
  is_paid: boolean;
  recipient_email: string;
  customer: {
    name: string;
    email: string;
    phone?: string;
  };
  vehicles: {
    id: string;
    title: string;
    stock_number: string;
    customs: {
      exists: boolean;
      status: string;
      status_code: string;
      total_duty_paid?: string;
    };
  }[];
}

export interface DocumentShareLink {
  token: string;
  path: string;
  url: string;
  expires_at: string;
}

export interface DocumentEmailResult {
  notification_id: string;
  status: string;
  recipient_email: string;
  document_number: string;
  share_url: string;
}

export interface PaystackCheckoutResult {
  reference: string;
  authorization_url: string;
  access_code: string;
  amount: string;
  currency: string;
  email: string;
  sales_order_id: string;
  order_number: string;
}


export interface InvoiceRegisterRow {
  id: string;
  sales_order_id: string;
  invoice_number: string;
  order_number: string;
  customer: string;
  issued_at: string;
  due_date: string | null;
  status: "issued" | "void";
  currency: string;
  net_total: string;
  amount_paid: string;
  balance_due: string;
  voided_at: string | null;
  void_reason: string;
}

export interface VehicleCostRecord {
  id: string;
  cost_type: string;
  description: string;
  vendor: string;
  amount: string;
  incurred_date: string;
  reference: string;
  recorded_by_name: string;
  is_void: boolean;
  void_reason: string;
}

export interface VehicleCostSummary {
  currency: string;
  intake_cost: string;
  additional_costs: string;
  total_cost: string;
  by_type: Record<string, string>;
}

export interface VehicleHistoryRecord {
  id: string;
  entry_type: string;
  occurred_on: string;
  description: string;
  odometer: number | null;
  recorded_by_name: string;
}

export interface DocumentChecklistRow {
  vehicle_id: string;
  stock_number: string;
  vin: string;
  description: string;
  status: string;
  branch_name: string;
  present: string[];
  missing: string[];
}

export interface DocumentChecklist {
  required: string[];
  vehicles_checked: number;
  vehicles_incomplete: number;
  results: DocumentChecklistRow[];
}

export interface StockCountSummary {
  expected: number;
  found: number;
  missing: number;
  not_checked: number;
  unexpected_found: number;
}

export interface StockCountLineRow {
  id: string;
  vehicle_id: string;
  stock_number: string;
  vin: string;
  description: string;
  system_status: string;
  system_branch: string;
  expected: boolean;
  result: "pending" | "found" | "missing";
  note: string;
}

export interface StockCountRecord {
  id: string;
  reference_number: string;
  branch_id: string;
  branch_name: string;
  status: "open" | "closed";
  created_at: string;
  closed_at: string | null;
  summary: StockCountSummary;
  lines?: StockCountLineRow[];
}

export interface StockAgingReport {
  as_of: string;
  buckets: Record<string, { count: number; total_cost: string }>;
  results: {
    vehicle_id: string;
    stock_number: string;
    description: string;
    branch_name: string;
    status: string;
    days_in_stock: number;
    bucket: string;
    total_cost: string;
    asking_price: string;
  }[];
}
