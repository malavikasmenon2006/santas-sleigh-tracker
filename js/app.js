/**
 * app.js — Dashboard Controller for Santa's Sleigh Tracker (SLEIGH-01)
 *
 * Connects the SleighSensor simulator, SensorChart wrapper, and HTML elements.
 * All DOM updates use textContent / createElement so data is rendered safely.
 */

(function () {
  "use strict";

  const FEED_URL = "data/sample-readings.json";

  document.addEventListener("DOMContentLoaded", () => {
    // Cache DOM elements once
    const el = {
      deviceIdBadge: document.getElementById("deviceIdBadge"),
      dataSourceChip: document.getElementById("dataSourceChip"),
      dataSourceBadge: document.getElementById("dataSourceBadge"),
      headerStatusDot: document.getElementById("headerStatusDot"),
      headerStatusText: document.getElementById("headerStatusText"),
      lastUpdated: document.getElementById("lastUpdated"),

      errorBanner: document.getElementById("errorBanner"),
      errorTitle: document.getElementById("errorTitle"),
      errorMessage: document.getElementById("errorMessage"),

      controlPrompt: document.getElementById("controlPrompt"),
      btnStart: document.getElementById("btnStart"),
      btnPause: document.getElementById("btnPause"),
      btnResume: document.getElementById("btnResume"),
      btnReplay: document.getElementById("btnReplay"),
      btnReset: document.getElementById("btnReset"),

      latestReading: document.getElementById("latestReading"),
      latestReadingNote: document.getElementById("latestReadingNote"),
      unitLabel: document.getElementById("unitLabel"),
      totalReadings: document.getElementById("totalReadings"),
      progressPercent: document.getElementById("progressPercent"),
      progressBar: document.getElementById("progressBar"),
      sensorStatus: document.getElementById("sensorStatus"),
      sensorStatusNote: document.getElementById("sensorStatusNote"),
      cardStatusDot: document.getElementById("cardStatusDot"),
      transmissionStatus: document.getElementById("transmissionStatus"),
      transmissionNote: document.getElementById("transmissionNote"),
      intervalBadge: document.getElementById("intervalBadge"),

      chartPointsBadge: document.getElementById("chartPointsBadge"),
      feedNameBadge: document.getElementById("feedNameBadge"),
      tableScroll: document.getElementById("tableScroll"),
      readingsTableBody: document.getElementById("readingsTableBody"),
      footerSourceText: document.getElementById("footerSourceText")
    };

    const chart = new window.SensorChart("sensorChart", "chartFallback");
    chart.init();

    let totalExpected = 0;
    let receivedCount = 0;
    let currentIntervalSec = "1.5";
    let currentSource = "simulated";

    // Helper: format Date into HH:MM:SS (24-hour clock for crisp telemetry logs)
    function formatTime(date) {
      return date.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false
      });
    }

    function showError(title, message) {
      el.errorTitle.textContent = title;
      el.errorMessage.textContent = message;
      el.errorBanner.hidden = false;
    }

    function clearError() {
      el.errorBanner.hidden = true;
      el.errorMessage.textContent = "";
    }

    function renderEmptyTableRow() {
      el.readingsTableBody.textContent = "";
      const row = document.createElement("tr");
      row.className = "empty-row";
      row.id = "emptyStateRow";

      const cell = document.createElement("td");
      cell.colSpan = 3;
      cell.append("No readings received yet. Press ");
      const strong = document.createElement("strong");
      strong.textContent = "Start";
      cell.appendChild(strong);
      cell.append(" to begin the feed.");

      row.appendChild(cell);
      el.readingsTableBody.appendChild(row);
    }

    function updateProgress(received, total) {
      receivedCount = received;
      const totalLabel = total > 0 ? String(total) : "--";
      el.totalReadings.textContent = `${received} / ${totalLabel}`;

      const pct = total > 0 ? Math.round((received / total) * 100) : 0;
      el.progressPercent.textContent = `${pct}%`;
      el.progressBar.style.width = `${pct}%`;
      el.chartPointsBadge.textContent = `${received} ${received === 1 ? "pt" : "pts"}`;
    }

    function resetReadouts() {
      el.latestReading.textContent = "--";
      el.latestReadingNote.textContent = "Awaiting first reading";
      el.lastUpdated.textContent = "--:--:--";
      updateProgress(0, totalExpected);
      renderEmptyTableRow();
      chart.reset();
    }

    function appendReadingRow(reading, formattedTime) {
      // Remove empty state placeholder on first reading
      const emptyRow = document.getElementById("emptyStateRow");
      if (emptyRow) {
        emptyRow.remove();
      }

      // Clear previous row highlight so only the newest arrival glows
      const prevHighlight = el.readingsTableBody.querySelector("tr.is-new");
      if (prevHighlight) {
        prevHighlight.classList.remove("is-new");
      }

      const row = document.createElement("tr");
      row.className = "is-new";

      const idxCell = document.createElement("td");
      idxCell.className = "index-cell";
      idxCell.textContent = `#${reading.index}`;

      const timeCell = document.createElement("td");
      timeCell.className = "time-cell";
      timeCell.textContent = formattedTime;
      timeCell.title = reading.timestamp.toLocaleString();

      const valCell = document.createElement("td");
      valCell.className = "value-cell";
      valCell.textContent = String(reading.value);

      row.appendChild(idxCell);
      row.appendChild(timeCell);
      row.appendChild(valCell);

      el.readingsTableBody.appendChild(row);

      // Keep the newest reading visible inside the scrollable feed
      el.tableScroll.scrollTop = el.tableScroll.scrollHeight;
    }

    function updateSourceBadges(source) {
      currentSource = source;
      const isLive = source === "live";

      el.dataSourceBadge.textContent = isLive ? "LIVE HARDWARE" : "SIMULATED FEED";
      el.dataSourceChip.classList.toggle("is-live", isLive);
      el.transmissionNote.textContent = isLive
        ? "Connected to physical sensor"
        : "Saved fallback JSON feed";
      el.footerSourceText.textContent = isLive
        ? "Live Hardware Feed Active • Static Telemetry Interface"
        : "Fallback Sample Feed Active • Static Telemetry Interface";
    }

    function updateUIForState(state, snapshot) {
      const received = snapshot ? snapshot.received : receivedCount;
      const total = snapshot ? snapshot.total : totalExpected;

      el.headerStatusDot.dataset.state = state;
      el.cardStatusDot.dataset.state = state;

      // Default button enable/disable matrix
      const buttonStates = {
        loading:   { start: false, pause: false, resume: false, replay: false, reset: false },
        idle:      { start: true,  pause: false, resume: false, replay: false, reset: false },
        running:   { start: false, pause: true,  resume: false, replay: true,  reset: true  },
        paused:    { start: false, pause: false, resume: true,  replay: true,  reset: true  },
        completed: { start: false, pause: false, resume: false, replay: true,  reset: true  },
        error:     { start: false, pause: false, resume: false, replay: false, reset: false }
      };

      const cfg = buttonStates[state] || buttonStates.error;
      el.btnStart.disabled = !cfg.start;
      el.btnPause.disabled = !cfg.pause;
      el.btnResume.disabled = !cfg.resume;
      el.btnReplay.disabled = !cfg.replay;
      el.btnReset.disabled = !cfg.reset;

      switch (state) {
        case "loading":
          el.headerStatusText.textContent = "LOADING";
          el.sensorStatus.textContent = "LOADING";
          el.sensorStatusNote.textContent = "Preparing device link";
          el.transmissionStatus.textContent = "STANDBY";
          el.controlPrompt.textContent = "Loading saved telemetry feed for SLEIGH-01…";
          break;

        case "idle":
          el.headerStatusText.textContent = "IDLE";
          el.sensorStatus.textContent = "IDLE";
          el.sensorStatusNote.textContent = "Ready to connect";
          el.transmissionStatus.textContent = "STANDBY";
          el.controlPrompt.textContent =
            "Sensor is standing by. Press START to begin receiving telemetry readings from SLEIGH-01.";
          break;

        case "running":
          el.headerStatusText.textContent = "ONLINE";
          el.sensorStatus.textContent = "ONLINE";
          el.sensorStatusNote.textContent =
            currentSource === "live" ? "Streaming live data" : "Streaming simulated data";
          el.transmissionStatus.textContent = "RECEIVING";
          el.controlPrompt.textContent =
            `Receiving readings every ${currentIntervalSec}s. You can pause at any time to inspect the feed.`;
          break;

        case "paused":
          el.headerStatusText.textContent = "PAUSED";
          el.sensorStatus.textContent = "PAUSED";
          el.sensorStatusNote.textContent = `Held at reading #${received}`;
          el.transmissionStatus.textContent = "PAUSED";
          el.controlPrompt.textContent =
            `Feed paused at ${received} of ${total} readings. Press RESUME to continue or REPLAY to restart.`;
          break;

        case "completed":
          el.headerStatusText.textContent = "COMPLETE";
          el.sensorStatus.textContent = "STANDBY";
          el.sensorStatusNote.textContent = "All sample readings received";
          el.transmissionStatus.textContent = "COMPLETE";
          el.controlPrompt.textContent =
            `All ${total} readings received. Inspect the values below or press REPLAY to run the feed again.`;
          break;

        case "error":
          el.headerStatusText.textContent = "ERROR";
          el.sensorStatus.textContent = "OFFLINE";
          el.sensorStatusNote.textContent = "Feed unavailable";
          el.transmissionStatus.textContent = "FAILED";
          el.controlPrompt.textContent =
            "Sensor feed could not be loaded. Check the error banner above for details.";
          break;
      }
    }

    // Initialize sensor simulator instance
    const sensor = new window.SleighSensor({
      feedUrl: FEED_URL,

      onLoaded(meta) {
        clearError();
        totalExpected = meta.total;
        currentIntervalSec = (meta.intervalMs / 1000).toFixed(1).replace(/\.0$/, "");

        el.deviceIdBadge.textContent = meta.deviceId;
        el.feedNameBadge.textContent = meta.feedName;
        el.unitLabel.textContent = meta.unit.toUpperCase();
        el.intervalBadge.textContent = `${meta.intervalMs} ms`;

        updateSourceBadges(meta.source);
        updateProgress(0, totalExpected);
      },

      onReading(reading) {
        const formattedTime = formatTime(reading.timestamp);

        el.latestReading.textContent = String(reading.value);
        el.latestReadingNote.textContent = `Reading #${reading.index} received at ${formattedTime}`;
        el.lastUpdated.textContent = formattedTime;

        updateProgress(reading.index, reading.total);
        appendReadingRow(reading, formattedTime);
        chart.addPoint({
          index: reading.index,
          value: reading.value,
          formattedTime
        });
      },

      onStatusChange(state, snapshot) {
        updateUIForState(state, snapshot);
      },

      onReset() {
        resetReadouts();
      },

      onError(message) {
        showError("Sensor Feed Error", message);
        updateUIForState("error", { received: 0, total: 0 });
      }
    });

    // Wire up dashboard control buttons
    el.btnStart.addEventListener("click", () => sensor.start());
    el.btnPause.addEventListener("click", () => sensor.pause());
    el.btnResume.addEventListener("click", () => sensor.resume());
    el.btnReplay.addEventListener("click", () => sensor.replay());
    el.btnReset.addEventListener("click", () => sensor.reset());

    // Load saved sample JSON and enter IDLE mode
    sensor.loadFeed();
  });
})();
