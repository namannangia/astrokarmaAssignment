package com.localp2pcall

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import com.localp2pcall.audio.CallAudioModule
import com.localp2pcall.discovery.ServiceDiscoveryModule
import com.localp2pcall.network.NetworkInfoModule
import com.localp2pcall.service.CallServiceModule
import com.localp2pcall.signaling.LocalSignalingModule

class LocalCallPackage : BaseReactPackage() {

  private val factories: Map<String, (ReactApplicationContext) -> NativeModule> = mapOf(
    LocalSignalingModule.NAME to ::LocalSignalingModule,
    ServiceDiscoveryModule.NAME to ::ServiceDiscoveryModule,
    NetworkInfoModule.NAME to ::NetworkInfoModule,
    CallAudioModule.NAME to ::CallAudioModule,
    CallServiceModule.NAME to ::CallServiceModule,
  )

  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
    factories[name]?.invoke(reactContext)

  override fun getReactModuleInfoProvider(): ReactModuleInfoProvider = ReactModuleInfoProvider {
    factories.keys.associateWith { name ->
      ReactModuleInfo(
        name = name,
        className = name,
        canOverrideExistingModule = false,
        needsEagerInit = false,
        isCxxModule = false,
        isTurboModule = true,
      )
    }
  }
}
