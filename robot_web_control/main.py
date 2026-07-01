from flask import Flask, request, render_template
import torch
import cv2
import numpy as np
from datetime import datetime

app = Flask(__name__)

# Charger YOLOv5
model = torch.hub.load('yolov5', 'custom', path='best.pt', source='local')

last_frame = None
last_detection = "No data"

@app.route('/')
def index():
    return f"<h1>ESP32 Fire Detection Server</h1><p>Status: {last_detection}</p>"

@app.route('/upload', methods=['POST'])
def upload():
    global last_frame, last_detection

    # Lire l’image envoyée par l’ESP32
    nparr = np.frombuffer(request.data, np.uint8)
    img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    last_frame = img

    # YOLOv5 inference
    results = model(img)
    df = results.pandas().xyxy[0]

    if not df.empty and "fire" in df['name'].values:
        last_detection = f"🔥 Fire detected at {datetime.now()}"
    else:
        last_detection = "No fire"

    print(last_detection)
    return "OK", 200

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000)
