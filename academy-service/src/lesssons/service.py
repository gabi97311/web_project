from src.lesssons.repo import LessonRepo

class LessonService: 
    def __init__(self, repo: LessonRepo):
        self._repo = repo