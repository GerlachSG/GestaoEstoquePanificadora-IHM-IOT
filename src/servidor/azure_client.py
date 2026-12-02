import requests
from config import AZURE_API_URL, AZURE_API_TOKEN, AZURE_FUNCTION_KEY


def _montar_headers():
    headers = {
        "Accept": "application/json",
        "Content-Type": "application/json",
        "ngrok-skip-browser-warning": "true",
    }
    if AZURE_API_TOKEN:
        headers["Authorization"] = f"Bearer {AZURE_API_TOKEN}"
    if AZURE_FUNCTION_KEY:
        headers["x-functions-key"] = AZURE_FUNCTION_KEY
    return headers


def criar_tarefa_manutencao(alerta: dict) -> dict:
    """
    Encaminha um alerta crítico do ESP32 para a API Azure (/api/tarefas)
    como uma tarefa de manutenção da Câmara Fria.
    """
    if not AZURE_API_URL:
        return {
            "sincronizado": False,
            "motivo": "AZURE_API_URL nao configurada no .env",
        }

    sensor = alerta.get("sensorComProblema")
    alvo = f"Câmara Fria - Sensor {sensor}" if sensor else "Câmara Fria"
    temp_sensor = alerta.get("temperaturaSensor")
    umid_sensor = alerta.get("umidadeSensor")
    temp_media = alerta.get("temperaturaMedia")
    umid_media = alerta.get("umidadeMedia")

    detalhes_medicao = ""
    if temp_sensor is not None and temp_media is not None:
        detalhes_medicao = (
            f" Leitura do sensor: {temp_sensor}°C / {umid_sensor}% "
            f"(Média da câmara: {temp_media}°C / {umid_media}%)."
        )

    payload = {
        "tipo": "manutencao",
        "severidade": alerta.get("severidade", "ALTA"),
        "status": "pendente",
        "produto": alvo,
        "produtoAlvo": alvo,
        "local": "Câmara Fria",
        "instrucao": (
            f"Status Urgente (Crítico): {alerta.get('descricao', 'Anomalia térmica detectada')}.{detalhes_medicao}"
        ),
        "criadoEm": alerta.get("dataHora"),
        "criadoPor": "esp32_iot",
    }

    try:
        response = requests.post(
            f"{AZURE_API_URL}/api/tarefas",
            headers=_montar_headers(),
            json=payload,
            timeout=10,
        )
        if response.ok:
            return {
                "sincronizado": True,
                "statusHttp": response.status_code,
            }
        return {
            "sincronizado": False,
            "statusHttp": response.status_code,
            "detalhe": response.text[:200],
        }
    except Exception as e:
        return {
            "sincronizado": False,
            "motivo": str(e),
        }


def consultar_endpoint_azure(endpoint: str, params: dict | None = None):
    if not AZURE_API_URL:
        raise RuntimeError("AZURE_API_URL nao configurada no .env")

    caminho = endpoint if endpoint.startswith("/") else f"/{endpoint}"
    response = requests.get(
        f"{AZURE_API_URL}{caminho}",
        headers=_montar_headers(),
        params=params,
        timeout=15,
    )
    response.raise_for_status()
    return response.json()
