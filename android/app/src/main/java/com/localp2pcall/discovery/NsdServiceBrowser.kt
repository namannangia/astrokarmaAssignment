package com.localp2pcall.discovery

import android.annotation.SuppressLint
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.os.Build
import android.os.ext.SdkExtensions
import java.net.Inet4Address
import java.util.ArrayDeque
import java.util.concurrent.Executors

internal class NsdServiceBrowser(
  private val nsdManager: NsdManager,
  private val callbacks: Callbacks,
) {

  interface Callbacks {
    fun onResolved(service: ResolvedService)
    fun onLost(serviceName: String)
    fun onError(operation: String, code: Int)
  }

  data class ResolvedService(
    val serviceName: String,
    val host: String,
    val port: Int,
    val roomId: String,
    val protocolVersion: Int,
  )

  private val executor = Executors.newSingleThreadExecutor()
  private val pendingResolves = ArrayDeque<NsdServiceInfo>()
  private var resolving = false
  private var discoveryListener: NsdManager.DiscoveryListener? = null

  @Synchronized
  fun start() {
    if (discoveryListener != null) return
    val listener = object : NsdManager.DiscoveryListener {
      override fun onDiscoveryStarted(serviceType: String) = Unit
      override fun onDiscoveryStopped(serviceType: String) = Unit
      override fun onServiceFound(info: NsdServiceInfo) = enqueueResolve(info)
      override fun onServiceLost(info: NsdServiceInfo) = callbacks.onLost(info.serviceName)
      override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) {
        clear(this)
        callbacks.onError("start", errorCode)
      }
      override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) =
        callbacks.onError("stop", errorCode)
    }
    discoveryListener = listener
    nsdManager.discoverServices(NsdConstants.SERVICE_TYPE, NsdManager.PROTOCOL_DNS_SD, listener)
  }

  @Synchronized
  fun stop() {
    discoveryListener?.let { runCatching { nsdManager.stopServiceDiscovery(it) } }
    discoveryListener = null
    pendingResolves.clear()
    resolving = false
  }

  // Pre-API-34 NsdManager rejects concurrent resolves with FAILURE_ALREADY_ACTIVE, so resolves are serialized.
  @Synchronized
  private fun enqueueResolve(info: NsdServiceInfo) {
    if (discoveryListener == null) return
    pendingResolves.addLast(info)
    if (!resolving) resolveNext()
  }

  @Synchronized
  private fun resolveNext() {
    val next = pendingResolves.pollFirst()
    if (next == null || discoveryListener == null) {
      resolving = false
      return
    }
    resolving = true
    resolve(next)
  }

  @SuppressLint("NewApi")
  @Suppress("DEPRECATION")
  private fun resolve(info: NsdServiceInfo) {
    if (supportsServiceInfoCallback()) {
      val callback = object : NsdManager.ServiceInfoCallback {
        override fun onServiceInfoCallbackRegistrationFailed(errorCode: Int) {
          callbacks.onError("resolve", errorCode)
          resolveNext()
        }
        override fun onServiceUpdated(resolved: NsdServiceInfo) {
          publish(resolved)
          runCatching { nsdManager.unregisterServiceInfoCallback(this) }
        }
        override fun onServiceLost() = Unit
        override fun onServiceInfoCallbackUnregistered() = resolveNext()
      }
      nsdManager.registerServiceInfoCallback(info, executor, callback)
    } else {
      nsdManager.resolveService(
        info,
        object : NsdManager.ResolveListener {
          override fun onServiceResolved(resolved: NsdServiceInfo) {
            publish(resolved)
            resolveNext()
          }
          override fun onResolveFailed(failed: NsdServiceInfo, errorCode: Int) {
            callbacks.onError("resolve", errorCode)
            resolveNext()
          }
        },
      )
    }
  }

  @SuppressLint("NewApi")
  @Suppress("DEPRECATION")
  private fun publish(info: NsdServiceInfo) {
    val addresses = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      info.hostAddresses
    } else {
      listOfNotNull(info.host)
    }
    val host = (addresses.firstOrNull { it is Inet4Address } ?: addresses.firstOrNull())
      ?.hostAddress ?: return
    val attributes = info.attributes
    val roomId = attributes[NsdConstants.ATTR_ROOM_ID]?.toString(Charsets.UTF_8) ?: return
    val version = attributes[NsdConstants.ATTR_PROTOCOL_VERSION]
      ?.toString(Charsets.UTF_8)?.toIntOrNull() ?: 0
    callbacks.onResolved(ResolvedService(info.serviceName, host, info.port, roomId, version))
  }

  private fun supportsServiceInfoCallback(): Boolean =
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE ||
      (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R &&
        SdkExtensions.getExtensionVersion(Build.VERSION_CODES.TIRAMISU) >= 7)

  @Synchronized
  private fun clear(listener: NsdManager.DiscoveryListener) {
    if (discoveryListener === listener) discoveryListener = null
  }

  fun release() {
    stop()
    executor.shutdownNow()
  }
}
