# website, booking API and admin. No npm packages.
FROM node:22-slim
WORKDIR /app
COPY server.js admin.js admin.html admin-login.html notify.js store.js ops.js ./
COPY site ./site
RUN mkdir data && chown node:node data
USER node
ENV PORT=3000 TRUST_PROXY=1
EXPOSE 3000
CMD ["node", "server.js"]
