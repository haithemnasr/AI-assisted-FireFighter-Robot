from flask import Flask, Response, send_from_directory
import cv2
import torch

app = Flask(__name__, static_folder='web')

# Charger YOLOv5
model_path = "C:/Users/ASUS/Desktop/robot_web_control/best.pt"
model = torch.hub.load('ultralytics/yolov5', 'custom', path=model_path, source='local')

# Initialiser la caméra
cap = cv2.VideoCapture(0, cv2.CAP_DSHOW)
if not cap.isOpened():
    print("Erreur: Impossible d'ouvrir la caméra")
    exit()

# Générer les frames pour le flux
def gen_frames():
    while True:
        ret, frame = cap.read()
        if not ret:
            continue

        # YOLOv5 inference
        results = model(frame)
        # Annoter l'image
        frame = results.render()[0]  # render renvoie une liste, on prend [0]

        # Encoder en JPEG
        ret, buffer = cv2.imencode('.jpg', frame)
        frame_bytes = buffer.tobytes()
        yield (b'--frame\r\n'
               b'Content-Type: image/jpeg\r\n\r\n' + frame_bytes + b'\r\n')

# Route flux vidéo
@app.route('/video_feed')
def video_feed():
    return Response(gen_frames(),
                    mimetype='multipart/x-mixed-replace; boundary=frame')

# Route interface web
@app.route('/')
def index():
    return send_from_directory('web', 'Ai-assisted Fire Fighter.html')

# Route CSS/JS
@app.route('/<path:path>')
def static_files(path):
    return send_from_directory('web', path)

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=8000, debug=True)
