import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  LogIn,
  MailPlus,
  PhoneCall,
  RefreshCw,
  UserPlus,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { InspectorPanel } from './components/InspectorPanel';
import { SourcePhone } from './components/SourcePhone';
import { ViewerPhone } from './components/ViewerPhone';
import { createInitialRecords } from './data/initialRecords';
import {
  FIREBASE_PROJECT_INFO,
  MetaStateDoc,
  clearUserBackup,
  displayUsernameOf,
  loadInitialFilesForEpoch,
  pushIncrementalUpdate,
  registerWithUsername,
  signInWithGoogle,
  signInWithUsername,
  signOutFirebase,
  subscribeAuth,
  subscribeBackupMeta,
  subscribeBackupUpdates,
  uploadInitialEpoch,
} from './firebase';
import {
  BackupRecord,
  PendingUpdate,
  PermissionsState,
  SectionKey,
  buildCallDetails,
  formatStamp,
  recordToLine,
} from './types/backup';

const SAMPLE_CALLS = [
  { kind: 'واردة', a: '+966 55 819 0421', b: 'عبدالله الغامدي', c: '92ث', numberType: 'جوال', features: ['صوت HD'], location: 'الرياض', country: 'SA' },
  { kind: 'فائتة', a: '+966 53 402 7718', b: 'مكتب الهندسة', c: '0ث', numberType: 'عمل', features: [], location: 'جدة', country: 'SA' },
  { kind: 'صادرة', a: '+966 50 119 4502', b: 'الوالد', c: '245ث', numberType: 'جوال', features: ['مكالمة Wi-Fi'], location: 'مكة المكرمة', country: 'SA' },
];

const SAMPLE_SMS = [
  { kind: 'واردة', a: 'MadaPay', b: 'عملية شراء بمبلغ 85.00 ر.س لدى متجر التموينات.' },
  { kind: 'مرسلة', a: '+966 55 819 0421', b: 'تم تأكيد الموعد غداً الساعة 10 صباحاً.' },
  { kind: 'واردة', a: 'Absher', b: 'رمز التحقق المؤقت لتسجيل الدخول هو 4918.' },
];

