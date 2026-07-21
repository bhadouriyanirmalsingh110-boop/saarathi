"""Saarthi backend API tests - covers contacts, rides, settings, sos and outcome computation."""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL") or "https://app-dev-hub-2507.preview.emergentagent.com"
BASE_URL = BASE_URL.rstrip("/")


@pytest.fixture(scope="module")
def user_id():
    return f"TEST_user_{uuid.uuid4().hex[:8]}"


@pytest.fixture(scope="module")
def s():
    sess = requests.Session()
    sess.headers.update({"Content-Type": "application/json"})
    return sess


# ---------- Root ----------

def test_root(s):
    r = s.get(f"{BASE_URL}/api/")
    assert r.status_code == 200
    data = r.json()
    assert data["message"] == "Saarthi API is live"


# ---------- Contacts ----------

class TestContacts:
    def test_create_list_update_primary_delete(self, s, user_id):
        # Create c1 primary
        r = s.post(f"{BASE_URL}/api/contacts", json={
            "user_id": user_id, "name": "TEST_Father", "phone": "+911111111111",
            "relation": "Father", "is_primary": True
        })
        assert r.status_code == 200, r.text
        c1 = r.json()
        assert c1["is_primary"] is True
        assert "_id" not in c1

        # Create c2 primary -> should unset c1
        r = s.post(f"{BASE_URL}/api/contacts", json={
            "user_id": user_id, "name": "TEST_Mother", "phone": "+912222222222",
            "relation": "Mother", "is_primary": True
        })
        assert r.status_code == 200
        c2 = r.json()

        # List (should have 2, only c2 primary, no _id)
        r = s.get(f"{BASE_URL}/api/contacts/{user_id}")
        assert r.status_code == 200
        arr = r.json()
        assert len(arr) == 2
        for c in arr:
            assert "_id" not in c
        primaries = [c for c in arr if c["is_primary"]]
        assert len(primaries) == 1
        assert primaries[0]["id"] == c2["id"]

        # Patch c1 name
        r = s.patch(f"{BASE_URL}/api/contacts/{c1['id']}", json={"name": "TEST_Papa"})
        assert r.status_code == 200
        assert r.json()["name"] == "TEST_Papa"

        # Set c1 as primary via patch, should unset c2
        r = s.patch(f"{BASE_URL}/api/contacts/{c1['id']}", json={"is_primary": True})
        assert r.status_code == 200
        arr = s.get(f"{BASE_URL}/api/contacts/{user_id}").json()
        primaries = [c for c in arr if c["is_primary"]]
        assert len(primaries) == 1 and primaries[0]["id"] == c1["id"]

        # Delete both
        assert s.delete(f"{BASE_URL}/api/contacts/{c1['id']}").status_code == 200
        assert s.delete(f"{BASE_URL}/api/contacts/{c2['id']}").status_code == 200
        assert len(s.get(f"{BASE_URL}/api/contacts/{user_id}").json()) == 0

    def test_delete_nonexistent(self, s):
        r = s.delete(f"{BASE_URL}/api/contacts/nonexistent-xyz")
        assert r.status_code == 404


# ---------- Settings ----------

class TestSettings:
    def test_auto_create_and_update(self, s):
        uid = f"TEST_settings_{uuid.uuid4().hex[:8]}"
        r = s.get(f"{BASE_URL}/api/settings/{uid}")
        assert r.status_code == 200
        data = r.json()
        assert data["user_id"] == uid
        assert data["crash_sensitivity"] == "medium"
        assert data["sos_countdown_s"] == 15

        # Patch
        r = s.patch(f"{BASE_URL}/api/settings/{uid}", json={
            "crash_sensitivity": "high", "sos_countdown_s": 20, "display_name": "TEST_Rider"
        })
        assert r.status_code == 200
        d = r.json()
        assert d["crash_sensitivity"] == "high"
        assert d["sos_countdown_s"] == 20
        assert d["display_name"] == "TEST_Rider"

        # Upsert PATCH for new user
        uid2 = f"TEST_settings_{uuid.uuid4().hex[:8]}"
        r = s.patch(f"{BASE_URL}/api/settings/{uid2}", json={"display_name": "TEST_NewOne"})
        assert r.status_code == 200
        assert r.json()["display_name"] == "TEST_NewOne"


# ---------- Rides ----------

