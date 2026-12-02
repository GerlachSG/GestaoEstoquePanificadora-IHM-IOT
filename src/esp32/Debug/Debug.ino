#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <DHT.h>

#define DHTTYPE DHT11
#define DHTPIN1 4
#define DHTPIN2 5
#define DHTPIN3 21

const char* WIFI_SSID = "Blue Whale Storm"; // "WIFI_IOT_CFP301";
const char* WIFI_PASSWORD = "Sesi2020";     // "Ac3sn0cfp1@iot";

// URL base do servidor IoT (sem "/" no final):
// - Mesma rede Wi-Fi do PC: use "http://IP_LOCAL_DO_PC:8081" (ex: "http://192.168.15.6:8081")
// - Outra rede / Wi-Fi isolado: use direto a URL HTTPS do ngrok (ex: "https://seu-dominio.ngrok-free.app")
const char* IOT_BASE_URL = "http://192.168.15.6:8081";

// =========================
// DEBUG DOS SENSORES
// =========================
const bool DEBUG_SENSOR_1 = true;
const bool DEBUG_SENSOR_2 = true;
const bool DEBUG_SENSOR_3 = true;

const float DEBUG_TEMP_BASE_1 = 24.0;
const float DEBUG_TEMP_BASE_2 = 24.5;
const float DEBUG_TEMP_BASE_3 = 25.0;
const float DEBUG_UMID_BASE_1 = 55.0;
const float DEBUG_UMID_BASE_2 = 56.0;
const float DEBUG_UMID_BASE_3 = 54.0;

// =========================
// ALERTA MANUAL VIA SERIAL
// =========================
bool alertaManualAtivo = false;
int sensorAlertaManual = 1;
float acrescimoAlertaManual = 12.0;

// =========================
// LIMITES
// =========================
const float LIMITE_TEMP = 5.0;
const float LIMITE_UMID = 35.0;
const unsigned long COOLDOWN_ALERTA = 30000;
const unsigned long INTERVALO_LEITURA = 2500;

DHT dht1(DHTPIN1, DHTTYPE);
DHT dht2(DHTPIN2, DHTTYPE);
DHT dht3(DHTPIN3, DHTTYPE);

unsigned long ultimoAlertaTemp[3] = {0, 0, 0};
unsigned long ultimoAlertaUmid[3] = {0, 0, 0};
unsigned long ultimaLeitura = 0;
int cicloDebug = 0;

void conectarWiFi() {
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Conectando no Wi-Fi");

  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }

  Serial.println("\nWi-Fi conectado!");
  Serial.print("IP do ESP32: ");
  Serial.println(WiFi.localIP());
}

void garantirWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;

  Serial.println("Wi-Fi caiu. Tentando reconectar...");
  WiFi.disconnect();
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  unsigned long inicio = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - inicio < 10000) {
    delay(500);
    Serial.print(".");
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\nWi-Fi reconectado!");
    Serial.print("IP do ESP32: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("\nFalha ao reconectar Wi-Fi.");
  }
}

bool podeEnviar(unsigned long ultimoEnvio) {
  return millis() - ultimoEnvio >= COOLDOWN_ALERTA;
}

String montarUrl(const char* endpoint) {
  String base = String(IOT_BASE_URL);
  base.trim();
  if (base.endsWith("/")) {
    base.remove(base.length() - 1);
  }
  return base + String(endpoint);
}

bool enviarJson(const char* endpoint, String json) {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("Wi-Fi desconectado. Nao foi possivel enviar requisicao.");
    return false;
  }

  String url = montarUrl(endpoint);
  HTTPClient http;
  WiFiClientSecure secureClient;

  if (url.startsWith("https://")) {
    secureClient.setInsecure();
    http.begin(secureClient, url);
  } else {
    http.begin(url);
  }

  http.addHeader("Content-Type", "application/json");
  http.addHeader("Accept", "application/json");
  http.addHeader("ngrok-skip-browser-warning", "true");
  http.addHeader("Bypass-Tunnel-Reminder", "true");

  Serial.print("POST -> ");
  Serial.println(url);
  Serial.println(json);

  int code = http.POST(json);

  Serial.print("HTTP code: ");
  Serial.println(code);

  if (code > 0) {
    String resposta = http.getString();
    Serial.println("Resposta do servidor:");
    Serial.println(resposta);
    http.end();
    return code >= 200 && code < 300;
  } else {
    Serial.print("Erro na requisicao: ");
    Serial.println(http.errorToString(code));
    http.end();
    return false;
  }
}

