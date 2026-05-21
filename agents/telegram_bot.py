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


async def send_daily_digest() -> None:
    settings = get_settings()
    if not settings.telegram_bot_token or not settings.telegram_chat_id:
        logging.info("Telegram credentials not configured. Skipping digest.")
        return

    async with httpx.AsyncClient(timeout=30.0) as client:
        digest_response = await client.get(f"{settings.api_base_url}/notifications/daily")
        digest_response.raise_for_status()
        message = digest_response.json()["message"]

        telegram_response = await client.post(
            f"https://api.telegram.org/bot{settings.telegram_bot_token}/sendMessage",
            json={"chat_id": settings.telegram_chat_id, "text": message},
        )
        telegram_response.raise_for_status()
        logging.info("Telegram daily digest sent.")


async def main() -> None:
    settings = get_settings()
    scheduler = AsyncIOScheduler(timezone="Asia/Jakarta")
    scheduler.add_job(send_daily_digest, "cron", **_cron_parts(settings.daily_digest_cron))
    scheduler.start()
    logging.info("Telegram bot scheduler started with cron %s", settings.daily_digest_cron)
    await wait_for_backend(settings.api_base_url)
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
