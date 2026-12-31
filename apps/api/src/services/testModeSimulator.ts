import { getSupabaseAdmin } from "../lib/supabase.js";

interface SimulatedOrderState {
  nextStepAt: number;
  gpsStep: number;
  routePoints?: Array<[number, number]>;
}

interface SimulatorOrderRow {
  id: string;
  order_status: string;
  delivery_agent_id: string | null;
  address_snapshot: {
    lat?: number;
    lng?: number;
  } | null;
  warehouses:
    | { lat?: number; lng?: number }
    | Array<{ lat?: number; lng?: number }>
    | null;
}

let enabled = false;
let hydrated = false;
let hydratePromise: Promise<void> | null = null;
let pollTimer: NodeJS.Timeout | null = null;
let tickInFlight = false;
let completedOrdersCount = 0;
let lastEvent: string | null = null;
const scheduleMap = new Map<string, SimulatedOrderState>();

const TEST_MODE_SETTING_KEY = "test_mode_enabled";

function randomDelayMs(minMs: number, maxMs: number): number {
  return minMs + Math.floor(Math.random() * (maxMs - minMs));
}

function lerp(start: number, end: number, t: number): number {
  return Number((start + (end - start) * t).toFixed(6));
}

/**
 * Fetches the driving road polyline from OSRM and samples evenly spaced [lat, lng]
 * waypoints so the simulated rider follows real roads instead of flying straight-line.
 */
async function fetchRoadWaypoints(
  whLat: number,
  whLng: number,
  destLat: number,
  destLng: number,
  waypointCount = 10
): Promise<Array<[number, number]>> {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${whLng},${whLat};${destLng},${destLat}?overview=full&geometries=geojson`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (res.ok) {
      const data = (await res.json()) as {
        routes?: Array<{ geometry?: { coordinates?: [number, number][] } }>;
      };
      const raw = data.routes?.[0]?.geometry?.coordinates;
      if (raw && raw.length >= 2) {
        const latLngs: Array<[number, number]> = raw.map(([lng, lat]) => [
          Number(lat.toFixed(6)),
          Number(lng.toFixed(6)),
        ]);
        if (latLngs.length <= waypointCount) {
          return latLngs;
        }
        const sampled: Array<[number, number]> = [];
        for (let i = 0; i < waypointCount; i++) {
          const idx = Math.round(
            (i / (waypointCount - 1)) * (latLngs.length - 1)
          );
          sampled.push(latLngs[idx]!);
        }
        return sampled;
      }
    }
  } catch {
    // Fall back to interpolated points if OSRM is unreachable
  }

  const fallback: Array<[number, number]> = [];
  for (let i = 0; i < waypointCount; i++) {
    const t = i / (waypointCount - 1);
    fallback.push([lerp(whLat, destLat, t), lerp(whLng, destLng, t)]);
  }
  return fallback;
}

function getRouteEndpoints(order: SimulatorOrderRow): {
  whLat: number;
  whLng: number;
  destLat: number;
  destLng: number;
} {
  const wh = Array.isArray(order.warehouses) ? order.warehouses[0] : order.warehouses;
  const whLat = Number(wh?.lat ?? 12.9716);
  const whLng = Number(wh?.lng ?? 77.5946);
  const destLat = Number(order.address_snapshot?.lat ?? whLat + 0.012);
  const destLng = Number(order.address_snapshot?.lng ?? whLng + 0.012);
  return { whLat, whLng, destLat, destLng };
}

async function resolveDemoAgentId(): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from("profiles")
    .select("id")
    .eq("role", "delivery")
    .limit(1)
    .maybeSingle();
  return data?.id ?? null;
}

async function advanceOrder(order: SimulatorOrderRow, state: SimulatedOrderState): Promise<void> {
  const supabase = getSupabaseAdmin();
  const now = Date.now();
  const shortId = `#${order.id.slice(0, 8)}`;
  const { whLat, whLng, destLat, destLng } = getRouteEndpoints(order);

  switch (order.order_status) {
    case "placed": {
      await supabase
        .from("orders")
        .update({ order_status: "packing" })
        .eq("id", order.id)
        .eq("order_status", "placed");
      state.nextStepAt = now + randomDelayMs(5000, 7000);
      lastEvent = `Order ${shortId} moved to packing`;
      break;
    }

    case "packing": {
      await supabase
        .from("orders")
        .update({ order_status: "ready_for_pickup" })
        .eq("id", order.id)
        .eq("order_status", "packing");
      state.nextStepAt = now + randomDelayMs(4000, 6000);
      lastEvent = `Order ${shortId} is ready for pickup`;
      break;
    }

    case "ready_for_pickup": {
      const agentId = order.delivery_agent_id ?? (await resolveDemoAgentId());
      const roadPoints = await fetchRoadWaypoints(whLat, whLng, destLat, destLng, 10);
      state.routePoints = roadPoints;
      const startPoint = roadPoints[0] ?? [whLat, whLng];
      await supabase
        .from("orders")
        .update({
          order_status: "picked_up",
          ...(agentId ? { delivery_agent_id: agentId } : {}),
          agent_lat: startPoint[0],
          agent_lng: startPoint[1],
        })
        .eq("id", order.id)
        .eq("order_status", "ready_for_pickup");
      state.nextStepAt = now + randomDelayMs(3000, 4500);
      lastEvent = `Order ${shortId} picked up by rider`;
      break;
    }

    case "picked_up": {
      if (!state.routePoints || state.routePoints.length < 2) {
        state.routePoints = await fetchRoadWaypoints(whLat, whLng, destLat, destLng, 10);
      }
      const firstHop = state.routePoints[1] ?? [
        lerp(whLat, destLat, 0.15),
        lerp(whLng, destLng, 0.15),
      ];
      await supabase
        .from("orders")
        .update({
          order_status: "out_for_delivery",
          agent_lat: firstHop[0],
          agent_lng: firstHop[1],
        })
        .eq("id", order.id)
        .eq("order_status", "picked_up");
      state.gpsStep = 2;
      state.nextStepAt = now + randomDelayMs(1600, 2200);
      lastEvent = `Order ${shortId} is out for delivery`;
      break;
    }

    case "out_for_delivery": {
      if (!state.routePoints || state.routePoints.length < 2) {
        state.routePoints = await fetchRoadWaypoints(whLat, whLng, destLat, destLng, 10);
      }
      const points = state.routePoints;
      if (state.gpsStep < points.length - 1) {
        const pt = points[state.gpsStep]!;
        await supabase
          .from("orders")
          .update({
            agent_lat: pt[0],
            agent_lng: pt[1],
          })
          .eq("id", order.id)
          .eq("order_status", "out_for_delivery");
        state.gpsStep += 1;
        state.nextStepAt = now + randomDelayMs(1600, 2200);
        lastEvent = `Order ${shortId} rider moving along route`;
      } else {
        const finalPt = points[points.length - 1] ?? [destLat, destLng];
        await supabase
          .from("orders")
          .update({
            order_status: "delivered",
            agent_lat: finalPt[0],
            agent_lng: finalPt[1],
          })
          .eq("id", order.id)
          .eq("order_status", "out_for_delivery");
        scheduleMap.delete(order.id);
        completedOrdersCount += 1;
        lastEvent = `Order ${shortId} delivered`;
      }
      break;
    }

    default: {
      scheduleMap.delete(order.id);
    }
  }
}

