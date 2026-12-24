# Santa's Sleigh Tracker (`SLEIGH-01`)

A lightweight, static IoT telemetry monitoring dashboard built for **Stage 1** of the *Santa's Lost Gift* event.

## Overview

The dashboard simulates telemetry readings from device `SLEIGH-01` using a saved JSON feed, plots incoming values in real time, and maintains a chronological log with full playback controls. It is designed to run smoothly on desktops, laptops, tablets, and mobile phones with zero backend dependencies.

## Features

- **Real-time simulated feed** from `data/sample-readings.json` (configurable readings and interval).
- **Overview metrics** for latest reading, total received count with progress bar, sensor status, and transmission status.
- **Interactive activity graph** powered by Chart.js (with graceful fallback if the CDN is unreachable).
- **Chronological readings table** with highlight animations on newly arrived entries.
- **Playback controls** (`Start`, `Pause`, `Resume`, `Replay`, `Reset`) protected against duplicate timers.
- **Clear data-source indicator** distinguishing simulated fallback data from future live hardware feeds.
- **Input validation & error handling** for missing, malformed, or non-numeric JSON readings.
- **Future hardware readiness** — the sensor layer (`js/sensor.js`) is decoupled so an ESP32/Arduino HTTP or MQTT source can be added later.

## Technology Stack

- HTML5
- CSS3 (responsive dark IoT theme)
- Vanilla JavaScript
- JSON (saved sample telemetry feed)
- [Chart.js](https://www.chartjs.org/) (v4, loaded via CDN)

## Project Structure

```text
santas-sleigh-tracker/
├── index.html                  # Main dashboard markup
├── css/
│   └── style.css               # Responsive theme and layout styles
├── js/
│   ├── sensor.js               # JSON loader, validator & simulation timer
│   ├── chart.js                # Chart.js wrapper with fallback handling
│   └── app.js                  # UI controller connecting controls and views
├── data/
│   └── sample-readings.json    # Configurable fallback telemetry dataset
├── assets/
│   └── sleigh-icon.svg         # Minimalist app icon / favicon
├── README.md                   # Project overview
└── .gitignore                  # Git exclusion rules
```

## Running Locally

Because browsers block `fetch()` requests to local JSON files when opening `index.html` directly (`file://`), serve the folder using a simple local HTTP server:

**Option 1 — Node.js (if installed):**

```bash
cd santas-sleigh-tracker
npx serve -l 8000
```

**Option 2 — Python (if installed):**

```bash
cd santas-sleigh-tracker
python -m http.server 8000
```

**Option 3 — VS Code:** Open the folder in VS Code and click **Go Live** using the **Live Server** extension.

Then open [http://localhost:8000](http://localhost:8000) in your browser.

## Updating the Sample Feed

Edit `data/sample-readings.json`:

- `deviceId`: Display ID of the monitored device.
- `feedName`: Friendly name shown in the readings panel.
- `source`: `"simulated"` or `"live"`.
- `intervalMs`: Delay between readings in milliseconds (valid range: `250`–`10000`).
- `readings`: Array of finite numerical values.

## Deployment

This is a static site with no build step required. It can be deployed directly to **Netlify** with:

- **Base directory:** *(leave empty if this folder is the repository root)*
- **Build command:** *(none)*
- **Publish directory:** `.`
