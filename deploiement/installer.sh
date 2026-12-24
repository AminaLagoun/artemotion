#!/usr/bin/env bash
# Installe ou met à jour Artemotion sur un serveur Ubuntu ou Debian.
#   bash deploiement/installer.sh votredomaine.fr            site protégé par un mot de passe
#   bash deploiement/installer.sh votredomaine.fr --public   site ouvert à tout le monde
# On peut relancer ce script sans risque : il garde les données de data/.
set -euo pipefail

DOMAINE="${1:-}"
MODE="${2:-}"
DOSSIER="$(cd "$(dirname "$0")/.." && pwd)"
ACCES=/etc/caddy/artemotion-acces
export PATH="$HOME/.pixi/bin:$PATH"

arreter() { echo "Arrêt : $1" >&2; exit 1; }
etape() { echo; echo "== $1"; }

[[ $EUID -ne 0 ]] || arreter "lancez ce script avec votre compte habituel (ubuntu ou debian), sans sudo."
[[ "$DOMAINE" =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$ ]] \
  || arreter "indiquez votre domaine en minuscules, sans https://. Exemple : bash deploiement/installer.sh votredomaine.fr"
[[ -z "$MODE" || "$MODE" == --public ]] || arreter "option inconnue : $MODE"
cd "$DOSSIER"

etape "Programmes du serveur"
sudo apt-get update -q
sudo apt-get install -y -q curl git caddy ufw

etape "Pare-feu : connexion SSH et site web seulement"
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable

etape "Node.js et modules du site"
command -v pixi > /dev/null || curl -fsSL https://pixi.sh/install.sh | sh
pixi run --locked npm ci --omit=dev

mkdir -p data
if [[ ! -f data/artemotion.db ]]; then
  echo
  echo "Le serveur est prêt, mais la base n'est pas encore là."
  echo "Envoyez-la depuis votre ordinateur (docs/mise-en-ligne.md, étape 5), puis relancez ce script."
  exit 0
fi
# Avant le redémarrage, qui peut mettre la base à jour.
pixi run --locked sauvegarde

etape "Accès au site"
if [[ "$MODE" == --public ]]; then
  pixi run --locked node -e '
    const { editeur, contact } = require("./config/mentions.json");
    process.exit(editeur && contact ? 0 : 1);
  ' || arreter "remplissez « editeur » et « contact » dans config/mentions.json avant d'ouvrir le site à tous."
  PROTECTION=""
else
  if ! sudo test -f "$ACCES"; then
    read -rsp "Choisissez le mot de passe à l'entrée du site : " MOT_DE_PASSE; echo
    [[ ${#MOT_DE_PASSE} -ge 8 ]] || arreter "8 caractères au moins."
    EMPREINTE="$(caddy hash-password --plaintext "$MOT_DE_PASSE")"
    printf 'basicauth {\n\tartemotion %s\n}\n' "$EMPREINTE" | sudo tee "$ACCES" > /dev/null
    sudo chown root:caddy "$ACCES"
    sudo chmod 640 "$ACCES"
  fi
  PROTECTION="import $ACCES"
fi

etape "Démarrage automatique du site"
sudo tee /etc/systemd/system/artemotion.service > /dev/null <<FIN
[Unit]
Description=Artemotion
After=network.target

[Service]
User=$USER
WorkingDirectory=$DOSSIER
Environment=NODE_ENV=production HOST=127.0.0.1 PORT=3000 TRUST_PROXY=1
ExecStart=$DOSSIER/.pixi/envs/default/bin/node server.js
Restart=always
RestartSec=3
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
FIN
sudo systemctl daemon-reload
sudo systemctl enable --quiet artemotion
sudo systemctl restart artemotion

etape "Adresse du site et HTTPS"
if [[ -f /etc/caddy/Caddyfile && ! -f /etc/caddy/Caddyfile.avant-artemotion ]]; then
  sudo cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.avant-artemotion
fi
sudo tee /etc/caddy/Caddyfile > /dev/null <<FIN
$DOMAINE {
	$PROTECTION
	encode gzip
	header Strict-Transport-Security max-age=31536000
	reverse_proxy 127.0.0.1:3000
}
FIN
sudo caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile > /dev/null 2>&1 \
  || arreter "le réglage de Caddy est refusé. Pour voir pourquoi : sudo caddy validate --config /etc/caddy/Caddyfile"
sudo systemctl enable --quiet caddy
sudo systemctl reload-or-restart caddy

etape "Vérification"
for _ in $(seq 1 20); do
  if curl -fsS -o /dev/null http://127.0.0.1:3000/ 2> /dev/null; then
    echo "Le site fonctionne : https://$DOMAINE"
    if [[ -n "$PROTECTION" ]]; then echo "Identifiant à l'entrée : artemotion"; else echo "Il est ouvert à tout le monde."; fi
    exit 0
  fi
  sleep 1
done
arreter "le site ne répond pas. Pour voir pourquoi : journalctl -u artemotion -n 50"
