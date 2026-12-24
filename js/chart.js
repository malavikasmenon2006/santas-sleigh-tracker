/**
 * chart.js — Chart.js Wrapper for Sensor Activity Visualisation
 *
 * Isolates all charting logic from the simulator and UI controller.
 * If Chart.js cannot load (for example, offline environment), it gracefully
 * displays the fallback message without breaking the rest of the dashboard.
 */

(function (global) {
  "use strict";

  class SensorChart {
    /**
     * @param {string} canvasId - ID of the <canvas> element.
     * @param {string} fallbackId - ID of the fallback message container.
     */
    constructor(canvasId, fallbackId) {
      this.canvas = document.getElementById(canvasId);
      this.fallbackEl = document.getElementById(fallbackId);
      this.chart = null;
      this.timestamps = [];
      this.available = false;
    }

    /**
     * Initialize Chart.js line chart. Returns true if ready, false if fallback shown.
     */
    init() {
      if (!this.canvas || typeof global.Chart === "undefined") {
        this.available = false;
        this._showFallback(true);
        return false;
      }

      const ctx = this.canvas.getContext("2d");
      if (!ctx) {
        this.available = false;
        this._showFallback(true);
        return false;
      }

      this._showFallback(false);

      const gradient = ctx.createLinearGradient(0, 0, 0, 300);
      gradient.addColorStop(0, "rgba(34, 197, 94, 0.28)");
      gradient.addColorStop(1, "rgba(34, 197, 94, 0.01)");

      const self = this;

      this.chart = new global.Chart(ctx, {
        type: "line",
        data: {
          labels: [],
          datasets: [
            {
              label: "Sensor Value",
              data: [],
              borderColor: "#22c55e",
              backgroundColor: gradient,
              borderWidth: 2.5,
              fill: true,
              tension: 0.28,
              pointRadius: 5,
              pointHoverRadius: 7,
              pointBackgroundColor: "#e6b85c",
              pointBorderColor: "#091214",
              pointBorderWidth: 2
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: {
            duration: 280
          },
          interaction: {
            mode: "index",
            intersect: false
          },
          plugins: {
            legend: {
              display: false
            },
            tooltip: {
              backgroundColor: "#142429",
              titleColor: "#e6b85c",
              bodyColor: "#eef5f4",
              borderColor: "rgba(154, 189, 185, 0.3)",
              borderWidth: 1,
              padding: 10,
              callbacks: {
                title(items) {
                  if (!items.length) return "";
                  const idx = items[0].dataIndex;
                  const label = items[0].label;
                  const time = self.timestamps[idx] ? ` • ${self.timestamps[idx]}` : "";
                  return `Reading ${label}${time}`;
                },
                label(item) {
                  return ` Value: ${item.parsed.y}`;
                }
              }
            }
          },
          scales: {
            x: {
              title: {
                display: true,
                text: "Reading Sequence",
                color: "#98b0ad",
                font: { size: 12, weight: "600" }
              },
              ticks: {
                color: "#98b0ad",
                font: { family: "ui-monospace, Consolas, monospace", size: 11 }
              },
              grid: {
                color: "rgba(154, 189, 185, 0.08)"
              }
            },
            y: {
              beginAtZero: true,
              suggestedMax: 28,
              title: {
                display: true,
                text: "Sensor Value",
                color: "#98b0ad",
                font: { size: 12, weight: "600" }
              },
              ticks: {
                color: "#98b0ad",
                precision: 0,
                font: { family: "ui-monospace, Consolas, monospace", size: 11 }
              },
              grid: {
                color: "rgba(154, 189, 185, 0.1)"
              }
            }
          }
        }
      });

      this.available = true;
      return true;
    }

    /**
     * Append a single reading to the graph.
     * @param {{ index: number, value: number, formattedTime: string }} point
     */
    addPoint(point) {
      if (!this.available || !this.chart) return;

      this.chart.data.labels.push(`#${point.index}`);
      this.chart.data.datasets[0].data.push(point.value);
      this.timestamps.push(point.formattedTime);

      // Keep the vertical scale readable even if the reading range changes.
      const maxVal = Math.max(...this.chart.data.datasets[0].data, 20);
      this.chart.options.scales.y.suggestedMax = Math.ceil((maxVal + 4) / 5) * 5;

      this.chart.update();
    }

    /** Clear all points from the graph. */
    reset() {
      if (!this.available || !this.chart) return;

      this.chart.data.labels = [];
      this.chart.data.datasets[0].data = [];
      this.timestamps = [];
      this.chart.options.scales.y.suggestedMax = 28;
      this.chart.update();
    }

    _showFallback(show) {
      if (this.canvas) {
        this.canvas.hidden = show;
      }
      if (this.fallbackEl) {
        this.fallbackEl.hidden = !show;
      }
    }
  }

  global.SensorChart = SensorChart;
})(window);