void enviarTelemetria(float t1, float h1, float t2, float h2, float t3, float h3, float mediaTemp, float mediaUmid, bool anomaliaAtiva) {
  String json = "{";
  json += "\"sensorId\":\"esp32-tres-sensores\",";
  json += "\"t1\":" + (isnan(t1) ? String("null") : String(t1, 2)) + ",";
  json += "\"h1\":" + (isnan(h1) ? String("null") : String(h1, 2)) + ",";
  json += "\"t2\":" + (isnan(t2) ? String("null") : String(t2, 2)) + ",";
  json += "\"h2\":" + (isnan(h2) ? String("null") : String(h2, 2)) + ",";
  json += "\"t3\":" + (isnan(t3) ? String("null") : String(t3, 2)) + ",";
  json += "\"h3\":" + (isnan(h3) ? String("null") : String(h3, 2)) + ",";
  json += "\"mediaTemp\":" + String(mediaTemp, 2) + ",";
  json += "\"mediaUmid\":" + String(mediaUmid, 2) + ",";
  json += "\"anomaliaAtiva\":" + String(anomaliaAtiva ? "true" : "false");
  json += "}";

  Serial.println("Enviando telemetria...");
  enviarJson("/api/esp32/telemetria", json);
}

void enviarAlerta(String descricao, String tipoAlerta, int sensor, float mediaTemp, float mediaUmid, float tempSensor, float umidSensor) {
  String json = "{";
  json += "\"sensorId\":\"esp32-tres-sensores\",";
  json += "\"descricao\":\"" + descricao + "\",";
  json += "\"tipoAlerta\":\"" + tipoAlerta + "\",";
  json += "\"severidade\":\"ALTA\",";
  json += "\"status\":\"urgente\",";
  json += "\"sensorComProblema\":" + String(sensor) + ",";
  json += "\"temperaturaMedia\":" + String(mediaTemp, 2) + ",";
  json += "\"umidadeMedia\":" + String(mediaUmid, 2) + ",";
  json += "\"temperaturaSensor\":" + (isnan(tempSensor) ? String("null") : String(tempSensor, 2)) + ",";
  json += "\"umidadeSensor\":" + (isnan(umidSensor) ? String("null") : String(umidSensor, 2));
  json += "}";

  Serial.println("Enviando alerta...");
  enviarJson("/api/esp32/alertas", json);
}

float getDebugTempSensor1() {
  return DEBUG_TEMP_BASE_1;
}

float getDebugHumidityOscilando(float base, int offset) {
  return base + ((cicloDebug + offset) % 3);
}

void lerSensor1(float &t, float &h) {
  if (DEBUG_SENSOR_1) {
    t = getDebugTempSensor1();
    h = getDebugHumidityOscilando(DEBUG_UMID_BASE_1, 0);
  } else {
    t = dht1.readTemperature();
    h = dht1.readHumidity();
  }
}

void lerSensor2(float &t, float &h) {
  if (DEBUG_SENSOR_2) {
    t = DEBUG_TEMP_BASE_2;
    h = getDebugHumidityOscilando(DEBUG_UMID_BASE_2, 1);
  } else {
    t = dht2.readTemperature();
    h = dht2.readHumidity();
  }
}

void lerSensor3(float &t, float &h) {
  if (DEBUG_SENSOR_3) {
    t = DEBUG_TEMP_BASE_3;
    h = getDebugHumidityOscilando(DEBUG_UMID_BASE_3, 2);
  } else {
    t = dht3.readTemperature();
    h = dht3.readHumidity();
  }
}

