# Saarthi — Bike Rider Safety App

## Overview
Saarthi is a premium, safety-focused mobile app for bike riders. It offers Guardian Mode (crash detection), GPS ride tracking, one-tap Emergency SOS, and a family/emergency-contact directory. Dark automotive-inspired UI, no auth in MVP.

## Tech Stack
- Frontend: Expo Router (SDK 54), React Native, react-native-reanimated, react-native-svg
- Sensors: expo-location, expo-sensors (Accelerometer), expo-battery, expo-network
- Native comms: expo-linking (tel:/sms:)
- Backend: FastAPI + Motor (MongoDB), Pydantic
- Storage: MongoDB (contacts, rides, settings, sos_events)

## Features
### Home (Guardian dashboard)
- Guardian Active status card with big switch (turns on accelerometer-based crash detection)
- GPS / Network / Battery status tiles
- Primary "Start Ride" button
- Secondary "Emergency SOS" button
- Family count pill in header

### Active Ride
- Sticky "Guardian Active — Monitoring your journey" banner + End button
- Huge live speed readout (km/h)
- Distance, Duration, Max speed metrics
- GPS point counter
- Fixed red **EMERGENCY SOS** at the bottom

### History
- Total distance & time summary
- List of past rides with status badges: `SAFE RIDE`, `SOS TRIGGERED`, `CRASH DETECTED`
- Tap into ride detail with mini route SVG map + stats

### Family
- CRUD emergency contacts (name, phone, relationship, primary flag)
- Relationship picker chips: Father, Mother, Wife, Husband, Child, Friend, Other
- Call / edit / delete actions per contact
- Primary contact called first in SOS

### SOS
- Countdown overlay (configurable, default 15s) with pulsing red ring
- Auto-fires on countdown end → logs event + opens native SMS composer with map link to primary contact
- "Send now" and "I'm OK, cancel" buttons
- Auto-triggered on accelerometer spike (>3g) when Guardian is on
- After firing: shows "Call {name}" button

### Settings
- Rider profile: display name, blood group, medical notes
- Crash sensitivity (Low / Medium / High)
- SOS countdown (10s / 15s / 20s / 30s)
- Auto-share location toggle
- Haptic feedback toggle
- About section

## API Endpoints (`/api` prefix)
- `GET /` — health
- Contacts: `POST /contacts`, `GET /contacts/{user_id}`, `PATCH /contacts/{id}`, `DELETE /contacts/{id}`
- Rides: `POST /rides/start`, `POST /rides/{id}/end`, `GET /rides/{user_id}` (includes `outcome`), `GET /ride/{id}`, `DELETE /ride/{id}`
- Settings: `GET /settings/{user_id}`, `PATCH /settings/{user_id}` (upsert)
- SOS: `POST /sos`, `GET /sos/{user_id}`, `POST /sos/{id}/resolve`

## Data Model Notes
- `user_id` is device-generated (AsyncStorage), no auth
- `Ride.outcome` computed at read-time from SOS events referencing `ride_id`
- All datetimes stored as ISO8601 UTC strings

## Not Included / Deferred
- Real map (skipped — used stylized SVG mini-map to avoid Google Maps API dependency)
- Third-party integrations (SMS runs via native composer)
- Auth (no login in MVP)
- Background location during app-killed states (requires dev build)

## Env
- Backend: `MONGO_URL`, `DB_NAME`
- Frontend: `EXPO_PUBLIC_BACKEND_URL`
