import asyncio
import logging

import httpx
from apscheduler.schedulers.asyncio import AsyncIOScheduler

from app.core.config import get_settings

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")


async def wait_for_backend(api_base_url: str, attempts: int = 20, delay_seconds: int = 3) -> None:
    for attempt in range(1, attempts + 1):
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.get(f"{api_base_url}/health")
                response.raise_for_status()
            logging.info("Backend is reachable after %s attempt(s).", attempt)
            return
        except Exception as exc:
            logging.warning("Backend not ready yet (attempt %s/%s): %s", attempt, attempts, exc)
            await asyncio.sleep(delay_seconds)
    raise RuntimeError("Backend did not become ready in time.")


async def run_collection_and_recommendations() -> None:
    settings = get_settings()
    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            await client.post(f"{settings.api_base_url}/collector/run")
            await client.post(f"{settings.api_base_url}/recommendations/refresh")
        logging.info("Collection and AI recommendation refresh completed.")
    except Exception as exc:
        logging.exception("Collection pipeline failed: %s", exc)


async def main() -> None:
    settings = get_settings()
    scheduler = AsyncIOScheduler(timezone="Asia/Jakarta")
    scheduler.add_job(run_collection_and_recommendations, "cron", **_cron_parts(settings.collection_cron))
    scheduler.start()
    logging.info("Agent scheduler started with cron %s", settings.collection_cron)
    await wait_for_backend(settings.api_base_url)
    await run_collection_and_recommendations()
    await asyncio.Event().wait()


def _cron_parts(cron_expr: str) -> dict:
    minute, hour, day, month, day_of_week = cron_expr.split()
    return {
        "minute": minute,
        "hour": hour,
        "day": day,
        "month": month,
        "day_of_week": day_of_week,
    }


if __name__ == "__main__":
    asyncio.run(main())
