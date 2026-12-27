"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SectionHeading } from "@/components/ui/section-heading";
import { VietnamAddressSelect } from "@/components/ui/vietnam-address-select";
import { getErrorMessage } from "@/lib/api/client";
import { addressApi, userApi } from "@/lib/api/services";
import type { UserAddress } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { useRequireAuth } from "@/hooks/use-require-auth";

type AddressFormState = {
  id?: string;
  label: string;
  fullName: string;
  phone: string;
  address: string;
  ward: string;
  district: string;
  city: string;
  isDefault: boolean;
};

const emptyAddressForm: AddressFormState = {
  label: "Nhà riêng",
  fullName: "",
  phone: "",
  address: "",
  ward: "",
  district: "",
  city: "Thành phố Hồ Chí Minh",
  isDefault: false
};

export default function ProfilePage() {
  const auth = useRequireAuth();
  const [profileForm, setProfileForm] = useState({
    fullName: "",
    phone: "",
    avatar: ""
  });
  const [avatarPreviewError, setAvatarPreviewError] = useState(false);
  const [passwordForm, setPasswordForm] = useState({
    oldPassword: "",
    newPassword: "",
    confirmPassword: ""
  });

  // Address Book state
  const [addresses, setAddresses] = useState<UserAddress[]>([]);
  const [addressForm, setAddressForm] = useState<AddressFormState>(emptyAddressForm);
  const [isLoadingAddresses, setIsLoadingAddresses] = useState(false);
  const [isSavingAddress, setIsSavingAddress] = useState(false);
  const [busyAddressId, setBusyAddressId] = useState<string | null>(null);
  const [addressError, setAddressError] = useState<string | null>(null);
  const [addressNotice, setAddressNotice] = useState<string | null>(null);

  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!auth.user) return;
    setProfileForm({
      fullName: auth.user.fullName ?? "",
      phone: auth.user.phone ?? "",
      avatar: auth.user.avatar ?? ""
    });
    setAddressForm((prev) =>
      prev.id
        ? prev
        : {
            ...prev,
            fullName: prev.fullName || auth.user?.fullName || "",
            phone: prev.phone || auth.user?.phone || ""
          }
    );
    setAvatarPreviewError(false);
  }, [auth.user]);

  const loadAddresses = async () => {
    if (!auth.accessToken) return;
    setIsLoadingAddresses(true);
    setAddressError(null);
    try {
      const list = await addressApi.getAll(auth.accessToken);
      setAddresses(list);
    } catch (err) {
      setAddressError(getErrorMessage(err, "Không thể tải sổ địa chỉ"));
    } finally {
      setIsLoadingAddresses(false);
    }
  };

  useEffect(() => {
    if (auth.isAuthenticated && auth.accessToken) {
      void loadAddresses();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.isAuthenticated, auth.accessToken]);

  const saveProfile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!auth.accessToken) return;
    setError(null);
    setNotice(null);
    setIsSavingProfile(true);
    try {
      await userApi.updateMe(auth.accessToken, {
        fullName: profileForm.fullName.trim(),
        phone: profileForm.phone.trim(),
        avatar: profileForm.avatar.trim()
      });
      await auth.refreshProfile();
      setNotice("Đã cập nhật thông tin cá nhân.");
    } catch (saveError) {
      setError(getErrorMessage(saveError, "Không thể cập nhật thông tin cá nhân"));
    } finally {
      setIsSavingProfile(false);
    }
  };

  const savePassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!auth.accessToken) return;
    setError(null);
    setNotice(null);
    setIsSavingPassword(true);

    try {
      await userApi.changePassword(auth.accessToken, passwordForm);
      setNotice("Đã đổi mật khẩu thành công.");
      setPasswordForm({
        oldPassword: "",
        newPassword: "",
        confirmPassword: ""
      });
    } catch (saveError) {
      setError(getErrorMessage(saveError, "Không thể đổi mật khẩu"));
    } finally {
      setIsSavingPassword(false);
    }
  };

  const resetAddressEditor = () => {
    setAddressForm({
      ...emptyAddressForm,
      fullName: auth.user?.fullName ?? "",
      phone: auth.user?.phone ?? ""
    });
  };

  const saveAddress = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!auth.accessToken) return;

    setIsSavingAddress(true);
    setAddressError(null);
    setAddressNotice(null);

    const payload = {
      label: addressForm.label.trim() || "Nhà riêng",
      fullName: addressForm.fullName.trim(),
      phone: addressForm.phone.trim(),
      address: addressForm.address.trim(),
      ward: addressForm.ward.trim() || undefined,
      district: addressForm.district.trim() || undefined,
      city: addressForm.city.trim(),
      isDefault: addressForm.isDefault
    };

    try {
      if (addressForm.id) {
        await addressApi.update(auth.accessToken, addressForm.id, payload);
        setAddressNotice("Đã cập nhật địa chỉ giao hàng.");
      } else {
        await addressApi.create(auth.accessToken, payload);
        setAddressNotice("Đã thêm địa chỉ mới vào sổ địa chỉ.");
      }
      resetAddressEditor();
      await loadAddresses();
    } catch (err) {
      setAddressError(getErrorMessage(err, "Không thể lưu địa chỉ giao hàng"));
    } finally {
      setIsSavingAddress(false);
    }
  };

  const handleEditAddress = (addr: UserAddress) => {
    setAddressError(null);
    setAddressNotice(null);
    setAddressForm({
      id: addr.id,
      label: addr.label || "Nhà riêng",
      fullName: addr.fullName,
      phone: addr.phone,
      address: addr.address,
      ward: addr.ward ?? "",
      district: addr.district ?? "",
      city: addr.city,
      isDefault: addr.isDefault
    });
  };

  const handleSetDefaultAddress = async (id: string) => {
    if (!auth.accessToken) return;
    setBusyAddressId(id);
    setAddressError(null);
    setAddressNotice(null);
    try {
      await addressApi.setDefault(auth.accessToken, id);
      setAddressNotice("Đã đặt làm địa chỉ mặc định.");
      await loadAddresses();
    } catch (err) {
      setAddressError(getErrorMessage(err, "Không thể cập nhật địa chỉ mặc định"));
    } finally {
      setBusyAddressId(null);
    }
  };

  const handleDeleteAddress = async (id: string) => {
    if (!auth.accessToken) return;
    setBusyAddressId(id);
    setAddressError(null);
    setAddressNotice(null);
    try {
      await addressApi.remove(auth.accessToken, id);
      setAddressNotice("Đã xóa địa chỉ giao hàng.");
      if (addressForm.id === id) {
        resetAddressEditor();
      }
      await loadAddresses();
    } catch (err) {
      setAddressError(getErrorMessage(err, "Không thể xóa địa chỉ"));
    } finally {
      setBusyAddressId(null);
    }
  };

  if (!auth.isReady) {
    return <Card className="py-14 text-center text-sm text-slate">Đang tải thông tin tài khoản...</Card>;
  }

  return (
    <div className="space-y-6">
      <SectionHeading
        title="Hồ sơ & Sổ địa chỉ"
        description="Cập nhật thông tin cá nhân, mật khẩu và quản lý địa chỉ nhận hàng cho thanh toán nhanh."
      />

      {error ? <Card role="alert" className="border-rose-200 bg-rose-50 py-3 text-sm text-rose-700">{error}</Card> : null}
      {notice ? <Card role="status" className="border-emerald-200 bg-emerald-50 py-3 text-sm text-emerald-700">{notice}</Card> : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="space-y-4">
          <p className="text-xs font-bold uppercase tracking-[0.17em] text-slate">Thông tin cá nhân</p>
          <form className="space-y-3" onSubmit={saveProfile}>
            <div className="space-y-1.5">
              <label htmlFor="profile-name" className="text-sm font-semibold text-ink">Họ và tên</label>
              <Input id="profile-name"
                aria-label="Họ và tên"
                required
                value={profileForm.fullName}
                onChange={(event) => setProfileForm((prev) => ({ ...prev, fullName: event.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="profile-phone" className="text-sm font-semibold text-ink">Số điện thoại</label>
              <Input id="profile-phone"
                aria-label="Số điện thoại"
                value={profileForm.phone}
                onChange={(event) => setProfileForm((prev) => ({ ...prev, phone: event.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="profile-avatar" className="text-sm font-semibold text-ink">Avatar URL</label>
              <Input id="profile-avatar"
                aria-label="Đường dẫn ảnh đại diện"
                type="url"
                placeholder="https://example.com/avatar.jpg"
                value={profileForm.avatar}
                onChange={(event) => {
                  setAvatarPreviewError(false);
                  setProfileForm((prev) => ({ ...prev, avatar: event.target.value }));
                }}
              />
            </div>
            {profileForm.avatar.trim() ? (
              <div className="flex items-center gap-3 rounded-xl border border-slate/20 bg-mist p-3">
                <div className="h-14 w-14 overflow-hidden rounded-full border border-slate/20 bg-cloud">
                  {!avatarPreviewError ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={profileForm.avatar.trim()}
                      alt="Avatar preview"
                      className="h-full w-full object-cover"
                      onError={() => setAvatarPreviewError(true)}
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[10px] font-bold uppercase text-slate">
                      Invalid
                    </div>
                  )}
                </div>
                <p className="text-xs text-slate">
                  Xem trước ảnh đại diện {avatarPreviewError ? "(URL không tải được)" : "(hợp lệ)"}
                </p>
              </div>
            ) : null}
            <Button type="submit" loading={isSavingProfile}>
              Lưu thông tin
            </Button>
          </form>
        </Card>

        <Card className="space-y-4">
          <p className="text-xs font-bold uppercase tracking-[0.17em] text-slate">Bảo mật</p>
          <form className="space-y-3" onSubmit={savePassword}>
            <div className="space-y-1.5">
              <label htmlFor="password-current" className="text-sm font-semibold text-ink">Mật khẩu hiện tại</label>
              <Input id="password-current"
                aria-label="Mật khẩu hiện tại"
                type="password"
                required
                value={passwordForm.oldPassword}
                onChange={(event) =>
                  setPasswordForm((prev) => ({ ...prev, oldPassword: event.target.value }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="password-new" className="text-sm font-semibold text-ink">Mật khẩu mới</label>
              <Input id="password-new"
                aria-label="Mật khẩu mới"
                type="password"
                required
                minLength={6}
                value={passwordForm.newPassword}
                onChange={(event) =>
                  setPasswordForm((prev) => ({ ...prev, newPassword: event.target.value }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="password-confirmation" className="text-sm font-semibold text-ink">
                Xác nhận mật khẩu mới
              </label>
              <Input id="password-confirmation"
                aria-label="Xác nhận mật khẩu mới"
                type="password"
                required
                value={passwordForm.confirmPassword}
                onChange={(event) =>
                  setPasswordForm((prev) => ({ ...prev, confirmPassword: event.target.value }))
                }
              />
            </div>
            <Button type="submit" variant="secondary" loading={isSavingPassword}>
              Đổi mật khẩu
            </Button>
          </form>
        </Card>
      </div>

      {/* Address Book Section */}
      <Card className="space-y-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.17em] text-slate">
              Sổ địa chỉ giao hàng
            </p>
            <p className="text-xs text-slate mt-0.5">
              Địa chỉ mặc định sẽ được điền sẵn tự động khi bạn đặt hàng.
            </p>
          </div>
          <span className="rounded-full bg-black/[0.04] px-3 py-1 text-xs font-semibold text-ink">
            {addresses.length} địa chỉ đã lưu
          </span>
        </div>

        {addressError ? (
          <Card role="alert" className="border-rose-200 bg-rose-50 py-2.5 text-xs text-rose-700">
            {addressError}
          </Card>
        ) : null}
        {addressNotice ? (
          <Card role="status" className="border-emerald-200 bg-emerald-50 py-2.5 text-xs text-emerald-700">
            {addressNotice}
          </Card>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          {/* Saved Addresses List */}
          <div className="space-y-3">
            {isLoadingAddresses ? (
              <p className="text-xs text-slate">Đang tải sổ địa chỉ...</p>
            ) : addresses.length === 0 ? (
              <div className="rounded-xl border border-dashed border-black/15 bg-panel p-6 text-center text-xs text-slate">
                Bạn chưa lưu địa chỉ giao hàng nào. Hãy thêm địa chỉ đầu tiên ở biểu mẫu bên cạnh.
              </div>
            ) : (
              addresses.map((addr) => {
                const fullAddress = [addr.address, addr.ward, addr.district, addr.city]
                  .filter(Boolean)
                  .join(", ");
                return (
                  <div
                    key={addr.id}
                    className={cn(
                      "rounded-2xl border p-4 space-y-2 transition",
                      addr.isDefault
                        ? "border-moss/40 bg-moss/[0.03]"
                        : "border-mist bg-white"
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-black/[0.05] px-2.5 py-0.5 text-[11px] font-semibold text-ink">
                          {addr.label}
                        </span>
                        {addr.isDefault && (
                          <span className="rounded-full bg-moss/10 px-2.5 py-0.5 text-[11px] font-semibold text-moss">
                            Mặc định
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        {!addr.isDefault && (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busyAddressId === addr.id}
                            onClick={() => void handleSetDefaultAddress(addr.id)}
                          >
                            Đặt mặc định
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleEditAddress(addr)}
                        >
                          Sửa
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={busyAddressId === addr.id}
                          onClick={() => void handleDeleteAddress(addr.id)}
                        >
                          Xóa
                        </Button>
                      </div>
                    </div>

                    <div className="text-xs space-y-0.5">
                      <p className="font-semibold text-ink">
                        {addr.fullName} · <span className="font-normal text-slate">{addr.phone}</span>
                      </p>
                      <p className="text-slate">{fullAddress}</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Add / Edit Address Form */}
          <form
            className="rounded-2xl border border-mist bg-panel p-4 space-y-3"
            onSubmit={saveAddress}
          >
            <p className="text-xs font-bold uppercase tracking-wider text-ink">
              {addressForm.id ? "Cập nhật địa chỉ" : "Thêm địa chỉ mới"}
            </p>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <Input
                aria-label="Nhãn địa chỉ"
                placeholder="Nhãn (Nhà riêng, Công ty...)"
                value={addressForm.label}
                onChange={(e) => setAddressForm((prev) => ({ ...prev, label: e.target.value }))}
              />
              <Input
                aria-label="Họ tên người nhận"
                required
                placeholder="Họ và tên người nhận"
                value={addressForm.fullName}
                onChange={(e) => setAddressForm((prev) => ({ ...prev, fullName: e.target.value }))}
              />
              <div className="sm:col-span-2">
                <Input
                  aria-label="Điện thoại người nhận"
                  required
                  placeholder="Số điện thoại"
                  value={addressForm.phone}
                  onChange={(e) => setAddressForm((prev) => ({ ...prev, phone: e.target.value }))}
                />
              </div>
              <div className="sm:col-span-2">
                <VietnamAddressSelect
                  idPrefix="profile-addr"
                  showLabels={false}
                  requiredDistrict
                  className="grid gap-2.5 sm:grid-cols-3"
                  value={{
                    city: addressForm.city,
                    district: addressForm.district,
                    ward: addressForm.ward
                  }}
                  onChange={(next) =>
                    setAddressForm((prev) => ({
                      ...prev,
                      city: next.city,
                      district: next.district,
                      ward: next.ward
                    }))
                  }
                />
              </div>
              <div className="sm:col-span-2">
                <Input
                  aria-label="Số nhà và tên đường"
                  required
                  placeholder="Số nhà, tên đường cụ thể"
                  value={addressForm.address}
                  onChange={(e) => setAddressForm((prev) => ({ ...prev, address: e.target.value }))}
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-ink">
              <input
                type="checkbox"
                checked={addressForm.isDefault}
                onChange={(e) =>
                  setAddressForm((prev) => ({ ...prev, isDefault: e.target.checked }))
                }
              />
              Đặt làm địa chỉ giao hàng mặc định
            </label>

            <div className="flex gap-2">
              <Button type="submit" size="sm" loading={isSavingAddress} className="flex-1">
                {addressForm.id ? "Lưu địa chỉ" : "Thêm địa chỉ"}
              </Button>
              {addressForm.id && (
                <Button type="button" size="sm" variant="ghost" onClick={resetAddressEditor}>
                  Hủy
                </Button>
              )}
            </div>
          </form>
        </div>
      </Card>
    </div>
  );
}
