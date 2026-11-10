package com.equeo.firebase.messaging

import android.app.Application
import android.app.Notification
import android.app.NotificationManager
import android.content.Intent
import android.os.Bundle
import com.google.firebase.messaging.RemoteMessage
import com.google.firebase.messaging.CommonNotificationBuilder
import com.google.firebase.messaging.NotificationParams
import org.robolectric.Shadows.shadowOf
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [33], manifest = Config.NONE, application = Application::class)
class PayloadAndChannelsTest {
    @Test fun actualNativePayloadsMatchAuditedAndroidFixtures() {
        val text = javaClass.classLoader!!.getResourceAsStream("payloads.json")!!.bufferedReader().readText()
        val fixtures = JSONArray(text)
        for (index in 0 until fixtures.length()) {
            val fixture = fixtures.getJSONObject(index)
            if (fixture.getString("platform") != "android") continue
            val data = fixture.getJSONObject("data")
            val payload = if (fixture.getBoolean("tapped")) {
                val intent = Intent("FCM_PLUGIN_ACTIVITY")
                data.keys().forEach { intent.putExtra(it, data.getString(it)) }
                Payload.tap(intent)!!
            } else {
                val extras = Bundle()
                data.keys().forEach { extras.putString(it, data.getString(it)) }
                if (fixture.has("title")) {
                    extras.putString("gcm.n.e", "1")
                    extras.putString("gcm.n.title", fixture.getString("title"))
                    extras.putString("gcm.n.body", fixture.optString("body"))
                }
                Payload.message(RemoteMessage(extras))
            }
            val expected = fixture.getJSONObject("expected")
            assertEquals(fixture.getString("name"), expected.keys().asSequence().toSet(), payload.keys().asSequence().toSet())
            expected.keys().forEach { key -> assertEquals("${fixture.getString("name")}:$key", expected.get(key), payload.get(key)) }
        }
    }
    @Test fun actualFirebaseSystemNotificationRetainsCompatibleClickExtras() {
        val app = RuntimeEnvironment.getApplication()
        val data = Bundle().apply {
            putString("gcm.n.e", "1")
            putString("gcm.n.title", "Title")
            putString("gcm.n.body", "Body")
            putString("gcm.n.click_action", "FCM_PLUGIN_ACTIVITY")
            putString("google.message_id", "firebase-system-tap")
            putString("customId", "007")
        }
        val info = CommonNotificationBuilder.createNotificationInfo(app, app, NotificationParams(data), "news", Bundle())
        val intent = shadowOf(info.notificationBuilder.build().contentIntent).savedIntent
        val payload = Payload.tap(intent)!!
        assertEquals("007", payload.getString("customId"))
        assertTrue(payload.getBoolean("wasTapped"))
    }
    @Test fun tapsRequireMessageIdentityAndRecognizedLaunchAction() {
        assertNull(Payload.tap(Intent("FCM_PLUGIN_ACTIVITY").putExtra("id", "custom")))
        assertNull(Payload.tap(Intent(Intent.ACTION_VIEW).putExtra("google.message_id", "m")))
        val launch = Intent(Intent.ACTION_MAIN).putExtra("google.message_id", "m").putExtra("wasTapped", "false")
            .putExtra(RuntimeState.INTERACTION, "private-id").putExtra("custom", "007")
        val payload = Payload.tap(launch)!!
        assertTrue(payload.getBoolean("wasTapped"))
        assertEquals("007", payload.getString("custom"))
        assertFalse(payload.has(RuntimeState.INTERACTION))
    }
    @Test fun notificationChannelsUseLegacyOptionsAndMeaningfulDefault() {
        val app = RuntimeEnvironment.getApplication()
        val manager = app.getSystemService(NotificationManager::class.java)
        Channels.create(app, JSONObject().put("id", "news").put("name", "News").put("description", "Updates")
            .put("importance", "high").put("visibility", "public").put("lights", true).put("vibration", true))
        val channel = manager.getNotificationChannel("news")
        assertEquals(NotificationManager.IMPORTANCE_HIGH, channel.importance)
        assertEquals(Notification.VISIBILITY_PUBLIC, channel.lockscreenVisibility)
        assertEquals("Updates", channel.description)
        assertTrue(channel.shouldShowLights())
        assertTrue(channel.shouldVibrate())
        Channels.create(app, JSONObject().put("id", "default").put("name", "Default"))
        assertEquals(NotificationManager.IMPORTANCE_DEFAULT, manager.getNotificationChannel("default").importance)
    }
    @Test fun invalidChannelOptionsFailInsteadOfReportingSuccess() {
        val app = RuntimeEnvironment.getApplication()
        for (config in listOf(
            JSONObject().put("name", "No ID"),
            JSONObject().put("id", "").put("name", "Blank ID"),
            JSONObject().put("id", "bad").put("name", "Bad").put("importance", "urgent"),
            JSONObject().put("id", "bad").put("name", "Bad").put("vibration", "true"),
            JSONObject().put("id", "bad").put("name", "Bad").put("sound", "missing_file")
        )) {
            try { Channels.create(app, config); fail("Invalid channel accepted: $config") } catch (_: Exception) { }
        }
    }
}
