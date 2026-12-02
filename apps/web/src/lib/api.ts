import type {
  AuditResponse,
  MarketOutlets,
  NextWave,
  Partner,
  PartnerAssignmentResponse,
  PartnerMatchResponse,
  PhotoEvidence,
  PhotoEvidenceResponse,
  PoolPreview,
  Readiness,
  RetailerRequest,
  Workspace,
} from "@/lib/types";

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "/api/v1").replace(/\/$/, "");

export class ReachlineApiError extends Error {
  status: number;
  detail: unknown;
  constructor(message: string, status = 0, detail?: unknown) {
    super(message);
    this.name = "ReachlineApiError";
    this.status = status;
    this.detail = detail;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      cache: "no-store",
      headers: {
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...init?.headers,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Network request failed";
    throw new ReachlineApiError(`Reachline API unavailable. ${message}`);
  }
  const raw = await response.text();
  let payload: unknown = null;
  if (raw) {
    try { payload = JSON.parse(raw); } catch { payload = raw; }
  }
  if (!response.ok) {
    const detail = (payload as { detail?: unknown } | null)?.detail;
    const message = typeof detail === "string"
      ? detail
      : typeof detail === "object" && detail !== null && "message" in detail
        ? String((detail as { message: unknown }).message)
        : typeof detail === "object" && detail !== null
          ? JSON.stringify(detail)
          : `Request failed (${response.status})`;
    throw new ReachlineApiError(message, response.status, detail);
  }
  return payload as T;
}

export const DEMO_LAUNCH_ID = "demo-gino-launch";

export const api = {
  health: () => request<{ status: string; service: string; demo_mode: boolean }>("/health"),
  workspace: (launchId = DEMO_LAUNCH_ID) => request<Workspace>(`/launches/${encodeURIComponent(launchId)}/workspace`),
  readiness: (launchId: string, marketId: string) => request<Readiness>(`/launches/${encodeURIComponent(launchId)}/readiness?market_id=${encodeURIComponent(marketId)}`),
  outlets: (launchId: string, marketId: string) => request<MarketOutlets>(`/launches/${encodeURIComponent(launchId)}/markets/${encodeURIComponent(marketId)}/outlets`),
  partners: (launchId = DEMO_LAUNCH_ID) => request<{ launch_id: string; partners: Partner[]; data_label: string }>(`/launches/${encodeURIComponent(launchId)}/partners`),
  requests: (launchId = DEMO_LAUNCH_ID, marketId?: string) => request<{ launch_id: string; requests: RetailerRequest[]; data_label: string }>(`/retailer/requests?launch_id=${encodeURIComponent(launchId)}${marketId ? `&market_id=${encodeURIComponent(marketId)}` : ""}`),
  createRequest: (payload: { launch_id: string; market_id: string; outlet_id: string; quantity: number; requested_window?: string; note?: string; actor_id?: string }) => request<RetailerRequest>("/retailer/requests", { method: "POST", body: JSON.stringify(payload) }),
  updateRequest: (requestId: string, payload: { status: string; actor_id: string; actor_role: string; reason: string }) => request<RetailerRequest>(`/retailer/requests/${encodeURIComponent(requestId)}/status`, { method: "PATCH", body: JSON.stringify(payload) }),
  poolPreview: (payload: { launch_id: string; request_ids: string[]; individual_delivery_cost_per_drop: number; pooled_route_total_cost: number; actor_id?: string }) => request<PoolPreview>("/demand/pool-preview", { method: "POST", body: JSON.stringify(payload) }),
  nextWave: (launchId: string, marketId: string) => request<NextWave>(`/launches/${encodeURIComponent(launchId)}/markets/${encodeURIComponent(marketId)}/next-wave`),
  audit: (launchId = DEMO_LAUNCH_ID) => request<AuditResponse>(`/launches/${encodeURIComponent(launchId)}/audit`),
  reset: () => request<{ status: string; launch_id: string; data_label: string }>("/demo/reset", { method: "POST" }),
  addStock: (payload: { launch_id: string; outlet_id: string; quantity: number | null; status: "IN_STOCK" | "OUT_OF_STOCK" | "UNKNOWN"; evidence_type: "FIELD_VERIFIED" | "RETAILER_SELF_REPORTED"; actor_id: string; reason: string }) => request<{ observation_id: string; outlet_id: string; market_id: string; readiness: Readiness }>("/evidence/stock", { method: "POST", body: JSON.stringify(payload) }),
  releaseActivation: (launchId: string, marketId: string, actorId = "demo-rtm-manager") => request<{ activation_status: string; approved_by: string; approval_reason: string; input_digest: string; audit_event_id: string }>(`/launches/${encodeURIComponent(launchId)}/markets/${encodeURIComponent(marketId)}/activation-release`, {
    method: "POST",
    body: JSON.stringify({ actor_id: actorId, actor_role: "RTM_MANAGER", reason: "Manager-approved after reviewing the current evidence and readiness calculation." }),
  }),
  photoEvidence: (launchId = DEMO_LAUNCH_ID) => request<PhotoEvidenceResponse>(`/evidence/photos?launch_id=${encodeURIComponent(launchId)}`),
  submitPhotoEvidence: (payload: { launch_id: string; outlet_id: string; actor_id: string; image_data_url: string; retailer_request_id?: string }) => request<{ id: string; outlet_id: string; retailer_request_id: string | null; status: string; submitted_at: string }>("/evidence/photos", { method: "POST", body: JSON.stringify(payload) }),
  reviewPhotoEvidence: (evidenceId: string, payload: { decision: "APPROVE" | "REJECT"; actor_id: string; actor_role: string; reason: string; stock_status: "IN_STOCK" | "OUT_OF_STOCK" | "UNKNOWN"; quantity: number | null }) => request<{ id: string; status: string; readiness_status: string | null }>(`/evidence/photos/${encodeURIComponent(evidenceId)}/review`, { method: "PATCH", body: JSON.stringify(payload) }),
  matchPartners: (payload: { launch_id: string; request_ids: string[] }) =>
    request<PartnerMatchResponse>("/demand/partner-match", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  assignPartner: (payload: {
    launch_id: string;
    request_ids: string[];
    partner_id: string;
    actor_id: string;
    actor_role: string;
  }) =>
    request<PartnerAssignmentResponse>("/demand/partner-assignment", {
      method: "POST",
      body: JSON.stringify(payload),
    }),};
