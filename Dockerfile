# syntax=docker/dockerfile:1

# Image for this fork of The Lounge, built from this repository's source.
# The runtime contract mirrors the official thelounge/thelounge-docker image:
#   - THELOUNGE_HOME=/var/opt/thelounge (declared as a volume)
#   - runs as the unprivileged "node" user
#   - EXPOSE 9000, ENTRYPOINT "thelounge", CMD "start"
#   - `thelounge` is on PATH, so `docker exec <c> thelounge add <user>` and
#     `thelounge install <plugin>` work the same way.

############################
# Stage 1: build
############################
FROM node:22-alpine AS build

# git is needed for the github: dependency (irc-framework); python3/make/g++
# are needed for any native addon compiled during install.
RUN apk add --no-cache git python3 make g++

WORKDIR /app

# Install dependencies first so this layer is cached until the lockfile changes.
COPY package.json yarn.lock .yarnrc .npmrc ./
RUN yarn --frozen-lockfile --non-interactive

COPY . .
RUN NODE_ENV=production yarn build

# Replace the full dev dependency tree with production dependencies only.
RUN yarn install --frozen-lockfile --production --non-interactive \
 && yarn cache clean

############################
# Stage 2: runtime
############################
FROM node:22-alpine

# git is kept at runtime because `thelounge install` may fetch plugins from git,
# the same as the official image.
RUN apk add --no-cache git

ENV NODE_ENV=production \
    THELOUNGE_HOME=/var/opt/thelounge

WORKDIR /usr/local/lib/thelounge

# Only the files that the npm package ships (see "files" in package.json),
# plus production node_modules.
COPY --from=build /app/index.js /app/package.json /app/yarn.lock /app/.thelounge_home ./
COPY --from=build /app/dist ./dist
COPY --from=build /app/public ./public
COPY --from=build /app/node_modules ./node_modules

RUN ln -s /usr/local/lib/thelounge/index.js /usr/local/bin/thelounge \
 && install -d -o node -g node "${THELOUNGE_HOME}"

# Must come after the directory is created, so the volume inherits node ownership.
VOLUME "${THELOUNGE_HOME}"

EXPOSE 9000

USER node:node

ENTRYPOINT ["/usr/local/bin/thelounge"]
CMD ["start"]
