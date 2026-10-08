import jwt

from src.core.config import settings


class JWT:
    @staticmethod
    def encode_jwt(
        payload,
        private_key = settings.auth_jwt.private_key_path.read_text(),
        algorithm = settings.auth_jwt.algorithm):
        encoded = jwt.encode(payload, private_key, algorithm)
        return encoded

    @staticmethod
    def decode_jwt(
        token,
        public_key = settings.auth_jwt.public_key_path.read_text(),
        algorithm = settings.auth_jwt.algorithm,
    ):
        decoded = jwt.decode(token, public_key, algorithms=[algorithm])
