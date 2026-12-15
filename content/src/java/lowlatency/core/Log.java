package lowlatency.core;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * An append-only log in memory. One writer gives each event its number, once. A real log is a file
 * that is flushed, and copied to a second machine.
 */
public final class Log {
  private final List<Event> events = new ArrayList<>();

  /** Appends an event, and gives it the next sequence number. */
  public Event append(long timeNanos, int type, long value) {
    Event event = new Event(events.size() + 1L, timeNanos, type, value);
    events.add(event);
    return event;
  }

  /** The events in order. A reader cannot change them. */
  public List<Event> events() {
    return Collections.unmodifiableList(events);
  }
}
