"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SectionHeading } from "@/components/ui/section-heading";
import { getErrorMessage } from "@/lib/api/client";
import { adminOptionApi } from "@/lib/api/services";
import type { AdminOptionType } from "@/lib/api/types";
import { useRequireAuth } from "@/hooks/use-require-auth";

type ValueDraft = {
  value: string;
  colorCode: string;
  useColor: boolean;
};

export default function AdminOptionsPage() {
  const auth = useRequireAuth({ adminOnly: true });
  const [optionTypes, setOptionTypes] = useState<AdminOptionType[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create / Edit OptionType
  const [typeForm, setTypeForm] = useState({ id: "", name: "", displayOrder: "0" });
  const [isSavingType, setIsSavingType] = useState(false);

  // Per-OptionType draft for adding new OptionValue
  const [valueDrafts, setValueDrafts] = useState<Record<string, ValueDraft>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const loadOptions = async () => {
    if (!auth.accessToken) return;
    setIsLoading(true);
    setError(null);
    try {
      const data = await adminOptionApi.getAll(auth.accessToken);
      setOptionTypes(data);
    } catch (err) {
      setError(getErrorMessage(err, "Không thể tải danh sách thuộc tính"));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (auth.accessToken) {
      void loadOptions();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.accessToken]);

  const handleSaveType = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!auth.accessToken || !typeForm.name.trim()) return;
    setIsSavingType(true);
    setError(null);
    setNotice(null);
    try {
      const payload = {
        name: typeForm.name.trim(),
        displayOrder: Number(typeForm.displayOrder) || 0
      };
      if (typeForm.id) {
        await adminOptionApi.updateType(auth.accessToken, typeForm.id, payload);
        setNotice(`Đã cập nhật nhóm thuộc tính "${payload.name}".`);
      } else {
        await adminOptionApi.createType(auth.accessToken, payload);
        setNotice(`Đã tạo nhóm thuộc tính "${payload.name}".`);
      }
      setTypeForm({ id: "", name: "", displayOrder: "0" });
      await loadOptions();
    } catch (err) {
      setError(getErrorMessage(err, "Không thể lưu nhóm thuộc tính"));
    } finally {
      setIsSavingType(false);
    }
  };

  const handleDeleteType = async (ot: AdminOptionType) => {
    if (!auth.accessToken) return;
    if (!confirm(`Xóa nhóm "${ot.name}" sẽ xóa toàn bộ giá trị con. Tiếp tục?`)) return;
    setBusyKey(`del-type-${ot.id}`);
    setError(null);
    setNotice(null);
    try {
      await adminOptionApi.deleteType(auth.accessToken, ot.id);
      setNotice(`Đã xóa nhóm thuộc tính "${ot.name}".`);
      await loadOptions();
    } catch (err) {
      setError(getErrorMessage(err, "Không thể xóa nhóm thuộc tính"));
    } finally {
      setBusyKey(null);
    }
  };

  const getDraft = (ot: AdminOptionType): ValueDraft => {
    if (valueDrafts[ot.id]) return valueDrafts[ot.id];
    const defaultColor = ot.name.toLowerCase().includes("màu");
    return { value: "", colorCode: "#0071e3", useColor: defaultColor };
  };

  const handleAddValue = async (ot: AdminOptionType) => {
    if (!auth.accessToken) return;
    const draft = getDraft(ot);
    if (!draft.value.trim()) return;

    setBusyKey(`add-val-${ot.id}`);
    setError(null);
    setNotice(null);
    try {
      await adminOptionApi.addValue(auth.accessToken, ot.id, {
        value: draft.value.trim(),
        colorCode: draft.useColor ? draft.colorCode : undefined
      });
      setValueDrafts((prev) => ({
        ...prev,
        [ot.id]: { ...draft, value: "" }
      }));
      setNotice(`Đã thêm "${draft.value.trim()}" vào nhóm "${ot.name}".`);
      await loadOptions();
    } catch (err) {
      setError(getErrorMessage(err, "Không thể thêm giá trị thuộc tính"));
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteValue = async (typeId: string, valueId: string, label: string) => {
    if (!auth.accessToken) return;
    setBusyKey(`del-val-${valueId}`);
    setError(null);
    setNotice(null);
    try {
      await adminOptionApi.deleteValue(auth.accessToken, typeId, valueId);
      setNotice(`Đã xóa giá trị "${label}".`);
      await loadOptions();
    } catch (err) {
      setError(getErrorMessage(err, "Không thể xóa giá trị thuộc tính"));
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeading
        title="Quản lý Thuộc tính (Option Types & Values)"
        description="Chuẩn hóa danh mục màu sắc, dung lượng, RAM, SSD dùng chung cho toàn bộ ma trận biến thể SKU."
      />

      {error ? (
        <Card role="alert" className="border-rose-200 bg-rose-50 py-3 text-sm text-rose-700">{error}</Card>
      ) : null}
      {notice ? (
        <Card role="status" className="border-emerald-200 bg-emerald-50 py-3 text-sm text-emerald-700">
          {notice}
        </Card>
      ) : null}

      {/* Create / Edit OptionType Form */}
      <Card className="p-5 space-y-3">
        <p className="text-xs font-bold uppercase tracking-[0.17em] text-slate">
          {typeForm.id ? "Cập nhật nhóm thuộc tính" : "Thêm nhóm thuộc tính mới"}
        </p>
        <form className="grid gap-2.5 sm:grid-cols-[1fr_140px_auto]" onSubmit={handleSaveType}>
          <Input
            aria-label="Tên nhóm thuộc tính"
            required
            placeholder="Tên nhóm thuộc tính (VD: Màu sắc, Dung lượng, Chip...)"
            value={typeForm.name}
            onChange={(e) => setTypeForm((prev) => ({ ...prev, name: e.target.value }))}
          />
          <Input
            aria-label="Thứ tự hiển thị"
            type="number"
            min={0}
            placeholder="Thứ tự"
            value={typeForm.displayOrder}
            onChange={(e) => setTypeForm((prev) => ({ ...prev, displayOrder: e.target.value }))}
          />
          <div className="flex gap-2">
            <Button type="submit" loading={isSavingType}>
              {typeForm.id ? "Lưu nhóm" : "Tạo nhóm"}
            </Button>
            {typeForm.id && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => setTypeForm({ id: "", name: "", displayOrder: "0" })}
              >
                Hủy
              </Button>
            )}
          </div>
        </form>
      </Card>

      {/* Option Types Grid */}
      {isLoading ? (
        <Card className="py-12 text-center text-sm text-slate">Đang tải danh sách thuộc tính...</Card>
      ) : optionTypes.length === 0 ? (
        <Card className="py-12 text-center text-sm text-slate">Chưa có thuộc tính nào.</Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {optionTypes.map((ot) => {
            const draft = getDraft(ot);
            return (
              <Card key={ot.id} className="p-5 space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-mist pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-ink">
                      {ot.name}{" "}
                      <span className="text-xs font-normal text-slate">
                        (#{ot.displayOrder} · {ot.values?.length ?? 0} giá trị)
                      </span>
                    </h3>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setTypeForm({
                          id: ot.id,
                          name: ot.name,
                          displayOrder: String(ot.displayOrder ?? 0)
                        })
                      }
                    >
                      Sửa
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      loading={busyKey === `del-type-${ot.id}`}
                      onClick={() => void handleDeleteType(ot)}
                    >
                      Xóa
                    </Button>
                  </div>
                </div>

                {/* Existing Values */}
                <div className="flex flex-wrap gap-2">
                  {(ot.values ?? []).length === 0 ? (
                    <span className="text-xs text-slate">Chưa có giá trị nào.</span>
                  ) : (
                    ot.values.map((val) => (
                      <span
                        key={val.id}
                        className="inline-flex items-center gap-1.5 rounded-full border border-mist bg-panel pl-3 pr-2 py-1 text-xs font-medium text-ink"
                      >
                        {val.colorCode && (
                          <span
                            className="h-3 w-3 rounded-full border border-black/20"
                            style={{ backgroundColor: val.colorCode }}
                          />
                        )}
                        <span>{val.value}</span>
                        <button
                          type="button"
                          aria-label={`Xóa ${val.value}`}
                          disabled={busyKey === `del-val-${val.id}`}
                          onClick={() => void handleDeleteValue(ot.id, val.id, val.value)}
                          className="ml-0.5 text-slate hover:text-danger px-1"
                        >
                          ×
                        </button>
                      </span>
                    ))
                  )}
                </div>

                {/* Add Value Row */}
                <div className="pt-2 border-t border-mist space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      aria-label="Giá trị thuộc tính mới"
                      className="flex-1 min-w-[160px]"
                      placeholder={`Thêm giá trị mới cho ${ot.name}...`}
                      value={draft.value}
                      onChange={(e) =>
                        setValueDrafts((prev) => ({
                          ...prev,
                          [ot.id]: { ...draft, value: e.target.value }
                        }))
                      }
                    />
                    <label className="flex items-center gap-1.5 text-xs text-slate cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.useColor}
                        onChange={(e) =>
                          setValueDrafts((prev) => ({
                            ...prev,
                            [ot.id]: { ...draft, useColor: e.target.checked }
                          }))
                        }
                      />
                      Mã màu
                    </label>
                    {draft.useColor && (
                      <input
                        type="color"
                        aria-label={"Màu cho " + ot.name}
                        value={draft.colorCode}
                        onChange={(e) =>
                          setValueDrafts((prev) => ({
                            ...prev,
                            [ot.id]: { ...draft, colorCode: e.target.value }
                          }))
                        }
                        className="h-9 w-10 cursor-pointer rounded-lg border border-black/15 bg-white p-0.5"
                        title="Chọn mã màu"
                      />
                    )}
                    <Button
                      size="sm"
                      loading={busyKey === `add-val-${ot.id}`}
                      disabled={!draft.value.trim()}
                      onClick={() => void handleAddValue(ot)}
                    >
                      + Thêm
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
