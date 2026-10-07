from fastapi import APIRouter
from src.auth.scheme import RegisterScheme, LoginScheme

router = APIRouter(prefix='/auth', tags=["Auth"])

@router.post('/register')
async def register(register_data: RegisterScheme): pass