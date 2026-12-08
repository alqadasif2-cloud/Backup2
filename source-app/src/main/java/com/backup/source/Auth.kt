package com.backup.source

import android.content.Context
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

/** حفظ اسم مستخدم واحد فقط محلياً (الافتراضي eslam) دون الحاجة لبريد إلكتروني أو كلمة مرور. */
object AccountPrefs {
    private const val PREFS = "account_prefs"
    private const val KEY_USERNAME = "username"

    fun getUsername(c: Context): String {
        val saved = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getString(KEY_USERNAME, null)
            ?.trim()
        if (!saved.isNullOrEmpty()) return saved
        val def = BuildConfig.DEFAULT_USER.ifBlank { "eslam" }
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_USERNAME, def)
            .apply()
        return def
    }

    fun setUsername(c: Context, username: String): String {
        val clean = username.trim().ifEmpty { BuildConfig.DEFAULT_USER.ifBlank { "eslam" } }
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_USERNAME, clean)
            .apply()
        return clean
    }
}

@Composable
fun UsernameDialog(current: String, onDismiss: () -> Unit, onSave: (String) -> Unit) {
    var value by remember { mutableStateOf(current) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("اسم المستخدم") },
        text = {
            OutlinedTextField(
                value = value,
                onValueChange = { value = it },
                label = { Text("اسم المستخدم") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
        },
        confirmButton = {
            Button(onClick = { onSave(value) }) { Text("حفظ") }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("إلغاء") }
        }
    )
}
