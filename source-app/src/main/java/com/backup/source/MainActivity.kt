package com.backup.source

import android.Manifest
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.google.firebase.auth.FirebaseAuth
import kotlinx.coroutines.delay

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                MaterialTheme { Surface(Modifier.fillMaxSize()) { App() } }
            }
        }
    }
}

fun startAll(c: Context) {
    if (SECTIONS.none { DeviceReader.hasPerm(c, it) }) return
    ContextCompat.startForegroundService(c, Intent(c, WatcherService::class.java))
    Scheduler.periodic(c)
    Scheduler.now(c)
}

@Composable
fun App() {
    val ctx = LocalContext.current
    var username by remember { mutableStateOf(AccountPrefs.getUsername(ctx)) }
    var editingName by remember { mutableStateOf(false) }

    Home(
        username = username,
        onEditUsername = { editingName = true }
    )

    if (editingName) {
        UsernameDialog(
            current = username,
            onDismiss = { editingName = false },
            onSave = { next ->
                username = AccountPrefs.setUsername(ctx, next)
                editingName = false
            }
        )
    }
}

@Composable
fun Home(username: String, onEditUsername: () -> Unit) {
    val ctx = LocalContext.current
    var perms by remember { mutableStateOf("") }
    var syncInfo by remember { mutableStateOf("") }

    fun refresh() {
        perms = SECTIONS.joinToString("\n") {
            val n = when (it) { SMS -> "الرسائل"; CALLS -> "سجل المكالمات"; else -> "جهات الاتصال" }
            n + ": " + if (DeviceReader.hasPerm(ctx, it)) "مسموح ✔" else "غير مسموح ✘"
        }
        val p = ctx.getSharedPreferences("sync", Context.MODE_PRIVATE)
        val uid = FirebaseAuth.getInstance().currentUser?.uid ?: username
        val first = if (p.getLong(uid + "_epoch", 0L) != 0L) "تمت ✔" else "قيد الانتظار"
        val last = p.getLong("last_ok", 0L)
        syncInfo = "النسخة الأولى: $first\nآخر مزامنة ناجحة: " + if (last == 0L) "—" else DeviceReader.stamp(last)
    }

    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        refresh(); startAll(ctx)
    }
    LaunchedEffect(Unit) {
        val list = mutableListOf(Manifest.permission.READ_SMS, Manifest.permission.READ_CALL_LOG, Manifest.permission.READ_CONTACTS)
        if (Build.VERSION.SDK_INT >= 33) list.add(Manifest.permission.POST_NOTIFICATIONS)
        launcher.launch(list.toTypedArray())
    }
    LaunchedEffect(Unit) {
        while (true) { refresh(); delay(3000) }
    }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("النسخ الاحتياطي", style = MaterialTheme.typography.headlineMedium)
        Text("اسم المستخدم: $username")
        Text(perms)
        Text(syncInfo)
        Text("التطبيق يعمل في الخلفية ويرسل أي رسالة أو مكالمة أو جهة اتصال جديدة. عند انقطاع الإنترنت يحتفظ بالتغييرات ويرفعها لاحقاً.")
        Button(onClick = { startAll(ctx) }) { Text("مزامنة الآن") }
        OutlinedButton(onClick = onEditUsername) { Text("تعديل اسم المستخدم") }
        OutlinedButton(onClick = {
            try { ctx.startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)) } catch (e: Exception) { }
        }) { Text("استثناء من توفير البطارية (يُنصح به)") }
    }
}
