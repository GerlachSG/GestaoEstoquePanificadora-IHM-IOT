from collections import deque
from datetime import datetime, timezone
from config import MAX_ALERTS_CACHE

LATEST_TELEMETRY = {
    "sensorId": "esp32-tres-sensores",
    "timestamp": None,
    "origem": "nenhuma",
    "anomaliaAtiva": False,
    "temperaturaMedia": None,
    "umidadeMedia": None,
    "temperaturas": {
        "sensor1": None,
        "sensor2": None,
        "sensor3": None,
    },
    "umidades": {
        "sensor1": None,
        "sensor2": None,
        "sensor3": None,
    },
}

LATEST_ALERTS = deque(maxlen=MAX_ALERTS_CACHE)


def utc_now_iso():
    return datetime.now(timezone.utc).isoformat()


def normalizar_status_alerta(status_bruto, severidade_bruta):
    status = str(status_bruto or "").strip().lower()
    severidade = str(severidade_bruta or "").strip().lower()

    if status in ("vencido", "urgente", "alerta", "normal", "resolvido"):
        return status

    if severidade in ("alta", "critica", "crítica", "urgente"):
        return "urgente"

    return "alerta"


def resolver_alertas_ativos():
    agora = utc_now_iso()
    for item in LATEST_ALERTS:
        if item.get("status") in ("urgente", "alerta", "vencido"):
            item["status"] = "resolvido"
            item["resolvidoEm"] = agora


def update_telemetry(payload):
    anomalia_ativa = payload.get("anomaliaAtiva")

    LATEST_TELEMETRY["sensorId"] = payload.get("sensorId", "esp32-tres-sensores")
    LATEST_TELEMETRY["timestamp"] = utc_now_iso()
    LATEST_TELEMETRY["origem"] = "esp32"
    if anomalia_ativa is not None:
        LATEST_TELEMETRY["anomaliaAtiva"] = bool(anomalia_ativa)
        if anomalia_ativa is False:
            resolver_alertas_ativos()

    LATEST_TELEMETRY["temperaturaMedia"] = payload.get("mediaTemp")
    LATEST_TELEMETRY["umidadeMedia"] = payload.get("mediaUmid")
    LATEST_TELEMETRY["temperaturas"] = {
        "sensor1": payload.get("t1"),
        "sensor2": payload.get("t2"),
        "sensor3": payload.get("t3"),
    }
    LATEST_TELEMETRY["umidades"] = {
        "sensor1": payload.get("h1"),
        "sensor2": payload.get("h2"),
        "sensor3": payload.get("h3"),
    }
    return LATEST_TELEMETRY


def get_telemetry():
    return LATEST_TELEMETRY


def push_alert(alert):
    LATEST_ALERTS.appendleft(alert)
    return alert


def clear_alerts():
    LATEST_ALERTS.clear()


def get_alerts():
    itens = list(LATEST_ALERTS)
    ativos = [a for a in itens if a.get("status") in ("urgente", "alerta", "vencido")]
    return {
        "total": len(itens),
        "ativos": len(ativos),
        "itens": itens,
    }
