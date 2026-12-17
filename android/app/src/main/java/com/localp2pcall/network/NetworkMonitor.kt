package com.localp2pcall.network

import android.content.Context
import android.net.ConnectivityManager
import android.net.LinkProperties
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.os.Handler
import android.os.Looper

// Wi-Fi without internet is still a valid LAN, so the INTERNET capability is not required.
internal class NetworkMonitor(context: Context, private val onChange: () -> Unit) {

  private val connectivityManager =
    context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
  private val handler = Handler(Looper.getMainLooper())
  private val debouncedNotify = Runnable { onChange() }
  private var callback: ConnectivityManager.NetworkCallback? = null

  @Synchronized
  fun start() {
    if (callback != null) return
    val request = NetworkRequest.Builder()
      .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
      .addTransportType(NetworkCapabilities.TRANSPORT_ETHERNET)
      .removeCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
      .build()
    val networkCallback = object : ConnectivityManager.NetworkCallback() {
      override fun onAvailable(network: Network) = scheduleNotify()
      override fun onLost(network: Network) = scheduleNotify()
      override fun onLinkPropertiesChanged(network: Network, linkProperties: LinkProperties) =
        scheduleNotify()
    }
    connectivityManager.registerNetworkCallback(request, networkCallback)
    callback = networkCallback
  }

  @Synchronized
  fun stop() {
    callback?.let { runCatching { connectivityManager.unregisterNetworkCallback(it) } }
    callback = null
    handler.removeCallbacks(debouncedNotify)
  }

  // Interface addresses settle a moment after the callback fires.
  private fun scheduleNotify() {
    handler.removeCallbacks(debouncedNotify)
    handler.postDelayed(debouncedNotify, DEBOUNCE_MS)
  }

  private companion object {
    const val DEBOUNCE_MS = 400L
  }
}
