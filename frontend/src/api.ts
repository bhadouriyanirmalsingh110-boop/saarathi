const BASE = process.env.EXPO_PUBLIC_BACKEND_URL;

async function req<T>(path: string, opts: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}/api${path}`, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API ${res.status}: ${text}`);
  }
  return res.json() as Promise<T>;
}

export type Contact = {
  id: string;
  user_id: string;
  name: string;
  phone: string;
  relation?: string | null;
  is_primary: boolean;
  created_at: string;
};

export type TrackPoint = { lat: number; lng: number; speed?: number; timestamp: string };

export type Ride = {
  id: string;
  user_id: string;
  started_at: string;
  ended_at?: string | null;
  distance_m: number;
  duration_s: number;
  max_speed: number;
  avg_speed: number;
  track: TrackPoint[];
  status: 'active' | 'ended';
  notes?: string | null;
  outcome?: 'safe' | 'sos' | 'crash';
};

export type Settings = {
  user_id: string;
  crash_sensitivity: 'low' | 'medium' | 'high';
  sos_countdown_s: number;
  auto_share_location: boolean;
  guardian_haptics: boolean;
  display_name: string;
  blood_group?: string | null;
  medical_notes?: string | null;
  updated_at: string;
};

export type SosEvent = {
  id: string;
  user_id: string;
  ride_id?: string | null;
  lat?: number | null;
  lng?: number | null;
  trigger: 'manual' | 'crash';
  resolved: boolean;
  created_at: string;
};

export const api = {
  // Contacts
  listContacts: (userId: string) => req<Contact[]>(`/contacts/${userId}`),
  createContact: (body: Partial<Contact> & { user_id: string; name: string; phone: string }) =>
    req<Contact>('/contacts', { method: 'POST', body: JSON.stringify(body) }),
  updateContact: (id: string, body: Partial<Contact>) =>
    req<Contact>(`/contacts/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteContact: (id: string) => req<{ success: boolean }>(`/contacts/${id}`, { method: 'DELETE' }),

  // Rides
  startRide: (userId: string) =>
    req<Ride>('/rides/start', { method: 'POST', body: JSON.stringify({ user_id: userId }) }),
  endRide: (rideId: string, body: Partial<Ride>) =>
    req<Ride>(`/rides/${rideId}/end`, { method: 'POST', body: JSON.stringify(body) }),
  listRides: (userId: string) => req<Ride[]>(`/rides/${userId}`),
  getRide: (rideId: string) => req<Ride>(`/ride/${rideId}`),
  deleteRide: (rideId: string) => req<{ success: boolean }>(`/ride/${rideId}`, { method: 'DELETE' }),

  // Settings
  getSettings: (userId: string) => req<Settings>(`/settings/${userId}`),
  updateSettings: (userId: string, body: Partial<Settings>) =>
    req<Settings>(`/settings/${userId}`, { method: 'PATCH', body: JSON.stringify(body) }),

  // SOS
  createSos: (body: Partial<SosEvent> & { user_id: string; trigger?: 'manual' | 'crash' }) =>
    req<SosEvent>('/sos', { method: 'POST', body: JSON.stringify(body) }),
  listSos: (userId: string) => req<SosEvent[]>(`/sos/${userId}`),
  resolveSos: (id: string) => req<SosEvent>(`/sos/${id}/resolve`, { method: 'POST' }),
};
