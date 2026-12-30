FROM python:3.12-slim

WORKDIR /app
COPY prototype/ /app/prototype/

ENV BIND_HOST=0.0.0.0 \
    PORT=4173 \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    X_FRAME_OPTIONS=SAMEORIGIN

EXPOSE 4173
USER 65532:65532

HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD ["python", "-IBc", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:4173/healthz', timeout=2).read()"]

ENTRYPOINT ["python", "-IBu", "/app/prototype/serve.py"]
