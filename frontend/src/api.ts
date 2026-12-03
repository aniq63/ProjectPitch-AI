import type { GenerateRequest, GenerateResponse } from "./types";

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

function extractErrorDetail(data: unknown): string | null {
  if (!data || typeof data !== "object") {
    return null;
  }
  const detail = (data as { detail?: unknown }).detail;
  if (typeof detail === "string") {
    return detail;
  }
  if (Array.isArray(detail) && detail.length > 0) {
    const first = detail[0] as { msg?: unknown };
    if (typeof first?.msg === "string") {
      return first.msg;
    }
  }
  return null;
}

export async function generateProjectDescription(
  payload: GenerateRequest,
): Promise<GenerateResponse> {
  let response: Response;

  try {
    response = await fetch(`${API_BASE}/api/v1/generate-project-description`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(
      "Could not reach the backend. Make sure FastAPI is running on http://127.0.0.1:8000.",
    );
  }

  if (!response.ok) {
    let message = "Something went wrong while generating your entry.";
    try {
      const data: unknown = await response.json();
      message = extractErrorDetail(data) ?? message;
    } catch {
      message = response.statusText || message;
    }
    throw new Error(message);
  }

  return (await response.json()) as GenerateResponse;
}
