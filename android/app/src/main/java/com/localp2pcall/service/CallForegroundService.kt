package com.localp2pcall.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.wifi.WifiManager
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import com.localp2pcall.MainActivity
import com.localp2pcall.R

// Android 9+ cuts camera/mic access for backgrounded apps unless a typed foreground service is running.
class CallForegroundService : Service() {

  private var wifiLock: WifiManager.WifiLock? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val title = intent?.getStringExtra(EXTRA_TITLE) ?: getString(R.string.app_name)
    val body = intent?.getStringExtra(EXTRA_BODY) ?: ""
    try {
      ServiceCompat.startForeground(this, NOTIFICATION_ID, buildNotification(title, body), serviceTypes())
    } catch (error: RuntimeException) {
      // Thrown if started from background or a permission was revoked; the call continues without it.
      Log.w(TAG, "startForeground rejected", error)
      stopSelf()
      return START_NOT_STICKY
    }
    acquireWifiLock()
    return START_NOT_STICKY
  }

  // Swiping the app away must not leave the camera or mic held by an orphaned service.
  override fun onTaskRemoved(rootIntent: Intent?) {
    stopSelf()
    super.onTaskRemoved(rootIntent)
  }

  override fun onDestroy() {
    wifiLock?.takeIf { it.isHeld }?.release()
    wifiLock = null
    super.onDestroy()
  }

  private fun serviceTypes(): Int =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA or ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
    } else {
      0
    }

  @Suppress("DEPRECATION")
  private fun acquireWifiLock() {
    if (wifiLock?.isHeld == true) return
    val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      WifiManager.WIFI_MODE_FULL_LOW_LATENCY
    } else {
      WifiManager.WIFI_MODE_FULL_HIGH_PERF
    }
    wifiLock = (applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager)
      .createWifiLock(mode, "LocalP2PCall:call")
      .apply {
        setReferenceCounted(false)
        acquire()
      }
  }

  private fun buildNotification(title: String, body: String): Notification {
    ensureChannel()
    val contentIntent = PendingIntent.getActivity(
      this,
      0,
      Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setContentTitle(title)
      .setContentText(body)
      .setSmallIcon(android.R.drawable.presence_video_online)
      .setOngoing(true)
      .setCategory(NotificationCompat.CATEGORY_CALL)
      .setContentIntent(contentIntent)
      .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
      .build()
  }

  private fun ensureChannel() {
    val manager = getSystemService(NotificationManager::class.java)
    if (manager.getNotificationChannel(CHANNEL_ID) != null) return
    manager.createNotificationChannel(
      NotificationChannel(CHANNEL_ID, "Ongoing calls", NotificationManager.IMPORTANCE_LOW),
    )
  }

  companion object {
    private const val TAG = "CallForegroundService"
    private const val CHANNEL_ID = "ongoing_call"
    private const val NOTIFICATION_ID = 4201
    private const val EXTRA_TITLE = "title"
    private const val EXTRA_BODY = "body"

    fun intent(context: Context, title: String, body: String): Intent =
      Intent(context, CallForegroundService::class.java)
        .putExtra(EXTRA_TITLE, title)
        .putExtra(EXTRA_BODY, body)
  }
}
