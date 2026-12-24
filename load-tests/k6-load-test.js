import http from "k6/http";
import { check, sleep } from "k6";

/**
 * Tahaddi Quiz — k6 Load & Spike Test
 * Run against staging BEFORE major traffic campaigns:
 *   k6 run -e BASE_URL=https://staging.example.com load-tests/k6-load-test.js
 */
const BASE_URL = __ENV.BASE_URL || "http://localhost:3000";

export const options = {
  stages: [
    { duration: "20s", target: 25 },  // warm-up
    { duration: "40s", target: 100 }, // sustained read + session load
    { duration: "20s", target: 250 }, // traffic spike
    { duration: "20s", target: 0 },   // cool-down
  ],
  thresholds: {
    http_req_failed: ["rate<0.01"],      // <1% errors
    http_req_duration: ["p(95)<400"],    // 95% under 400ms (much lower behind CDN)
  },
};

const categories = ["all", "general", "geography", "science", "history", "sports"];

export default function runLoadTest() {
  // 1. Edge-cached public question pack read (simulates 85%+ of real traffic)
  const cat = categories[Math.floor(Math.random() * categories.length)];
  const packRes = http.get(`${BASE_URL}/api/packs/${cat}?mode=public`);
  check(packRes, {
    "pack status 200": (r) => r.status === 200,
    "pack has cache-control": (r) => Boolean(r.headers["Cache-Control"]),
  });

  // 2. Daily question read
  const dailyRes = http.get(`${BASE_URL}/api/daily?mode=public`);
  check(dailyRes, {
    "daily status 200": (r) => r.status === 200,
  });

  // 3. Occasional signed competitive session start (expects 200 or rate-limited 429)
  if (Math.random() < 0.15) {
    const startRes = http.post(
      `${BASE_URL}/api/sessions/start`,
      JSON.stringify({ category: "all", difficulty: "mixed", count: 5, mode: "challenge" }),
      { headers: { "Content-Type": "application/json" } }
    );
    check(startRes, {
      "session start handled safely": (r) => r.status === 200 || r.status === 429,
    });
  }

  sleep(0.5);
}
