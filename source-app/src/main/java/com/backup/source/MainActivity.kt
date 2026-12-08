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
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.google.firebase.auth.FirebaseAuth
import kotlinx.coroutines.delay

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                MaterialTheme(
                    colorScheme = lightColorScheme(
                        primary = Color(0xFF2563EB),
                        onPrimary = Color.White,
                        background = Color.White,
                        surface = Color.White
                    )
                ) {
                    Surface(Modifier.fillMaxSize(), color = Color.White) { App() }
                }
            }
        }
    }
}

fun startAll(c: Context) {
    if (FirebaseAuth.getInstance().currentUser == null) return
    if (SECTIONS.none { DeviceReader.hasPerm(c, it) }) return
    ContextCompat.startForegroundService(c, Intent(c, WatcherService::class.java))
    Scheduler.periodic(c)
    Scheduler.now(c)
}

@Composable
fun App() {
    val ctx = LocalContext.current
    var user by remember { mutableStateOf(FirebaseAuth.getInstance().currentUser) }

    if (user == null) {
        LoginScreen(ctx) {
            user = FirebaseAuth.getInstance().currentUser
        }
    } else {
        Home(
            username = AuthHelper.getSavedUsername(ctx),
            onLogout = {
                Scheduler.cancelAll(ctx)
                ctx.stopService(Intent(ctx, WatcherService::class.java))
                FirebaseAuth.getInstance().signOut()
                user = null
            }
        )
    }
}

@Composable
fun Home(username: String, onLogout: () -> Unit) {
    val ctx = LocalContext.current
    var perms by remember { mutableStateOf("") }
    var syncInfo by remember { mutableStateOf("") }
    var lastError by remember { mutableStateOf<String?>(null) }

    fun refresh() {
        perms = SECTIONS.joinToString("\n") {
            val n = when (it) { SMS -> "الرسائل"; CALLS -> "سجل المكالمات"; else -> "جهات الاتصال" }
            n + ": " + if (DeviceReader.hasPerm(ctx, it)) "مسموح ✔" else "غير مسموح ✘"
        }
        val uid = FirebaseAuth.getInstance().currentUser?.uid.orEmpty()
        lastError = AuthHelper.getLastError(ctx)

        val p = ctx.getSharedPreferences("sync", Context.MODE_PRIVATE)
        val first = if (uid.isNotEmpty() && p.getLong("${uid}_epoch", 0L) != 0L) "تمت ✔" else "قيد الانتظار"
        val last = p.getLong("last_ok", 0L)
        syncInfo = "متصل بالحساب: $username\nالنسخة الأولى: $first\nآخر مزامنة ناجحة: " + if (last == 0L) "—" else DeviceReader.stamp(last)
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
        Modifier
            .fillMaxSize()
            .background(Color.White)
            .verticalScroll(rememberScrollState())
            .padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Text(
            "backup",
            fontSize = 28.sp,
            fontWeight = FontWeight.Bold,
            color = Color(0xFF0F172A)
        )
        Text(
            "اسم المستخدم: $username",
            fontSize = 14.sp,
            color = Color(0xFF475569)
        )
        Card(
            Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(16.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            border = BorderStroke(1.dp, Color(0xFFE2E8F0))
        ) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("الصلاحيات", fontWeight = FontWeight.SemiBold, fontSize = 14.sp, color = Color(0xFF0F172A))
                Text(perms, fontSize = 13.sp, color = Color(0xFF334155), lineHeight = 20.sp)
            }
        }
        Card(
            Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(16.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            border = BorderStroke(1.dp, Color(0xFFE2E8F0))
        ) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("حالة المزامنة", fontWeight = FontWeight.SemiBold, fontSize = 14.sp, color = Color(0xFF0F172A))
                Text(syncInfo, fontSize = 13.sp, color = Color(0xFF334155), lineHeight = 20.sp)
                if (!lastError.isNullOrBlank()) {
                    Text(lastError!!, fontSize = 12.sp, color = Color(0xFFDC2626), lineHeight = 18.sp)
                }
                Text(
                    "التطبيق يعمل في الخلفية ويرسل أي رسالة أو مكالمة أو جهة اتصال جديدة مباشرة إلى حسابك.",
                    fontSize = 12.sp,
                    color = Color(0xFF64748B),
                    lineHeight = 18.sp
                )
            }
        }
        Button(onClick = { startAll(ctx) }, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp)) {
            Text("مزامنة الآن")
        }
        OutlinedButton(
            onClick = {
                try { ctx.startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)) } catch (e: Exception) { }
            },
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(12.dp)
        ) {
            Text("استثناء من توفير البطارية (يُنصح به)")
        }
        OutlinedButton(onClick = onLogout, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp)) {
            Text("تسجيل الخروج")
        }
    }
}