void imprimirLeituraSensor(const char* nome, float t, float h, bool debugAtivo) {
  Serial.print(nome);
  Serial.print(" -> Temp: ");
  if (isnan(t)) Serial.print("ERRO");
  else Serial.print(t);

  Serial.print(" C | Umidade: ");
  if (isnan(h)) Serial.println("ERRO");
  else {
    Serial.print(h);
    Serial.println(" %");
  }

  if (debugAtivo) Serial.println("   [DEBUG ATIVO]");
}

void lerComandoSerial() {
  if (!Serial.available()) return;

  String comando = Serial.readStringUntil('\n');
  comando.trim();
  comando.toLowerCase();

  if (comando == "alerta" || comando == "alerta1") {
    alertaManualAtivo = true;
    sensorAlertaManual = 1;
    Serial.println("SIMULACAO DE ALERTA ATIVADA NO SENSOR 1");
  } else if (comando == "alerta2") {
    alertaManualAtivo = true;
    sensorAlertaManual = 2;
    Serial.println("SIMULACAO DE ALERTA ATIVADA NO SENSOR 2");
  } else if (comando == "alerta3") {
    alertaManualAtivo = true;
    sensorAlertaManual = 3;
    Serial.println("SIMULACAO DE ALERTA ATIVADA NO SENSOR 3");
  } else if (comando == "normal") {
    alertaManualAtivo = false;
    Serial.println("SIMULACAO DESATIVADA");
  } else if (comando.startsWith("acrescimo ")) {
    String valor = comando.substring(10);
    acrescimoAlertaManual = valor.toFloat();
    Serial.print("NOVO ACRESCIMO DE ALERTA: ");
    Serial.println(acrescimoAlertaManual);
  } else {
    Serial.println("Comando desconhecido. Use: alerta, alerta1, alerta2, alerta3, normal ou 'acrescimo 12'");
  }
}

void setup() {
  Serial.begin(115200);
  Serial.println("Sistema de monitoramento com 3 DHT11 (DEBUG)");
  Serial.println("Modo debug por sensor habilitavel por true/false");
  Serial.println("Comandos seriais: alerta, alerta1, alerta2, alerta3, normal, acrescimo 12");

  dht1.begin();
  dht2.begin();
  dht3.begin();

  conectarWiFi();
}

