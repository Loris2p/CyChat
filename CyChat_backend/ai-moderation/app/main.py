from fastapi import FastAPI, Response
from prometheus_client import CONTENT_TYPE_LATEST, generate_latest

app = FastAPI(title="CyChat AI Moderation")


@app.get("/actuator/health")
def health() -> dict[str, str]:
    """Return service health status compatible with Clever Cloud and Actuator checks."""
    return {"status": "UP", "service": "cychat-ai-moderation"}


@app.get("/actuator/prometheus")
def metrics() -> Response:
    """Expose Prometheus metrics at the Actuator-compatible endpoint."""
    return Response(content=generate_latest(), media_type=CONTENT_TYPE_LATEST)
