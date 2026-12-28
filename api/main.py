"""
EPL Quant Hub — FastAPI Backend Gateway
"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from api.routers.matches import router as matches_router
from api.routers.players import router as players_router
from api.routers.scouting import router as scouting_router

app = FastAPI(
    title="EPL Quant Hub API",
    description="Modular Premier League Analytics API: Dixon-Coles Match Engine & Transfermarkt Squad Intel",
    version="0.2.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(matches_router)
app.include_router(players_router)
app.include_router(scouting_router)


@app.get("/health")
def health():
    return {"status": "ok", "service": "epl-quant-hub"}
