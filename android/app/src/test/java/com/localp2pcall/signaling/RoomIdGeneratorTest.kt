package com.localp2pcall.signaling

import org.junit.Assert.assertTrue
import org.junit.Test

class RoomIdGeneratorTest {

  @Test
  fun `ids are six unambiguous characters`() {
    repeat(1_000) {
      val id = RoomIdGenerator.next()
      assertTrue(id, Regex("^[2-9A-HJKMNP-Z]{6}$").matches(id))
    }
  }

  @Test
  fun `ids are effectively unique`() {
    val ids = List(10_000) { RoomIdGenerator.next() }.toSet()
    assertTrue(ids.size > 9_990)
  }
}
