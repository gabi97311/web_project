from fastapi import APIRouter, Depends 
from src.utils.dependencies import get_current_auth_user
from src.user.scheme import UserResponse

router = APIRouter(prefix='/users', tags=['Users'])

@router.get("/me", response_model=UserResponse)
async def get_me(current_user=Depends(get_current_auth_user)):
    return current_user

