package com.equeo.firebase.messaging

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.media.AudioAttributes
import android.net.Uri
import android.os.Build
import org.json.JSONObject

internal object Channels {
    fun create(context: Context, config: JSONObject) {
        val id = config.getString("id").also { require(it.isNotBlank()) { "Channel id is required" } }
        val name = config.getString("name").also { require(it.isNotBlank()) { "Channel name is required" } }
        val importance = when (config.optString("importance", "default")) {
            "none" -> NotificationManager.IMPORTANCE_NONE
            "min" -> NotificationManager.IMPORTANCE_MIN
            "low" -> NotificationManager.IMPORTANCE_LOW
            "default" -> NotificationManager.IMPORTANCE_DEFAULT
            "high" -> NotificationManager.IMPORTANCE_HIGH
            else -> throw IllegalArgumentException("Invalid channel importance")
        }
        val visibility = when (config.optString("visibility", "private")) {
            "public" -> Notification.VISIBILITY_PUBLIC
            "private" -> Notification.VISIBILITY_PRIVATE
            "secret" -> Notification.VISIBILITY_SECRET
            else -> throw IllegalArgumentException("Invalid channel visibility")
        }
        for (key in listOf("lights", "vibration")) {
            require(!config.has(key) || config.get(key) is Boolean) { "$key must be boolean" }
        }
        if (Build.VERSION.SDK_INT < 26) return // Android has no channels before API 26.
        val channel = NotificationChannel(id, name, importance)
        channel.lockscreenVisibility = visibility
        if (config.has("description")) channel.description = config.getString("description")
        if (config.has("lights")) channel.enableLights(config.getBoolean("lights"))
        if (config.has("vibration")) channel.enableVibration(config.getBoolean("vibration"))
        if (config.has("sound") && config.getString("sound").isNotEmpty()) {
            val sound = config.getString("sound")
            require(sound.matches(Regex("[a-z0-9_]+"))) { "sound must be an Android raw resource name without extension" }
            val resource = context.resources.getIdentifier(sound, "raw", context.packageName)
            require(resource != 0) { "Sound resource res/raw/$sound is missing" }
            val attributes = AudioAttributes.Builder().setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .setUsage(AudioAttributes.USAGE_NOTIFICATION).build()
            channel.setSound(Uri.parse("android.resource://${context.packageName}/$resource"), attributes)
        }
        context.getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
    }
}
