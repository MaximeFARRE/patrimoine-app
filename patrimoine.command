#!/bin/bash

# Définir le répertoire de travail sur l'emplacement du script
CDPATH="" cd -- "$(dirname -- "$0")"

clear
echo "====================================================="
echo "       DÉMARRAGE DU COCKPIT PATRIMOINE (DESKTOP)     "
echo "====================================================="
echo ""

# 1. Vérification de Node.js
if ! command -v node &> /dev/null; then
  echo "❌ Erreur: Node.js n'est pas installé sur ce système."
  echo "Veuillez télécharger et installer Node.js depuis https://nodejs.org/"
  echo "Appuyez sur une touche pour fermer..."
  read -n 1
  exit 1
fi

# 2. Installation des dépendances si absentes
if [ ! -d "node_modules" ]; then
  echo "📦 Installation des dépendances npm (cette opération peut prendre une minute)..."
  npm install
  if [ $? -ne 0 ]; then
    echo "❌ Erreur lors de l'installation des dépendances."
    echo "Appuyez sur une touche pour fermer..."
    read -n 1
    exit 1
  fi
fi

# 3. Compilation de production si absente
if [ ! -d ".next" ]; then
  echo "🔨 Compilation de l'application Next.js (production)..."
  npm run build
  if [ $? -ne 0 ]; then
    echo "❌ Erreur de compilation."
    echo "Appuyez sur une touche pour fermer..."
    read -n 1
    exit 1
  fi
fi

# 4. Lancement du serveur Next.js en arrière-plan
PORT=3001
echo "🚀 Démarrage du serveur local sur le port $PORT..."
npm run start -- -p $PORT &
SERVER_PID=$!

# Fonction de nettoyage lors de la fermeture
cleanup() {
  echo ""
  echo "🛑 Arrêt du serveur local (PID: $SERVER_PID)..."
  kill $SERVER_PID 2>/dev/null
  exit 0
}
trap cleanup EXIT INT TERM

# 5. Attente de la disponibilité du serveur (polling HTTP)
echo "⌛ Attente du démarrage de l'application..."
MAX_ATTEMPTS=30
ATTEMPT=0
while ! curl -s -f http://localhost:$PORT &>/dev/null; do
  sleep 1
  ATTEMPT=$((ATTEMPT + 1))
  if [ $ATTEMPT -ge $MAX_ATTEMPTS ]; then
    echo "❌ Erreur: L'application n'a pas répondu après $MAX_ATTEMPTS secondes."
    exit 1
  fi
done

echo "✅ Le serveur est prêt !"

# 6. Ouverture dans Google Chrome (Mode App) ou navigateur par défaut
CHROME_PATH="/Applications/Google Chrome.app"
if [ -d "$CHROME_PATH" ]; then
  echo "🖥️ Ouverture dans Google Chrome (Mode Application)..."
  open -n -a "Google Chrome" --args --app=http://localhost:$PORT
else
  echo "🌐 Google Chrome non détecté. Ouverture dans le navigateur par défaut..."
  open http://localhost:$PORT
fi

echo "====================================================="
echo "  Patrimoine est en cours d'exécution.               "
echo "  Pour quitter l'application, fermez simplement      "
echo "  cette fenêtre de Terminal.                         "
echo "====================================================="
echo ""

# Maintenir le terminal ouvert et le script actif pour conserver le serveur
while true; do
  sleep 1
done
