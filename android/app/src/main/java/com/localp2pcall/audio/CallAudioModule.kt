package com.localp2pcall.audio

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.localp2pcall.specs.NativeCallAudioSpec

class CallAudioModule(reactContext: ReactApplicationContext) : NativeCallAudioSpec(reactContext) {

  private val audio = CallAudioManager(
    reactContext,
    object : CallAudioManager.Listener {
      override fun onFocusChanged(state: CallAudioManager.FocusState) {
        emitOnAudioFocusChanged(Arguments.createMap().apply { putString("state", state.wireName) })
      }

      override fun onRouteChanged(route: CallAudioManager.AudioRoute) {
        emitOnAudioRouteChanged(Arguments.createMap().apply { putString("route", route.wireName) })
      }
    },
  )

  override fun getName(): String = NAME

  override fun startSession(speakerOn: Boolean, promise: Promise) {
    promise.resolve(audio.start(speakerOn))
  }

  override fun stopSession() = audio.stop()

  override fun setSpeakerOn(enabled: Boolean) = audio.setSpeakerOn(enabled)

  override fun invalidate() {
    audio.stop()
    super.invalidate()
  }

  companion object {
    const val NAME = "CallAudio"
  }
}
