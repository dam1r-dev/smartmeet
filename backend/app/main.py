from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .db import init_db
from .matching.embedder import get_embedder
from .routes import avatars, cards, events, map as map_routes, me, telegram


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    get_embedder().embed(["warmup"])  # e5 грузится заранее, а не на первом запросе участника
    yield


app = FastAPI(title="SmartMeet API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_list,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(events.router)
app.include_router(me.router)
app.include_router(avatars.router)
app.include_router(cards.router)
app.include_router(telegram.router)
app.include_router(map_routes.router)


@app.get("/health")
def health():
    return {"status": "ok"}
