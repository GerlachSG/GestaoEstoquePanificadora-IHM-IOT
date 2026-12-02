from flask import Flask, request, jsonify
from flask_cors import CORS
import requests
import socket
from config import HOST, PORT, AZURE_API_URL, IOT_PUBLIC_URL
from state import (
    update_telemetry,
    get_telemetry,
    push_alert,
    get_alerts,
    clear_alerts,
    normalizar_status_alerta,
    utc_now_iso,
)
from azure_client import criar_tarefa_manutencao, consultar_endpoint_azure

app = Flask(__name__)
CORS(app)


def get_local_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
    except Exception:
        ip = "127.0.0.1"
    finally:
        s.close()
    return ip


def print_server_info():
    local_ip = get_local_ip()
    print("=" * 62)
    print("SERVIDOR ORQUESTRADOR IoT INICIADO (INTEGRADO AO AZURE)")
    print("=" * 62)
    print(f"Localhost        -> http://127.0.0.1:{PORT}")
    print(f"IP Rede (ESP32)  -> http://{local_ip}:{PORT}")
    print(f"Health check     -> http://{local_ip}:{PORT}/health")
    print(f"Medidas (App)    -> http://{local_ip}:{PORT}/api/medidas")
    print(f"Alertas (App)    -> http://{local_ip}:{PORT}/api/alertas")
    print(f"ESP32 Telemetria -> http://{local_ip}:{PORT}/api/esp32/telemetria")
    print(f"ESP32 Alertas    -> http://{local_ip}:{PORT}/api/esp32/alertas")
    print("-" * 62)
    print(f"URL Pública IoT  -> {IOT_PUBLIC_URL or '(rode: ngrok http ' + str(PORT) + ')'}")
    print(f"Backend Azure    -> {AZURE_API_URL or '(nao configurado no .env)'}")
    print("=" * 62)


@app.get("/")
def home():
    return "Servidor orquestrador IoT online!"


@app.get("/health")
def health():
    return jsonify({
        "ok": True,
        "servico": "orquestrador-iot-azure",
        "azureConfigurado": bool(AZURE_API_URL),
        "timestamp": utc_now_iso(),
    })


@app.get("/api/medidas")
@app.get("/api/temperaturas")
@app.get("/api/umidades")
@app.get("/api/umidade")
@app.get("/api/humidade")
def api_get_medidas():
    return jsonify(get_telemetry())


@app.get("/api/alertas")
def api_get_alertas():
    return jsonify(get_alerts())


@app.delete("/api/alertas")
def api_delete_alertas():
    clear_alerts()
    return jsonify({"ok": True, "mensagem": "Alertas em memoria limpos"}), 200


@app.post("/api/esp32/telemetria")
def esp32_post_telemetria():
    try:
        data = request.get_json()
        if not data:
            return jsonify({"erro": "JSON invalido ou ausente"}), 400

        atualizada = update_telemetry(data)
        return jsonify({
            "ok": True,
            "mensagem": "Telemetria recebida com sucesso",
            "dados": atualizada,
        }), 200
    except Exception as e:
        return jsonify({"erro": str(e)}), 500


@app.post("/api/esp32/alertas")
def esp32_post_alertas():
    try:
        data = request.get_json()
        if not data:
            return jsonify({"erro": "JSON invalido ou ausente"}), 400

        severidade = data.get("severidade", "ALTA")
        status_normalizado = normalizar_status_alerta(data.get("status"), severidade)

        alerta = {
            "sensorId": data.get("sensorId", "esp32-tres-sensores"),
            "descricao": data.get("descricao", "Alerta recebido do ESP32"),
            "tipoAlerta": data.get("tipoAlerta", "Leitura Anomala"),
            "severidade": severidade,
            "status": status_normalizado,
            "dataHora": utc_now_iso(),
            "sensorComProblema": data.get("sensorComProblema"),
            "temperaturaMedia": data.get("temperaturaMedia"),
            "umidadeMedia": data.get("umidadeMedia"),
            "temperaturaSensor": data.get("temperaturaSensor"),
            "umidadeSensor": data.get("umidadeSensor"),
        }

        # 1. Salva imediatamente em memória para o App Mobile ler via /api/alertas
        alerta_local = dict(alerta)
        azure_sync = criar_tarefa_manutencao(alerta)
        alerta_local["azureSync"] = azure_sync
        push_alert(alerta_local)

        return jsonify({
            "ok": True,
            "mensagem": "Alerta registrado no orquestrador IoT",
            "alerta": alerta_local,
        }), 200
    except Exception as e:
        return jsonify({"erro": str(e)}), 500


@app.get("/api/azure/lotes")
def get_lotes_azure():
    try:
        dados = consultar_endpoint_azure("/api/lotes", dict(request.args))
        return jsonify(dados), 200
    except requests.HTTPError as e:
        status = e.response.status_code if e.response is not None else 500
        detalhe = e.response.text if e.response is not None else str(e)
        return jsonify({"erro": "Erro ao buscar lotes no Azure", "detalhe": detalhe}), status
    except Exception as e:
        return jsonify({"erro": str(e)}), 500


@app.get("/api/azure/catalogo")
def get_catalogo_azure():
    try:
        dados = consultar_endpoint_azure("/api/catalogo", dict(request.args))
        return jsonify(dados), 200
    except requests.HTTPError as e:
        status = e.response.status_code if e.response is not None else 500
        detalhe = e.response.text if e.response is not None else str(e)
        return jsonify({"erro": "Erro ao buscar catalogo no Azure", "detalhe": detalhe}), status
    except Exception as e:
        return jsonify({"erro": str(e)}), 500


@app.get("/api/azure/inventario")
def get_inventario_azure():
    try:
        dados = consultar_endpoint_azure("/api/inventario", dict(request.args))
        return jsonify(dados), 200
    except requests.HTTPError as e:
        status = e.response.status_code if e.response is not None else 500
        detalhe = e.response.text if e.response is not None else str(e)
        return jsonify({"erro": "Erro ao buscar inventario no Azure", "detalhe": detalhe}), status
    except Exception as e:
        return jsonify({"erro": str(e)}), 500


@app.get("/api/azure/tarefas")
def get_tarefas_azure():
    try:
        dados = consultar_endpoint_azure("/api/tarefas", dict(request.args))
        return jsonify(dados), 200
    except requests.HTTPError as e:
        status = e.response.status_code if e.response is not None else 500
        detalhe = e.response.text if e.response is not None else str(e)
        return jsonify({"erro": "Erro ao buscar tarefas no Azure", "detalhe": detalhe}), status
    except Exception as e:
        return jsonify({"erro": str(e)}), 500


if __name__ == "__main__":
    print_server_info()
    app.run(host=HOST, port=PORT, debug=True)
