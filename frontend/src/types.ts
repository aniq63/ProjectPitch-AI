export type View = "landing" | "workspace";

export interface GenerateRequest {
  project_name: string;
  job_role: string;
  github_url?: string | null;
  website_url?: string | null;
  project_notes?: string | null;
}

export interface GenerateResponse {
  project_name: string;
  description: string;
  feedback: string;
}