async function runTick(): Promise<void> {
  if (!enabled || tickInFlight) return;
  tickInFlight = true;

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("orders")
      .select(
        "id, order_status, delivery_agent_id, address_snapshot, warehouses(lat, lng)"
      )
      .or("payment_status.eq.paid,razorpay_order_id.eq.cod")
      .in("order_status", [
        "placed",
        "packing",
        "ready_for_pickup",
        "picked_up",
        "out_for_delivery",
      ])
      .order("created_at", { ascending: true })
      .limit(25);

    if (error || !data) return;

    const orders = data as SimulatorOrderRow[];
    const activeIds = new Set(orders.map((o) => o.id));
    for (const trackedId of scheduleMap.keys()) {
      if (!activeIds.has(trackedId)) {
        scheduleMap.delete(trackedId);
      }
    }

    const now = Date.now();
    for (const order of orders) {
      if (!enabled) break;
      let state = scheduleMap.get(order.id);
      if (!state) {
        state = {
          nextStepAt: now + randomDelayMs(3000, 5000),
          gpsStep: order.order_status === "out_for_delivery" ? 1 : 0,
        };
        scheduleMap.set(order.id, state);
        continue;
      }

      if (now >= state.nextStepAt) {
        await advanceOrder(order, state);
      }
    }
  } catch (err) {
    console.warn("[testModeSimulator] tick error:", err);
  } finally {
    tickInFlight = false;
  }
}

function applyTestModeState(nextEnabled: boolean): void {
  enabled = nextEnabled;

  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }

  if (enabled) {
    scheduleMap.clear();
    lastEvent = "Test mode enabled — watching paid orders";
    void runTick();
    pollTimer = setInterval(() => {
      void runTick();
    }, 1500);
  } else {
    scheduleMap.clear();
    lastEvent = "Test mode turned off";
  }
}

export async function ensureTestModeHydrated(): Promise<void> {
  if (hydrated) return;
  if (hydratePromise) {
    await hydratePromise;
    return;
  }

  hydratePromise = (async () => {
    try {
      const supabase = getSupabaseAdmin();
      const { data } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", TEST_MODE_SETTING_KEY)
        .maybeSingle();

      const savedEnabled = Boolean(
        (data?.value as { enabled?: boolean } | null)?.enabled
      );
      if (savedEnabled !== enabled) {
        applyTestModeState(savedEnabled);
      }
      hydrated = true;
    } catch {
      // Non-fatal: keep in-memory state if DB is temporarily unreachable
    } finally {
      hydratePromise = null;
    }
  })();

  await hydratePromise;
}

export async function setTestModeEnabled(
  nextEnabled: boolean
): Promise<ReturnType<typeof getTestModeStatus>> {
  hydrated = true;
  applyTestModeState(nextEnabled);

  try {
    const supabase = getSupabaseAdmin();
    await supabase.from("app_settings").upsert(
      {
        key: TEST_MODE_SETTING_KEY,
        value: { enabled: nextEnabled },
        updated_at: new Date().toISOString(),
      },
      { onConflict: "key" }
    );
  } catch {
    // Non-fatal: in-memory state is still updated
  }

  return getTestModeStatus();
}

export function getTestModeStatus(): {
  enabled: boolean;
  activeOrdersCount: number;
  completedOrdersCount: number;
  lastEvent: string | null;
} {
  return {
    enabled,
    activeOrdersCount: scheduleMap.size,
    completedOrdersCount,
    lastEvent,
  };
}
