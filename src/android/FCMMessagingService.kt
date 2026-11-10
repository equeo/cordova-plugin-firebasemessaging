package com.equeo.firebase.messaging

import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import java.util.UUID

class FCMMessagingService : FirebaseMessagingService() {
    override fun onMessageReceived(message: RemoteMessage) {
        // A process started by an ordinary receipt was not cold-started by a tap.
        // launch() is non-consuming and cannot overwrite an already captured launch.
        RuntimeState.events.launch(null)
        // Firebase displays background notification messages itself. Data-only callbacks
        // are receipt events, never taps; no extra local notification is created.
        val identity = message.messageId?.let { "receive:$it:${message.sentTime}:${message.from}" }
            ?: UUID.randomUUID().toString()
        RuntimeState.events.emit("notification", Payload.message(message), identity)
    }
    override fun onNewToken(token: String) {
        RuntimeState.events.emit("tokenRefresh", token, UUID.randomUUID().toString())
    }
}
