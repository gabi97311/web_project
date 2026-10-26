from sqlalchemy.ext.asyncio import AsyncSession

from src.lesssons.model import Lesson, LessonMedia

class LessonRepo:
    def __init__(self, session: AsyncSession):
        self._session = session
