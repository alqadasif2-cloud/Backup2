package com.backup.viewer

import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class Rec(val date: String, val kind: String, val a: String, val b: String, val c: String) {
    val search: String = "$kind $a $b $c $date"
}

sealed class UiRow {
    class Head(val t: String) : UiRow()
    class Entry(val r: Rec) : UiRow()
}

object Parser {
    fun load(ctx: android.content.Context, s: String): List<Rec> {
        val f = Engine.file(ctx, s)
        if (!f.exists()) return emptyList()
        val out = ArrayList<Rec>()
        f.useLines(Charsets.UTF_8) { lines ->
            for (l in lines) {
                if (l.isBlank() || l.startsWith("#")) continue
                when (s) {
                    SMS -> { val p = l.split(" | ", limit = 4); if (p.size == 4) out.add(Rec(p[0], p[1], p[2], p[3], "")) }
                    CALLS -> { val p = l.split(" | ", limit = 5); if (p.size == 5) out.add(Rec(p[0], p[1], p[2], p[3], p[4])) }
                    else -> { val p = l.split(" | ", limit = 2); if (p.size == 2) out.add(Rec("", "", p[0], p[1], "")) }
                }
            }
        }
        return if (s == CONTACTS) out.sortedBy { it.a.lowercase() } else out.sortedByDescending { it.date }
    }
}

fun buildRows(list: List<Rec>, section: String): List<UiRow> {
    val out = ArrayList<UiRow>()
    var last = ""
    for (r in list) {
        val key = if (section == CONTACTS) r.a.take(1).uppercase().ifEmpty { "#" } else r.date.take(10)
        if (key != last) { out.add(UiRow.Head(key)); last = key }
        out.add(UiRow.Entry(r))
    }
    return out
}

fun dayLabel(key: String): String {
    val f = SimpleDateFormat("yyyy-MM-dd", Locale.US)
    val now = Date()
    val today = f.format(now)
    val yest = f.format(Date(now.time - 86_400_000L))
    return when (key) { today -> "اليوم  •  $key"; yest -> "أمس  •  $key"; else -> key }
}

fun kindColor(k: String): Color = when (k) {
    "واردة" -> Color(0xFF16A34A)
    "صادرة", "مرسلة" -> Color(0xFF2563EB)
    "فائتة" -> Color(0xFFDC2626)
    "مرفوضة" -> Color(0xFFEA580C)
    else -> Color(0xFF6B7280)
}

fun timeOf(date: String): String = if (date.length >= 19) date.substring(11, 19) else ""

fun durText(s: String): String {
    val n = s.removeSuffix("ث").trim().toLongOrNull() ?: return s
    return if (n < 60) "$n ث" else "${n / 60} د ${n % 60} ث"
}

@Composable
fun CardBox(content: @Composable ColumnScope.() -> Unit) {
    Card(
        Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) { Column(Modifier.padding(14.dp), content = content) }
}

@Composable
fun Chip(text: String, color: Color) {
    Box(Modifier.clip(RoundedCornerShape(50)).background(color.copy(alpha = 0.12f)).padding(horizontal = 9.dp, vertical = 2.dp)) {
        Text(text, color = color, fontSize = 11.sp, fontWeight = FontWeight.Medium)
    }
}

@Composable
fun Avatar(text: String, color: Color) {
    Box(Modifier.size(42.dp).clip(CircleShape).background(color.copy(alpha = 0.14f)), contentAlignment = Alignment.Center) {
        Text(text, color = color, fontSize = 18.sp, fontWeight = FontWeight.Bold)
    }
}

@Composable
fun SmsCard(r: Rec) {
    CardBox {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(r.a, Modifier.weight(1f), fontWeight = FontWeight.Bold, fontSize = 15.sp)
            Text(timeOf(r.date), fontSize = 12.sp, color = Color.Gray)
        }
        Spacer(Modifier.height(4.dp))
        Chip(r.kind, kindColor(r.kind))
        Spacer(Modifier.height(6.dp))
        Text(r.b, fontSize = 14.sp, lineHeight = 21.sp)
    }
}

