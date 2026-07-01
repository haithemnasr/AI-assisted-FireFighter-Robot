#include <Arduino.h>
#include <WiFi.h>
#include <WebServer.h>
#include <HardwareSerial.h>

// ================= WIFI CONFIG =================
const char* ssid = "YOUR_WIFI_SSID";
const char* password = "YOUR_WIFI_PASSWORD";

WebServer server(80);

// ================= PIN DEFINITIONS =================
const int ENA = 14;
const int IN1 = 26;
const int IN2 = 27;
const int ENB = 15;
const int IN3 = 32;
const int IN4 = 33;

const int PUMP_PIN = 25; // Active LOW

const int FLAME_L = 34;
const int FLAME_C = 35;
const int FLAME_R = 21;

const int TRIG_L = 18;  const int ECHO_L = 19;
const int TRIG_C = 5;   const int ECHO_C = 4;
const int TRIG_R = 17;  const int ECHO_R = 16;

const int CAM_RX_PIN = 13; 
const int CAM_TX_PIN = -1;

// ================= VARIABLES =================
int distL, distC, distR;
int SPEED_FORWARD = 90; 
int SPEED_TURN = 80;

const int TIME_180_TURN = 1500;
const int TIME_90_TURN = 700;
const int TIME_45_TURN = 350;
const int TIME_BACKUP = 300;

unsigned long actionEndTime = 0; 
bool isMoving = false;

bool aiFireDetected = false;
unsigned long lastAiSignalTime = 0;
bool autoMode = false; // Default: MANUAL mode

int flammeL_val = 0;
int flammeC_val = 0;
int flammeR_val = 0;

// *** NEW: Manual control state ***
unsigned long lastManualCommandTime = 0;
const unsigned long MANUAL_COMMAND_DURATION = 500; // 500ms per button press
enum ManualCommand { CMD_NONE, CMD_FORWARD, CMD_BACKWARD, CMD_LEFT, CMD_RIGHT };
ManualCommand currentManualCommand = CMD_NONE;

// ================= FUNCTION PROTOTYPES =================
void moveForward(int speed);
void moveBackward(int speed);
void startTurnLeftInPlace(int timeMs);
void startTurnRightInPlace(int timeMs);
void stopMotors();
int readUltrasonic(int trig, int echo);
void setupWebServer();
void autonomousMode();
void handleManualControl();

// ================= SETUP =================
void setup() {
  Serial.begin(115200);
  Serial1.begin(115200, SERIAL_8N1, CAM_RX_PIN, CAM_TX_PIN); 
  Serial.println("Initialized Serial1 for AI on GPIO 13 @ 115200.");

  pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);
  pinMode(ENA, OUTPUT); pinMode(ENB, OUTPUT);

  pinMode(PUMP_PIN, OUTPUT);
  digitalWrite(PUMP_PIN, LOW); // OFF

  pinMode(FLAME_L, INPUT); pinMode(FLAME_C, INPUT); pinMode(FLAME_R, INPUT);
  pinMode(TRIG_L, OUTPUT); pinMode(ECHO_L, INPUT);
  pinMode(TRIG_C, OUTPUT); pinMode(ECHO_C, INPUT);
  pinMode(TRIG_R, OUTPUT); pinMode(ECHO_R, INPUT);

  stopMotors();
  
  Serial.print("Connecting to WiFi");
  WiFi.begin(ssid, password);
  
  unsigned long startAttemptTime = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - startAttemptTime < 20000) {
    delay(500);
    Serial.print(".");
  }
  
  if(WiFi.status() == WL_CONNECTED) {
    Serial.println("\nWiFi connected!");
    Serial.print("IP Address: ");
    Serial.println(WiFi.localIP());
    
    setupWebServer();
    server.begin();
    Serial.println("Web server started");
  } else {
    Serial.println("\nWiFi connection failed!");
  }
  
  Serial.println("FireFighter Robot Ready (MANUAL MODE)");
}

