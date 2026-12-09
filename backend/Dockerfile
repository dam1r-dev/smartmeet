# SmartMeet API: FastAPI + e5-эмбеддинги. Подходит для Hugging Face Spaces (порт 7860)
# и любого хостинга с Docker (порт берётся из $PORT).
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1

# HF Spaces запускает контейнер от пользователя с uid 1000
RUN useradd -m -u 1000 user
WORKDIR /app

# torch только CPU-сборка: образ на ~2 ГБ меньше
RUN pip install --index-url https://download.pytorch.org/whl/cpu torch
COPY requirements.txt requirements-e5.txt ./
RUN pip install -r requirements-e5.txt

USER user
ENV HOME=/home/user HF_HOME=/home/user/.cache/huggingface EMBEDDER=e5
# модель скачивается при сборке, чтобы старт контейнера был быстрым
RUN python -c "from sentence_transformers import SentenceTransformer; SentenceTransformer('intfloat/multilingual-e5-small')"
# модель уже в образе — при старте не ходим в сеть
ENV HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1

COPY --chown=user app ./app
COPY --chown=user scripts ./scripts

EXPOSE 7860
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-7860} --proxy-headers --forwarded-allow-ips='*'"]
