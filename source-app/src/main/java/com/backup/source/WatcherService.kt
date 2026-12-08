package com.backup.source

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.database.ContentObserver
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.CallLog
import android.provider.ContactsContract
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat

class WatcherService : Service() {
    private val h = Handler(Looper.getMainLooper())
    private val trigger = Runnable { Scheduler.now(applicationContext) }
    private val obs = object : ContentObserver(h) {
        override fun onChange(selfChange: Boolean) {
            h.removeCallbacks(trigger)
            h.postDelayed(trigger, 3000)
        }
    }

    override fun onCreate() {
        super.onCreate()
        if (Build.VERSION.SDK_INT >= 26) {
            val nm = getSystemService(NotificationManager::class.java)
            nm.createNotificationChannel(NotificationChannel("watch", "مراقبة النسخ الاحتياطي", NotificationManager.IMPORTANCE_LOW))
        }
        val n: Notification = NotificationCompat.Builder(this, "watch")
            .setContentTitle("النسخ الاحتياطي يعمل")
            .setContentText("مراقبة الرسائل والمكالمات وجهات الاتصال")
            .setSmallIcon(android.R.drawable.stat_notify_sync)
            .setOngoing(true)
            .build()
        val type = when {
            Build.VERSION.SDK_INT >= 34 -> ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
            Build.VERSION.SDK_INT >= 29 -> ServiceInfo.FOREGROUND_SERVICE_TYPE_MANIFEST
            else -> 0
        }
        ServiceCompat.startForeground(this, 1, n, type)
        reg(Uri.parse("content://sms"), SMS)
        reg(CallLog.Calls.CONTENT_URI, CALLS)
        reg(ContactsContract.Contacts.CONTENT_URI, CONTACTS)
        Scheduler.now(this)
    }

    private fun reg(u: Uri, s: String) {
        if (!DeviceReader.hasPerm(this, s)) return
        try { contentResolver.registerContentObserver(u, true, obs) } catch (e: SecurityException) { }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int = START_STICKY
    override fun onBind(intent: Intent?): IBinder? = null
    override fun onDestroy() {
        contentResolver.unregisterContentObserver(obs)
        super.onDestroy()
    }
}
