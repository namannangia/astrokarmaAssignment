package com.localp2pcall.signaling

import java.security.SecureRandom

internal object RoomIdGenerator {
  // No 0/O/1/I/L so the ID can be read aloud and typed without ambiguity.
  private const val ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
  private const val LENGTH = 6
  private val random = SecureRandom()

  fun next(): String = buildString(LENGTH) {
    repeat(LENGTH) { append(ALPHABET[random.nextInt(ALPHABET.length)]) }
  }
}
