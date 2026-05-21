$ErrorActionPreference = "Stop"

Write-Host "Building backend and workers sequentially..."
docker compose build backend agent bot

Write-Host "Building frontend..."
docker compose build frontend

Write-Host "Starting local stack..."
docker compose up -d --no-build

Write-Host "Done. Dashboard: http://localhost:3000"
Write-Host "API docs: http://localhost:8000/docs"