class TestRides:
    def test_start_end_ride_and_outcome_safe(self, s, user_id):
        r = s.post(f"{BASE_URL}/api/rides/start", json={"user_id": user_id})
        assert r.status_code == 200
        ride = r.json()
        assert ride["status"] == "active"
        assert "_id" not in ride
        rid = ride["id"]

        # End ride
        r = s.post(f"{BASE_URL}/api/rides/{rid}/end", json={
            "distance_m": 1234.5, "duration_s": 300.0,
            "max_speed": 15.0, "avg_speed": 4.0,
            "track": [
                {"lat": 12.9, "lng": 77.5, "speed": 5.0, "timestamp": "2026-01-01T00:00:00Z"},
                {"lat": 12.91, "lng": 77.51, "speed": 6.0, "timestamp": "2026-01-01T00:01:00Z"},
            ]
        })
        assert r.status_code == 200
        ended = r.json()
        assert ended["status"] == "ended"
        assert ended["distance_m"] == 1234.5
        assert ended["ended_at"]

        # GET ride
        r = s.get(f"{BASE_URL}/api/ride/{rid}")
        assert r.status_code == 200
        assert r.json()["status"] == "ended"

        # List rides - should be safe outcome
        r = s.get(f"{BASE_URL}/api/rides/{user_id}")
        assert r.status_code == 200
        rides = r.json()
        found = [x for x in rides if x["id"] == rid]
        assert len(found) == 1
        assert found[0]["outcome"] == "safe"
        for x in rides:
            assert "_id" not in x

    def test_outcome_sos_and_crash(self, s):
        uid = f"TEST_outcome_{uuid.uuid4().hex[:8]}"
        # Create ride1 and add manual SOS
        r1 = s.post(f"{BASE_URL}/api/rides/start", json={"user_id": uid}).json()
        s.post(f"{BASE_URL}/api/rides/{r1['id']}/end", json={})
        s.post(f"{BASE_URL}/api/sos", json={"user_id": uid, "ride_id": r1["id"], "trigger": "manual"})

        # Create ride2 with crash SOS
        r2 = s.post(f"{BASE_URL}/api/rides/start", json={"user_id": uid}).json()
        s.post(f"{BASE_URL}/api/rides/{r2['id']}/end", json={})
        s.post(f"{BASE_URL}/api/sos", json={"user_id": uid, "ride_id": r2["id"], "trigger": "crash"})

        # Create ride3 with both -> crash wins
        r3 = s.post(f"{BASE_URL}/api/rides/start", json={"user_id": uid}).json()
        s.post(f"{BASE_URL}/api/rides/{r3['id']}/end", json={})
        s.post(f"{BASE_URL}/api/sos", json={"user_id": uid, "ride_id": r3["id"], "trigger": "manual"})
        s.post(f"{BASE_URL}/api/sos", json={"user_id": uid, "ride_id": r3["id"], "trigger": "crash"})

        rides = s.get(f"{BASE_URL}/api/rides/{uid}").json()
        by_id = {r["id"]: r for r in rides}
        assert by_id[r1["id"]]["outcome"] == "sos"
        assert by_id[r2["id"]]["outcome"] == "crash"
        assert by_id[r3["id"]]["outcome"] == "crash"

    def test_list_rides_empty_user_returns_empty_array(self, s):
        # N+1 fix: empty user should return [] (not 500)
        uid = f"TEST_empty_{uuid.uuid4().hex[:8]}"
        r = s.get(f"{BASE_URL}/api/rides/{uid}")
        assert r.status_code == 200
        assert r.json() == []

    def test_end_nonexistent_ride(self, s):
        r = s.post(f"{BASE_URL}/api/rides/nonexistent-xyz/end", json={})
        assert r.status_code == 404

    def test_get_nonexistent_ride(self, s):
        r = s.get(f"{BASE_URL}/api/ride/nonexistent-xyz")
        assert r.status_code == 404


# ---------- SOS ----------

class TestSos:
    def test_create_list_resolve(self, s):
        uid = f"TEST_sos_{uuid.uuid4().hex[:8]}"
        r = s.post(f"{BASE_URL}/api/sos", json={
            "user_id": uid, "trigger": "manual", "lat": 12.9, "lng": 77.5
        })
        assert r.status_code == 200
        ev = r.json()
        assert ev["trigger"] == "manual"
        assert ev["resolved"] is False
        assert "_id" not in ev

        r = s.get(f"{BASE_URL}/api/sos/{uid}")
        assert r.status_code == 200
        arr = r.json()
        assert len(arr) == 1

        r = s.post(f"{BASE_URL}/api/sos/{ev['id']}/resolve")
        assert r.status_code == 200
        assert r.json()["resolved"] is True

    def test_resolve_nonexistent(self, s):
        r = s.post(f"{BASE_URL}/api/sos/nonexistent-xyz/resolve")
        assert r.status_code == 404
