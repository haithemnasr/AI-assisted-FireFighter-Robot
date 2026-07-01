import cv2
from ultralytics import YOLO

# -------------------------------
# Configuration
# -------------------------------
STREAM_URL = "http://192.168.6.9:81/stream"  # URL du flux ESP32-CAM
MODEL_PATH = "best.pt"                 # Ton modèle YOLOv5

# Charger le modèle
model = YOLO(MODEL_PATH)

# Ouvrir le flux vidéo
cap = cv2.VideoCapture(STREAM_URL)
if not cap.isOpened():
    print("❌ Impossible d'ouvrir le flux ESP32-CAM")
    exit()
print("✅ Flux ouvert, détection en cours...")

# Boucle principale
while True:
    ret, frame = cap.read()
    if not ret:
        print("❌ Impossible de lire l'image depuis le flux")
        break

    # Inference
    results = model(frame)  # détecte directement sur l'image

    # Dessiner les boîtes
    for result in results:
        boxes = result.boxes
        for box in boxes:
            x1, y1, x2, y2 = map(int, box.xyxy[0])
            conf = float(box.conf[0])
            cls = int(box.cls[0])
            label = f"{model.names[cls]} {conf:.2f}"
            cv2.rectangle(frame, (x1, y1), (x2, y2), (0, 255, 0), 2)
            cv2.putText(frame, label, (x1, y1 - 10),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 0), 2)

    # Afficher le flux
    cv2.imshow("ESP32-CAM Detection", frame)
    if cv2.waitKey(1) & 0xFF == ord('q'):
        break

cap.release()
cv2.destroyAllWindows()
