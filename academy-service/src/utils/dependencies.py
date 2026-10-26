from fastapi import Depends
from typing import Annotated
from functools import cached_property

from src.core.base import AsyncSessionDep

from src.courses.service import CourseService
from src.courses.repo import CourseRepo

from src.modules.service import ModuleService
from src.modules.repo import ModuleRepo

from src.lesssons.service import LessonService
from src.lesssons.repo import LessonRepo


class ServicesContainer:
    def __init__(self, session: AsyncSessionDep):
        self._session = session

    @cached_property
    def course(self) -> CourseService: 
        return CourseService(CourseRepo(self._session))

    @cached_property
    def module(self) -> ModuleService:
        return ModuleService(ModuleRepo(self._session))

    @cached_property
    def lesson(self) -> LessonService: 
        return LessonService(LessonRepo(self._session))

ServiceDep = Annotated[ServicesContainer, Depends(ServicesContainer)]