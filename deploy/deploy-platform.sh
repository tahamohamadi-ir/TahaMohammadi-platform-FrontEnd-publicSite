#!/usr/bin/env bash
# Deploy the backend (cms) and admin of the taha-cms-prod stack on the
# production host, from the public GitHub repositories at a given ref.
#
# Runs ON the server as the deploy user (piped over SSH by
# .github/workflows/deploy-platform.yml, or by hand). The public site keeps
# its own workflow (deploy-production.yml) and its RELEASE_ID variable; cms
# and admin get their own CMS_RELEASE_ID / ADMIN_RELEASE_ID so one deploy
# never points another service at an image that does not exist.
#
# Environment (all optional):
#   BACKEND_REF   git ref of TahaMohammadi-platform-backEnd   (default: main)
#   ADMIN_REF     git ref of TahaMohammadi-platform-FrontEnd-adminPanel (default: main)
#   COMPONENTS    "cms admin" (default), "cms" or "admin"
#
# Lessons are never seeded here (Learning v2 C1-04): they are edited in the
# admin or imported as LMD bundles (manage.py lmd_bundle_import, drafts only).
set -euo pipefail

# Same lock as deploy-production.yml: a cms restart in the middle of a public
# site build makes the build's CMS reads fail and throws that build away.
# Wait for a running site build (up to an hour) instead.
exec 9>/home/deploy/.deploy-prod.lock
echo "Waiting for the production deploy lock..."
flock -w 3600 9
echo "Lock acquired."

BACKEND_REF="${BACKEND_REF:-main}"
ADMIN_REF="${ADMIN_REF:-main}"
COMPONENTS="${COMPONENTS:-cms admin}"
WORK=/home/deploy/platform-deploy
STACK_DIR=/home/deploy/prod
COMPOSE="$STACK_DIR/docker-compose.prod.yml"
ENV_FILE=/home/deploy/.env.prod
BACKUPS=/home/deploy/backups
ORG=https://github.com/tahamohamadi-ir
dc() { docker compose -p taha-cms-prod --env-file "$ENV_FILE" -f "$COMPOSE" "$@"; }
stamp() { date -u +%Y%m%dT%H%M%SZ; }
setenv() { # setenv KEY VALUE — replace every KEY= line with one fresh line
  grep -v "^$1=" "$ENV_FILE" > "$ENV_FILE.tmp" || true
  printf '%s=%s\n' "$1" "$2" >> "$ENV_FILE.tmp"
  mv "$ENV_FILE.tmp" "$ENV_FILE"
}
getenv() { grep "^$1=" "$ENV_FILE" | tail -1 | cut -d= -f2-; }
checkout() { # checkout <repo> <ref> <dir>
  if [ -d "$3/.git" ]; then git -C "$3" fetch -q --prune origin "$2"; else git clone -q "$ORG/$1.git" "$3"; git -C "$3" fetch -q origin "$2"; fi
  git -C "$3" checkout -q --detach FETCH_HEAD
  git -C "$3" rev-parse HEAD
}
prune_repo_images() { # prune_repo_images <repo> [keep_distinct=2]
  local repo="$1"
  local keep="${2:-2}"
  local running_ids keep_ids seen_full kept_distinct line ref full_id
  running_ids=$(docker ps -q | xargs -r docker inspect --format '{{.Image}}' | sort -u)
  keep_ids="$running_ids"
  seen_full=""
  kept_distinct=0
  mapfile -t lines < <(docker images --format '{{.CreatedAt}}|{{.Repository}}:{{.Tag}}' "$repo" | sort -r)
  for line in "${lines[@]}"; do
    ref="${line##*|}"
    full_id=$(docker image inspect --format '{{.Id}}' "$ref" 2>/dev/null || true)
    [ -n "$full_id" ] || continue
    if ! printf '%s\n' "$seen_full" | grep -qxF "$full_id"; then
      seen_full="${seen_full}"$'\n'"${full_id}"
      if [ "$kept_distinct" -lt "$keep" ]; then
        keep_ids="${keep_ids}"$'\n'"${full_id}"
        kept_distinct=$((kept_distinct + 1))
      fi
    fi
  done
  for line in "${lines[@]}"; do
    ref="${line##*|}"
    full_id=$(docker image inspect --format '{{.Id}}' "$ref" 2>/dev/null || true)
    [ -n "$full_id" ] || continue
    if ! printf '%s\n' "$keep_ids" | grep -qxF "$full_id"; then
      docker rmi "$ref" >/dev/null 2>&1 || true
    fi
  done
  docker image prune -f >/dev/null 2>&1 || true
  docker builder prune -f --keep-storage=1GB >/dev/null 2>&1 || true
}

