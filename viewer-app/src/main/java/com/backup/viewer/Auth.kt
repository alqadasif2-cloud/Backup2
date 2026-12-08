package com.backup.viewer

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.google.firebase.auth.FirebaseAuth

/** اسم المستخدم يتحول داخلياً إلى بريد وهمي لأن Firebase Auth يتطلب بريداً. */
fun emailOf(u: String) = "${u.trim().lowercase()}@backup.app"

@Composable
fun AuthScreen(onDone: () -> Unit) {
    var user by remember { mutableStateOf("") }
    var pass by remember { mutableStateOf("") }
    var msg by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }

    fun go(create: Boolean) {
        val u = user.trim().lowercase()
        if (!Regex("^[a-z0-9._-]{3,30}$").matches(u)) { msg = "اسم المستخدم: 3-30 حرفاً إنجليزياً أو أرقاماً أو . _ -"; return }
        if (pass.length < 6) { msg = "كلمة المرور 6 أحرف على الأقل"; return }
        busy = true; msg = ""
        val a = FirebaseAuth.getInstance()
        val t = if (create) a.createUserWithEmailAndPassword(emailOf(u), pass) else a.signInWithEmailAndPassword(emailOf(u), pass)
        t.addOnCompleteListener {
            busy = false
            if (it.isSuccessful) onDone() else msg = "فشلت العملية: " + (it.exception?.localizedMessage ?: "")
        }
    }

    Column(Modifier.fillMaxSize().padding(24.dp), verticalArrangement = Arrangement.Center) {
        Text("تسجيل الدخول", style = MaterialTheme.typography.headlineMedium)
        Spacer(Modifier.height(16.dp))
        OutlinedTextField(user, { user = it }, label = { Text("اسم المستخدم") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(8.dp))
        OutlinedTextField(pass, { pass = it }, label = { Text("كلمة المرور") }, singleLine = true,
            visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(16.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(onClick = { go(false) }, enabled = !busy) { Text("دخول") }
            OutlinedButton(onClick = { go(true) }, enabled = !busy) { Text("إنشاء حساب") }
        }
        if (msg.isNotEmpty()) { Spacer(Modifier.height(12.dp)); Text(msg, color = MaterialTheme.colorScheme.error) }
    }
}
