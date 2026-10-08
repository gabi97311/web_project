from fastapi import APIRouter

from src.utils.dependencies import ServicesContainer
from src.auth.scheme import RegisterScheme, LoginScheme
from src.user.scheme import UserResponse

router = APIRouter(prefix='/auth', tags=["Auth"])

@router.post('/register', response_model=UserResponse)
async def register(service: ServicesContainer, register_data: RegisterScheme):
    return await service.auth_service.register(register_data)

@router.post('/login', response_model=UserResponse)
async def login(service: ServicesContainer, login_data: LoginScheme):
    return await service.auth_service.login(login_data)