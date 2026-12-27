"use client";

import { useEffect, useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

// Compact JSON shape from /data/vn-provinces.json:
// [ [provinceName, [ [districtName, [wardName, ...]], ... ]], ... ]
type RawWard = string;
type RawDistrict = [string, RawWard[]];
type RawProvince = [string, RawDistrict[]];

export type AddressValue = {
  city: string;
  district: string;
  ward: string;
};

type VietnamAddressSelectProps = {
  value: AddressValue;
  onChange: (next: AddressValue) => void;
  idPrefix?: string;
  showLabels?: boolean;
  requiredDistrict?: boolean;
  requiredWard?: boolean;
  className?: string;
};

const MUNICIPALITIES = [
  "Thành phố Hồ Chí Minh",
  "Thành phố Hà Nội",
  "Thành phố Đà Nẵng",
  "Thành phố Hải Phòng",
  "Thành phố Cần Thơ"
];

let provincesCache: RawProvince[] | null = null;
let provincesPromise: Promise<RawProvince[]> | null = null;

function loadProvinces(): Promise<RawProvince[]> {
  if (provincesCache) return Promise.resolve(provincesCache);
  if (!provincesPromise) {
    provincesPromise = fetch("/data/vn-provinces.json")
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load Vietnam address dataset");
        return res.json() as Promise<RawProvince[]>;
      })
      .then((data) => {
        provincesCache = data;
        return data;
      })
      .catch((err) => {
        provincesPromise = null;
        throw err;
      });
  }
  return provincesPromise;
}

function normalizeName(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/^tp\.?\s+/i, "")
    .replace(/^thành phố\s+/i, "")
    .replace(/^tỉnh\s+/i, "")
    .replace(/^quận\s+/i, "")
    .replace(/^q\.?\s*/i, "")
    .replace(/^huyện\s+/i, "")
    .replace(/^thị xã\s+/i, "")
    .replace(/^phường\s+/i, "")
    .replace(/^p\.?\s*/i, "")
    .replace(/^xã\s+/i, "")
    .replace(/^thị trấn\s+/i, "")
    .replace(/\s+/g, " ");
}

function findMatchingOption(rawValue: string, options: string[]): string {
  const trimmed = rawValue.trim();
  if (!trimmed) return "";
  const exact = options.find((opt) => opt === trimmed);
  if (exact) return exact;
  const target = normalizeName(trimmed);
  if (!target) return "";
  const normalizedMatch = options.find((opt) => normalizeName(opt) === target);
  return normalizedMatch ?? "";
}

