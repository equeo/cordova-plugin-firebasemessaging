package com.equeo.firebase.messaging

import android.content.Intent
import com.google.firebase.messaging.RemoteMessage
import org.json.JSONObject

internal object Payload {
    fun message(message: RemoteMessage): JSONObject {
        val result = JSONObject()
        message.notification?.let {
            result.put("title", it.title ?: JSONObject.NULL)
            result.put("body", it.body ?: JSONObject.NULL)
        }
        message.data.forEach { (key, value) -> result.put(key, value) }
        result.put("wasTapped", false)
        return result
    }
    fun tap(intent: Intent): JSONObject? {
        val extras = intent.extras ?: return null
        if (intent.action != "FCM_PLUGIN_ACTIVITY" && intent.action != Intent.ACTION_MAIN) return null
        // Ignore ordinary deep links, app intents and foreground service deliveries.
        if (!extras.containsKey("google.message_id") && !extras.containsKey("gcm.message_id")) return null
        val result = JSONObject()
        for (key in extras.keySet()) {
            if (key != RuntimeState.INTERACTION) {
                @Suppress("DEPRECATION")
                val value = extras.get(key)
                result.put(key, JSONObject.wrap(value))
            }
        }
        result.put("wasTapped", true)
        return result
    }
}
