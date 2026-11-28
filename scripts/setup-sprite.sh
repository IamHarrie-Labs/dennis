#!/usr/bin/env bash
# Installs and starts Dennis inside a Fly.io Sprite.
#
# Run it inside the Sprite (open one with: sprite console -s dennis):
#   curl -fsSL https://raw.githubusercontent.com/<you>/dennis/main/scripts/setup-sprite.sh | bash -s -- https://github.com/<you>/dennis
#
# Secrets are read from /home/sprite/dennis.env, which you create by hand inside the Sprite.
# They never go into the repository.
set -euo pipefail

REPO_URL="${1:?Usage: setup-sprite.sh <git repository URL>}"
APP_DIR="$HOME/dennis"
ENV_FILE="$HOME/dennis.env"

need_major=22
have_major="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
if [ "$have_major" -lt "$need_major" ]; then
  echo "Dennis needs Node.js $need_major.13 or newer (found $(node --version 2>/dev/null || echo none))." >&2
  exit 1
fi

if [ -d "$APP_DIR/.git" ]; then
  git -C "$APP_DIR" pull --ff-only
else
  git clone "$REPO_URL" "$APP_DIR"
fi

cd "$APP_DIR"
npm ci
npm run build

if [ ! -f "$ENV_FILE" ]; then
  cat > "$ENV_FILE" <<'EOF'
# Dennis settings for this Sprite. Fill these in, then run the setup script again.
PUBLIC_URL=
PHOTON_PROJECT_ID=
PHOTON_PROJECT_SECRET=
DENNIS_LINE=
# Leave empty to use a Custom API connector named "sprites" instead
SPRITES_TOKEN=
DEMO_CONTROLS=on
EOF
  chmod 600 "$ENV_FILE"
  echo "Created $ENV_FILE. Fill it in, then run this script again." >&2
  exit 1
fi

# Turn the env file into the comma-separated list sprite-env expects, skipping comments and blanks.
ENV_LIST="$(grep -v '^\s*#' "$ENV_FILE" | grep '=' | grep -v '=$' | paste -sd, -)"
ENV_LIST="DB_PATH=$HOME/dennis-data/court.db,PORT=8080${ENV_LIST:+,$ENV_LIST}"
mkdir -p "$HOME/dennis-data"

sprite-env services delete dennis >/dev/null 2>&1 || true
sprite-env services create dennis --cmd node --args dist/server.js --dir "$APP_DIR" --env "$ENV_LIST" --http-port 8080
echo
echo "Dennis is running. Logs: /.sprite/logs/services/dennis.log"
echo "Make the site public from your computer with: sprite config update -s <sprite name> --url-auth public"