void loop() {
  lerComandoSerial();
  garantirWiFi();

  if (millis() - ultimaLeitura < INTERVALO_LEITURA) {
    return;
  }

  ultimaLeitura = millis();
  cicloDebug++;

  float t1, h1, t2, h2, t3, h3;

  lerSensor1(t1, h1);
  lerSensor2(t2, h2);
  lerSensor3(t3, h3);

  if (alertaManualAtivo) {
    if (sensorAlertaManual == 1 && !isnan(t1)) t1 += acrescimoAlertaManual;
    if (sensorAlertaManual == 2 && !isnan(t2)) t2 += acrescimoAlertaManual;
    if (sensorAlertaManual == 3 && !isnan(t3)) t3 += acrescimoAlertaManual;
    Serial.println(">>> ALERTA MANUAL INJETADO VIA SERIAL <<<");
  }

  int validosTemp = 0;
  int validosUmid = 0;
  float somaTemp = 0;
  float somaUmid = 0;

  if (!isnan(t1)) { somaTemp += t1; validosTemp++; }
  if (!isnan(t2)) { somaTemp += t2; validosTemp++; }
  if (!isnan(t3)) { somaTemp += t3; validosTemp++; }

  if (!isnan(h1)) { somaUmid += h1; validosUmid++; }
  if (!isnan(h2)) { somaUmid += h2; validosUmid++; }
  if (!isnan(h3)) { somaUmid += h3; validosUmid++; }

  if (validosTemp == 0 || validosUmid == 0) {
    Serial.println("ERRO: nenhum valor valido suficiente para calcular media.");
    Serial.println("--------------------------------------------------");
    return;
  }

  float mediaTemp = somaTemp / validosTemp;
  float mediaUmid = somaUmid / validosUmid;

  bool anomaliaT1 = !isnan(t1) && abs(t1 - mediaTemp) > LIMITE_TEMP;
  bool anomaliaT2 = !isnan(t2) && abs(t2 - mediaTemp) > LIMITE_TEMP;
  bool anomaliaT3 = !isnan(t3) && abs(t3 - mediaTemp) > LIMITE_TEMP;
  bool anomaliaH1 = !isnan(h1) && abs(h1 - mediaUmid) > LIMITE_UMID;
  bool anomaliaH2 = !isnan(h2) && abs(h2 - mediaUmid) > LIMITE_UMID;
  bool anomaliaH3 = !isnan(h3) && abs(h3 - mediaUmid) > LIMITE_UMID;
  bool anomaliaAtiva = anomaliaT1 || anomaliaT2 || anomaliaT3 || anomaliaH1 || anomaliaH2 || anomaliaH3;

  Serial.println("===== LEITURA DOS SENSORES =====");
  imprimirLeituraSensor("Sensor 1", t1, h1, DEBUG_SENSOR_1);
  imprimirLeituraSensor("Sensor 2", t2, h2, DEBUG_SENSOR_2);
  imprimirLeituraSensor("Sensor 3", t3, h3, DEBUG_SENSOR_3);

  Serial.println("----------------------------------");
  Serial.print("Media Temperatura: ");
  Serial.print(mediaTemp);
  Serial.println(" C");

  Serial.print("Media Umidade: ");
  Serial.print(mediaUmid);
  Serial.println(" %");

  enviarTelemetria(t1, h1, t2, h2, t3, h3, mediaTemp, mediaUmid, anomaliaAtiva);

  if (anomaliaT1 && podeEnviar(ultimoAlertaTemp[0])) {
    Serial.println("ALERTA: Sensor 1 com temperatura muito diferente da media!");
    enviarAlerta("Sensor 1 com temperatura muito diferente da media", "Temperatura Alta", 1, mediaTemp, mediaUmid, t1, h1);
    ultimoAlertaTemp[0] = millis();
  }

  if (anomaliaT2 && podeEnviar(ultimoAlertaTemp[1])) {
    Serial.println("ALERTA: Sensor 2 com temperatura muito diferente da media!");
    enviarAlerta("Sensor 2 com temperatura muito diferente da media", "Temperatura Alta", 2, mediaTemp, mediaUmid, t2, h2);
    ultimoAlertaTemp[1] = millis();
  }

  if (anomaliaT3 && podeEnviar(ultimoAlertaTemp[2])) {
    Serial.println("ALERTA: Sensor 3 com temperatura muito diferente da media!");
    enviarAlerta("Sensor 3 com temperatura muito diferente da media", "Temperatura Alta", 3, mediaTemp, mediaUmid, t3, h3);
    ultimoAlertaTemp[2] = millis();
  }

  if (anomaliaH1 && podeEnviar(ultimoAlertaUmid[0])) {
    Serial.println("ALERTA: Sensor 1 com umidade muito diferente da media!");
    enviarAlerta("Sensor 1 com umidade muito diferente da media", "Umidade Alta", 1, mediaTemp, mediaUmid, t1, h1);
    ultimoAlertaUmid[0] = millis();
  }

  if (anomaliaH2 && podeEnviar(ultimoAlertaUmid[1])) {
    Serial.println("ALERTA: Sensor 2 com umidade muito diferente da media!");
    enviarAlerta("Sensor 2 com umidade muito diferente da media", "Umidade Alta", 2, mediaTemp, mediaUmid, t2, h2);
    ultimoAlertaUmid[1] = millis();
  }

  if (anomaliaH3 && podeEnviar(ultimoAlertaUmid[2])) {
    Serial.println("ALERTA: Sensor 3 com umidade muito diferente da media!");
    enviarAlerta("Sensor 3 com umidade muito diferente da media", "Umidade Alta", 3, mediaTemp, mediaUmid, t3, h3);
    ultimoAlertaUmid[2] = millis();
  }

  Serial.println("==================================================");
}
