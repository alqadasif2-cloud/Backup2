package com.backup.source

import android.content.Context
import androidx.work.*
import kotlinx.coroutines.withTimeout
import java.util.concurrent.TimeUnit

class SyncWorker(c: Context, p: WorkerParameters) : CoroutineWorker(c, p) {
    override suspend fun doWork(): Result = try {
        withTimeout(9 * 60_000L) { Sync.run(applicationContext) }
        applicationContext.getSharedPreferences("sync", Context.MODE_PRIVATE)
            .edit().putLong("last_ok", System.currentTimeMillis()).apply()
        Result.success()
    } catch (e: Exception) {
        AuthHelper.setLastError(applicationContext, e.message ?: "تعذرت المزامنة، ستتم إعادة المحاولة")
        Result.retry()
    }
}

object Scheduler {
    private val net = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

    fun now(c: Context) {
        val req = OneTimeWorkRequestBuilder<SyncWorker>()
            .setConstraints(net)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
            .build()
        WorkManager.getInstance(c).enqueueUniqueWork("sync_now", ExistingWorkPolicy.APPEND_OR_REPLACE, req)
    }

    /** شبكة أمان: مزامنة دورية تبقى بعد إعادة التشغيل. */
    fun periodic(c: Context) {
        val req = PeriodicWorkRequestBuilder<SyncWorker>(15, TimeUnit.MINUTES).setConstraints(net).build()
        WorkManager.getInstance(c).enqueueUniquePeriodicWork("sync_periodic", ExistingPeriodicWorkPolicy.KEEP, req)
    }

    fun cancelAll(c: Context) { WorkManager.getInstance(c).cancelAllWork() }
}