// ================= WEB SERVER SETUP =================
void setupWebServer() {
  // *** FIXED MANUAL CONTROLS ***
  server.on("/forward", []() {
    if(!autoMode) {
      currentManualCommand = CMD_FORWARD;
      lastManualCommandTime = millis();
      Serial.println("Manual: FORWARD");
    }
    server.send(200, "text/plain", "OK");
  });
  
  server.on("/backward", []() {
    if(!autoMode) {
      currentManualCommand = CMD_BACKWARD;
      lastManualCommandTime = millis();
      Serial.println("Manual: BACKWARD");
    }
    server.send(200, "text/plain", "OK");
  });
  
  server.on("/left", []() {
    if(!autoMode) {
      currentManualCommand = CMD_LEFT;
      lastManualCommandTime = millis();
      Serial.println("Manual: LEFT");
    }
    server.send(200, "text/plain", "OK");
  });
  
  server.on("/right", []() {
    if(!autoMode) {
      currentManualCommand = CMD_RIGHT;
      lastManualCommandTime = millis();
      Serial.println("Manual: RIGHT");
    }
    server.send(200, "text/plain", "OK");
  });
  
  server.on("/stop", []() {
    stopMotors();
    currentManualCommand = CMD_NONE;
    autoMode = false;
    Serial.println("STOP");
    server.send(200, "text/plain", "OK");
  });
  
  server.on("/spray", []() {
    Serial.println("Manual SPRAY");
    digitalWrite(PUMP_PIN, HIGH);
    delay(2000);
    digitalWrite(PUMP_PIN, LOW);
    server.send(200, "text/plain", "OK");
  });
  
  server.on("/auto", []() {
    autoMode = true;
    currentManualCommand = CMD_NONE;
    Serial.println("AUTO mode activated");
    server.send(200, "text/plain", "AUTO");
  });
  
  server.on("/manual", []() {
    autoMode = false;
    currentManualCommand = CMD_NONE;
    stopMotors();
    Serial.println("MANUAL mode activated");
    server.send(200, "text/plain", "MANUAL");
  });
  
  server.on("/ia_status", []() {
    String status = aiFireDetected ? "FIRE" : "NO_FIRE";
    server.send(200, "text/plain", status);
  });
  
  server.on("/sensors", []() {
    String json = "{";
    json += "\"ultra_front\":" + String(distC) + ",";
    json += "\"ultra_left\":" + String(distL) + ",";
    json += "\"ultra_right\":" + String(distR) + ",";
    json += "\"flamme_front\":" + String(flammeC_val) + ",";
    json += "\"flamme_left\":" + String(flammeL_val) + ",";
    json += "\"flamme_right\":" + String(flammeR_val) + ",";
    json += "\"battery\":85";
    json += "}";
    server.send(200, "application/json", json);
  });
  
  server.on("/ping", []() {
    server.send(200, "text/plain", "pong");
  });
  
  server.enableCORS(true);
}

// ================= LOOP =================
void loop() {
  if(WiFi.status() == WL_CONNECTED) {
    server.handleClient();
  }
  
  // Read AI signal
  if (Serial1.available() > 0) {
    char incomingSignal = Serial1.read();
    if (incomingSignal == 'F') { 
      aiFireDetected = true; 
      lastAiSignalTime = millis(); 
    }
    else if (incomingSignal == 'N') { 
      aiFireDetected = false; 
    }
  }
  
  if (millis() - lastAiSignalTime > 2000) {
    aiFireDetected = false;
  }

  // Read sensors
  distL = readUltrasonic(TRIG_L, ECHO_L);
  distC = readUltrasonic(TRIG_C, ECHO_C);
  distR = readUltrasonic(TRIG_R, ECHO_R);

  bool fireL = digitalRead(FLAME_L) == LOW;
  bool fireC = digitalRead(FLAME_C) == LOW;
  bool fireR = digitalRead(FLAME_R) == LOW;
  
  flammeL_val = fireL ? 1 : 0;
  flammeC_val = fireC ? 1 : 0;
  flammeR_val = fireR ? 1 : 0;
  
  bool flameDetected = fireL || fireC || fireR || aiFireDetected;

  // FIRE FIGHTING - ABSOLUTE PRIORITY
  if (flameDetected) {
    stopMotors();
    digitalWrite(PUMP_PIN, HIGH);
    return; // Skip everything else
  } else {
    digitalWrite(PUMP_PIN, LOW);
  }

  // Execute or end current autonomous maneuver
  if (isMoving) {
    if (millis() < actionEndTime) {
      return;
    } else {
      stopMotors();
      isMoving = false;
    }
  }

  // MANUAL or AUTO mode
  if (autoMode) {
    autonomousMode();
  } else {
    handleManualControl();
  }
}

