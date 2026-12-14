# Base image pinned by digest; bump it deliberately.
FROM node:26-bookworm-slim@sha256:4a5807762790d6e489c993634938788d597859e636be4c5219f4f3690119ba2f
LABEL org.opencontainers.image.source="https://github.com/Mikaela0127/arknights-report" \
      org.opencontainers.image.description="Battle reports from your own Arknights Stronghold Protocol matches" \
      org.opencontainers.image.licenses="MIT"
WORKDIR /app
COPY package.json server.js qr-relay.js vault-store.js calibration-store.js calibration-validate.js ./
COPY public ./public
# Mount point for recovery-code backups and calibration summaries. Owned by node, so a new
# named volume mounted here starts writable for it; the rest of the filesystem can stay
# read-only.
RUN mkdir /data && chown node:node /data && chmod 700 /data
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3001
USER node
EXPOSE 3001
HEALTHCHECK --interval=60s --timeout=5s --retries=3 --start-period=30s --start-interval=2s CMD ["node", "-e", "fetch('http://127.0.0.1:3001/').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "server.js"]
