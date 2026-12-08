package com.backup.source

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.content.ContextCompat
import com.google.firebase.auth.FirebaseAuth

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        if (i.action != Intent.ACTION_BOOT_COMPLETED) return
        if (FirebaseAuth.getInstance().currentUser == null) return
        Scheduler.periodic(c)
        try { ContextCompat.startForegroundService(c, Intent(c, WatcherService::class.java)) } catch (e: Exception) { }
    }
}