// ================= MANUAL CONTROL HANDLER =================
void handleManualControl() {
  // Check if manual command is still active
  if (currentManualCommand != CMD_NONE) {
    if (millis() - lastManualCommandTime < MANUAL_COMMAND_DURATION) {
      // Execute the command
      switch(currentManualCommand) {
        case CMD_FORWARD:
          moveForward(SPEED_FORWARD);
          break;
        case CMD_BACKWARD:
          moveBackward(SPEED_FORWARD);
          break;
        case CMD_LEFT:
          digitalWrite(IN1, LOW);  digitalWrite(IN2, HIGH);
          digitalWrite(IN3, HIGH); digitalWrite(IN4, LOW);
          analogWrite(ENA, SPEED_TURN);
          analogWrite(ENB, SPEED_TURN);
          break;
        case CMD_RIGHT:
          digitalWrite(IN1, HIGH); digitalWrite(IN2, LOW);
          digitalWrite(IN3, LOW);  digitalWrite(IN4, HIGH);
          analogWrite(ENA, SPEED_TURN);
          analogWrite(ENB, SPEED_TURN);
          break;
        default:
          stopMotors();
          break;
      }
    } else {
      // Command duration expired
      stopMotors();
      currentManualCommand = CMD_NONE;
    }
  } else {
    // No active command - robot should be stopped
    stopMotors();
  }
}

// ================= AUTONOMOUS MODE =================
void autonomousMode() {
  int SAFE = 25;

  if (distC < SAFE && distL < SAFE && distR < SAFE) {
    Serial.println("DEAD END -> 180 turn");
    moveBackward(SPEED_FORWARD);
    actionEndTime = millis() + TIME_BACKUP;
    isMoving = true;
    return;
  }

  if (distC < SAFE) {
    Serial.println("Center blocked -> Smart turn");
    moveBackward(SPEED_FORWARD);
    delay(TIME_BACKUP);
    
    if (distL > distR) {
      startTurnLeftInPlace(TIME_90_TURN);
    } else {
      startTurnRightInPlace(TIME_90_TURN);
    }
    return;
  }

  if (distR < SAFE) {
    Serial.println("Wall right -> Nudge left");
    startTurnLeftInPlace(TIME_45_TURN);
    return;
  }

  if (distL < SAFE) {
    Serial.println("Wall left -> Nudge right");
    startTurnRightInPlace(TIME_45_TURN);
    return;
  }

  moveForward(SPEED_FORWARD);
}

// ================= MOTOR CONTROL =================
void moveForward(int speed) {
  digitalWrite(IN1, HIGH); digitalWrite(IN2, LOW);
  digitalWrite(IN3, HIGH); digitalWrite(IN4, LOW);
  analogWrite(ENA, speed); analogWrite(ENB, speed);
}

void moveBackward(int speed) {
  digitalWrite(IN1, LOW); digitalWrite(IN2, HIGH);
  digitalWrite(IN3, LOW); digitalWrite(IN4, HIGH);
  analogWrite(ENA, speed); analogWrite(ENB, speed);
}

void startTurnLeftInPlace(int timeMs) {
  digitalWrite(IN1, LOW);  digitalWrite(IN2, HIGH);
  digitalWrite(IN3, HIGH); digitalWrite(IN4, LOW);
  analogWrite(ENA, SPEED_TURN);
  analogWrite(ENB, SPEED_TURN);
  
  actionEndTime = millis() + timeMs;
  isMoving = true;
}

void startTurnRightInPlace(int timeMs) {
  digitalWrite(IN1, HIGH); digitalWrite(IN2, LOW);
  digitalWrite(IN3, LOW);  digitalWrite(IN4, HIGH);
  analogWrite(ENA, SPEED_TURN);
  analogWrite(ENB, SPEED_TURN);
  
  actionEndTime = millis() + timeMs;
  isMoving = true;
}

void stopMotors() {
  digitalWrite(IN1, LOW); digitalWrite(IN2, LOW);
  digitalWrite(IN3, LOW); digitalWrite(IN4, LOW);
  analogWrite(ENA, 0); analogWrite(ENB, 0);
  isMoving = false;
}

int readUltrasonic(int trig, int echo) {
  digitalWrite(trig, LOW); delayMicroseconds(2);
  digitalWrite(trig, HIGH); delayMicroseconds(10);
  digitalWrite(trig, LOW);
  long d = pulseIn(echo, HIGH, 26000); 
  if (d == 0) return 999;
  return d * 0.034 / 2;
}