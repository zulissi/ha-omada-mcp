FROM ghcr.io/realtydev/omada-mcp:0.16.0

# Upstream image ends as USER node; Supervisor writes /data/options.json
# for the app, and local apps conventionally run as root.
USER root
COPY run.mjs /app/ha-run.mjs
CMD ["node", "/app/ha-run.mjs"]
