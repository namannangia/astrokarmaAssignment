package com.localp2pcall.network

import java.net.Inet4Address
import java.net.NetworkInterface

internal object LocalNetworkResolver {

  data class LocalAddress(val address: String, val interfaceName: String)

  // Hotspot hosts expose ap0/swlan0 instead of wlan0, so Wi-Fi client and hotspot are both ranked.
  private val preferredPrefixes = listOf("wlan", "swlan", "ap", "softap", "eth")

  fun currentAddress(): LocalAddress? {
    val candidates = runCatching { NetworkInterface.getNetworkInterfaces()?.toList() }
      .getOrNull()
      .orEmpty()
      .filter { runCatching { it.isUp && !it.isLoopback && !it.isVirtual }.getOrDefault(false) }
      .flatMap { networkInterface ->
        networkInterface.inetAddresses.toList()
          .filterIsInstance<Inet4Address>()
          .filter { it.isSiteLocalAddress }
          .map { LocalAddress(it.hostAddress ?: "", networkInterface.name) }
      }
      .filter { it.address.isNotEmpty() }

    return candidates.minByOrNull { candidate ->
      preferredPrefixes.indexOfFirst { candidate.interfaceName.startsWith(it) }
        .let { if (it == -1) preferredPrefixes.size else it }
    }
  }
}
