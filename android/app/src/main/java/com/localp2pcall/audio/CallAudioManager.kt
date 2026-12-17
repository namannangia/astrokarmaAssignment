package com.localp2pcall.audio

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.Looper

internal class CallAudioManager(context: Context, private val listener: Listener) {

  interface Listener {
    fun onFocusChanged(state: FocusState)
    fun onRouteChanged(route: AudioRoute)
  }

  enum class FocusState(val wireName: String) {
    GAINED("gained"),
    LOST("lost"),
    LOST_TRANSIENT("lost-transient"),
  }

  enum class AudioRoute(val wireName: String) {
    SPEAKER("speaker"),
    EARPIECE("earpiece"),
    WIRED_HEADSET("wired-headset"),
    BLUETOOTH("bluetooth"),
  }

  private val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
  private val mainHandler = Handler(Looper.getMainLooper())

  private var active = false
  private var speakerPreferred = true
  private var savedMode = AudioManager.MODE_NORMAL
  private var focusRequest: AudioFocusRequest? = null

  private val focusListener = AudioManager.OnAudioFocusChangeListener { change ->
    when (change) {
      AudioManager.AUDIOFOCUS_GAIN -> listener.onFocusChanged(FocusState.GAINED)
      AudioManager.AUDIOFOCUS_LOSS -> listener.onFocusChanged(FocusState.LOST)
      AudioManager.AUDIOFOCUS_LOSS_TRANSIENT,
      AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK,
      -> listener.onFocusChanged(FocusState.LOST_TRANSIENT)
    }
  }

  private val deviceCallback = object : AudioDeviceCallback() {
    override fun onAudioDevicesAdded(addedDevices: Array<out AudioDeviceInfo>) = applyRoute()
    override fun onAudioDevicesRemoved(removedDevices: Array<out AudioDeviceInfo>) = applyRoute()
  }

  @Synchronized
  fun start(speakerOn: Boolean): Boolean {
    if (active) {
      setSpeakerOn(speakerOn)
      return true
    }
    active = true
    speakerPreferred = speakerOn
    savedMode = audioManager.mode
    audioManager.mode = AudioManager.MODE_IN_COMMUNICATION
    val granted = requestFocus()
    audioManager.registerAudioDeviceCallback(deviceCallback, mainHandler)
    applyRoute()
    return granted
  }

  @Synchronized
  fun stop() {
    if (!active) return
    active = false
    audioManager.unregisterAudioDeviceCallback(deviceCallback)
    abandonFocus()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      audioManager.clearCommunicationDevice()
    } else {
      @Suppress("DEPRECATION")
      audioManager.isSpeakerphoneOn = false
    }
    audioManager.mode = savedMode
  }

  @Synchronized
  fun setSpeakerOn(enabled: Boolean) {
    speakerPreferred = enabled
    if (active) applyRoute()
  }

  private fun requestFocus(): Boolean {
    val attributes = AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
      .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
      .build()
    val request = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
      .setAudioAttributes(attributes)
      .setAcceptsDelayedFocusGain(false)
      .setOnAudioFocusChangeListener(focusListener, mainHandler)
      .build()
    focusRequest = request
    return audioManager.requestAudioFocus(request) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
  }

  private fun abandonFocus() {
    focusRequest?.let { audioManager.abandonAudioFocusRequest(it) }
    focusRequest = null
  }

  // A connected headset always wins; otherwise the user's speaker preference decides.
  @Synchronized
  private fun applyRoute() {
    if (!active) return
    val route = resolveRoute()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      val target = audioManager.availableCommunicationDevices.firstOrNull { it.matches(route) }
      if (target != null) audioManager.setCommunicationDevice(target)
    } else {
      @Suppress("DEPRECATION")
      audioManager.isSpeakerphoneOn = route == AudioRoute.SPEAKER
    }
    listener.onRouteChanged(route)
  }

  private fun resolveRoute(): AudioRoute {
    val outputs = audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS).map { it.type }.toSet()
    return when {
      outputs.any { it in WIRED_TYPES } -> AudioRoute.WIRED_HEADSET
      outputs.any { it in BLUETOOTH_TYPES } -> AudioRoute.BLUETOOTH
      speakerPreferred -> AudioRoute.SPEAKER
      else -> AudioRoute.EARPIECE
    }
  }

  private fun AudioDeviceInfo.matches(route: AudioRoute): Boolean = when (route) {
    AudioRoute.SPEAKER -> type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER
    AudioRoute.EARPIECE -> type == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE
    AudioRoute.WIRED_HEADSET -> type in WIRED_TYPES
    AudioRoute.BLUETOOTH -> type in BLUETOOTH_TYPES
  }

  private companion object {
    val WIRED_TYPES = setOf(
      AudioDeviceInfo.TYPE_WIRED_HEADSET,
      AudioDeviceInfo.TYPE_WIRED_HEADPHONES,
      AudioDeviceInfo.TYPE_USB_HEADSET,
    )
    val BLUETOOTH_TYPES = buildSet {
      add(AudioDeviceInfo.TYPE_BLUETOOTH_SCO)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) add(AudioDeviceInfo.TYPE_BLE_HEADSET)
    }
  }
}
