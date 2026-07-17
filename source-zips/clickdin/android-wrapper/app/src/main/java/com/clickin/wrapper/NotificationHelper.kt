package com.clickin.wrapper

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Build
import android.os.PowerManager
import androidx.core.app.ActivityCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

object NotificationHelper {
    const val channelId = "clickin_messages"
    private const val channelName = "Clickin messages"
    private const val channelDescription = "Notifications for new chat messages"
    private const val prefsName = "clickin_push_prefs"
    private const val tokenKey = "fcm_token"
    private const val promptedKey = "notifications_prompted"

    fun createNotificationChannel(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            android.util.Log.d("NotificationHelper", "Android < 8.0, skipping notification channel creation")
            return
        }

        val manager = context.getSystemService(NotificationManager::class.java) ?: run {
            android.util.Log.e("NotificationHelper", "Failed to get NotificationManager")
            return
        }
        
        // Delete old channel first if it exists (to update settings)
        try {
            manager.deleteNotificationChannel(channelId)
            android.util.Log.d("NotificationHelper", "Old notification channel deleted")
        } catch (e: Exception) {
            android.util.Log.w("NotificationHelper", "Error deleting old channel: ${e.message}")
        }
        
        val channel = NotificationChannel(
            channelId,
            channelName,
            NotificationManager.IMPORTANCE_HIGH,
        ).apply {
            description = channelDescription
            enableVibration(true)
            enableLights(true)
            lightColor = Color.CYAN
            // Enable sound - use default system notification sound
            setSound(
                android.media.RingtoneManager.getDefaultUri(android.media.RingtoneManager.TYPE_NOTIFICATION),
                android.media.AudioAttributes.Builder()
                    .setUsage(android.media.AudioAttributes.USAGE_NOTIFICATION)
                    .build()
            )
            lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
            // Android 13+ enhancements for notification delivery
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                // Allow sound and vibration to bypass Do Not Disturb
                setBypassDnd(true)
                android.util.Log.d("NotificationHelper", "DND bypass enabled for Android 13+")
            }
        }
        manager.createNotificationChannel(channel)
        android.util.Log.d("NotificationHelper", "✅ NotificationChannel created/updated: $channelId (IMPORTANCE_HIGH, VISIBILITY_PUBLIC, sound enabled, vibration enabled)")
    }

    fun saveToken(context: Context, token: String) {
        context.getSharedPreferences(prefsName, Context.MODE_PRIVATE)
            .edit()
            .putString(tokenKey, token)
            .apply()
    }

    fun getStoredToken(context: Context): String? {
        return context.getSharedPreferences(prefsName, Context.MODE_PRIVATE)
            .getString(tokenKey, null)
    }

    fun wasNotificationPromptShown(context: Context): Boolean {
        return context.getSharedPreferences(prefsName, Context.MODE_PRIVATE)
            .getBoolean(promptedKey, false)
    }

    fun markNotificationPromptShown(context: Context) {
        context.getSharedPreferences(prefsName, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(promptedKey, true)
            .apply()
    }

    fun areNotificationsEnabled(context: Context): Boolean {
        return NotificationManagerCompat.from(context).areNotificationsEnabled()
    }

    fun showMessageNotification(
        context: Context,
        senderName: String,
        body: String,
        conversationId: String?,
    ) {
        android.util.Log.d("NotificationHelper", "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━")
        android.util.Log.d("NotificationHelper", "📤 showMessageNotification() called")
        
        val permission = Manifest.permission.POST_NOTIFICATIONS
        val permissionStatus = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ActivityCompat.checkSelfPermission(context, permission)
        } else {
            PackageManager.PERMISSION_GRANTED
        }

        if (permissionStatus != PackageManager.PERMISSION_GRANTED) {
            android.util.Log.e("NotificationHelper", "❌ POST_NOTIFICATIONS permission NOT granted (status: $permissionStatus)")
            return
        }
        android.util.Log.d("NotificationHelper", "✅ POST_NOTIFICATIONS permission granted")

        createNotificationChannel(context)

        // Wake up the screen
        try {
            val powerManager = context.getSystemService(Context.POWER_SERVICE) as PowerManager?
            val wakeLock = powerManager?.newWakeLock(
                PowerManager.SCREEN_BRIGHT_WAKE_LOCK or PowerManager.ACQUIRE_CAUSES_WAKEUP,
                "clickin:notification_wake"
            )
            wakeLock?.acquire(3000) // Hold for 3 seconds
            android.util.Log.d("NotificationHelper", "✅ Screen wake lock acquired (3s)")
        } catch (e: Exception) {
            android.util.Log.w("NotificationHelper", "⚠️ Failed to acquire wake lock: ${e.message}")
        }

        val notificationId = (conversationId ?: body).hashCode()
        val uniqueRequestCode = (senderName + System.currentTimeMillis()).hashCode()
        
        android.util.Log.d("NotificationHelper", "Notification ID: $notificationId")
        android.util.Log.d("NotificationHelper", "Request code: $uniqueRequestCode")
        
        val intent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_NEW_TASK
            putExtra(MainActivity.extraConversationId, conversationId)
        }

        val pendingIntent = PendingIntent.getActivity(
            context,
            uniqueRequestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        android.util.Log.d("NotificationHelper", "✅ PendingIntent created")

        val notificationTitle = "Message from $senderName"
        val notification = NotificationCompat.Builder(context, channelId)
            .setSmallIcon(android.R.drawable.stat_notify_chat)
            .setContentTitle(notificationTitle)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setContentIntent(pendingIntent)
            .setAutoCancel(true)
            .setSubText("Clickin")
            .setColor(Color.BLUE)
            .setFullScreenIntent(pendingIntent, true)
            .setVibrate(longArrayOf(0, 500, 250, 500))
            .build()

        android.util.Log.d("NotificationHelper", "✅ Notification object created")
        android.util.Log.d("NotificationHelper", "   Title: $notificationTitle")
        android.util.Log.d("NotificationHelper", "   Body: $body")
        android.util.Log.d("NotificationHelper", "   ConversationID: $conversationId")
        android.util.Log.d("NotificationHelper", "   FullScreenIntent: enabled")
        android.util.Log.d("NotificationHelper", "   Priority: HIGH")
        android.util.Log.d("NotificationHelper", "   Visibility: PUBLIC")

        try {
            NotificationManagerCompat.from(context).notify(notificationId, notification)
            android.util.Log.d("NotificationHelper", "✅ NOTIFICATION DISPLAYED (ID: $notificationId)")
        } catch (e: Exception) {
            android.util.Log.e("NotificationHelper", "❌ Failed to display notification: ${e.message}")
            e.printStackTrace()
        }
        
        android.util.Log.d("NotificationHelper", "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━")
    }
}