mkdir -p "$WORK" "$BACKUPS"
cd "$WORK"

# 1. One-time: give cms and admin their own release variables.
if grep -q 'taha-cms-prod:${RELEASE_ID}\|taha-admin-prod:${RELEASE_ID}' "$COMPOSE"; then
  cp "$COMPOSE" "$COMPOSE.bak-$(stamp)"
  cp "$ENV_FILE" "$ENV_FILE.bak-$(stamp)"
  running_cms=$(docker inspect --format '{{.Config.Image}}' taha-cms-prod-cms-1 | cut -d: -f2)
  running_admin=$(docker inspect --format '{{.Config.Image}}' taha-cms-prod-admin-1 | cut -d: -f2)
  sed -i 's/taha-cms-prod:${RELEASE_ID}/taha-cms-prod:${CMS_RELEASE_ID}/; s/taha-admin-prod:${RELEASE_ID}/taha-admin-prod:${ADMIN_RELEASE_ID}/' "$COMPOSE"
  setenv CMS_RELEASE_ID "$running_cms"
  setenv ADMIN_RELEASE_ID "$running_admin"
  echo "compose: cms and admin now use CMS_RELEASE_ID=$running_cms ADMIN_RELEASE_ID=$running_admin"
fi

if [[ " $COMPONENTS " == *" cms "* ]]; then
  sha=$(checkout TahaMohammadi-platform-backEnd "$BACKEND_REF" backend)
  tag="prod-be-${sha:0:8}"
  echo "building taha-cms-prod:$tag"
  docker build -q -t "taha-cms-prod:$tag" backend >/dev/null

  # 2. Back up the database before any migration.
  backup="$BACKUPS/taha_prod-$(stamp).sql.gz"
  docker exec taha-cms-prod-db-1 sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' | gzip > "$backup"
  test -s "$backup"
  echo "database backup: $backup ($(du -h "$backup" | cut -f1))"
  ls -1t "$BACKUPS"/taha_prod-*.sql.gz 2>/dev/null | tail -n +15 | xargs -r rm -f || true

  # 3. Migrate with the new image, then switch the running service.
  previous=$(getenv CMS_RELEASE_ID)
  CMS_RELEASE_ID="$tag" dc run --rm --no-deps -T cms python manage.py migrate --noinput < /dev/null
  setenv CMS_RELEASE_ID "$tag"
  dc up -d --no-deps --force-recreate cms
  for i in $(seq 1 30); do
    code=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:28011/api/courses/fa || true)
    [ "$code" = "200" ] && break
    sleep 2
  done
  if [ "$code" != "200" ]; then
    echo "cms did not answer 200 (got $code); rolling back to $previous" >&2
    setenv CMS_RELEASE_ID "$previous"
    dc up -d --no-deps --force-recreate cms
    exit 1
  fi
  echo "cms: taha-cms-prod:$tag (previous $previous)"
  prune_repo_images taha-cms-prod 2
fi

if [[ " $COMPONENTS " == *" admin "* ]]; then
  sha=$(checkout TahaMohammadi-platform-FrontEnd-adminPanel "$ADMIN_REF" admin)
  tag="prod-ad-${sha:0:8}"
  cat > admin/.deploy-nginx.conf <<'NGINX'
server {
  listen 8080;
  server_name _;
  location /admin/ {
    alias /usr/share/nginx/html/admin/;
    try_files $uri $uri/ /admin/index.html;
  }
  location / {
    root /usr/share/nginx/html;
    try_files $uri $uri/ /index.html;
  }
}
NGINX
  cat > admin/.deploy-Dockerfile <<'DOCKER'
FROM node:22-bookworm AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
COPY .deploy-nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/ /usr/share/nginx/html/admin/
DOCKER
  echo "building taha-admin-prod:$tag"
  docker build -q -f admin/.deploy-Dockerfile -t "taha-admin-prod:$tag" admin >/dev/null
  previous=$(getenv ADMIN_RELEASE_ID)
  setenv ADMIN_RELEASE_ID "$tag"
  dc up -d --no-deps --force-recreate admin
  sleep 2
  code=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:28013/admin/ || true)
  if [ "$code" != "200" ]; then
    echo "admin did not answer 200 (got $code); rolling back to $previous" >&2
    setenv ADMIN_RELEASE_ID "$previous"
    dc up -d --no-deps --force-recreate admin
    exit 1
  fi
  echo "admin: taha-admin-prod:$tag (previous $previous)"
  prune_repo_images taha-admin-prod 2
fi

dc ps
