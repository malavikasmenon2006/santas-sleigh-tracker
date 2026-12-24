/**
 * sensor.js — Telemetry Feed Loader & Simulator for SLEIGH-01
 *
 * Responsibilities:
 *  - Load and validate the saved JSON fallback feed.
 *  - Simulate incoming sensor readings on a controlled single timer.
 *  - Prevent duplicate timers across repeated button clicks.
 *  - Emit clean callback events so the UI stays decoupled from the data source.
 *
 * Future Hardware Extension (ESP32 / Arduino):
 *  - Replace or supplement the internal timer with an HTTP polling loop or
 *    WebSocket / MQTT client that invokes `onReading(...)` with objects matching:
 *      { index, total, value, timestamp, source }
 *  - Keep `data/sample-readings.json` as an automatic fallback feed.
 */

(function (global) {
  "use strict";

  const DEFAULT_INTERVAL_MS = 1500;
  const MIN_INTERVAL_MS = 250;
  const MAX_INTERVAL_MS = 10000;

  class SleighSensor {
    /**
     * @param {object} options
     * @param {string} options.feedUrl - Relative path to the JSON readings file.
     * @param {function} [options.onLoaded] - Called once valid metadata is loaded.
     * @param {function} [options.onReading] - Called whenever a new reading arrives.
     * @param {function} [options.onStatusChange] - Called on state transitions.
     * @param {function} [options.onComplete] - Called after the final reading arrives.
     * @param {function} [options.onReset] - Called when the feed is cleared/replayed.
     * @param {function} [options.onError] - Called when loading or validation fails.
     */
    constructor(options) {
      this.feedUrl = options.feedUrl;
      this.onLoaded = options.onLoaded || function () {};
      this.onReading = options.onReading || function () {};
      this.onStatusChange = options.onStatusChange || function () {};
      this.onComplete = options.onComplete || function () {};
      this.onReset = options.onReset || function () {};
      this.onError = options.onError || function () {};

      this.state = "loading"; // loading | idle | running | paused | completed | error
      this.timerId = null;
      this.currentIndex = 0;

      this.metadata = {
        deviceId: "SLEIGH-01",
        feedName: "Sample Feed",
        source: "simulated",
        intervalMs: DEFAULT_INTERVAL_MS,
        unit: "units",
        readings: []
      };
    }

    /**
     * Fetch and validate the saved JSON dataset.
     */
    async loadFeed() {
      this._setState("loading");

      try {
        // Helpful message if opened directly with double-click (file://)
        if (window.location.protocol === "file:") {
          throw new Error(
            "Browsers block loading JSON files directly from file://. Please open this dashboard through a local web server (for example: python -m http.server 8000)."
          );
        }

        const response = await fetch(this.feedUrl, { cache: "no-store" });
        if (!response.ok) {
          throw new Error(
            `Could not fetch "${this.feedUrl}" (HTTP ${response.status} ${response.statusText}).`
          );
        }

        let rawData;
        try {
          rawData = await response.json();
        } catch (_parseErr) {
          throw new Error(
            `The sensor data file "${this.feedUrl}" contains invalid JSON formatting.`
          );
        }

        this.metadata = this.validateDataset(rawData);
        this.currentIndex = 0;
        this.onLoaded({ ...this.metadata, total: this.metadata.readings.length });
        this._setState("idle");
      } catch (err) {
        this._clearTimer();
        this._setState("error");
        this.onError(err instanceof Error ? err.message : "Unknown sensor feed error.");
      }
    }

    /**
     * Ensure incoming JSON matches the expected structure and has valid numbers.
     * @param {any} raw
     */
    validateDataset(raw) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        throw new Error("Sensor JSON must be an object containing a 'readings' array.");
      }

      if (!Array.isArray(raw.readings) || raw.readings.length === 0) {
        throw new Error("Sensor JSON must contain a non-empty 'readings' array.");
      }

      const invalidPositions = [];
      const cleanReadings = raw.readings.map((value, idx) => {
        if (typeof value !== "number" || !Number.isFinite(value)) {
          invalidPositions.push(idx + 1);
          return null;
        }
        return value;
      });

      if (invalidPositions.length > 0) {
        throw new Error(
          `Invalid non-numeric reading(s) detected at position(s): ${invalidPositions.join(", ")}.`
        );
      }

      const requestedInterval = Number(raw.intervalMs);
      const safeInterval =
        Number.isFinite(requestedInterval) &&
        requestedInterval >= MIN_INTERVAL_MS &&
        requestedInterval <= MAX_INTERVAL_MS
          ? Math.round(requestedInterval)
          : DEFAULT_INTERVAL_MS;

      const source = raw.source === "live" ? "live" : "simulated";
      const deviceId =
        typeof raw.deviceId === "string" && raw.deviceId.trim()
          ? raw.deviceId.trim()
          : "SLEIGH-01";
      const feedName =
        typeof raw.feedName === "string" && raw.feedName.trim()
          ? raw.feedName.trim()
          : "Sample Telemetry Feed";
      const unit =
        typeof raw.unit === "string" && raw.unit.trim() ? raw.unit.trim() : "units";

      return {
        deviceId,
        feedName,
        source,
        intervalMs: safeInterval,
        unit,
        readings: cleanReadings
      };
    }

    /** Start streaming from the beginning when idle. */
    start() {
      if (this.state !== "idle") return;
      this.currentIndex = 0;
      this._beginStream();
    }

    /** Pause active streaming while preserving the current reading index. */
    pause() {
      if (this.state !== "running") return;
      this._clearTimer();
      this._setState("paused");
    }

    /** Resume streaming from the exact next reading after pausing. */
    resume() {
      if (this.state !== "paused") return;
      if (this.currentIndex >= this.metadata.readings.length) {
        this._setState("completed");
        this.onComplete({ total: this.metadata.readings.length });
        return;
      }
      this._beginStream();
    }

    /** Clear all displayed readings and immediately replay from reading #1. */
    replay() {
      if (this.state === "loading" || this.state === "error") return;
      this._clearTimer();
      this.currentIndex = 0;
      this.onReset();
      this._beginStream();
    }

    /** Stop the stream and return the dashboard to its initial idle state. */
    reset() {
      if (this.state === "loading" || this.state === "error") return;
      this._clearTimer();
      this.currentIndex = 0;
      this.onReset();
      this._setState("idle");
    }

    /** Return current progress snapshot. */
    getSnapshot() {
      return {
        state: this.state,
        received: this.currentIndex,
        total: this.metadata.readings.length,
        deviceId: this.metadata.deviceId,
        source: this.metadata.source,
        intervalMs: this.metadata.intervalMs
      };
    }

    /**
     * Begin emitting readings on a single managed interval.
     * Emits the first pending reading right away so controls feel responsive.
     */
    _beginStream() {
      this._clearTimer();
      this._setState("running");

      // Emit immediately so pressing START / RESUME / REPLAY responds instantly.
      this._emitNextReading();

      // Only start interval if there are still remaining readings to deliver.
      if (this.state === "running" && this.currentIndex < this.metadata.readings.length) {
        this.timerId = global.setInterval(() => {
          this._emitNextReading();
        }, this.metadata.intervalMs);
      }
    }

    _emitNextReading() {
      const total = this.metadata.readings.length;
      if (this.currentIndex >= total) {
        this._clearTimer();
        this._setState("completed");
        this.onComplete({ total });
        return;
      }

      const value = this.metadata.readings[this.currentIndex];
      const index = this.currentIndex + 1;
      this.currentIndex += 1;

      this.onReading({
        index,
        total,
        value,
        timestamp: new Date(),
        source: this.metadata.source
      });

      if (this.currentIndex >= total) {
        this._clearTimer();
        this._setState("completed");
        this.onComplete({ total });
      }
    }

    _clearTimer() {
      if (this.timerId !== null) {
        global.clearInterval(this.timerId);
        this.timerId = null;
      }
    }

    _setState(nextState) {
      this.state = nextState;
      this.onStatusChange(nextState, this.getSnapshot());
    }
  }

  global.SleighSensor = SleighSensor;
})(window);
