@echo off
echo Starting KallOS Cloud Full-Stack Environment...
echo 1. Starting Web Dashboard (Vite on http://localhost:5173)...
start cmd /k "cd apps\web && npm run dev"

echo 2. Starting API Gateway (Node on http://localhost:3001)...
start cmd /k "cd apps\api-gateway && npm run dev"

echo All services launched in separate windows!
pause
