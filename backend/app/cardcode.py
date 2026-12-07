"""Код NFC-карты участника: 8 символов без неоднозначных 0/O/1/I/L."""
import secrets

ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
LENGTH = 8


def random_code() -> str:
    return "".join(secrets.choice(ALPHABET) for _ in range(LENGTH))
