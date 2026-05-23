from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router
from app.core.config import get_settings
from app.db import Base, SessionLocal, engine
from app.schema_patch import ensure_schema_extensions
from app.services.seed import ensure_workspace_defaults, seed_demo_data


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    ensure_schema_extensions(engine)
    settings = get_settings()
    with SessionLocal() as session:
        if settings.use_demo_data:
            seed_demo_data(session)
        else:
            ensure_workspace_defaults(session)
    yield


app = FastAPI(title="CloudCost AI Advisor API", version="1.0.0", lifespan=lifespan)

settings = get_settings()
allowed_origins = [origin.strip() for origin in settings.frontend_origin.split(",") if origin.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router, prefix="/api/v1")
