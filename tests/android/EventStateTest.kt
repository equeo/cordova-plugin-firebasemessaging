package com.equeo.firebase.messaging

import org.junit.Assert.*
import org.junit.Test

class EventStateTest {
    @Test fun boundedOrderedBufferAndDetachOwnership() {
        val state = EventState<Int>(2)
        for (i in 0..2) state.emit("notification", i, "$i")
        val result = mutableListOf<Int>()
        val first = Any()
        val second = Any()
        state.attach(first) { result.add(it.detail) }
        assertEquals(listOf(1, 2), result)
        state.attach(second) { result.add(it.detail) }
        state.detach(first)
        state.emit("notification", 3, "3")
        assertEquals(listOf(1, 2, 3), result)
        state.detach(second)
        state.emit("notification", 4, "4")
        state.attach(first) { result.add(it.detail) }
        assertEquals(listOf(1, 2, 3, 4), result)
    }
    @Test fun initialPayloadIsImmutableAcrossWarmActivityAndRepeatedReads() {
        val state = EventState<String>()
        state.launch("cold")
        state.launch("warm")
        state.emit("notification", "foreground", "fg")
        repeat(3) { assertEquals("cold", state.initial) }
        val normal = EventState<String>()
        normal.launch(null)
        normal.launch("warm")
        assertNull(normal.initial)
        assertNull(EventState<String>().initial)
    }
    @Test fun deduplicatesProcessingIdentityNotContent() {
        val state = EventState<String>()
        val result = mutableListOf<String>()
        state.attach(this) { result.add(it.id) }
        state.emit("notification", "same", "receive")
        state.emit("notification", "same", "receive")
        state.emit("notification", "same", "tap")
        state.emit("notification", "same", "tap-again")
        assertEquals(listOf("receive", "tap", "tap-again"), result)
    }
    @Test fun workerThreadsDoNotLoseEventsOrDrainTwice() {
        val state = EventState<Int>(1000)
        val threads = (0..7).map { worker -> Thread { repeat(50) { state.emit("notification", it, "$worker:$it") } }.apply { start() } }
        threads.forEach { it.join() }
        val ids = mutableSetOf<String>()
        state.attach(this) { assertTrue(ids.add(it.id)) }
        state.attach(this) { fail("Buffer drained twice") }
        assertEquals(400, ids.size)
    }
}
