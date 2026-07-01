from fastapi import FastAPI
from fastapi.responses import StreamingResponse
import cv2
import torch

app = FastAPI()
# ESP32 camera stream
camera_url = "http://192.168.1.135:81/stream"
cap = cv2.VideoCapture(camera_url)

# --- NEW: ESP32-CAM Control URL ---
esp32_cam_ip = "192.168.1.135" 
fire_command_url = f"http://{esp32_cam_ip}/fire_command"
last_fire_state = False

# Load YOLOv5 model
from ultralytics import YOLO
import requests
model = YOLO(r"C:/Users/ASUS/Desktop/robot_web_control/best.pt")

def send_fire_command(state: bool):
    """Sends HTTP command to ESP32-CAM to update its fire_is_detected state."""
    global last_fire_state
    
    # Only send command if the state has changed
    if state != last_fire_state:
        param = "true" if state else "false"
        try:
            # Send the command to the ESP32-CAM
            response = requests.get(f"{fire_command_url}?state={param}", timeout=0.1)
            response.raise_for_status() # Raise an error for bad status codes
            print(f"Sent command: FIRE={'YES' if state else 'NO'}. ESP32-CAM responded: {response.text}")
            last_fire_state = state
        except requests.exceptions.RequestException as e:
            # Handle connection errors or timeouts
            print(f"Error sending command to ESP32-CAM: {e}")

def gen_frames():
    while True:
        success, frame = cap.read()
        if not success:
            continue
        # YOLOv5 detection
        results = model(frame, verbose=False)

        fire_detected_this_frame = False
        # Iterate over all detected boxes
        for r in results:
            if r.boxes:
                # Assuming your model only detects 'fire' (class 0 or similar)
                # You may need to check the actual class ID based on your model's training
                if torch.any(r.boxes.cls == 0):
                    fire_detected_this_frame = True
                    break
        
        send_fire_command(fire_detected_this_frame)

        # debug : voir le type et le contenu de results
        print(type(results))
        print(results)
        frame = results[0].plot()  # annotated frame

        ret, buffer = cv2.imencode('.jpg', frame)
        frame_bytes = buffer.tobytes()
        yield (b'--frame\r\n'
               b'Content-Type: image/jpeg\r\n\r\n' + frame_bytes + b'\r\n')

@app.get("/video_feed")
def video_feed():
    return StreamingResponse(gen_frames(), media_type="multipart/x-mixed-replace; boundary=frame")