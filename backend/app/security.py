"""Чистые ASGI-middleware: лимит размера тела запроса и заголовки безопасности ответов."""
import json

MAX_BODY = 4 * 1024 * 1024  # самый большой легальный запрос — план зала ≤2 МБ (≈2.7 МБ base64 + JSON)


async def _send_413(send) -> None:
    body = json.dumps({"detail": "request body too large"}).encode()
    await send({"type": "http.response.start", "status": 413,
                "headers": [(b"content-type", b"application/json"), (b"content-length", str(len(body)).encode())]})
    await send({"type": "http.response.body", "body": body})


class BodyLimitMiddleware:
    def __init__(self, app, max_body: int = MAX_BODY):
        self.app = app
        self.max_body = max_body

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        for k, v in scope["headers"]:
            if k == b"content-length":
                try:
                    if int(v) > self.max_body:
                        return await _send_413(send)
                except ValueError:
                    pass
                break

        total = 0
        exceeded = False
        started = False

        async def limited_receive():
            nonlocal total, exceeded
            if exceeded:
                return {"type": "http.disconnect"}
            msg = await receive()
            if msg["type"] == "http.request":
                total += len(msg.get("body", b""))
                if total > self.max_body:
                    exceeded = True
                    return {"type": "http.disconnect"}  # приложение прекращает чтение
            return msg

        async def guarded_send(msg):
            nonlocal started
            if exceeded:
                # приложение ответило на оборванное тело своей ошибкой — подменяем на 413
                if not started:
                    started = True
                    await _send_413(send)
                return
            if msg["type"] == "http.response.start":
                started = True
            await send(msg)

        await self.app(scope, limited_receive, guarded_send)


class SecurityHeadersMiddleware:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        async def wrapped(msg):
            if msg["type"] == "http.response.start":
                headers = list(msg.get("headers", []))
                names = {k.lower() for k, _ in headers}
                ctype = next((v for k, v in headers if k.lower() == b"content-type"), b"")

                def add(name: bytes, value: bytes):
                    if name not in names:
                        headers.append((name, value))

                add(b"x-content-type-options", b"nosniff")
                add(b"x-frame-options", b"DENY")
                add(b"referrer-policy", b"no-referrer")
                add(b"strict-transport-security", b"max-age=31536000; includeSubDomains")
                if ctype.startswith(b"application/json"):
                    add(b"content-security-policy", b"default-src 'none'; frame-ancestors 'none'")
                if ctype.startswith(b"image/"):
                    # картинки API встраивает сайт на другом origin (Vercel)
                    add(b"cross-origin-resource-policy", b"cross-origin")
                msg = {**msg, "headers": headers}
            await send(msg)

        await self.app(scope, receive, wrapped)
