# Consolidated DevSecOps report builder (HTML -> PDF via WeasyPrint).
# Built on the Jenkins agent as a local image; nothing is installed on the agent itself.

FROM python:3.12-slim-bookworm

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

# Pango/HarfBuzz are WeasyPrint's native text-rendering dependencies;
# Liberation Sans is the body font, DejaVu the monospace and fallback.
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
        libpango-1.0-0 \
        libpangoft2-1.0-0 \
        libharfbuzz-subset0 \
        fonts-dejavu-core \
        fonts-liberation && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements.txt .
RUN pip install -r requirements.txt

COPY generate_report.py cursor_prompt.py report.html.j2 ./

# Runs as the Jenkins user via `docker run --user`, so output files are
# owned by Jenkins and cleanWs() can remove them.
ENTRYPOINT ["python", "/app/generate_report.py"]
