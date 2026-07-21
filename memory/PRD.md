# Saarthi — Bike Rider Safety App

## Overview
Saarthi is a premium, safety-focused mobile app for bike riders. Automotive-inspired dark UI, calm and trustworthy, communicates safety before technology. Guardian auto-activates on Start Ride — no manual toggle. No auth in MVP.

## Tech Stack
- Frontend: Expo Router (SDK 54), React Native, react-native-reanimated, react-native-svg
- Sensors: expo-location, expo-sensors (Accelerometer), expo-battery, expo-network
- Native comms: expo-linking (tel:/sms:)
- Backend: FastAPI + Motor (MongoDB), Pydantic
- Storage: MongoDB (contacts, rides, settings, sos_events)

## Features

### Home
- **Status card** (large rounded, high contrast):
  - Idle: `STATUS · Ready · Press Start Ride to activate Guardian.`
  - Ride in progress (detected via backend active ride): `Guardian Active · Monitoring your journey` with soft green glow animation
- **Status tiles**:
  - GPS: Off · Searching... · Connected · Weak Signal
  - Network: Connected · Weak · Offline
  - Battery: percentage
- **Low battery banner** (yellow) when battery < 20% and not charging
- **Start Ride** – largest green primary button; activates Guardian on press
- **Emergency SOS** – secondary red button with **3-second hold-to-activate** (progress bar + haptic)
- Fade-in on mount, soft press animation

### Active Ride
- Sticky top banner: `Guardian Active · Monitoring your journey` (pulsing green dot)
- Big Current Speed (km/h)
- Duration + Distance metrics
- Current GPS status chip (Searching/Connected/Weak)
- Bottom: Emergency SOS (hold 3s) + End Ride

### History
- Summary cards: total distance, total time
- Ride list with:
  - Status badge with colored dot: **Safe Ride** (green), **SOS Triggered** (orange), **Crash Detected** (red)
  - Date and Time (separate)
  - Distance and Duration icons + values

### Family
- CRUD emergency contacts with primary flag
- Relationship chip picker: Father, Mother, Wife, Husband, Child, Brother, Sister, Friend, Other
- Call / edit / delete actions per contact

### SOS (overlay)
- Configurable countdown ring (default 15s), pulsing red
- Auto-fires on countdown: logs SOS event + opens native SMS composer with map link to primary contact
- Auto-triggered on accelerometer spike (>3g) during a ride
- Buttons: Send now, Cancel, Call {primary}

### Settings (grouped)
- **Guardian Mode** – display name, blood group, medical notes, auto-share location, haptics
- **Crash Sensitivity** – Low / Medium / High + SOS countdown (10/15/20/30s)
- **Emergency Contacts** – link to Family tab, shows count + primary
- **Permissions** – Location status (Enable/Granted), Motion & Sensors row, Open system settings
- **About Saarthi** – version, "how it works" summary

## API Endpoints (`/api` prefix)
- `GET /` — health
- Contacts: `POST /contacts`, `GET /contacts/{user_id}`, `PATCH /contacts/{id}`, `DELETE /contacts/{id}`
- Rides: `POST /rides/start`, `POST /rides/{id}/end`, `GET /rides/{user_id}` (includes computed `outcome`), `GET /ride/{id}`, `DELETE /ride/{id}`
- Settings: `GET /settings/{user_id}`, `PATCH /settings/{user_id}` (upsert)
- SOS: `POST /sos`, `GET /sos/{user_id}`, `POST /sos/{id}/resolve`

## Data Model
- `user_id` – device-generated (AsyncStorage), no auth
- `Ride.outcome` – computed at read time: `safe` | `sos` | `crash` (crash > sos > safe)
- All datetimes stored as ISO8601 UTC strings

## Design
- True black (#000) backgrounds, charcoal cards (#121212)
- Emerald green (#10B981) for safe/active, red (#EF4444) for emergency, amber (#F59E0B) for warnings
- Off-white text (#E1E1E1) — no pure white to reduce halation
- Large rounded corners, minimal typography, high contrast, no unnecessary graphics
- Fade transitions, soft press scale, subtle glow on Guardian active

## Not Included / Deferred
- Real map (uses stylized SVG polyline in ride detail)
- Auth (no login in MVP)
- Background location during app-killed states (requires dev build)

## Env
- Backend: `MONGO_URL`, `DB_NAME`
- Frontend: `EXPO_PUBLIC_BACKEND_URL`
