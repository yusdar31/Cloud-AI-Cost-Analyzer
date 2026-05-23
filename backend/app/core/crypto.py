from cryptography.fernet import Fernet
from app.core.config import get_settings

def get_fernet():
    settings = get_settings()
    key = settings.master_encryption_key.encode('utf-8')
    return Fernet(key)

def encrypt_secret(plain_text: str) -> str:
    if not plain_text:
        return plain_text
    f = get_fernet()
    return f.encrypt(plain_text.encode('utf-8')).decode('utf-8')

def decrypt_secret(cipher_text: str) -> str:
    if not cipher_text:
        return cipher_text
    f = get_fernet()
    return f.decrypt(cipher_text.encode('utf-8')).decode('utf-8')
