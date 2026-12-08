package com.backup.viewer

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.google.firebase.auth.FirebaseAuth

val Scheme = lightColorScheme(
    primary = Color(0xFF2563EB), onPrimary = Color.White,
    background = Color(0xFFF3F5F9), surface = Color.White,
    secondaryContainer = Color(0xFFDBE7FF)
)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                MaterialTheme(colorScheme = Scheme) {
                    Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) { App() }
                }
            }
        }
    }
}

@Composable
fun App() {
    val ctx = LocalContext.current
    var username by remember { mutableStateOf(AccountPrefs.getUsername(ctx)) }
    var editingName by remember { mutableStateOf(false) }

    Viewer(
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

class TabDef(val key: String, val title: String, val icon: String)
val TABS = listOf(
    TabDef(CALLS, "السجلات", "📞"),
    TabDef(SMS, "الرسائل", "✉️"),
    TabDef(CONTACTS, "جهات الاتصال", "👤")
)

@Composable
fun Viewer(username: String, onEditUsername: () -> Unit) {
    val ctx = LocalContext.current
    var tab by remember { mutableIntStateOf(0) }
    DisposableEffect(Unit) {
        Engine.start(ctx)
        onDispose { Engine.stop() }
    }
    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = { Header(username, onEditUsername) },
        bottomBar = {
            NavigationBar {
                TABS.forEachIndexed { i, t ->
                    NavigationBarItem(
                        selected = tab == i, onClick = { tab = i },
                        icon = { Text(t.icon, fontSize = 20.sp) },
                        label = { Text(t.title, fontSize = 12.sp) }
                    )
                }
            }
        }
    ) { pad ->
        Box(Modifier.padding(pad).fillMaxSize()) { Section(TABS[tab].key, TABS[tab].title) }
    }
}

@Composable
fun Header(username: String, onEditUsername: () -> Unit) {
    Surface(color = MaterialTheme.colorScheme.primary, shadowElevation = 4.dp) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("النسخ الاحتياطية • $username", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 19.sp)
                Text(Engine.status, color = Color(0xCCFFFFFF), fontSize = 12.sp)
            }
            TextButton(onClick = onEditUsername) { Text("المستخدم", color = Color.White) }
        }
    }
}
