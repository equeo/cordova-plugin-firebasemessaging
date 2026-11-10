package com.equeo.firebase.messaging

/** Small process-local queue. Lock protects callbacks arriving on Firebase's worker thread. */
internal class EventState<T>(private val capacity: Int = 64) {
    data class Event<T>(val name: String, val detail: T, val id: String)
    private val pending = ArrayDeque<Event<T>>()
    private val seen = LinkedHashSet<String>()
    private var receiver: ((Event<T>) -> Unit)? = null
    private var owner: Any? = null
    var initial: T? = null
        private set
    private var launched = false

    @Synchronized fun launch(payload: T?) {
        if (launched) return
        launched = true
        initial = payload
    }
    @Synchronized fun emit(name: String, detail: T, id: String) {
        if (!seen.add(id)) return
        if (seen.size > 128) seen.remove(seen.first())
        val event = Event(name, detail, id)
        receiver?.let { it(event); return }
        if (pending.size == capacity) pending.removeFirst()
        pending.addLast(event)
    }
    @Synchronized fun attach(owner: Any, sink: (Event<T>) -> Unit) {
        this.owner = owner
        receiver = sink
        while (pending.isNotEmpty()) sink(pending.removeFirst())
    }
    @Synchronized fun detach(owner: Any) {
        if (this.owner === owner) { receiver = null; this.owner = null }
    }
}
