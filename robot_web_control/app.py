from flask import Flask, request, jsonify
import serial  # for ESP32 communication via USB
import time

app = Flask(__name__)

# -----------------------------
# CONFIGURE SERIAL TO ESP32
# -----------------------------
# Replace 'COM3' with your ESP32 port and 115200 with your baud rate
try:
    esp32 = serial.Serial('COM3', 115200, timeout=1)
    time.sleep(2)  # wait for ESP32 to initialize
except:
    esp32 = None
    print("ESP32 not connected. Commands will be printed instead.")

# -----------------------------
# HELPER FUNCTION TO SEND TO ESP32
# -----------------------------
def send_to_esp32(cmd):
    if esp32:
        esp32.write((cmd + '\n').encode())
    else:
        print(f"[DEBUG] Sending to ESP32: {cmd}")

# -----------------------------
# ROUTES
# -----------------------------
@app.route('/')
def home():
    return "Robot Control Server Running"

# Manual command route
@app.route('/cmd')
def cmd():
    move = request.args.get('move', '')
    send_to_esp32(move)
    return jsonify({"status": "ok", "command": move})

# Set mode route
@app.route('/mode')
def mode():
    mode = request.args.get('set', '')
    send_to_esp32(f"mode:{mode}")
    return jsonify({"status": "ok", "mode": mode})

# Emergency stop route
@app.route('/stop')
def stop():
    send_to_esp32("EMERGENCY_STOP")
    return jsonify({"status": "ok", "emergency": True})

# Fire alert route (from AI server)
@app.route('/fireAlert')
def fireAlert():
    send_to_esp32("FIRE_DETECTED")
    return jsonify({"status": "ok", "fire": True})

# -----------------------------
# RUN SERVER
# -----------------------------
if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8000)
