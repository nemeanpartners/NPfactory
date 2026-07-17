package com.clickin.wrapper

import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import android.util.Log

class ClickinFirebaseMessagingService : FirebaseMessagingService() {
    companion object {
        const val TAG = "ClickinFCM"
    }

    override fun onCreate() {
        super.onCreate()
        Log.d(TAG, "════════════════════════════════════════════════════════")
        Log.d(TAG, "🔥 ClickinFirebaseMessagingService.onCreate() - Service started")
        Log.d(TAG, "════════════════════════════════════════════════════════")
    }

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        Log.d(TAG, "════════════════════════════════════════════════════════")
        Log.d(TAG, "🔔 NEW FCM TOKEN RECEIVED!")
        Log.d(TAG, "Token: $token")
        Log.d(TAG, "════════════════════════════════════════════════════════")
        NotificationHelper.saveToken(this, token)
        Log.d(TAG, "✅ Token saved to SharedPreferences")
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        Log.d(TAG, "════════════════════════════════════════════════════════")
        Log.d(TAG, "📨 FCM MESSAGE RECEIVED!")
        Log.d(TAG, "From: ${message.from}")
        Log.d(TAG, "Message ID: ${message.messageId}")
        Log.d(TAG, "Sent time: ${message.sentTime}")
        
        // Log data payload
        if (message.data.isNotEmpty()) {
            Log.d(TAG, "Data payload: ${message.data}")
        }
        
        // Log notification payload
        if (message.notification != null) {
            Log.d(TAG, "Notification title: ${message.notification?.title}")
            Log.d(TAG, "Notification body: ${message.notification?.body}")
        }

        // Extract notification details
        val senderName = message.data["senderName"]
            ?: message.notification?.title
            ?: "New message"
        val body = message.data["body"]
            ?: message.notification?.body
            ?: "You have a new message on Clickin."
        val conversationId = message.data["conversationId"]

        Log.d(TAG, "")
        Log.d(TAG, "🎯 PROCESSING NOTIFICATION:")
        Log.d(TAG, "   Sender: $senderName")
        Log.d(TAG, "   Body: $body")
        Log.d(TAG, "   ConversationID: $conversationId")
        Log.d(TAG, "")
        
        // Show notification
        Log.d(TAG, "📣 Calling NotificationHelper.showMessageNotification...")
        NotificationHelper.showMessageNotification(
            context = this,
            senderName = senderName,
            body = body,
            conversationId = conversationId,
        )
        Log.d(TAG, "✅ Notification display completed")
        Log.d(TAG, "════════════════════════════════════════════════════════")
    }
}
