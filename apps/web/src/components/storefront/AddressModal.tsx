"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import {
  ArrowLeft,
  Briefcase,
  Building2,
  Check,
  ChevronRight,
  Clock,
  Crosshair,
  Home,
  MapPin,
  Plus,
  Search,
} from "lucide-react";
import {
  ADDRESS_LABELS,
  estimateDeliveryMinutes,
  haversineDistanceKm,
  type AddressLabel,
  type WarehouseInfo,
} from "@hopp/shared";
import { Button, Input, Modal, Skeleton } from "@/components/ui";
import { useAuth } from "@/components/auth/AuthProvider";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { getApiUrl } from "@/lib/api";
import { useCartStore, type SelectedLocation } from "@/store/cartStore";
import { cn } from "@/lib/cn";

const LeafletPinMap = dynamic(() => import("./LeafletPinMap"), {
  ssr: false,
  loading: () => <Skeleton className="h-72 w-full" />,
});

interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

interface AddressModalProps {
  open: boolean;
  onClose: () => void;
  editingAddress?: SelectedLocation | null;
  initialView?: "picker" | "map" | "details";
}

const BUILDING_TYPES = ["Society", "Independent house", "Standalone"] as const;
type BuildingType = (typeof BUILDING_TYPES)[number];

function LabelIcon({ label, className }: { label: AddressLabel; className?: string }) {
  if (label === "Home") return <Home className={className} strokeWidth={1.75} />;
  if (label === "Work") return <Briefcase className={className} strokeWidth={1.75} />;
  return <MapPin className={className} strokeWidth={1.75} />;
}

