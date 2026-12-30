FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
ENV RETAKE_HOME=/data PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=/app
USER 1000:1000
