from src.core.config import settings
import redis.asyncio as aioredis

redis_client = aioredis.from_url(settings.REDIS_URL, decode_responses = True)