export function AddressModal({
  open,
  onClose,
  editingAddress = null,
  initialView = "picker",
}: AddressModalProps) {
  const { user, profile } = useAuth();
  const {
    location,
    savedAddresses,
    setLocation,
    addSavedAddress,
    updateSavedAddress,
    setSavedAddresses,
  } = useCartStore();

  const [view, setView] = React.useState<"picker" | "map" | "details">(initialView);
  const [lat, setLat] = React.useState(location.lat);
  const [lng, setLng] = React.useState(location.lng);
  const [formattedAddress, setFormattedAddress] = React.useState(
    location.formatted_address
  );
  const [label, setLabel] = React.useState<AddressLabel>(location.label);
  const [buildingType, setBuildingType] = React.useState<BuildingType>("Society");
  const [flatFloor, setFlatFloor] = React.useState("");
  const [buildingName, setBuildingName] = React.useState("");
  const [landmark, setLandmark] = React.useState(location.landmark ?? "");
  const [receiverName, setReceiverName] = React.useState("");
  const [receiverPhone, setReceiverPhone] = React.useState("");

  const [searchText, setSearchText] = React.useState("");
  const [suggestions, setSuggestions] = React.useState<NominatimResult[]>([]);
  const [warehouses, setWarehouses] = React.useState<WarehouseInfo[]>([]);
  const [saving, setSaving] = React.useState(false);
  const [locating, setLocating] = React.useState(false);
  const [reverseLoading, setReverseLoading] = React.useState(false);

  // Reset modal view & fields when opened
  React.useEffect(() => {
    if (!open) return;
    setSearchText("");
    setSuggestions([]);
    setReceiverName(profile?.fullName ?? "");
    setReceiverPhone("");

    if (editingAddress) {
      setView("map");
      setLat(editingAddress.lat);
      setLng(editingAddress.lng);
      setFormattedAddress(editingAddress.formatted_address);
      setLandmark(editingAddress.landmark ?? "");
      setLabel(editingAddress.label);
      setFlatFloor("");
      setBuildingName("");
    } else {
      setView(initialView);
      setLat(location.lat);
      setLng(location.lng);
      setFormattedAddress(location.formatted_address);
      setLandmark(location.landmark ?? "");
      setLabel(location.label);
      setFlatFloor("");
      setBuildingName("");
    }
  }, [open, editingAddress, initialView, location, profile?.fullName]);

  React.useEffect(() => {
    if (!open) return;
    fetch(`${getApiUrl()}/api/catalog/warehouses`)
      .then((r) => r.json())
      .then((d: { warehouses?: WarehouseInfo[] }) => {
        if (d.warehouses) setWarehouses(d.warehouses);
      })
      .catch(() => {});

    if (user && isSupabaseConfigured()) {
      const supabase = createClient();
      supabase
        .from("addresses")
        .select("id, label, formatted_address, landmark, lat, lng")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .then(({ data }) => {
          if (data && data.length > 0) {
            setSavedAddresses(
              data.map((row) => ({
                id: row.id,
                label: row.label as AddressLabel,
                formatted_address: row.formatted_address,
                landmark: row.landmark ?? undefined,
                lat: row.lat,
                lng: row.lng,
              }))
            );
          }
        });
    }
  }, [open, user, setSavedAddresses]);

  // Debounced Nominatim reverse geocoding when pin moves in map view
  React.useEffect(() => {
    if (!open || view !== "map") return;
    const timer = setTimeout(async () => {
      setReverseLoading(true);
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`,
          { headers: { Accept: "application/json" } }
        );
        if (res.ok) {
          const data = (await res.json()) as { display_name?: string };
          if (data.display_name) {
            setFormattedAddress(data.display_name);
          }
        }
      } catch {
        // Keep current address string if offline
      } finally {
        setReverseLoading(false);
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [lat, lng, open, view]);

  // Debounced Nominatim address search autocomplete
  React.useEffect(() => {
    if (!open || searchText.trim().length < 3) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchText.trim())}&countrycodes=in&limit=5`,
          { headers: { Accept: "application/json" } }
        );
        if (res.ok) {
          const data = (await res.json()) as NominatimResult[];
          setSuggestions(data);
        }
      } catch {
        setSuggestions([]);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [searchText, open]);

  const nearestWarehouse = React.useMemo(() => {
    if (warehouses.length === 0) return { warehouse: undefined, eta: 10 };
    let best = warehouses[0];
    let bestDist = Number.POSITIVE_INFINITY;
    for (const wh of warehouses) {
      const dist = haversineDistanceKm(lat, lng, wh.lat, wh.lng);
      if (dist < bestDist) {
        bestDist = dist;
        best = wh;
      }
    }
    return {
      warehouse: best,
      eta: estimateDeliveryMinutes(bestDist),
    };
  }, [warehouses, lat, lng]);

  const handleUseCurrentLocation = (switchToMap = false) => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude);
        setLng(pos.coords.longitude);
        setLocating(false);
        if (switchToMap) setView("map");
      },
      () => {
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSelectSaved = (addr: SelectedLocation) => {
    let bestWarehouse = addr.warehouse;
    let eta = addr.etaMinutes ?? 10;
    if (warehouses.length > 0) {
      let best = warehouses[0];
      let bestDist = Number.POSITIVE_INFINITY;
      for (const wh of warehouses) {
        const dist = haversineDistanceKm(addr.lat, addr.lng, wh.lat, wh.lng);
        if (dist < bestDist) {
          bestDist = dist;
          best = wh;
        }
      }
      bestWarehouse = best;
      eta = estimateDeliveryMinutes(bestDist);
    }
    setLocation({ ...addr, warehouse: bestWarehouse, etaMinutes: eta });
    onClose();
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    const prefixParts = [flatFloor.trim(), buildingName.trim()].filter(Boolean);
    const fullFormatted =
      prefixParts.length > 0
        ? `${prefixParts.join(", ")}, ${formattedAddress}`
        : formattedAddress;

    const landmarkParts = [
      landmark.trim(),
      buildingType !== "Society" ? buildingType : "",
      receiverName.trim() ? `Receiver: ${receiverName.trim()}` : "",
      receiverPhone.trim() ? `+91 ${receiverPhone.trim()}` : "",
    ].filter(Boolean);
    const finalLandmark = landmarkParts.join(" · ");

    const isEdit = Boolean(editingAddress?.id);
    let savedId = editingAddress?.id ?? `addr-${Date.now()}`;

    if (user && isSupabaseConfigured()) {
      try {
        const supabase = createClient();
        if (isEdit && !savedId.startsWith("addr-") && savedId !== "default-home") {
          await supabase
            .from("addresses")
            .update({
              label,
              formatted_address: fullFormatted,
              landmark: finalLandmark || null,
              lat,
              lng,
            })
            .eq("id", savedId)
            .eq("user_id", user.id);
        } else if (!isEdit) {
          const { data } = await supabase
            .from("addresses")
            .insert({
              user_id: user.id,
              label,
              formatted_address: fullFormatted,
              landmark: finalLandmark || null,
              lat,
              lng,
              is_default: true,
            })
            .select("id")
            .single();
          if (data?.id) savedId = data.id;
        }
      } catch {
        // Still update local location state cleanly
      }
    }

    const entry: SelectedLocation = {
      id: savedId,
      label,
      formatted_address: fullFormatted,
      landmark: finalLandmark || undefined,
      lat,
      lng,
      warehouse: nearestWarehouse.warehouse,
      etaMinutes: nearestWarehouse.eta,
    };

    if (isEdit) {
      updateSavedAddress(savedId, entry);
    } else {
      addSavedAddress(entry);
    }

    setSaving(false);
    onClose();
  };

  const shortTitle = formattedAddress.split(",")[0]?.trim() || "Selected Location";

  const modalTitle =
    view === "picker"
      ? "Your Location"
      : view === "map"
        ? "Location Information"
        : "Add Address Details";

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={modalTitle}
      className={view === "picker" ? "max-w-md" : "max-w-xl"}
    >
      {/* STEP 1: YOUR LOCATION PICKER */}
      {view === "picker" && (
        <div className="space-y-5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-muted"
              strokeWidth={1.75}
            />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search a new address"
              className="h-11 w-full rounded-sm border border-hairline bg-surface-soft pl-10 pr-3 text-[14px] text-ink placeholder:text-muted focus:border-ink focus:bg-canvas focus:outline-none"
            />
            {suggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-12 z-[1000] max-h-48 overflow-y-auto rounded-md border border-hairline bg-canvas shadow-airbnb">
                {suggestions.map((s) => (
                  <button
                    key={s.place_id}
                    type="button"
                    onClick={() => {
                      setLat(Number.parseFloat(s.lat));
                      setLng(Number.parseFloat(s.lon));
                      setFormattedAddress(s.display_name);
                      setSuggestions([]);
                      setSearchText("");
                      setView("map");
                    }}
                    className="flex w-full items-start gap-2.5 border-b border-hairline-soft px-3.5 py-2.5 text-left text-[13px] text-body hover:bg-surface-soft"
                  >
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-rausch" />
                    <span className="line-clamp-2">{s.display_name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="divide-y divide-hairline-soft rounded-md border border-hairline bg-canvas">
            <div className="flex items-center justify-between gap-3 px-4 py-3.5">
              <div className="flex items-start gap-3">
                <Crosshair
                  className="mt-0.5 h-5 w-5 shrink-0 text-rausch"
                  strokeWidth={1.75}
                />
                <div>
                  <div className="text-[14px] font-semibold text-rausch">
                    Use My Current Location
                  </div>
                  <div className="text-[12px] text-muted">
                    Enable your current location for better services
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleUseCurrentLocation(true)}
                disabled={locating}
                className="shrink-0 rounded-sm border border-rausch px-3 py-1.5 text-[12px] font-semibold text-rausch transition-colors hover:bg-rausch/5 disabled:opacity-50"
              >
                {locating ? "Locating..." : "Enable"}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setView("map")}
              className="flex w-full items-center justify-between px-4 py-3.5 text-left transition-colors hover:bg-surface-soft"
            >
              <span className="inline-flex items-center gap-3 text-[14px] font-semibold text-rausch">
                <Plus className="h-5 w-5" strokeWidth={1.75} />
                Add New Address
              </span>
              <ChevronRight className="h-4 w-4 text-ink" />
            </button>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-[15px] font-bold text-ink">Saved Addresses</h3>
            <div className="max-h-60 space-y-2.5 overflow-y-auto pr-0.5">
              {savedAddresses.map((addr) => {
                const isSelected =
                  addr.id === location.id ||
                  addr.formatted_address === location.formatted_address;
                return (
                  <button
                    key={addr.id ?? addr.formatted_address}
                    type="button"
                    onClick={() => handleSelectSaved(addr)}
                    className={cn(
                      "flex w-full items-start justify-between gap-3 rounded-md border p-3.5 text-left transition-colors",
                      isSelected
                        ? "border-rausch bg-rausch/5"
                        : "border-hairline bg-canvas hover:bg-surface-soft"
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <LabelIcon
                        label={addr.label}
                        className={cn(
                          "mt-0.5 h-5 w-5 shrink-0",
                          isSelected ? "text-rausch" : "text-ink"
                        )}
                      />
                      <div>
                        <div className="text-[14px] font-bold text-ink">
                          {addr.label}
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[12px] leading-relaxed text-muted">
                          {addr.formatted_address}
                        </p>
                      </div>
                    </div>
                    {isSelected && (
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-rausch" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: PICK ON MAP ("Location Information") */}
      {view === "map" && (
        <div className="space-y-3">
          {!editingAddress && (
            <button
              type="button"
              onClick={() => setView("picker")}
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Your Location
            </button>
          )}

          {/* Search a new address */}
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-muted"
              strokeWidth={1.75}
            />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search a new address"
              className="h-11 w-full rounded-sm border border-hairline bg-surface-soft pl-10 pr-3 text-[14px] text-ink placeholder:text-muted focus:border-ink focus:bg-canvas focus:outline-none"
            />
            {suggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-12 z-[1000] max-h-48 overflow-y-auto rounded-md border border-hairline bg-canvas shadow-airbnb">
                {suggestions.map((s) => (
                  <button
                    key={s.place_id}
                    type="button"
                    onClick={() => {
                      setLat(Number.parseFloat(s.lat));
                      setLng(Number.parseFloat(s.lon));
                      setFormattedAddress(s.display_name);
                      setSuggestions([]);
                      setSearchText("");
                    }}
                    className="block w-full border-b border-hairline-soft px-3 py-2 text-left text-[13px] text-body hover:bg-surface-soft"
                  >
                    {s.display_name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Full-bleed Map with Floating Pin Tooltip, Locate Button, and Floating Address Card */}
          <div className="relative overflow-hidden rounded-md border border-hairline">
            <LeafletPinMap
              lat={lat}
              lng={lng}
              onChange={(nextLat, nextLng) => {
                setLat(nextLat);
                setLng(nextLng);
              }}
              className="h-[460px] rounded-none border-0 sm:h-[520px]"
            />

            {/* Floating Pin Tooltip */}
            <div className="pointer-events-none absolute bottom-[calc(50%+44px)] left-1/2 z-[500] -translate-x-1/2 whitespace-nowrap rounded-sm bg-ink px-3 py-1.5 text-center text-canvas shadow-airbnb">
              <div className="text-[12px] font-bold">Order will be delivered here</div>
              <div className="text-[11px] text-canvas/80">
                Move the map to place the pin
              </div>
              <div className="mx-auto -mb-2.5 mt-1 h-2 w-2 rotate-45 bg-ink" />
            </div>

            {/* Floating Current Location Button */}
            <button
              type="button"
              onClick={() => handleUseCurrentLocation(false)}
              disabled={locating}
              aria-label="Use current location"
              className="absolute bottom-[168px] right-4 z-[500] flex h-10 w-10 items-center justify-center rounded-full border border-hairline bg-canvas text-rausch shadow-airbnb transition-colors hover:bg-surface-soft"
            >
              <Crosshair className="h-5 w-5" strokeWidth={1.75} />
            </button>

            {/* Floating Bottom Address & Confirm Card */}
            <div className="absolute inset-x-3 bottom-3 z-[500] space-y-3 rounded-md border border-hairline bg-canvas p-4 shadow-airbnb">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[15px] font-bold text-ink">{shortTitle}</div>
                  <p className="mt-0.5 line-clamp-2 text-[13px] text-muted">
                    {reverseLoading ? "Updating pin address..." : formattedAddress}
                  </p>
                </div>
                {nearestWarehouse.warehouse && (
                  <div className="flex shrink-0 items-center gap-1 rounded-full border border-hairline bg-surface-soft px-2.5 py-1 text-[11px] font-semibold tabular-nums text-ink">
                    <Clock className="h-3 w-3 text-rausch" />
                    <span>{nearestWarehouse.eta} mins</span>
                  </div>
                )}
              </div>

              <Button
                type="button"
                variant="primary"
                className="w-full"
                onClick={() => setView("details")}
              >
                Confirm &amp; Continue
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: ADD ADDRESS DETAILS */}
      {view === "details" && (
        <form
          onSubmit={handleSave}
          className="flex max-h-[520px] flex-col sm:max-h-[580px]"
        >
          <div className="flex-1 space-y-4 overflow-y-auto pr-1 pb-4">
            {/* Selected Pin Summary with Edit button */}
            <div className="flex items-center justify-between gap-3 rounded-md border border-hairline bg-surface-soft p-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-sm border border-hairline bg-canvas text-rausch">
                  <MapPin className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-[14px] font-bold text-ink">
                    {shortTitle}
                  </div>
                  <p className="truncate text-[12px] text-muted">
                    {formattedAddress}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setView("map")}
                className="shrink-0 rounded-sm border border-hairline bg-canvas px-3 py-1.5 text-[12px] font-semibold text-ink hover:bg-surface-strong"
              >
                Edit
              </button>
            </div>

            {/* Save Address as */}
            <div>
              <span className="mb-2 block text-[13px] font-semibold text-ink">
                Save Address as
              </span>
              <div className="flex gap-2">
                {ADDRESS_LABELS.map((item) => {
                  const active = label === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setLabel(item)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-sm border px-3.5 py-2 text-[13px] font-medium transition-colors",
                        active
                          ? "border-rausch bg-rausch/5 font-semibold text-rausch"
                          : "border-hairline bg-canvas text-body hover:bg-surface-soft"
                      )}
                    >
                      <LabelIcon label={item} className="h-3.5 w-3.5" />
                      {item === "Other" ? "Others" : item}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Type of Building */}
            <div>
              <span className="mb-2 block text-[13px] font-semibold text-ink">
                Type of Building
              </span>
              <div className="flex flex-wrap gap-2">
                {BUILDING_TYPES.map((bType) => {
                  const active = buildingType === bType;
                  return (
                    <button
                      key={bType}
                      type="button"
                      onClick={() => setBuildingType(bType)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-sm border px-3 py-2 text-[13px] font-medium transition-colors",
                        active
                          ? "border-rausch bg-rausch/5 font-semibold text-rausch"
                          : "border-hairline bg-canvas text-body hover:bg-surface-soft"
                      )}
                    >
                      <Building2 className="h-3.5 w-3.5" />
                      {bType}
                    </button>
                  );
                })}
              </div>
            </div>

            <Input
              label="Flat No. / Floor *"
              placeholder="e.g. 4B, 2nd Floor"
              value={flatFloor}
              onChange={(e) => setFlatFloor(e.target.value)}
              required
            />

            <Input
              label="Building name *"
              placeholder="e.g. Greenview Residency"
              value={buildingName}
              onChange={(e) => setBuildingName(e.target.value)}
              required
            />

            <Input
              label="Landmark"
              placeholder="e.g. Near Main Gate"
              value={landmark}
              onChange={(e) => setLandmark(e.target.value)}
            />

            <Input
              label="Receiver Name"
              placeholder="e.g. Ananya Sharma"
              value={receiverName}
              onChange={(e) => setReceiverName(e.target.value)}
            />

            <div>
              <label
                htmlFor="address-receiver-phone"
                className="mb-1.5 block text-[14px] font-medium text-ink"
              >
                Mobile Number
              </label>
              <div className="flex h-11 items-center rounded-sm border border-hairline bg-canvas px-3 transition-colors focus-within:border-2 focus-within:border-ink">
                <span className="border-r border-hairline pr-2.5 text-[14px] font-medium tabular-nums text-ink">
                  +91
                </span>
                <input
                  id="address-receiver-phone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="Enter 10-digit mobile number"
                  value={receiverPhone}
                  onChange={(e) =>
                    setReceiverPhone(e.target.value.replace(/\D/g, "").slice(0, 10))
                  }
                  className="h-full w-full bg-transparent pl-2.5 text-[14px] tabular-nums text-ink placeholder:text-muted focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="border-t border-hairline-soft pt-3">
            <Button
              type="submit"
              variant="primary"
              className="w-full"
              disabled={saving || !flatFloor.trim() || !buildingName.trim()}
            >
              {saving ? "Saving..." : "Save Address"}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
