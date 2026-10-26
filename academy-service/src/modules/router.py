from fastapi import APIRouter

from src.utils.dependencies import ServiceDep

router = APIRouter('/modules', tags=['Modules'])
