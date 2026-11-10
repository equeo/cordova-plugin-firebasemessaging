package com.equeo.firebase.messaging

import android.Manifest
import android.app.NotificationManager
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationManagerCompat
import com.google.android.gms.tasks.Task
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import org.apache.cordova.CallbackContext
import org.apache.cordova.CordovaPlugin
import org.apache.cordova.PluginResult
import org.json.JSONArray
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicBoolean

class FCMPlugin : CordovaPlugin() {
    private var bridge: CallbackContext? = null
    private val permissionCallbacks = mutableListOf<CallbackContext>()
    private val operations = ConcurrentHashMap<CallbackContext, AtomicBoolean>()
    private var setupError: String? = null
    private val handler = android.os.Handler(android.os.Looper.getMainLooper())

    override fun pluginInitialize() {
        try {
            requireNotNull(FirebaseApp.initializeApp(cordova.activity)) {
                "Firebase configuration missing; place google-services.json in the Cordova root and prepare Android"
            }
            RuntimeState.created(cordova.activity)
            for (topic in listOf("android", "all")) {
                FirebaseMessaging.getInstance().subscribeToTopic(topic).addOnFailureListener {
                    Log.e("FCMPlugin", "Automatic topic $topic failed", it)
                }
            }
        } catch (error: Exception) { setupError = error.message ?: error.toString() }
    }
    private fun allowed(): Boolean =
        NotificationManagerCompat.from(cordova.activity).areNotificationsEnabled() &&
            (Build.VERSION.SDK_INT < 33 || cordova.hasPermission(Manifest.permission.POST_NOTIFICATIONS))
    private fun boolean(callback: CallbackContext, value: Boolean) {
        callback.sendPluginResult(PluginResult(PluginResult.Status.OK, value))
    }
    private fun <T> complete(action: String, callback: CallbackContext, task: Task<T>, success: (T) -> Unit) {
        val finished = AtomicBoolean(false)
        operations[callback] = finished
        val timeout = Runnable {
            if (finished.compareAndSet(false, true)) {
                operations.remove(callback)
                callback.error("FCM $action timed out after 60 seconds; check network and Firebase configuration. SDK operation may still complete.")
            }
        }
        handler.postDelayed(timeout, 60_000)
        task.addOnCompleteListener { result ->
            if (!finished.compareAndSet(false, true)) return@addOnCompleteListener
            operations.remove(callback)
            handler.removeCallbacks(timeout)
            if (result.isSuccessful) success(result.result)
            else callback.error("FCM $action: ${result.exception?.localizedMessage ?: "operation cancelled"}")
        }
    }
    override fun execute(action: String, args: JSONArray, callback: CallbackContext): Boolean {
        val actions = setOf("ready", "startJsEventBridge", "getToken", "getAPNSToken", "getInitialPushPayload", "hasPermission", "requestPushPermission", "subscribeToTopic", "unsubscribeFromTopic", "deleteInstanceId", "clearAllNotifications", "createNotificationChannel")
        if (action !in actions) return false
        try {
            setupError?.let { throw IllegalStateException(it) }
            when (action) {
                "ready" -> callback.success()
                "startJsEventBridge" -> {
                    detach()
                    bridge = callback
                    callback.sendPluginResult(PluginResult(PluginResult.Status.NO_RESULT).apply { keepCallback = true })
                    RuntimeState.events.attach(this) { event ->
                        callback.sendPluginResult(PluginResult(PluginResult.Status.OK,
                            JSONArray().put(event.name).put(event.detail).put(event.id).toString()).apply { keepCallback = true })
                    }
                }
                "getToken" -> complete(action, callback, FirebaseMessaging.getInstance().token) { token ->
                    if (token.isNullOrEmpty()) callback.error("FCM token unavailable") else callback.success(token)
                }
                "getAPNSToken" -> callback.success("")
                "getInitialPushPayload" -> {
                    val initial = RuntimeState.events.initial
                    if (initial is org.json.JSONObject) callback.success(initial)
                    else callback.success(null as String?)
                }
                "hasPermission" -> boolean(callback, allowed())
                "requestPushPermission" -> cordova.activity.runOnUiThread {
                    try {
                        if (Build.VERSION.SDK_INT < 33 || cordova.hasPermission(Manifest.permission.POST_NOTIFICATIONS)) boolean(callback, allowed())
                        else {
                            permissionCallbacks.add(callback)
                            if (permissionCallbacks.size == 1) cordova.requestPermission(this, 5307, Manifest.permission.POST_NOTIFICATIONS)
                        }
                    } catch (error: Exception) {
                        val callbacks = permissionCallbacks.toList()
                        permissionCallbacks.clear()
                        if (callback !in callbacks) callback.error("FCM permission request: ${error.message}")
                        callbacks.forEach { it.error("FCM permission request: ${error.message}") }
                    }
                }
                "subscribeToTopic", "unsubscribeFromTopic" -> {
                    val topic = args.getString(0)
                    require(topic.matches(Regex("[a-zA-Z0-9-_.~%]{1,900}"))) { "Invalid topic; omit /topics/ and use letters, digits, - _ . ~ %" }
                    val messaging = FirebaseMessaging.getInstance()
                    val task = if (action == "subscribeToTopic") messaging.subscribeToTopic(topic) else messaging.unsubscribeFromTopic(topic)
                    complete(action, callback, task) { callback.success() }
                }
                "deleteInstanceId" -> complete(action, callback, FirebaseMessaging.getInstance().deleteToken()) { callback.success() }
                "clearAllNotifications" -> {
                    cordova.activity.getSystemService(NotificationManager::class.java).cancelAll()
                    callback.success()
                }
                "createNotificationChannel" -> { Channels.create(cordova.activity, args.getJSONObject(0)); callback.success() }
            }
        } catch (error: Exception) { callback.error("FCM $action: ${error.localizedMessage}") }
        return true
    }
    override fun onRequestPermissionResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        if (requestCode != 5307) return
        val callbacks = permissionCallbacks.toList()
        permissionCallbacks.clear()
        // Empty result is cancellation, not authorization.
        val granted = grantResults.isNotEmpty() && grantResults.all { it == PackageManager.PERMISSION_GRANTED } && allowed()
        callbacks.forEach { boolean(it, granted) }
    }
    override fun onNewIntent(intent: Intent) { RuntimeState.tap(intent) }
    private fun detach() {
        RuntimeState.events.detach(this)
        bridge?.sendPluginResult(PluginResult(PluginResult.Status.NO_RESULT).apply { keepCallback = false })
        bridge = null
    }
    override fun onReset() { detach() }
    override fun onDestroy() {
        detach()
        permissionCallbacks.forEach { it.error("FCM permission request interrupted by Activity destruction; retry") }
        permissionCallbacks.clear()
        operations.forEach { (callback, finished) ->
            if (finished.compareAndSet(false, true)) callback.error("FCM operation interrupted by Activity destruction; retry")
        }
        operations.clear()
    }
}
