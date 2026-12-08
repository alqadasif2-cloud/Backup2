import React, { useState } from 'react';
import {
  BatteryCharging,
  CheckCircle2,
  LogOut,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { PermissionsState } from '../types/backup';

interface SourcePhoneProps {
  loggedIn: boolean;
  authBusy: boolean;
  displayName: string;
  email: string;
  permissions: PermissionsState;
  isOnline: boolean;
  pendingCount: number;
  lastSyncTime: string;
  epochReady: boolean;
  batteryExempt: boolean;
  syncBusy: boolean;
  onUsernameAuth: (username: string, password: string, create: boolean) => Promise<void>;
  onGoogleLogin: () => Promise<void>;
  onLogout: () => void;
  onTogglePermission: (key: keyof PermissionsState) => void;
  onSyncNow: () => void;
  onToggleBatteryExempt: () => void;
}

export const SourcePhone: React.FC<SourcePhoneProps> = ({
  loggedIn,
  authBusy,
  displayName,
  email,
  permissions,
  isOnline,
  pendingCount,
  lastSyncTime,
  epochReady,
  batteryExempt,
  syncBusy,
  onUsernameAuth,
  onGoogleLogin,
  onLogout,
  onTogglePermission,
  onSyncNow,
  onToggleBatteryExempt,
}) => {
  const [userInput, setUserInput] = useState('');
  const [passInput, setPassInput] = useState('');
  const [authError, setAuthError] = useState('');

  const handleUsernameSubmit = async (create: boolean) => {
    const u = userInput.trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,30}$/.test(u)) {
      setAuthError('اسم المستخدم: 3-30 حرفاً إنجليزياً أو أرقاماً أو . _ -');
      return;
    }
    if (passInput.length < 6) {
      setAuthError('كلمة المرور 6 أحرف على الأقل');
      return;
    }
    setAuthError('');
    try {
      await onUsernameAuth(u, passInput, create);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'فشلت العملية');
    }
  };

  const handleGoogleClick = async () => {
    setAuthError('');
    try {
      await onGoogleLogin();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'تعذر تسجيل الدخول');
    }
  };

  const permList: Array<{ key: keyof PermissionsState; label: string; androidPerm: string }> = [
    { key: 'calls', label: 'سجل المكالمات', androidPerm: 'READ_CALL_LOG' },
    { key: 'sms', label: 'الرسائل النصية', androidPerm: 'READ_SMS' },
    { key: 'contacts', label: 'جهات الاتصال', androidPerm: 'READ_CONTACTS' },
  ];

  const allGranted = permissions.calls && permissions.sms && permissions.contacts;

  const syncInfoText = !epochReady
    ? 'بانتظار الرفع الأول إلى Firestore — اضغط "رفع النسخة الأولية الآن".'
    : !isOnline && pendingCount > 0
      ? `غير متصل — ${pendingCount} تحديث بانتظار عودة الإنترنت`
      : !isOnline
        ? 'وضع عدم الاتصال — الخدمة تراقب التغييرات محلياً'
        : `متصل بـ Firestore • آخر مزامنة: ${lastSyncTime}`;

  return (
    <div className="flex flex-col items-center">
      <div className="mb-3 flex w-full max-w-[348px] items-center justify-between px-1">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900">التطبيق الأول: المرسل</h3>
          <p className="font-mono text-xs text-slate-500" dir="ltr">
            com.backup.source
          </p>
        </div>
        <span className="text-xs text-slate-500">هاتفك (Samsung S8)</span>
      </div>

      {/* Android Device Frame */}
      <div className="w-full max-w-[348px] rounded-[34px] border-[6px] border-slate-900 bg-slate-900 p-1.5 shadow-xl">
        <div className="relative flex h-[640px] flex-col overflow-hidden rounded-[26px] bg-[#F8FAFC]">
          {/* Android Status Bar */}
          <div className="flex h-7 shrink-0 items-center justify-between bg-slate-900 px-4 text-[11px] text-white/90">
            <span className="tabular-nums font-medium" dir="ltr">
              19:07
            </span>
            <div className="h-2.5 w-16 rounded-full bg-slate-800" />
            <div className="flex items-center gap-1.5" dir="ltr">
              {isOnline ? <Wifi className="h-3.5 w-3.5 text-emerald-400" /> : <WifiOff className="h-3.5 w-3.5 text-amber-400" />}
              <span className="tabular-nums text-[10px]">88%</span>
            </div>
          </div>

          {!loggedIn ? (
            <div className="phone-scroll flex flex-1 flex-col justify-center overflow-y-auto px-6 py-6">
              <div className="mb-5 flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="font-display text-xl font-bold text-slate-900">تسجيل الدخول</h4>
                  <p className="text-xs text-slate-500">حساب باسم المستخدم وكلمة المرور</p>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">اسم المستخدم</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={userInput}
                    onChange={(e) => setUserInput(e.target.value)}
                    placeholder="eslam_s8"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">كلمة المرور</label>
                  <input
                    type="password"
                    dir="ltr"
                    value={passInput}
                    onChange={(e) => setPassInput(e.target.value)}
                    placeholder="••••••"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600"
                  />
                </div>
                <p className="font-mono text-[11px] text-slate-500" dir="ltr">
                  {userInput.trim() ? `${userInput.trim().toLowerCase()}@backup.app` : 'username@backup.app'}
                </p>
              </div>

              <div className="mt-4 flex items-center gap-2">
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => handleUsernameSubmit(false)}
                  className="flex-1 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
                >
                  دخول
                </button>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => handleUsernameSubmit(true)}
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  إنشاء حساب
                </button>
              </div>

              <div className="my-4 flex items-center gap-2">
                <div className="h-px flex-1 bg-slate-200" />
                <span className="text-[11px] text-slate-400">أو</span>
                <div className="h-px flex-1 bg-slate-200" />
              </div>

              <button
                type="button"
                disabled={authBusy}
                onClick={handleGoogleClick}
                className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                الدخول السريع بحساب Google
              </button>

              {authError && (
                <p className="mt-3 rounded-lg bg-red-50 p-2.5 text-xs font-medium leading-relaxed text-red-700">
                  {authError}
                </p>
              )}
            </div>
          ) : (
            <div className="phone-scroll flex flex-1 flex-col overflow-y-auto px-4 py-4">
              {/* Top App Title */}
              <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
                <div className="min-w-0">
                  <p className="text-xs text-slate-500">خدمة المزامنة المباشرة</p>
                  <h4 className="truncate font-display text-base font-bold text-slate-900">
                    الحساب: <span dir="ltr">{displayName}</span>
                  </h4>
                  <p className="truncate font-mono text-[11px] text-slate-500" dir="ltr">
                    {email}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-slate-500" dir="ltr">
                  Firestore
                </span>
              </div>

              {/* Permissions Block */}
              <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-3.5">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">
                    الصلاحيات ({allGranted ? 'مكتملة' : 'ناقصة'})
                  </span>
                  {allGranted ? (
                    <span className="flex items-center gap-1 text-xs font-medium text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      مفعّلة
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-xs font-medium text-amber-700">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      مطلوبة
                    </span>
                  )}
                </div>
                <div className="divide-y divide-slate-100">
                  {permList.map((perm) => {
                    const active = permissions[perm.key];
                    return (
                      <div key={perm.key} className="flex items-center justify-between py-2">
                        <div>
                          <p className="text-xs font-medium text-slate-800">{perm.label}</p>
                          <p className="font-mono text-[10px] text-slate-400" dir="ltr">
                            {perm.androidPerm}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onTogglePermission(perm.key)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                            active
                              ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {active ? 'مسموح' : 'مرفوض'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Sync Info */}
              <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-3.5">
                <p className="text-xs font-semibold text-slate-900">حالة المزامنة السحابية</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 tabular-nums">{syncInfoText}</p>
                <p className="mt-2.5 text-[12px] leading-relaxed text-slate-500">
                  التطبيق يرفع النسخة الأولية إلى Firestore ثم يرسل كل رسالة أو مكالمة أو جهة اتصال جديدة لحظياً.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="mt-auto space-y-2.5 pt-2">
                <button
                  type="button"
                  disabled={syncBusy}
                  onClick={onSyncNow}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
                >
                  <RefreshCw className={`h-4 w-4 ${syncBusy ? 'animate-spin' : ''}`} />
                  {syncBusy ? 'جارٍ الرفع إلى Firestore...' : epochReady ? 'مزامنة الآن' : 'رفع النسخة الأولية الآن'}
                </button>

                <button
                  type="button"
                  onClick={onToggleBatteryExempt}
                  className={`flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium transition ${
                    batteryExempt
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <BatteryCharging className="h-4 w-4" />
                  {batteryExempt
                    ? 'تم الاستثناء من توفير البطارية'
                    : 'استثناء من توفير البطارية (يُنصح به)'}
                </button>

                <button
                  type="button"
                  onClick={onLogout}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  تسجيل الخروج
                </button>
              </div>
            </div>
          )}

          {/* Android Navigation Bar */}
          <div className="flex h-6 shrink-0 items-center justify-center bg-slate-100">
            <div className="h-1 w-24 rounded-full bg-slate-400" />
          </div>
        </div>
      </div>
    </div>
  );
};
