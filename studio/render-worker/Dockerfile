FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core ca-certificates \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /opt/csa-render
COPY render_worker.py /opt/csa-render/render_worker.py
RUN useradd --system --uid 10001 --create-home csa-render \
 && chown -R csa-render:csa-render /opt/csa-render
USER csa-render
ENTRYPOINT ["python", "/opt/csa-render/render_worker.py"]
