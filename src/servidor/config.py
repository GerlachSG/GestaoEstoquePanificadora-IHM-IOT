import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
MOBILE_ENV_FILE = BASE_DIR.parent / "app-tresirmaos-mobile" / ".env"
LOCAL_ENV_FILE = BASE_DIR / ".env"


def _carregar_arquivo_env(caminho: Path):
    if not caminho.exists():
        return
    try:
        for linha in caminho.read_text(encoding="utf-8").splitlines():
            linha = linha.strip()
            if not linha or linha.startswith("#") or "=" not in linha:
                continue
            chave, valor = linha.split("=", 1)
            chave = chave.strip()
            valor = valor.strip().strip('"').strip("'")
            if chave and chave not in os.environ:
                os.environ[chave] = valor
    except Exception:
        pass


# Prioridade: variáveis do sistema -> src/servidor/.env -> src/app-tresirmaos-mobile/.env
_carregar_arquivo_env(LOCAL_ENV_FILE)
_carregar_arquivo_env(MOBILE_ENV_FILE)

HOST = os.getenv("IOT_HOST", "0.0.0.0")
PORT = int(os.getenv("IOT_PORT", "8081"))
MAX_ALERTS_CACHE = int(os.getenv("MAX_ALERTS_CACHE", "100"))

AZURE_API_URL = (
    os.getenv("AZURE_API_URL")
    or os.getenv("EXPO_PUBLIC_AZURE_API_URL")
    or ""
).strip().rstrip("/")

AZURE_API_TOKEN = os.getenv("AZURE_API_TOKEN", "").strip()
AZURE_FUNCTION_KEY = os.getenv("AZURE_FUNCTION_KEY", "").strip()

IOT_PUBLIC_URL = (
    os.getenv("IOT_PUBLIC_URL")
    or os.getenv("EXPO_PUBLIC_IOT_API_URL")
    or ""
).strip().rstrip("/")
