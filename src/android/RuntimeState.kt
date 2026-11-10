package com.equeo.firebase.messaging

import android.app.Activity
import android.app.Application
import android.content.ContentProvider
import android.content.ContentValues
import android.content.Intent
import android.database.Cursor
import android.net.Uri
import android.os.Bundle
import java.util.UUID
import java.util.WeakHashMap

internal object RuntimeState {
    const val INTERACTION = "com.equeo.firebase.messaging.INTERACTION"
    val events = EventState<Any>()
    private val activities = WeakHashMap<Activity, Boolean>()
    @Synchronized fun created(activity: Activity) {
        val launch = activity.packageManager.getLaunchIntentForPackage(activity.packageName)?.component
        if (activity.componentName != launch || activities.containsKey(activity)) return
        activities[activity] = true
        val payload = Payload.tap(activity.intent)
        events.launch(payload)
        if (payload != null) tap(activity.intent)
    }
    fun tap(intent: Intent) {
        val payload = Payload.tap(intent) ?: return
        val id = intent.getStringExtra(INTERACTION) ?: UUID.randomUUID().toString().also {
            intent.putExtra(INTERACTION, it)
        }
        events.emit("notification", payload, id)
    }
}

/** Runs before any Activity, so initial state does not depend on WebView timing. */
class FCMInitProvider : ContentProvider(), Application.ActivityLifecycleCallbacks {
    override fun onCreate(): Boolean {
        (context!!.applicationContext as Application).registerActivityLifecycleCallbacks(this)
        return true
    }
    override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) { RuntimeState.created(activity) }
    override fun onActivityStarted(activity: Activity) {}
    override fun onActivityResumed(activity: Activity) {}
    override fun onActivityPaused(activity: Activity) {}
    override fun onActivityStopped(activity: Activity) {}
    override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) {}
    override fun onActivityDestroyed(activity: Activity) {}
    override fun query(uri: Uri, projection: Array<out String>?, selection: String?, selectionArgs: Array<out String>?, sortOrder: String?): Cursor? = null
    override fun getType(uri: Uri): String? = null
    override fun insert(uri: Uri, values: ContentValues?): Uri? = null
    override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?): Int = 0
    override fun update(uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<out String>?): Int = 0
}
