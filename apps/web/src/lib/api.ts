const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

export function getAuthToken(): string | null {
  return localStorage.getItem('cinephile_token');
}

export function setAuthToken(token: string | null) {
  if (token) localStorage.setItem('cinephile_token', token);
  else localStorage.removeItem('cinephile_token');
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export interface Tracker {
  id: string;
  movie_title: string;
  movie_poster_url?: string | null;
  city_name: string;
  all_theatres: boolean;
  theatres: string[];
  screen_preference?: string | null;
  start_date: string;
  end_date: string;
  time_preference_type: 'any' | 'specific' | 'range' | 'slot';
  specific_time?: string | null;
  time_range_start?: string | null;
  time_range_end?: string | null;
  time_slots: string[];
  preferred_language?: string | null;
  preferred_format?: string | null;
  ticket_quantity: number;
  platforms: string[];
  notify_telegram: boolean;
  notify_dashboard: boolean;
  status: 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'ERROR';
  last_checked_at?: string | null;
  next_check_at?: string | null;
  matching_shows_count: number;
}

export interface ShowRecord {
  id: string;
  show_identity_key: string;
  movie_name: string;
  platform_slug: string;
  city_name: string;
  theatre_name: string;
  screen_name?: string | null;
  show_date: string;
  show_time: string;
  language: string;
  format: string;
  booking_status: string;
  seats_available?: number | null;
  price_inr?: number | null;
  official_booking_url?: string | null;
  source_name: string;
  is_demo: boolean;
  last_checked_at: string;
}

export interface ProviderHealth {
  provider_slug: string;
  display_name: string;
  is_enabled: boolean;
  auth_configured: boolean;
  health_status: 'HEALTHY' | 'DEGRADED' | 'UNAVAILABLE' | 'DISABLED';
  last_success_at?: string | null;
  last_error_at?: string | null;
  last_error_message?: string | null;
  rate_limit_rpm?: number | null;
  consecutive_failures: number;
}
