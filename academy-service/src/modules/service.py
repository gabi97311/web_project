from src.modules.repo import ModuleRepo


class ModuleService:
    def __init__(self, repo: ModuleRepo):
        self._repo = repo