# 🔥 AI-Assisted Firefighter Robot

An autonomous + teleoperated firefighting robot that detects fire in real time using a YOLOv5 deep learning model and can either be piloted manually through a web dashboard or navigate and extinguish a fire on its own.

Built as a semester project at the **École Nationale d'Ingénieurs de Sousse** (Génie Télécommunication Embarqué), 2025–2026.

---

## Overview

Firefighters face toxic smoke, structural collapse, and extreme heat every time they respond to a blaze — and every minute of delay makes the fire harder to control. This project explores how a low-cost mobile robot, combined with computer vision, can detect a fire early and act before a human ever needs to enter the danger zone.

The robot combines:
- **Computer vision** — a YOLOv5 model trained to detect flames from a live video feed
- **Sensor fusion** — 3 ultrasonic sensors (obstacle avoidance) + 3 IR flame sensors (fire confirmation)
- **Dual control modes** — manual teleoperation via a web dashboard, or fully autonomous detect-navigate-extinguish
- **A water pump extinguishing system** activated automatically or on command

## Results

| Metric | Result |
|---|---|
| Fire detection precision (YOLOv5, mAP@0.5) | **94.2%** |
| Autonomous mission success rate | **90%** |
| Obstacle avoidance | **0 collisions / 50 tests** |
| Command + video latency | **< 300 ms** |
| Continuous battery autonomy | **23 minutes** |
| Time to extinguish (once in position) | **< 10 seconds** |
| Prototype cost | **~400 TND** (student budget) |

Full methodology, sensor calibration, dataset details, and test protocol are in the [project report](docs/Rapport_AI_assisted_firefighter.pdf).

## Architecture

```mermaid
flowchart LR
    U["👤 Operator<br/>(Web Dashboard)"] <--> S["🐍 Python Server<br/>FastAPI + YOLOv5"]
    S <--> C["📷 ESP32-CAM<br/>video stream + fire flag"]
    S <--> R["🤖 ESP32 Robot<br/>motors, pump, sensors"]
    C -. "Serial2 link" .- R
```

**Data flow:**
1. ESP32-CAM streams live video to the Python server
2. The server runs YOLOv5 inference on each frame
3. Detection results + sensor telemetry are pushed to the web interface
4. Operator commands (or autonomous decisions) are sent back down to the ESP32 robot

## Features

- Live annotated video feed (bounding boxes drawn on detected flames)
- Manual controls: forward / back / left / right / stop / spray
- One-click Manual ↔ Automatic mode switch, with an emergency stop
- Real-time sensor dashboard (3× ultrasonic, 3× flame)
- 15×15 interactive grid map showing the robot's position, obstacles, and detected fire, with trajectory replay
- Audio + visual fire alarm overlay
- Configurable robot IP with a built-in ping test

## Hardware

| Component | Role |
|---|---|
| ESP32 (NodeMCU) | Main controller — motors, pump, sensors |
| ESP32-CAM (OV2640) | Video capture and streaming |
| 3× HC-SR04 | Ultrasonic obstacle detection (front / left / right) |
| 3× IR flame sensor | Primary fire detection (front / left / right) |
| 4× DC motor + L298N driver | Motion |
| 5V water pump + relay | Fire extinguishing |
| Li-Ion/LiPo battery + power bank | Power (robot + camera) |

## Software Stack

- **AI / Vision:** Python, PyTorch, Ultralytics YOLOv5, OpenCV
- **Backend:** FastAPI, Uvicorn
- **Firmware:** Arduino (C++) for ESP32 / ESP32-CAM
- **Frontend:** HTML5, CSS3, vanilla JavaScript (Canvas API, Web Audio API)

## Repository Structure

```
ai-assisted-firefighter-robot/
├── docs/                      # Full project report (PDF)
├── server/                    # Python AI backend
│   ├── fire_server.py         # Main FastAPI server (YOLOv5 inference + robot comms)
│   ├── requirements.txt
│   ├── models/
│   │   └── best.pt            # Trained YOLOv5 weights
│   └── experiments/           # Earlier server prototypes, kept for history
├── firmware/
│   ├── esp32_cam/              # Camera board: streaming + fire-flag endpoint
│   └── esp32_robot/            # Robot controller: motors, pump, sensors
├── web/                        # Control dashboard (HTML/CSS/JS)
├── firebase/                   # Firebase config
└── config/
    └── network.example.txt     # Example network / IP layout
```

## Getting Started

### 1. Server (fire detection + control API)
```bash
cd server
python -m venv venv
source venv/bin/activate      # Windows: venv\Scripts\activate
pip install -r requirements.txt
python fire_server.py
# Server runs at http://localhost:8000
```

### 2. Firmware (Arduino IDE)
1. Install ESP32 board support ([guide](https://github.com/espressif/arduino-esp32))
2. fill in your own WiFi SSID/password
3. Flash `firmware/esp32_cam/CameraWebServer.ino` to the ESP32-CAM
4. Flash `firmware/esp32_robot/aifiredetector_with_esp-cam.ino` to the ESP32 robot controller

### 3. Web dashboard
1. Open `web/index.html` in a modern browser
2. Set the robot's IP in the Settings panel (or edit `ROBOT_BASE` directly in `script.js`)
3. Click **Tester Ping** to confirm connectivity, then drive with the on-screen controls

Full setup, network layout, and a troubleshooting checklist are in the report's Annexes E and F.

## Roadmap

- [ ] SLAM-based navigation (LIDAR + ROS) for larger environments
- [ ] Gas sensors (MQ-2/7/135) + thermal camera for multi-hazard detection
- [ ] IP65/67 enclosure and extended battery (6S 10Ah) for field durability
- [ ] Multi-class detection (fire type, smoke density, people/animals in danger)
- [ ] LoRa/4G for long-range control and multi-robot coordination

## Team

Nasr Haithem · Edris Ayari · Mayssa Fk · Tasnim Khefifi · Sarra Mansour

Supervised by Mme Imen Mezgheni & Mme Abir Mhenni — École Nationale d'Ingénieurs de Sousse

## License

This project is released under the [MIT License](LICENSE).

---

*Robots will never replace firefighters — but they can become one of their most valuable allies.*