const SAMPLE_CONTACTS = [
  { a: 'طارق الزهراني', b: '+966 58 204 9913' },
  { a: 'فهد الدوسري', b: '+966 59 773 1024' },
  { a: 'نورة القحطاني', b: '+966 54 618 3305' },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [metaState, setMetaState] = useState<MetaStateDoc | null>(null);
  const [initialFileRecords, setInitialFileRecords] = useState<BackupRecord[]>([]);
  const [liveUpdateRecords, setLiveUpdateRecords] = useState<BackupRecord[]>([]);
  const [loadedEpochKey, setLoadedEpochKey] = useState<string>('');
  const [asyncError, setAsyncError] = useState<Error | null>(null);

  const [permissions, setPermissions] = useState<PermissionsState>({
    calls: true,
    sms: true,
    contacts: true,
  });

  const [isOnline, setIsOnline] = useState(true);
  const [batteryExempt, setBatteryExempt] = useState(true);
  const [syncBusy, setSyncBusy] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);

  const [queuedRecords, setQueuedRecords] = useState<BackupRecord[]>([]);
  const [pendingUpdates, setPendingUpdates] = useState<PendingUpdate[]>([]);
  const [lastSyncTime, setLastSyncTime] = useState(() => new Date().toTimeString().slice(0, 8));

  const [activePhoneTab, setActivePhoneTab] = useState<'both' | 'source' | 'viewer'>('both');
  const [eventCounter, setEventCounter] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  if (asyncError) {
    throw asyncError;
  }

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

  const nowTimeStr = () => new Date().toTimeString().slice(0, 8);

  // Subscribe to Firebase Auth
  useEffect(() => {
    const unsub = subscribeAuth((u) => {
      setUser(u);
      setAuthReady(true);
      if (!u) {
        setMetaState(null);
        setInitialFileRecords([]);
        setLiveUpdateRecords([]);
        setLoadedEpochKey('');
        setQueuedRecords([]);
        setPendingUpdates([]);
      }
    });
    return unsub;
  }, []);

  const uid = user?.uid ?? null;

  // Subscribe to Firestore meta/state when authenticated
  useEffect(() => {
    if (!authReady || !uid) return;
    const unsub = subscribeBackupMeta(
      uid,
      (meta) => {
        setMetaState(meta);
        if (meta) {
          setLastSyncTime(nowTimeStr());
        } else {
          setInitialFileRecords([]);
          setLiveUpdateRecords([]);
          setLoadedEpochKey('');
        }
      },
      (err) => setAsyncError(err)
    );
    return unsub;
  }, [authReady, uid]);

  const activeEpoch = metaState?.epoch ?? 0;
  const partsCalls = metaState?.parts.calls ?? 0;
  const partsSms = metaState?.parts.sms ?? 0;
  const partsContacts = metaState?.parts.contacts ?? 0;

  // Load initial file chunks once per epoch
  useEffect(() => {
    if (!authReady || !uid || activeEpoch <= 0) return;
    const key = `${uid}:${activeEpoch}:${partsCalls}:${partsSms}:${partsContacts}`;
    if (key === loadedEpochKey) return;

    let cancelled = false;
    loadInitialFilesForEpoch(uid, activeEpoch, {
      calls: partsCalls,
      sms: partsSms,
      contacts: partsContacts,
    })
      .then((recs) => {
        if (!cancelled) {
          setInitialFileRecords(recs);
          setLoadedEpochKey(key);
          setLastSyncTime(nowTimeStr());
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setAsyncError(err instanceof Error ? err : new Error(String(err)));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, uid, activeEpoch, partsCalls, partsSms, partsContacts, loadedEpochKey]);

  // Subscribe to incremental updates in Firestore for activeEpoch
  useEffect(() => {
    if (!authReady || !uid || activeEpoch <= 0) return;
    const unsub = subscribeBackupUpdates(
      uid,
      activeEpoch,
      (recs) => {
        setLiveUpdateRecords(recs);
        setLastSyncTime(nowTimeStr());
      },
      (err) => setAsyncError(err)
    );
    return unsub;
  }, [authReady, uid, activeEpoch]);

  const cloudRecords = useMemo(
    () => [...initialFileRecords, ...liveUpdateRecords],
    [initialFileRecords, liveUpdateRecords]
  );

  const epochReady = Boolean(uid && metaState && metaState.epoch > 0);

  const handleUsernameAuth = async (usernameInput: string, passwordInput: string, create: boolean) => {
    setAuthBusy(true);
    try {
      const signedUser = create
        ? await registerWithUsername(usernameInput, passwordInput)
        : await signInWithUsername(usernameInput, passwordInput);
      const name = displayUsernameOf(signedUser);
      showToast(create ? `تم إنشاء الحساب والدخول (${name})` : `تم تسجيل الدخول (${name})`);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    setAuthBusy(true);
    try {
      const signedUser = await signInWithGoogle();
      showToast(`تم الاتصال بحساب ${signedUser.displayName || signedUser.email || 'Google'}`);
    } catch (err) {
      showToast('تم إلغاء تسجيل الدخول أو تعذر فتح النافذة');
      throw err;
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    await signOutFirebase();
    showToast('تم تسجيل الخروج من Firebase');
  };

  const handleTogglePermission = (key: keyof PermissionsState) => {
    setPermissions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const flushQueueToFirestore = async (targetUid: string, targetEpoch: number) => {
    if (queuedRecords.length === 0) return;
    setSyncBusy(true);
    try {
      for (const rec of queuedRecords) {
        await pushIncrementalUpdate(targetUid, targetEpoch, rec);
      }
      const count = queuedRecords.length;
      setQueuedRecords([]);
      setPendingUpdates([]);
      setLastSyncTime(nowTimeStr());
      showToast(`تم رفع ${count} تحديث معلق إلى Firestore`);
    } catch (err) {
      setAsyncError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setSyncBusy(false);
    }
  };

  const handleToggleOnline = async () => {
    const nextOnline = !isOnline;
    setIsOnline(nextOnline);
    if (nextOnline) {
      if (uid && epochReady && queuedRecords.length > 0) {
        await flushQueueToFirestore(uid, activeEpoch);
      } else {
        setLastSyncTime(nowTimeStr());
        showToast('عاد الاتصال بـ Firestore');
      }
    } else {
      showToast('تم تفعيل وضع عدم الاتصال — التغييرات الجديدة ستُحفظ محلياً');
    }
  };

  const handleSyncNow = async () => {
    if (!uid) {
      showToast('سجّل الدخول بحساب Google أولاً');
      return;
    }
    if (!isOnline) {
      showToast('لا يوجد اتصال بالإنترنت — ستُرفع التغييرات عند عودته');
      return;
    }

    setSyncBusy(true);
    try {
      if (!epochReady) {
        const seed = createInitialRecords();
        await uploadInitialEpoch(uid, 1, seed);
        setLastSyncTime(nowTimeStr());
        showToast('تم رفع النسخة الأولية إلى Firestore');
      } else if (queuedRecords.length > 0) {
        await flushQueueToFirestore(uid, activeEpoch);
      } else {
        setLastSyncTime(nowTimeStr());
        showToast('البيانات متزامنة مع Firestore');
      }
    } catch (err) {
      setAsyncError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setSyncBusy(false);
    }
  };

  const simulateEvent = async (section: SectionKey) => {
    if (!uid) {
      showToast('سجّل الدخول بحساب Google أولاً للمزامنة مع Firestore');
      return;
    }
    if (!permissions[section]) {
      showToast('الصلاحية لهذا القسم مرفوضة في التطبيق الأول');
      return;
    }
    if (!epochReady) {
      showToast('اضغط "رفع النسخة الأولية الآن" أولاً لإنشاء epoch في Firestore');
      return;
    }

    const idx = eventCounter;
    setEventCounter((c) => c + 1);
    const stamp = formatStamp(new Date());

    let newRec: BackupRecord;
    if (section === 'calls') {
      const sample = SAMPLE_CALLS[idx % SAMPLE_CALLS.length];
      newRec = {
        id: `sim-call-${Date.now()}-${idx}`,
        section: 'calls',
        date: stamp,
        kind: sample.kind,
        a: sample.a,
        b: sample.b,
        c: sample.c,
        d: buildCallDetails(stamp, sample.kind, sample.c, {
          numberType: sample.numberType,
          features: sample.features,
          location: sample.location,
          country: sample.country,
        }),
      };
    } else if (section === 'sms') {
      const sample = SAMPLE_SMS[idx % SAMPLE_SMS.length];
      newRec = {
        id: `sim-sms-${Date.now()}-${idx}`,
        section: 'sms',
        date: stamp,
        kind: sample.kind,
        a: sample.a,
        b: sample.b,
        c: '',
      };
    } else {
      const sample = SAMPLE_CONTACTS[idx % SAMPLE_CONTACTS.length];
      newRec = {
        id: `sim-contact-${Date.now()}-${idx}`,
        section: 'contacts',
        date: '',
        kind: '',
        a: sample.a,
        b: sample.b,
        c: '',
      };
    }

    if (isOnline) {
      try {
        await pushIncrementalUpdate(uid, activeEpoch, newRec);
        setLastSyncTime(nowTimeStr());
        showToast(
          section === 'calls'
            ? 'تم إرسال مكالمة جديدة إلى Firestore'
            : section === 'sms'
              ? 'تم إرسال رسالة جديدة إلى Firestore'
              : 'تم إرسال جهة اتصال جديدة إلى Firestore'
        );
      } catch (err) {
        setAsyncError(err instanceof Error ? err : new Error(String(err)));
      }
    } else {
      setQueuedRecords((prev) => [...prev, newRec]);
      setPendingUpdates((prev) => [
        ...prev,
        {
          id: newRec.id,
          epoch: activeEpoch,
          section,
          line: recordToLine(newRec),
          ts: Date.now(),
        },
      ]);
      showToast('تم حفظ الحدث محلياً في قائمة الانتظار (بلا إنترنت)');
    }
  };

  const handleResetCloud = async () => {
    if (!uid) return;
    setResetBusy(true);
    try {
      await clearUserBackup(uid);
      setInitialFileRecords([]);
      setLiveUpdateRecords([]);
      setMetaState(null);
      setLoadedEpochKey('');
      setQueuedRecords([]);
      setPendingUpdates([]);
      showToast('تم مسح النسخة الاحتياطية من Firestore');
    } catch (err) {
      setAsyncError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setResetBusy(false);
    }
  };

  const viewerEngineStatus = !uid
    ? 'غير متصل'
    : !epochReady
      ? 'بانتظار النسخة الأولى من الهاتف...'
      : isOnline
        ? `متصل • ${lastSyncTime}`
        : `آخر تحديث • ${lastSyncTime}`;

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F6FA] text-sm text-slate-600">
        جارٍ التحقق من الاتصال مع Firebase...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F6FA] text-slate-900">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-3.5">
          <a href="#live-preview" className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            BackupSystem
          </a>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <a href="#live-preview" className="transition-colors hover:text-slate-900 whitespace-nowrap shrink-0">
              المعاينة الحية
            </a>
            <a href="#txt-files" className="transition-colors hover:text-slate-900 whitespace-nowrap shrink-0">
              ملفات TXT
            </a>
            <a href="#cloud-schema" className="transition-colors hover:text-slate-900 whitespace-nowrap shrink-0">
              بنية السحابة
            </a>
            <a href="#build-guide" className="transition-colors hover:text-slate-900 whitespace-nowrap shrink-0">
              دليل البناء
            </a>
          </nav>

          <div className="shrink-0">
            {!user ? (
              <button
                type="button"
                disabled={authBusy}
                onClick={handleGoogleLogin}
                className="flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <LogIn className="h-3.5 w-3.5" />
                تسجيل الدخول عبر Google
              </button>
            ) : (
              <button
                type="button"
                onClick={() => simulateEvent('sms')}
                className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 whitespace-nowrap shrink-0"
              >
                إرسال رسالة إلى Firestore
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Hero & Metadata Line */}
        <section id="live-preview" className="scroll-mt-20">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span>ربط مباشر مع Firebase</span>
                <span aria-hidden="true">·</span>
                <span>اسم المستخدم وكلمة المرور</span>
                <span aria-hidden="true">·</span>
                <span>Cloud Firestore</span>
                {user && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-slate-700" dir="ltr">
                      {displayUsernameOf(user)}
                    </span>
                  </>
                )}
              </div>
              <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl [text-wrap:balance]">
                المزامنة المباشرة مع Firebase Firestore
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600 sm:text-base">
                {user
                  ? epochReady
                    ? 'التطبيقان متصلان الآن بقاعدة Firestore الخاصة بك. أي حدث ترسله من المرسل يُحفظ في السحابة ويصل لحظياً إلى العارض.'
                    : 'تم تسجيل الدخول بنجاح. اضغط "رفع النسخة الأولية الآن" في التطبيق الأول لإنشاء النسخة الأولى في Firestore.'
                  : `سجّل الدخول باسم المستخدم وكلمة المرور (أو بحساب Google) للربط المباشر مع مشروع ${FIREBASE_PROJECT_INFO.projectId}.`}
              </p>
            </div>

            {/* Simulator Toolbar */}
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-2.5">
              <button
                type="button"
                onClick={() => simulateEvent('calls')}
                className="flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-medium text-slate-800 transition hover:bg-slate-200 whitespace-nowrap shrink-0"
              >
                <PhoneCall className="h-3.5 w-3.5 text-blue-600" />
                مكالمة جديدة
              </button>
              <button
                type="button"
                onClick={() => simulateEvent('sms')}
                className="flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-medium text-slate-800 transition hover:bg-slate-200 whitespace-nowrap shrink-0"
              >
                <MailPlus className="h-3.5 w-3.5 text-emerald-600" />
                رسالة جديدة
              </button>
              <button
                type="button"
                onClick={() => simulateEvent('contacts')}
                className="flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-medium text-slate-800 transition hover:bg-slate-200 whitespace-nowrap shrink-0"
              >
                <UserPlus className="h-3.5 w-3.5 text-violet-600" />
                جهة اتصال
              </button>

              <div className="mx-1 h-5 w-px bg-slate-200" />

              <button
                type="button"
                onClick={handleToggleOnline}
                className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                  isOnline
                    ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    : 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                }`}
              >
                {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
                {isOnline ? 'الإنترنت متصل' : `بلا إنترنت (${pendingUpdates.length})`}
              </button>

              <button
                type="button"
                disabled={syncBusy}
                onClick={handleSyncNow}
                className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-medium text-white transition hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncBusy ? 'animate-spin' : ''}`} />
                مزامنة
              </button>
            </div>
          </div>

          {/* Mobile View Toggle (for < lg screens) */}
          <div className="mt-6 flex justify-center lg:hidden">
            <div className="inline-flex rounded-xl bg-slate-200/80 p-1">
              <button
                type="button"
                onClick={() => setActivePhoneTab('source')}
                className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                  activePhoneTab === 'source' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                التطبيق الأول (المرسل)
              </button>
              <button
                type="button"
                onClick={() => setActivePhoneTab('viewer')}
                className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                  activePhoneTab === 'viewer' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                التطبيق الثاني (العارض)
              </button>
              <button
                type="button"
                onClick={() => setActivePhoneTab('both')}
                className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                  activePhoneTab === 'both' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                كلاهما
              </button>
            </div>
          </div>

          {/* Dual Phone Preview Stage */}
          <div className="mt-8 rounded-3xl border border-slate-200 bg-white/70 p-6 sm:p-10">
            <div className="grid grid-cols-1 items-start justify-items-center gap-10 lg:grid-cols-2">
              <div className={activePhoneTab === 'viewer' ? 'hidden lg:block w-full' : 'w-full'}>
                <SourcePhone
                  loggedIn={Boolean(user)}
                  authBusy={authBusy}
                  displayName={displayUsernameOf(user)}
                  email={user?.email || ''}
                  permissions={permissions}
                  isOnline={isOnline}
                  pendingCount={pendingUpdates.length}
                  lastSyncTime={lastSyncTime}
                  epochReady={epochReady}
                  batteryExempt={batteryExempt}
                  syncBusy={syncBusy}
                  onUsernameAuth={handleUsernameAuth}
                  onGoogleLogin={handleGoogleLogin}
                  onLogout={handleLogout}
                  onTogglePermission={handleTogglePermission}
                  onSyncNow={handleSyncNow}
                  onToggleBatteryExempt={() => {
                    setBatteryExempt((v) => !v);
                    showToast(!batteryExempt ? 'تم تفعيل استثناء البطارية' : 'تم إلغاء استثناء البطارية');
                  }}
                />
              </div>

              <div className={activePhoneTab === 'source' ? 'hidden lg:block w-full' : 'w-full'}>
                <ViewerPhone
                  loggedIn={Boolean(user)}
                  authBusy={authBusy}
                  records={cloudRecords}
                  engineReady={epochReady}
                  engineStatus={viewerEngineStatus}
                  isOnline={isOnline}
                  onUsernameAuth={handleUsernameAuth}
                  onGoogleLogin={handleGoogleLogin}
                  onLogout={handleLogout}
                  onNotify={showToast}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Inspector & Architecture Sections */}
        <div className="mt-14">
          <InspectorPanel
            records={cloudRecords}
            pendingUpdates={pendingUpdates}
            uid={uid}
            epoch={activeEpoch}
            engineReady={epochReady}
            updatesCount={liveUpdateRecords.length}
            resetBusy={resetBusy}
            onResetCloud={handleResetCloud}
            onNotify={showToast}
          />
        </div>
      </main>

      {/* Footer */}
      <footer className="mt-16 border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-5 text-xs text-slate-500">
          <span>BackupSystem — متصل مباشرة بـ Firebase Auth & Firestore</span>
          <span className="font-mono" dir="ltr">
            github.com/alqadasif2-cloud/-1
          </span>
        </div>
      </footer>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
