from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
import uuid
from datetime import datetime, timezone


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI(title="Saarthi API")
api_router = APIRouter(prefix="/api")


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


# ---------- Models ----------

class EmergencyContact(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    name: str
    phone: str
    relation: Optional[str] = None
    is_primary: bool = False
    created_at: str = Field(default_factory=utc_now_iso)


class EmergencyContactCreate(BaseModel):
    user_id: str
    name: str
    phone: str
    relation: Optional[str] = None
    is_primary: bool = False


class EmergencyContactUpdate(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    relation: Optional[str] = None
    is_primary: Optional[bool] = None


class TrackPoint(BaseModel):
    lat: float
    lng: float
    speed: Optional[float] = 0.0  # m/s
    timestamp: str = Field(default_factory=utc_now_iso)


class Ride(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    started_at: str = Field(default_factory=utc_now_iso)
    ended_at: Optional[str] = None
    distance_m: float = 0.0
    duration_s: float = 0.0
    max_speed: float = 0.0
    avg_speed: float = 0.0
    track: List[TrackPoint] = []
    status: str = "active"  # active | ended
    notes: Optional[str] = None


class RideCreate(BaseModel):
    user_id: str


class RideEnd(BaseModel):
    ended_at: Optional[str] = None
    distance_m: float = 0.0
    duration_s: float = 0.0
    max_speed: float = 0.0
    avg_speed: float = 0.0
    track: List[TrackPoint] = []


class Settings(BaseModel):
    user_id: str
    crash_sensitivity: str = "medium"  # low | medium | high
    sos_countdown_s: int = 15
    auto_share_location: bool = True
    guardian_haptics: bool = True
    display_name: str = "Rider"
    blood_group: Optional[str] = None
    medical_notes: Optional[str] = None
    updated_at: str = Field(default_factory=utc_now_iso)


class SettingsUpdate(BaseModel):
    crash_sensitivity: Optional[str] = None
    sos_countdown_s: Optional[int] = None
    auto_share_location: Optional[bool] = None
    guardian_haptics: Optional[bool] = None
    display_name: Optional[str] = None
    blood_group: Optional[str] = None
    medical_notes: Optional[str] = None


class SosEvent(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    ride_id: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None
    trigger: str = "manual"  # manual | crash
    resolved: bool = False
    created_at: str = Field(default_factory=utc_now_iso)


class SosEventCreate(BaseModel):
    user_id: str
    ride_id: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None
    trigger: str = "manual"


# ---------- Helpers ----------

def _clean(doc: dict) -> dict:
    if doc and "_id" in doc:
        doc.pop("_id", None)
    return doc


# ---------- Routes ----------

@api_router.get("/")
async def root():
    return {"message": "Saarthi API is live", "version": "1.0.0"}


# Emergency Contacts
@api_router.post("/contacts", response_model=EmergencyContact)
async def create_contact(payload: EmergencyContactCreate):
    contact = EmergencyContact(**payload.dict())
    await db.contacts.insert_one(contact.dict())
    if contact.is_primary:
        await db.contacts.update_many(
            {"user_id": contact.user_id, "id": {"$ne": contact.id}},
            {"$set": {"is_primary": False}},
        )
    return contact


@api_router.get("/contacts/{user_id}", response_model=List[EmergencyContact])
async def list_contacts(user_id: str):
    docs = await db.contacts.find({"user_id": user_id}, {"_id": 0}).to_list(500)
    return [EmergencyContact(**d) for d in docs]


@api_router.patch("/contacts/{contact_id}", response_model=EmergencyContact)
async def update_contact(contact_id: str, payload: EmergencyContactUpdate):
    update = {k: v for k, v in payload.dict().items() if v is not None}
    if not update:
        raise HTTPException(400, "Nothing to update")
    doc = await db.contacts.find_one_and_update(
        {"id": contact_id}, {"$set": update}, return_document=True
    )
    if not doc:
        raise HTTPException(404, "Contact not found")
    _clean(doc)
    if update.get("is_primary"):
        await db.contacts.update_many(
            {"user_id": doc["user_id"], "id": {"$ne": contact_id}},
            {"$set": {"is_primary": False}},
        )
    return EmergencyContact(**doc)


@api_router.delete("/contacts/{contact_id}")
async def delete_contact(contact_id: str):
    result = await db.contacts.delete_one({"id": contact_id})
    if result.deleted_count == 0:
        raise HTTPException(404, "Contact not found")
    return {"success": True}


# Rides
@api_router.post("/rides/start", response_model=Ride)
async def start_ride(payload: RideCreate):
    ride = Ride(user_id=payload.user_id)
    await db.rides.insert_one(ride.dict())
    return ride


@api_router.post("/rides/{ride_id}/end", response_model=Ride)
async def end_ride(ride_id: str, payload: RideEnd):
    update = {
        "ended_at": payload.ended_at or utc_now_iso(),
        "distance_m": payload.distance_m,
        "duration_s": payload.duration_s,
        "max_speed": payload.max_speed,
        "avg_speed": payload.avg_speed,
        "track": [t.dict() for t in payload.track],
        "status": "ended",
    }
    doc = await db.rides.find_one_and_update(
        {"id": ride_id}, {"$set": update}, return_document=True
    )
    if not doc:
        raise HTTPException(404, "Ride not found")
    _clean(doc)
    return Ride(**doc)


class RideWithStatus(Ride):
    outcome: str = "safe"  # safe | sos | crash


@api_router.get("/rides/{user_id}", response_model=List[RideWithStatus])
async def list_rides(user_id: str):
    docs = await db.rides.find({"user_id": user_id}, {"_id": 0}).sort("started_at", -1).to_list(500)
    if not docs:
        return []
    ride_ids = [d["id"] for d in docs]
    # Single query: fetch all SOS events for these rides
    events = await db.sos_events.find(
        {"user_id": user_id, "ride_id": {"$in": ride_ids}},
        {"_id": 0, "ride_id": 1, "trigger": 1},
    ).to_list(None)
    by_ride: dict[str, list[str]] = {}
    for ev in events:
        rid = ev.get("ride_id")
        if not rid:
            continue
        by_ride.setdefault(rid, []).append(ev.get("trigger", ""))
    rides = []
    for d in docs:
        triggers = by_ride.get(d["id"], [])
        outcome = "safe"
        if "crash" in triggers:
            outcome = "crash"
        elif "manual" in triggers:
            outcome = "sos"
        rides.append(RideWithStatus(**d, outcome=outcome))
    return rides


@api_router.get("/ride/{ride_id}", response_model=Ride)
async def get_ride(ride_id: str):
    doc = await db.rides.find_one({"id": ride_id}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Ride not found")
    return Ride(**doc)


@api_router.delete("/ride/{ride_id}")
async def delete_ride(ride_id: str):
    result = await db.rides.delete_one({"id": ride_id})
    if result.deleted_count == 0:
        raise HTTPException(404, "Ride not found")
    return {"success": True}


# Settings
@api_router.get("/settings/{user_id}", response_model=Settings)
async def get_settings(user_id: str):
    doc = await db.settings.find_one({"user_id": user_id}, {"_id": 0})
    if not doc:
        s = Settings(user_id=user_id)
        await db.settings.insert_one(s.dict())
        return s
    return Settings(**doc)


@api_router.patch("/settings/{user_id}", response_model=Settings)
async def update_settings(user_id: str, payload: SettingsUpdate):
    update = {k: v for k, v in payload.dict().items() if v is not None}
    update["updated_at"] = utc_now_iso()
    doc = await db.settings.find_one_and_update(
        {"user_id": user_id},
        {"$set": update, "$setOnInsert": {"user_id": user_id}},
        upsert=True,
        return_document=True,
    )
    _clean(doc)
    return Settings(**doc)


# SOS Events
@api_router.post("/sos", response_model=SosEvent)
async def create_sos(payload: SosEventCreate):
    event = SosEvent(**payload.dict())
    await db.sos_events.insert_one(event.dict())
    return event


@api_router.get("/sos/{user_id}", response_model=List[SosEvent])
async def list_sos(user_id: str):
    docs = await db.sos_events.find({"user_id": user_id}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return [SosEvent(**d) for d in docs]


@api_router.post("/sos/{event_id}/resolve", response_model=SosEvent)
async def resolve_sos(event_id: str):
    doc = await db.sos_events.find_one_and_update(
        {"id": event_id}, {"$set": {"resolved": True}}, return_document=True
    )
    if not doc:
        raise HTTPException(404, "SOS event not found")
    _clean(doc)
    return SosEvent(**doc)


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
