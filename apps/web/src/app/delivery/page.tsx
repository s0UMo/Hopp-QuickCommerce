"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { MapPin, Navigation, Play, KeyRound, Bike } from "lucide-react";
import { haversineDistanceKm, type OrderStatus } from "@hopp/shared";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { useAuth } from "@/components/auth/AuthProvider";
import { Badge, Button, Modal, OtpInput, Skeleton, TopNav } from "@/components/ui";
import { getApiUrl } from "@/lib/api";
import { cn } from "@/lib/cn";

const OrderTrackingMap = dynamic(
  () => import("@/components/orders/OrderTrackingMap"),
  {
    ssr: false,
    loading: () => <Skeleton className="h-80 w-full" />,
  }
);

interface DeliveryJob {
  id: string;
  order_status: OrderStatus;
  total_inr: number;
  agent_lat: number | null;
  agent_lng: number | null;
  address_snapshot: {
    formatted_address?: string;
    label?: string;
    lat?: number;
    lng?: number;
  };
  warehouses?: {
    id: string;
    name: string;
    address: string;
    lat: number;
    lng: number;
  } | null;
  order_items?: Array<{ id: string; title_snapshot: string; quantity: number }>;
}

export default function DeliveryPortalPage() {
  const { session, profile } = useAuth();
  const [tab, setTab] = React.useState<"active" | "available">("available");
  const [available, setAvailable] = React.useState<DeliveryJob[]>([]);
  const [activeJobs, setActiveJobs] = React.useState<DeliveryJob[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [simulating, setSimulating] = React.useState(false);
  const [otpModalOrderId, setOtpModalOrderId] = React.useState<string | null>(
    null
  );
  const [otpInput, setOtpInput] = React.useState("");
  const [otpError, setOtpError] = React.useState<string | null>(null);

  const loadJobs = React.useCallback(async () => {
    if (!session?.access_token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${getApiUrl()}/api/delivery/jobs`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const data = (await res.json()) as {
        available?: DeliveryJob[];
        active?: DeliveryJob[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? "Failed to load jobs");
      setAvailable(data.available ?? []);
      setActiveJobs(data.active ?? []);
      if ((data.active ?? []).length > 0) {
        setTab("active");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load jobs");
    } finally {
      setLoading(false);
    }
  }, [session?.access_token]);

  React.useEffect(() => {
    if (profile?.role === "delivery" || profile?.role === "admin") {
      loadJobs();
    }
  }, [loadJobs, profile?.role]);

  const handleAccept = async (orderId: string) => {
    if (!session?.access_token) return;
    setError(null);
    const res = await fetch(`${getApiUrl()}/api/delivery/jobs/${orderId}/accept`, {
      method: "POST",
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setError(data.error ?? "Unable to accept delivery");
    }
    await loadJobs();
  };

  const pushLocation = React.useCallback(
    async (orderId: string, lat: number, lng: number) => {
      if (!session?.access_token) return;
      await fetch(`${getApiUrl()}/api/delivery/jobs/${orderId}/location`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ lat, lng }),
      });
      setActiveJobs((prev) =>
        prev.map((j) =>
          j.id === orderId ? { ...j, agent_lat: lat, agent_lng: lng } : j
        )
      );
    },
    [session?.access_token]
  );

  const handleShareLiveLocation = (orderId: string) => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      pushLocation(orderId, pos.coords.latitude, pos.coords.longitude);
    });
  };

  const handleSimulateMovement = async (job: DeliveryJob) => {
    if (simulating) return;
    const startLat = job.warehouses?.lat ?? 12.9784;
    const startLng = job.warehouses?.lng ?? 77.6408;
    const endLat = job.address_snapshot?.lat ?? 12.9716;
    const endLng = job.address_snapshot?.lng ?? 77.5946;

    setSimulating(true);
    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const lat = startLat + (endLat - startLat) * t;
      const lng = startLng + (endLng - startLng) * t;
      await pushLocation(job.id, lat, lng);
      await new Promise((r) => setTimeout(r, 900));
    }
    setSimulating(false);
  };

  const handleStatusUpdate = async (
    orderId: string,
    order_status: "picked_up" | "out_for_delivery"
  ) => {
    if (!session?.access_token) return;
    await fetch(`${getApiUrl()}/api/delivery/jobs/${orderId}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ order_status }),
    });
    await loadJobs();
  };

  const handleCompleteDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpModalOrderId || !session?.access_token) return;
    setOtpError(null);

    const res = await fetch(
      `${getApiUrl()}/api/delivery/jobs/${otpModalOrderId}/deliver`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ otp: otpInput.trim() }),
      }
    );
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setOtpError(data.error ?? "Invalid OTP");
      return;
    }

    setOtpModalOrderId(null);
    setOtpInput("");
    await loadJobs();
  };

  const currentJob = activeJobs[0];

  return (
    <RoleGuard allowedRoles={["delivery", "admin"]}>
      <div className="min-h-screen bg-canvas text-ink">
        <TopNav locationLabel="Delivery Partner" />

        <main className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:px-10">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline-soft pb-5">
            <div>
              <h1 className="font-display text-[26px] font-bold tracking-[-0.02em] text-ink">
                Delivery partner
              </h1>
              <p className="mt-1 text-[14px] text-muted">
                Accept ready pickups, share route location, and confirm handoff with OTP.
              </p>
            </div>

            <div className="flex items-center gap-6 border-b border-transparent">
              <button
                type="button"
                onClick={() => setTab("active")}
                className={cn(
                  "border-b-2 pb-2 text-[14px] font-semibold transition-colors",
                  tab === "active"
                    ? "border-ink text-ink"
                    : "border-transparent text-muted hover:text-ink"
                )}
              >
                Active delivery ({activeJobs.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("available")}
                className={cn(
                  "border-b-2 pb-2 text-[14px] font-semibold transition-colors",
                  tab === "available"
                    ? "border-ink text-ink"
                    : "border-transparent text-muted hover:text-ink"
                )}
              >
                Available jobs ({available.length})
              </button>
            </div>
          </div>

          {error && (
            <p className="mt-4 text-[14px] font-medium text-error">{error}</p>
          )}

          {loading ? (
            <div className="mt-8 space-y-4">
              <Skeleton className="h-80 w-full" />
            </div>
          ) : tab === "available" ? (
            <div className="mt-6">
              {available.length === 0 ? (
                <div className="rounded-md border border-hairline bg-surface-soft p-10 text-center">
                  <Bike className="mx-auto h-9 w-9 text-muted" strokeWidth={1.5} />
                  <p className="mt-3 text-[16px] font-semibold text-ink">
                    No pickups waiting right now
                  </p>
                  <p className="mt-1 text-[14px] text-muted">
                    Orders marked Ready for Pickup by a warehouse appear here.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-hairline border-y border-hairline">
                  {available.map((job) => {
                    const distKm = haversineDistanceKm(
                      job.warehouses?.lat ?? 12.9784,
                      job.warehouses?.lng ?? 77.6408,
                      job.address_snapshot?.lat ?? 12.9784,
                      job.address_snapshot?.lng ?? 77.6408
                    );
                    return (
                      <div
                        key={job.id}
                        className="flex flex-wrap items-center justify-between gap-4 py-5"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2.5">
                            <span className="text-[15px] font-semibold tabular-nums text-ink">
                              Order #{job.id.slice(0, 8)}
                            </span>
                            <Badge variant="outline" className="tabular-nums">
                              {distKm.toFixed(1)} km
                            </Badge>
                          </div>
                          <p className="text-[13px] text-ink">
                            Pickup: {job.warehouses?.name ?? "Hopp Dark Store"}
                          </p>
                          <p className="text-[13px] text-muted">
                            Drop: {job.address_snapshot?.formatted_address}
                          </p>
                        </div>

                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => handleAccept(job.id)}
                        >
                          Accept delivery
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : !currentJob ? (
            <div className="mt-6 rounded-md border border-hairline bg-surface-soft p-10 text-center">
              <p className="text-[15px] font-medium text-ink">
                No active delivery assigned.
              </p>
              <Button
                variant="secondary"
                size="sm"
                className="mt-4"
                onClick={() => setTab("available")}
              >
                Browse available jobs
              </Button>
            </div>
          ) : (
            <div className="mt-8 grid gap-8 lg:grid-cols-[1.25fr_0.75fr]">
              <div>
                <OrderTrackingMap
                  warehouseLat={currentJob.warehouses?.lat ?? 12.9784}
                  warehouseLng={currentJob.warehouses?.lng ?? 77.6408}
                  warehouseName={currentJob.warehouses?.name}
                  customerLat={currentJob.address_snapshot?.lat ?? 12.9784}
                  customerLng={currentJob.address_snapshot?.lng ?? 77.6408}
                  agentLat={currentJob.agent_lat}
                  agentLng={currentJob.agent_lng}
                />

                <div className="mt-4 flex flex-wrap gap-3">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleShareLiveLocation(currentJob.id)}
                  >
                    <Navigation className="mr-1.5 h-4 w-4" strokeWidth={1.75} />
                    Share live location
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={simulating}
                    onClick={() => handleSimulateMovement(currentJob)}
                  >
                    <Play className="mr-1.5 h-4 w-4 text-rausch" strokeWidth={1.75} />
                    {simulating
                      ? "Simulating route..."
                      : "Simulate movement along route"}
                  </Button>
                </div>
              </div>

              <div className="space-y-5">
                <div className="border-b border-hairline-soft pb-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[18px] font-semibold tabular-nums text-ink">
                      Order #{currentJob.id.slice(0, 8)}
                    </span>
                    <Badge variant="rausch">
                      {currentJob.order_status.replace(/_/g, " ")}
                    </Badge>
                  </div>
                  <div className="mt-3 flex items-start gap-2 text-[14px] text-body">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-rausch" />
                    <span>{currentJob.address_snapshot?.formatted_address}</span>
                  </div>
                </div>

                <div className="space-y-2 border-b border-hairline-soft pb-4 text-[13px] text-muted">
                  {(currentJob.order_items ?? []).map((item) => (
                    <div key={item.id} className="flex justify-between">
                      <span>{item.title_snapshot}</span>
                      <span className="tabular-nums">× {item.quantity}</span>
                    </div>
                  ))}
                </div>

                <div className="space-y-3">
                  {currentJob.order_status === "ready_for_pickup" && (
                    <Button
                      variant="primary"
                      className="w-full"
                      onClick={() =>
                        handleStatusUpdate(currentJob.id, "picked_up")
                      }
                    >
                      Mark picked up
                    </Button>
                  )}
                  {currentJob.order_status === "picked_up" && (
                    <Button
                      variant="primary"
                      className="w-full"
                      onClick={() =>
                        handleStatusUpdate(currentJob.id, "out_for_delivery")
                      }
                    >
                      Mark out for delivery
                    </Button>
                  )}
                  {currentJob.order_status === "out_for_delivery" && (
                    <Button
                      variant="primary"
                      className="w-full"
                      onClick={() => {
                        setOtpModalOrderId(currentJob.id);
                        setOtpInput("");
                        setOtpError(null);
                      }}
                    >
                      <KeyRound className="mr-2 h-4 w-4" strokeWidth={1.75} />
                      Confirm delivery with OTP
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}
        </main>

        <Modal
          open={Boolean(otpModalOrderId)}
          onClose={() => setOtpModalOrderId(null)}
          title="Confirm handoff OTP"
        >
          <form onSubmit={handleCompleteDelivery} className="space-y-4">
            <p className="text-[14px] text-muted">
              Ask the customer for their 4-digit delivery OTP to complete this order.
            </p>
            <OtpInput
              label="4-digit OTP"
              length={4}
              value={otpInput}
              onChange={setOtpInput}
              error={otpError ?? undefined}
            />
            <div className="flex justify-end gap-3">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setOtpModalOrderId(null)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm">
                Verify & deliver
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </RoleGuard>
  );
}
