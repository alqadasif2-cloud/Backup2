package com.backup.source

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.CallLog
import android.provider.ContactsContract
import androidx.core.content.ContextCompat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

const val SMS = "sms"
const val CALLS = "calls"
const val CONTACTS = "contacts"
val SECTIONS = listOf(SMS, CALLS, CONTACTS)

/** line = السطر كما سيُكتب في ملف TXT:  التاريخ | النوع | الرقم | ... */
class Item(val id: String, val sortKey: Long, val date: Long, val line: String)

object DeviceReader {
    fun stamp(ms: Long): String = SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(Date(ms))
    private fun clean(x: String) = x.replace("\r", " ").replace("\n", " ").replace(" | ", " / ").trim()

    fun hasPerm(c: Context, s: String): Boolean {
        val p = when (s) {
            SMS -> Manifest.permission.READ_SMS
            CALLS -> Manifest.permission.READ_CALL_LOG
            else -> Manifest.permission.READ_CONTACTS
        }
        return ContextCompat.checkSelfPermission(c, p) == PackageManager.PERMISSION_GRANTED
    }

    /** after: لا يقرأ إلا السجلات ذات المعرّف الأكبر (للرسائل والمكالمات). */
    fun read(c: Context, s: String, after: Long): List<Item> = try {
        when (s) { SMS -> sms(c, after); CALLS -> calls(c, after); else -> contacts(c) }
    } catch (e: SecurityException) { emptyList() }

    private fun sms(c: Context, after: Long): List<Item> {
        val out = ArrayList<Item>()
        c.contentResolver.query(Uri.parse("content://sms"), arrayOf("_id", "address", "body", "date", "type"),
            "_id > ?", arrayOf(after.toString()), "_id ASC")?.use { q ->
            while (q.moveToNext()) {
                val id = q.getLong(0)
                val addr = clean(q.getString(1) ?: "")
                val body = clean(q.getString(2) ?: "")
                val date = q.getLong(3)
                val kind = if (q.getInt(4) == 1) "واردة" else "مرسلة"
                out.add(Item(id.toString(), id, date, "${stamp(date)} | $kind | $addr | $body"))
            }
        }
        return out
    }

    private fun timeOnly(ms: Long): String = SimpleDateFormat("HH:mm:ss", Locale.US).format(Date(ms))

    private fun formatDuration(sec: Long): String {
        if (sec <= 0L) return "0 ثانية"
        val h = sec / 3600L
        val m = (sec % 3600L) / 60L
        val s = sec % 60L
        return buildString {
            if (h > 0L) append("${h} س ")
            if (m > 0L) append("${m} د ")
            if (s > 0L || (h == 0L && m == 0L)) append("${s} ث")
        }.trim()
    }

    private fun numberTypeLabel(type: Int, label: String): String = when (type) {
        ContactsContract.CommonDataKinds.Phone.TYPE_MOBILE -> "جوال"
        ContactsContract.CommonDataKinds.Phone.TYPE_HOME -> "منزل"
        ContactsContract.CommonDataKinds.Phone.TYPE_WORK -> "عمل"
        ContactsContract.CommonDataKinds.Phone.TYPE_MAIN -> "رئيسي"
        ContactsContract.CommonDataKinds.Phone.TYPE_CUSTOM -> label.ifBlank { "مخصص" }
        else -> ""
    }

    private fun calls(c: Context, after: Long): List<Item> {
        val out = ArrayList<Item>()
        val cols = arrayOf(
            CallLog.Calls._ID,
            CallLog.Calls.NUMBER,
            CallLog.Calls.CACHED_NAME,
            CallLog.Calls.DATE,
            CallLog.Calls.DURATION,
            CallLog.Calls.TYPE,
            CallLog.Calls.CACHED_NUMBER_TYPE,
            CallLog.Calls.CACHED_NUMBER_LABEL,
            CallLog.Calls.GEOCODED_LOCATION,
            CallLog.Calls.COUNTRY_ISO,
            CallLog.Calls.FEATURES,
            CallLog.Calls.NUMBER_PRESENTATION
        )
        c.contentResolver.query(CallLog.Calls.CONTENT_URI, cols, "${CallLog.Calls._ID} > ?", arrayOf(after.toString()),
            "${CallLog.Calls._ID} ASC")?.use { q ->
            while (q.moveToNext()) {
                val id = q.getLong(0)
                val num = clean(q.getString(1) ?: "")
                val name = clean(q.getString(2) ?: "")
                val date = q.getLong(3)
                val dur = q.getLong(4).coerceAtLeast(0L)
                val kind = when (q.getInt(5)) { 1 -> "واردة"; 2 -> "صادرة"; 3 -> "فائتة"; 5 -> "مرفوضة"; else -> "أخرى" }
                val numType = numberTypeLabel(q.getInt(6), clean(q.getString(7) ?: ""))
                val geo = clean(q.getString(8) ?: "")
                val iso = clean(q.getString(9) ?: "").uppercase(Locale.US)
                val features = q.getInt(10)
                val pres = q.getInt(11)

                val detailsList = ArrayList<String>()
                detailsList.add("مدة المكالمة: ${formatDuration(dur)}")
                if (dur > 0L) {
                    detailsList.add("الانتهاء: ${timeOnly(date + dur * 1000L)}")
                } else if (kind == "فائتة") {
                    detailsList.add("لم يتم الرد")
                } else if (kind == "مرفوضة") {
                    detailsList.add("تم رفض المكالمة")
                }
                if (numType.isNotEmpty()) detailsList.add("نوع الرقم: $numType")
                when (pres) {
                    CallLog.Calls.PRESENTATION_RESTRICTED -> detailsList.add("رقم خاص / محجوب")
                    CallLog.Calls.PRESENTATION_UNKNOWN -> detailsList.add("رقم غير معروف")
                    CallLog.Calls.PRESENTATION_PAYPHONE -> detailsList.add("هاتف عام")
                }
                if ((features and CallLog.Calls.FEATURES_VIDEO) != 0) detailsList.add("مكالمة فيديو")
                if ((features and CallLog.Calls.FEATURES_HD_CALL) != 0) detailsList.add("صوت HD")
                if ((features and CallLog.Calls.FEATURES_WIFI) != 0) detailsList.add("مكالمة Wi-Fi")
                if (geo.isNotEmpty()) detailsList.add("الموقع: $geo")
                if (iso.isNotEmpty()) detailsList.add("الدولة: $iso")

                val details = clean(detailsList.joinToString(" • "))
                out.add(Item(id.toString(), id, date, "${stamp(date)} | $kind | $num | $name | ${dur}ث | $details"))
            }
        }
        return out
    }

    private fun contacts(c: Context): List<Item> {
        val out = ArrayList<Item>()
        val k = ContactsContract.CommonDataKinds.Phone.CONTENT_URI
        val cols = arrayOf(ContactsContract.CommonDataKinds.Phone.CONTACT_ID,
            ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME, ContactsContract.CommonDataKinds.Phone.NUMBER)
        c.contentResolver.query(k, cols, null, null, "${ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME} ASC")?.use { q ->
            while (q.moveToNext()) {
                val cid = q.getLong(0)
                val name = clean(q.getString(1) ?: "")
                val num = clean(q.getString(2) ?: "")
                val id = "${cid}_" + num.filter { it.isDigit() }
                out.add(Item(id, 0L, 0L, "$name | $num"))
            }
        }
        return out
    }
}