@Composable
fun CallCard(r: Rec) {
    val col = kindColor(r.kind)
    val sym = when (r.kind) { "واردة" -> "↙"; "صادرة" -> "↗"; "فائتة" -> "✕"; "مرفوضة" -> "⊘"; else -> "•" }
    CardBox {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Avatar(sym, col)
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(if (r.b.isBlank()) r.a else r.b, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                if (r.b.isNotBlank()) Text(r.a, fontSize = 12.sp, color = Color.Gray)
                Spacer(Modifier.height(4.dp))
                Chip(r.kind, col)
            }
            Column(horizontalAlignment = Alignment.End) {
                Text(timeOf(r.date), fontSize = 12.sp, color = Color.Gray)
                Text(durText(r.c), fontSize = 12.sp, color = Color.Gray)
            }
        }
    }
}

@Composable
fun ContactCard(r: Rec) {
    CardBox {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Avatar(r.a.take(1).uppercase().ifEmpty { "#" }, Color(0xFF7C3AED))
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(r.a, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                Text(r.b, fontSize = 13.sp, color = Color.Gray)
            }
        }
    }
}

@Composable
fun EmptyBox(msg: String) {
    Box(Modifier.fillMaxSize().padding(32.dp), contentAlignment = Alignment.Center) {
        Text(msg, textAlign = TextAlign.Center, color = Color.Gray, lineHeight = 24.sp)
    }
}

@Composable
fun Section(section: String, title: String) {
    val ctx = LocalContext.current
    val ver = Engine.version
    var query by remember(section) { mutableStateOf("") }
    val recs by produceState(emptyList<Rec>(), section, ver) {
        value = withContext(Dispatchers.IO) { Parser.load(ctx, section) }
    }
    val q = query.trim()
    val filtered = remember(recs, q) { if (q.isEmpty()) recs else recs.filter { it.search.contains(q, ignoreCase = true) } }
    val rows = remember(filtered, section) { buildRows(filtered, section) }
    val saver = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/plain")) { uri ->
        if (uri != null) {
            val ok = try {
                ctx.contentResolver.openOutputStream(uri)?.use { o -> Engine.file(ctx, section).inputStream().use { it.copyTo(o) } }
                true
            } catch (e: Exception) { false }
            Toast.makeText(ctx, if (ok) "تم حفظ الملف" else "تعذر الحفظ", Toast.LENGTH_SHORT).show()
        }
    }

    Column(Modifier.fillMaxSize()) {
        OutlinedTextField(
            query, { query = it }, singleLine = true,
            placeholder = { Text("بحث في $title") },
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth().padding(12.dp, 10.dp, 12.dp, 2.dp)
        )
        Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("${filtered.size} عنصر", Modifier.weight(1f), fontSize = 13.sp, color = Color.Gray)
            TextButton(onClick = { saver.launch("$section.txt") }, enabled = Engine.ready) { Text("حفظ كملف TXT") }
        }
        if (!Engine.ready) {
            EmptyBox("بانتظار النسخة الأولى من هاتفك...\nثبّت التطبيق الأول وسجّل الدخول بنفس الحساب.")
        } else if (rows.isEmpty()) {
            EmptyBox("لا توجد بيانات")
        } else {
            LazyColumn(
                Modifier.fillMaxSize(),
                contentPadding = PaddingValues(12.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                items(rows) { row ->
                    when (row) {
                        is UiRow.Head -> Text(
                            if (section == CONTACTS) row.t else dayLabel(row.t),
                            Modifier.padding(top = 6.dp, start = 4.dp),
                            fontWeight = FontWeight.Bold, fontSize = 13.sp, color = Color(0xFF475569)
                        )
                        is UiRow.Entry -> when (section) {
                            SMS -> SmsCard(row.r)
                            CALLS -> CallCard(row.r)
                            else -> ContactCard(row.r)
                        }
                    }
                }
            }
        }
    }
}
