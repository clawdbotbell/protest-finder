# NYC Protest Finder

Real-time NYC traffic camera viewer with AI-powered crowd/protest detection.

## Features

- **Live camera grid** - View 343 Manhattan traffic cameras
- **Interactive map** - Pan/zoom with scaling thumbnails
- **AI classification** - GPT-4o-mini classifies cameras as TRAFFIC/CROWD/PROTEST/EMPTY
- **Protest mode** - Cameras sorted by distance from a target location
- **Persistent results** - Classifications saved to JSON, persist across reloads

## Quick Start

```bash
# Start the server
node protest-server.js

# Open in browser
open http://localhost:8080
```

Or via Tailscale Funnel:
```bash
tailscale funnel --set-path=/protest http://127.0.0.1:8080
```

## Views

- **🔥 Protest** - Cameras nearest to protest location, sorted by distance
- **🌍 Live Map** - Interactive Leaflet map with all cameras
- **🔲 Grid** - Zone-based grid view (Downtown, Midtown, etc.)

## Classification

Click the 🤖 Classify button to run GPT-4o-mini vision on visible cameras.

Cost: ~$0.0003 per image (~$0.10 for all Manhattan cameras)

## Configuration

Edit `protest-finder.html` to change:
- `protestLocation` - lat/lng of protest center
- Zones for grid view

## Files

- `protest-finder.html` - Main UI
- `protest-server.js` - Node.js server (proxies camera API, handles classification)
- `camera-classifications.json` - Saved classification results

## Data Source

Camera feeds from [NYC DOT Traffic Cameras](https://webcams.nyctmc.org/)
