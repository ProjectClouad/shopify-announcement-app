# /app/backend/server.py
#
# This FastAPI app is ONLY used by the Emergent preview environment so the
# supervisor-managed backend keeps responding on port 8001.
#
# The MERN deliverable lives in /app/server (Node.js + Express + Mongoose) and
# implements the SAME REST contract (/api/health, /api/announcement, /api/announcement/history).
