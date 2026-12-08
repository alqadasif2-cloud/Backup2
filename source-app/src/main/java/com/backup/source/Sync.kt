package com.backup.source

import android.content.Context
import android.content.SharedPreferences
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.tasks.await

/**
 * 1) النسخة الأولى: ملفات TXT (أسطر بتواريخها وأوقاتها) تُرفع كقطع نصية إلى Firestore.
 * 2) بعدها: كل عنصر جديد يُرسل منفرداً في المجموعة updates والتطبيق الثاني يضيفه للملفات.
 * التقدّم لا يُحفظ إلا بعد نجاح الرفع، فلا يضيع شيء عند انقطاع الإنترنت.
 */
object Sync {
    private const val CHUNK_CHARS = 200_000

    private fun title(s: String) = when (s) { SMS -> "الرسائل"; CALLS -> "سجل المكالمات"; else -> "جهات الاتصال" }

    suspend fun run(c: Context) {
        val uid = FirebaseAuth.getInstance().currentUser?.uid ?: return
        val p = c.getSharedPreferences("sync", Context.MODE_PRIVATE)
        val permitted = SECTIONS.filter { DeviceReader.hasPerm(c, it) }
        if (permitted.isEmpty()) return
        val inited = p.getStringSet("${uid}_inits", emptySet()) ?: emptySet()
        if (p.getLong("${uid}_epoch", 0L) == 0L || permitted.any { it !in inited }) initial(c, uid, p, permitted)
        updates(c, uid, p, permitted)
    }

    private suspend fun initial(c: Context, uid: String, p: SharedPreferences, permitted: List<String>) {
        val epoch = System.currentTimeMillis()
        val db = FirebaseFirestore.getInstance()
        val files = db.collection("users").document(uid).collection("files")
        val edit = p.edit()
        val parts = HashMap<String, Long>()
        for (s in SECTIONS) {
            var idx = 0
            val sb = StringBuilder("# ${title(s)} - نسخة أولى بتاريخ ${DeviceReader.stamp(epoch)}\n")
            suspend fun flush() {
                val doc = hashMapOf<String, Any>("epoch" to epoch, "section" to s, "idx" to idx, "text" to sb.toString())
                files.document("${epoch}_${s}_$idx").set(doc).await()
                idx++
                sb.setLength(0)
            }
            if (s in permitted) {
                val raw = DeviceReader.read(c, s, 0L)
                val all = if (s == CONTACTS) raw else raw.sortedBy { it.date }
                var last = 0L
                val done = HashSet<String>()
                for (item in all) {
                    val line = item.line.take(50_000)
                    if (sb.length + line.length + 1 > CHUNK_CHARS) flush()
                    sb.append(line).append('\n')
                    if (item.sortKey > last) last = item.sortKey
                    done.add(item.id)
                }
                if (s == CONTACTS) edit.putStringSet("${uid}_done_$s", done) else edit.putLong("${uid}_last_$s", last)
            }
            flush()
            parts[s] = idx.toLong()
        }
        val meta = hashMapOf<String, Any>("epoch" to epoch, "parts" to parts)
        db.collection("users").document(uid).collection("meta").document("state").set(meta).await()
        edit.putLong("${uid}_epoch", epoch).putStringSet("${uid}_inits", permitted.toSet()).apply()
    }

    private suspend fun updates(c: Context, uid: String, p: SharedPreferences, permitted: List<String>) {
        val epoch = p.getLong("${uid}_epoch", 0L)
        if (epoch == 0L) return
        val db = FirebaseFirestore.getInstance()
        val col = db.collection("users").document(uid).collection("updates")
        for (s in permitted) {
            val doneKey = "${uid}_done_$s"
            val lastKey = "${uid}_last_$s"
            val todo: List<Item> = if (s == CONTACTS) {
                val done = p.getStringSet(doneKey, emptySet()) ?: emptySet()
                DeviceReader.read(c, s, 0L).filter { it.id !in done }
            } else {
                DeviceReader.read(c, s, p.getLong(lastKey, 0L))
            }
            for (chunk in todo.chunked(400)) {
                val now = System.currentTimeMillis()
                val b = db.batch()
                for (item in chunk) {
                    val doc = hashMapOf<String, Any>(
                        "epoch" to epoch, "section" to s, "itemId" to item.id,
                        "line" to item.line, "ts" to (if (item.date > 0L) item.date else now)
                    )
                    b.set(col.document("${epoch}_${s}_${item.id}"), doc)
                }
                b.commit().await()
                if (s == CONTACTS) {
                    val done = HashSet(p.getStringSet(doneKey, emptySet()) ?: emptySet())
                    done.addAll(chunk.map { it.id })
                    p.edit().putStringSet(doneKey, done).apply()
                } else {
                    p.edit().putLong(lastKey, chunk.maxOf { it.sortKey }).apply()
                }
            }
        }
    }
}