export function VietnamAddressSelect({
  value,
  onChange,
  idPrefix = "vn-addr",
  showLabels = true,
  requiredDistrict = true,
  requiredWard = false,
  className
}: VietnamAddressSelectProps) {
  const [provinces, setProvinces] = useState<RawProvince[] | null>(provincesCache);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    if (provinces) return;
    let active = true;
    loadProvinces()
      .then((data) => {
        if (active) setProvinces(data);
      })
      .catch(() => {
        if (active) setLoadFailed(true);
      });
    return () => {
      active = false;
    };
  }, [provinces]);

  const { topProvinces, otherProvinces, allProvinceNames } = useMemo(() => {
    if (!provinces) {
      return { topProvinces: [] as RawProvince[], otherProvinces: [] as RawProvince[], allProvinceNames: [] as string[] };
    }
    const byName = new Map(provinces.map((entry) => [entry[0], entry]));
    const top: RawProvince[] = [];
    const seen = new Set<string>();
    for (const name of MUNICIPALITIES) {
      const found = byName.get(name);
      if (found) {
        top.push(found);
        seen.add(name);
      }
    }
    const others = provinces
      .filter((entry) => !seen.has(entry[0]))
      .sort((a, b) => a[0].localeCompare(b[0], "vi"));
    return {
      topProvinces: top,
      otherProvinces: others,
      allProvinceNames: [...top, ...others].map((entry) => entry[0])
    };
  }, [provinces]);

  const matchedCity = useMemo(
    () => findMatchingOption(value.city, allProvinceNames),
    [value.city, allProvinceNames]
  );

  const selectedProvince = useMemo(
    () => provinces?.find((entry) => entry[0] === matchedCity) ?? null,
    [provinces, matchedCity]
  );

  const districts = useMemo(
    () => selectedProvince?.[1] ?? [],
    [selectedProvince]
  );

  const districtNames = useMemo(
    () => districts.map((entry) => entry[0]),
    [districts]
  );

  const matchedDistrict = useMemo(
    () => findMatchingOption(value.district, districtNames),
    [value.district, districtNames]
  );

  const wards = useMemo(() => {
    const found = districts.find((entry) => entry[0] === matchedDistrict);
    return found?.[1] ?? [];
  }, [districts, matchedDistrict]);

  const matchedWard = useMemo(
    () => findMatchingOption(value.ward, wards),
    [value.ward, wards]
  );

  // Graceful fallback to manual text inputs if JSON fails to load
  if (loadFailed) {
    return (
      <div className={className ?? "grid gap-3 sm:grid-cols-3"}>
        <div className="space-y-1.5">
          {showLabels && (
            <label htmlFor={`${idPrefix}-city`} className="text-sm font-semibold text-ink">
              Tỉnh / Thành phố
            </label>
          )}
          <Input
            id={`${idPrefix}-city`}
            aria-label="Tỉnh / Thành phố"
            required
            value={value.city}
            onChange={(e) => onChange({ ...value, city: e.target.value })}
            placeholder="Thành phố Hồ Chí Minh"
          />
        </div>
        <div className="space-y-1.5">
          {showLabels && (
            <label htmlFor={`${idPrefix}-district`} className="text-sm font-semibold text-ink">
              Quận / Huyện
            </label>
          )}
          <Input
            id={`${idPrefix}-district`}
            aria-label="Quận / Huyện"
            required={requiredDistrict}
            value={value.district}
            onChange={(e) => onChange({ ...value, district: e.target.value })}
            placeholder="Quận 1"
          />
        </div>
        <div className="space-y-1.5">
          {showLabels && (
            <label htmlFor={`${idPrefix}-ward`} className="text-sm font-semibold text-ink">
              Phường / Xã
            </label>
          )}
          <Input
            id={`${idPrefix}-ward`}
            aria-label="Phường / Xã"
            required={requiredWard}
            value={value.ward}
            onChange={(e) => onChange({ ...value, ward: e.target.value })}
            placeholder="Phường Bến Nghé"
          />
        </div>
      </div>
    );
  }

  const isLoading = !provinces;
  const citySelectValue = matchedCity || value.city.trim();
  const hasCustomCity = Boolean(citySelectValue && !matchedCity && !isLoading);

  const districtSelectValue = matchedDistrict || value.district.trim();
  const hasCustomDistrict = Boolean(districtSelectValue && !matchedDistrict && districts.length > 0);

  const wardSelectValue = matchedWard || value.ward.trim();
  const hasCustomWard = Boolean(wardSelectValue && !matchedWard && wards.length > 0);

  return (
    <div className={className ?? "grid gap-3 sm:grid-cols-3"}>
      {/* 1. Tỉnh / Thành phố */}
      <div className="space-y-1.5">
        {showLabels && (
          <label htmlFor={`${idPrefix}-city`} className="text-sm font-semibold text-ink">
            Tỉnh / Thành phố
          </label>
        )}
        <Select
          id={`${idPrefix}-city`}
          aria-label="Tỉnh / Thành phố"
          required
          disabled={isLoading}
          value={citySelectValue}
          onChange={(e) => {
            onChange({
              city: e.target.value,
              district: "",
              ward: ""
            });
          }}
        >
          <option value="">
            {isLoading ? "Đang tải 63 Tỉnh / TP..." : "-- Chọn Tỉnh / Thành phố --"}
          </option>
          {hasCustomCity && <option value={citySelectValue}>{citySelectValue}</option>}
          {topProvinces.length > 0 && (
            <optgroup label="Thành phố trực thuộc Trung ương">
              {topProvinces.map(([name]) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </optgroup>
          )}
          {otherProvinces.length > 0 && (
            <optgroup label="Các tỉnh (63 Tỉnh / Thành phố)">
              {otherProvinces.map(([name]) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </optgroup>
          )}
        </Select>
      </div>

      {/* 2. Quận / Huyện */}
      <div className="space-y-1.5">
        {showLabels && (
          <label htmlFor={`${idPrefix}-district`} className="text-sm font-semibold text-ink">
            Quận / Huyện
          </label>
        )}
        <Select
          id={`${idPrefix}-district`}
          aria-label="Quận / Huyện"
          required={requiredDistrict && districts.length > 0}
          disabled={isLoading || !selectedProvince}
          value={districtSelectValue}
          onChange={(e) => {
            onChange({
              city: matchedCity || value.city,
              district: e.target.value,
              ward: ""
            });
          }}
        >
          <option value="">
            {!selectedProvince ? "-- Chọn Tỉnh/TP trước --" : "-- Chọn Quận / Huyện --"}
          </option>
          {hasCustomDistrict && (
            <option value={districtSelectValue}>{districtSelectValue}</option>
          )}
          {districtNames.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </Select>
      </div>

      {/* 3. Phường / Xã */}
      <div className="space-y-1.5">
        {showLabels && (
          <label htmlFor={`${idPrefix}-ward`} className="text-sm font-semibold text-ink">
            Phường / Xã
          </label>
        )}
        <Select
          id={`${idPrefix}-ward`}
          aria-label="Phường / Xã"
          required={requiredWard && wards.length > 0}
          disabled={isLoading || !matchedDistrict || wards.length === 0}
          value={wardSelectValue}
          onChange={(e) => {
            onChange({
              city: matchedCity || value.city,
              district: matchedDistrict || value.district,
              ward: e.target.value
            });
          }}
        >
          <option value="">
            {!matchedDistrict
              ? "-- Chọn Quận/Huyện trước --"
              : wards.length === 0
                ? "-- Không có Phường/Xã --"
                : "-- Chọn Phường / Xã --"}
          </option>
          {hasCustomWard && <option value={wardSelectValue}>{wardSelectValue}</option>}
          {wards.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </Select>
      </div>
    </div>
  );
}
