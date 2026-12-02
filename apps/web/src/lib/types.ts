export type UserRole = "MANUFACTURER" | "DISTRIBUTOR" | "FIELD" | "RETAILER" | "ANALYST";
export type ReadinessStatus = "READY" | "CONDITIONAL" | "HOLD" | "INSUFFICIENT_EVIDENCE";
export type StockState = "IN_STOCK" | "OUT_OF_STOCK" | "UNKNOWN" | "STALE" | "UNVERIFIED";
export type OrderStatus = "NEW" | "ACCEPTED" | "ALLOCATED" | "DISPATCHED" | "DELIVERED" | "REJECTED";

export interface Readiness {
  launch_id: string;
  market_id: string;
  status: ReadinessStatus;
  target_outlet_count: number;
  verified_in_stock_count: number;
  verified_out_of_stock_count: number;
  fresh_verified_count: number;
  stale_count: number;
  unverified_count: number;
  unknown_count: number;
  evidence_coverage_ratio: number;
  evidence_coverage_percent: number;
  availability_ratio: number | null;
  availability_percent: number | null;
  distributor_stock_qty: number;
  required_stock_qty: number;
  delivery_capacity_outlets: number;
  required_delivery_outlets: number;
  blockers: string[];
  warnings: string[];
  explanation: string;
  policy_version: string;
  calculated_at: string;
  source_label: string;
  outlet_evidence?: OutletEvidence[];
}

export interface OutletEvidence {
  outlet_id: string;
  state: StockState;
  observed_at: string | null;
  evidence_type: string | null;
  source_kind: string | null;
  quantity: number | null;
  reason: string;
}

export interface MarketRow {
  market: {
    id: string;
    name: string;
    description: string;
    latitude: number;
    longitude: number;
    geography_source: string;
    population_estimate: number | null;
  };
  readiness: Readiness;
  activation_status: string;
}

export interface Workspace {
  launch: {
    id: string;
    name: string;
    brand: string;
    product_name: string;
    sku_id: string;
    category: string;
    pack_size: string;
    policy_version: string;
    policy: {
      min_availability_percent: number;
      min_evidence_coverage_percent: number;
      max_evidence_age_hours: number;
    };
  };
  markets: MarketRow[];
  data_label: string;
  source_kinds: string[];
}

export interface Outlet {
  id: string;
  name: string;
  market_id: string;
  channel: string;
  latitude: number;
  longitude: number;
  synthetic: boolean;
  priority_tier: string;
  state: StockState;
  observed_at: string | null;
  evidence_type: string | null;
  quantity: number | null;
  reason: string;
}

export interface MarketOutlets {
  launch_id: string;
  market: MarketRow["market"];
  outlets: Outlet[];
  data_label: string;
}

export interface Partner {
  id: string;
  name: string;
  market_id: string;
  market_name: string;
  sku_id: string;
  available_stock_qty: number;
  required_stock_qty: number;
  delivery_capacity_outlets: number;
  required_delivery_outlets: number;
  assigned_requests: number;
  accepted_requests: number;
  delivered_requests: number;
  rejected_requests: number;
  acceptance_rate_percent: number | null;
  delivery_completion_rate_percent: number | null;
  data_label: string;
}

export interface RetailerRequest {
  id: string;
  launch_id: string;
  market_id: string;
  outlet_id: string;
  sku_id: string;
  quantity: number;
  status: OrderStatus;
  created_at: string;
  partner_id: string | null;
  requested_window: string;
  note: string;
  actor_id: string;
  outlet_name: string;
  partner_name: string | null;
  source_kind: string;
  data_label: string;
}

export interface PoolPreview {
  launch_id: string;
  market_id: string;
  sku_id: string;
  request_ids: string[];
  outlet_count: number;
  total_quantity: number;
  individual_drops: number;
  pooled_drops: number;
  individual_delivery_cost_per_drop: number;
  individual_total_cost: number;
  pooled_route_total_cost: number;
  estimated_saving: number;
  estimated_saving_percent: number | null;
  cost_per_outlet_pooled: number;
  assumption_label: string;
  data_label: string;
}

export interface NextWave {
  launch_id: string;
  market_id: string;
  decision: "SCALE" | "REPAIR" | "REPOSITION" | "PAUSE" | "WAIT_FOR_EVIDENCE";
  explanation: string;
  evidence: string[];
  data_label: string;
}

export interface AuditEvent {
  id: string;
  event_type: string;
  object_type: string;
  object_id: string;
  actor_id: string;
  actor_role: string;
  occurred_at: string;
  reason: string;
  details: Record<string, unknown>;
}

export interface AuditResponse {
  launch_id: string;
  events: AuditEvent[];
  data_label: string;
}

export interface ApiErrorShape {
  detail?: string | { message?: string; blockers?: string[] };
}
export interface PhotoEvidence {
  id: string;
  launch_id: string;
  market_id: string;
  outlet_id: string;
  retailer_request_id: string | null;
  outlet_name: string;
  sku_id: string;
  actor_id: string;
  submitted_at: string;
  image_data_url: string;
  status: "PENDING_REVIEW" | "APPROVED" | "REJECTED";
  reviewed_at: string | null;
  reviewed_by: string | null;
  review_reason: string | null;
  stock_observation_id: string | null;
  data_label: string;
}

export interface PhotoEvidenceResponse {
  launch_id: string;
  items: PhotoEvidence[];
  data_label: string;
}
export interface PartnerMatchCandidate {
  partner_id: string;
  name: string;
  market_id: string;
  sku_id: string;
  available_stock_qty: number;
  required_stock_qty: number;
  delivery_capacity_outlets: number;
  reserved_delivery_outlets: number;
  remaining_delivery_capacity_outlets: number;
  required_delivery_outlets: number;
  stock_threshold_met: boolean;
  capacity_sufficient: boolean;
  eligible: boolean;
  assigned_requests: number;
  accepted_requests: number;
  delivered_requests: number;
  acceptance_rate_percent: number | null;
  delivery_completion_rate_percent: number | null;
  stock_headroom_ratio: number;
  capacity_headroom_ratio: number;
  reasons: string[];
  data_label: string;
  rank: number;
}

export interface PartnerMatchResponse {
  launch_id: string;
  market_id: string;
  sku_id: string;
  request_ids: string[];
  selected_outlet_count: number;
  requested_quantity_cartons: number;
  recommended_partner_id: string | null;
  stock_unit_note: string;
  candidates: PartnerMatchCandidate[];
  data_label: string;
}

export interface PartnerAssignmentResponse {
  launch_id: string;
  market_id: string;
  partner_id: string;
  partner_name: string;
  assigned_request_ids: string[];
  assigned_outlet_count: number;
  assignment_status: "ASSIGNED";
  data_label: string;
}
