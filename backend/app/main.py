from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .db import init_db
from .matching.embedder import get_embedder
from .security import BodyLimitMiddleware, SecurityHeadersMiddleware
from .routes import avatars, cards, events, map as map_routes, me, telegram


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    get_embedder().embed(["warmup"])  # e5 грузится заранее, а не на первом запросе участника
    yield


# документация API отключена в проде; локально включается ENABLE_DOCS=1
_docs = {} if settings.enable_docs else {"docs_url": None, "redoc_url": None, "openapi_url": None}
app = FastAPI(title="SmartMeet API", lifespan=lifespan, **_docs)
app.add_middleware(BodyLimitMiddleware)  # самый внутренний: 413 получит CORS- и security-заголовки
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_list,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(SecurityHeadersMiddleware)
app.include_router(events.router)
app.include_router(me.router)
app.include_router(avatars.router)
app.include_router(cards.router)
app.include_router(telegram.router)
app.include_router(map_routes.router)


@app.get("/health")
def health():
    return {"status": "ok"}
